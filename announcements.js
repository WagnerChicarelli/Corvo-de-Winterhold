'use strict';
const {readFileSync}=require('node:fs');
const {SlashCommandBuilder,PermissionFlagsBits:P,ModalBuilder,LabelBuilder,TextInputBuilder,TextInputStyle,ChannelType,escapeMarkdown}=require('discord.js');
const {t,command}=require('./i18n');
const {STAFF}=require('./exclusive-roles');
const {locked}=require('./registration');
const actions=require('./staff-actions');
const pd=require('./permanent-death');
const INFO='1581897814814887997';
const migrate=db=>db.query(readFileSync(__dirname+'/announcements.sql','utf8'));
const deny=[P.SendMessages,P.AddReactions,P.CreatePublicThreads,P.CreatePrivateThreads,P.SendMessagesInThreads];
const read=[P.ViewChannel,P.ReadMessageHistory],write=[...read,P.SendMessages,P.EmbedLinks];
function permissions(guild,own,other){
 return [{id:guild.id,type:0,deny:[...read,...deny]},
  {id:own,type:0,allow:read,deny},{id:other,type:0,deny:[...read,...deny]},
  {id:STAFF,type:0,allow:write},{id:guild.client.user.id,type:1,allow:write}];
}
function matches(channel,desired){
 const actual=channel.permissionOverwrites.cache;
 const mask=bits=>(bits||[]).reduce((a,b)=>a|b,0n);
 return actual.size===desired.length&&desired.every(o=>{
  const row=actual.get(o.id);
  return row?.type===o.type&&row.allow.bitfield===mask(o.allow)&&row.deny.bitfield===mask(o.deny);
 });
}
async function ensureChannels(guild,langs,saved={}){
 const all=await guild.channels.fetch();
 if(all.get(INFO)?.type!==ChannelType.GuildCategory)throw Error('Missing information category');
 const result={};
 for(const key of ['pt','es']){
  const name=key==='pt'?'📢・avisos':'📢・avisos-es';
  const overwrites=permissions(guild,langs[key],langs[key==='pt'?'es':'pt']);
  let ch=all.get(saved[key])||all.find(c=>c?.name===name&&c.parentId===INFO);
  if(!ch)ch=await guild.channels.create({name,type:0,parent:INFO,permissionOverwrites:overwrites});
  if(ch.parentId!==INFO||ch.type!==0||ch.name!==name)throw Error('Unexpected announcement channel');
  if(!matches(ch,overwrites))await ch.permissionOverwrites.set(overwrites,'Winterhold · idioma');
  result[key]=ch.id;
 }
 return result;
}
async function setup(guild,pool){
 await migrate(pool);
 return locked(pool,'announcements:'+guild.id,async db=>{
  const {rows:[langs]}=await db.query('SELECT portugues AS pt,espanhol AS es FROM public.corvo_idiomas_config WHERE guild_id=$1',[guild.id]);
  if(!langs?.pt||!langs.es)throw Error('Language roles missing');
  const {rows:[saved]}=await db.query('SELECT * FROM public.corvo_canais_avisos WHERE guild_id=$1',[guild.id]);
  const channels=await ensureChannels(guild,langs,saved);
  await db.query('INSERT INTO public.corvo_canais_avisos(guild_id,pt,es) VALUES($1,$2,$3) ON CONFLICT(guild_id) DO UPDATE SET pt=excluded.pt,es=excluded.es',[guild.id,channels.pt,channels.es]);
  return channels;
 });
}
function definition(){
 return command(new SlashCommandBuilder().setName('aviso').setDescription(t('aviso.description',{},'pt-BR')).setDefaultMemberPermissions(0n));
}
const inputs=['titlePT','bodyPT','titleES','bodyES'];
function form(id){
 return new ModalBuilder().setCustomId('aviso:'+id+':form').setTitle(t('aviso.form'))
  .addLabelComponents(...inputs.map((key,n)=>new LabelBuilder().setLabel(t('aviso.'+key))
   .setTextInputComponent(new TextInputBuilder().setCustomId(key).setRequired(true).setMinLength(1)
    .setStyle(n%2?TextInputStyle.Paragraph:TextInputStyle.Short).setMaxLength(n%2?2300:100))));
}
function embed(data,key){
 const loc=key==='pt'?'pt-BR':'es',suffix=key.toUpperCase(),line='━━━━━━━━━━━━━━━━━━━━━━';
 return {title:t('aviso.title',{},loc),color:0x5865f2,
  description:[line,'**'+escapeMarkdown(data['title'+suffix])+'**','',data['body'+suffix],line].join('\n'),
  footer:{text:t('aviso.footer',{},loc)}};
}
async function deliver(db,guild,id){
 const {rows:[job]}=await db.query('SELECT * FROM public.corvo_comunicados WHERE id=$1 AND guild_id=$2',[id,guild.id]);
 if(!job)return;
 for(const key of ['pt','es']){
  if(job['mensagem_'+key])continue;
  const channel=await guild.channels.fetch(job['canal_'+key],{force:true});
  if(channel?.parentId!==INFO||channel.guild.id!==guild.id)throw Error('Invalid destination');
  const message=await actions.once(channel,embed(job.conteudo,key),'#'+id+'-'+key);
  await db.query('UPDATE public.corvo_comunicados SET mensagem_'+key+'=$2 WHERE id=$1',[id,message]);
 }
}
async function publish(db,guild,req,channels){
 const actor=await guild.members.fetch({user:req.actor,force:true});
 if(!actions.authorized(actor))return 'staff.denied';
 if(Date.now()>=req.expires)return 'staff.stale';
 await db.query('INSERT INTO public.corvo_comunicados(id,guild_id,autor,conteudo,canal_pt,canal_es) VALUES($1,$2,$3,$4,$5,$6) ON CONFLICT(id) DO NOTHING',
  [req.id,guild.id,req.actor,req.data,channels.pt,channels.es]);
 try{await deliver(db,guild,req.id);return 'aviso.success';}
 catch(e){console.error('Announcement pending',e.code||e.name);return 'aviso.pending';}
}
function install(client,g,pool){
 let channels,busy=false,ready=false,started=false;
 const log=e=>console.error('Announcements',e.code||e.name);
 const guild=()=>client.guilds.cache.get(g);
 const lock=(id,fn)=>locked(pool,'aviso:'+id,fn);
 async function tick(){
  if(!started||busy||!client.isReady())return;
  busy=true;
  try{
   if(!ready){
    channels=await setup(guild(),pool);
    await guild().commands.create(definition());
    await guild().commands.create(pd.definition());
    ready=true;
   }
   const jobs=await pool.query('SELECT id FROM public.corvo_comunicados WHERE guild_id=$1 AND (mensagem_pt IS NULL OR mensagem_es IS NULL)',[g]);
   for(const job of jobs.rows)await lock(job.id,db=>deliver(db,guild(),job.id)).catch(log);
  }catch(e){log(e);}finally{busy=false;}
 }
 client.on('languageReady',()=>{started=true;void tick();});
 setInterval(tick,30000).unref();
 client.on('guildMemberUpdate',(before,after)=>{
  if(after.guild.id===g&&actions.authorized(before)&&!actions.authorized(after))actions.revoke(after.id);
 });
 client.on('guildMemberRemove',m=>{if(m.guild.id===g)actions.revoke(m.id);});
 actions.listen(client,g,'aviso',async i=>{
  if(!ready)return i.reply({...actions.privateReply,content:t('common.error')});
  if(i.isChatInputCommand()){
   if(!await actions.guard(i))return;
   return i.showModal(form(actions.open('form',i.user.id,{}).id));
  }
  const [,id,action]=i.customId.split(':');
  const req=actions.claim(i.isModalSubmit()?'form':'aviso',id,i.user.id);
  if(!req)return i.reply({...actions.privateReply,content:t('staff.stale')});
  if(i.isModalSubmit()){
   await i.deferReply(actions.privateReply);
   if(!await actions.guard(i))return;
   const data=Object.fromEntries(inputs.map(k=>[k,i.fields.getTextInputValue(k).trim()]));
   if(Object.values(data).some(x=>!x))return actions.result(i,'aviso.invalid');
   const review=actions.open('aviso',i.user.id,{data});
   return i.editReply({content:t('aviso.preview'),allowedMentions:actions.quiet,
    embeds:[embed(data,'pt'),embed(data,'es')],components:actions.buttons(review)});
  }
  await i.deferUpdate();
  if(!await actions.guard(i))return;
  if(action!=='yes')return actions.result(i,'staff.cancelled');
  const key=await lock(req.id,db=>publish(db,i.guild,req,channels));
  return actions.result(i,key);
 });
 return ()=>ready;
}
module.exports={install,definition,form,embed,deliver,publish,ensureChannels,migrate,permissions};
