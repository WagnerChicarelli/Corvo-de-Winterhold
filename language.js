'use strict';
const {PermissionFlagsBits:P,AuditLogEvent,MessageFlags}=require('discord.js');
const {t,both,run}=require('./i18n');
const {readFileSync}=require('node:fs');
const ENTRY='1581897827653787789',SERVER='1581867137860108483';
const names={'pt-BR':'🌐・Português (Brasil)',es:'🌐・Español'};
const locales=Object.keys(names);
const protectedIds=new Set();
const isLanguage=role=>protectedIds.has(role?.id)||Object.values(names).includes(role?.name);
const migrate=db=>db.query(readFileSync(__dirname+'/language.sql','utf8'));
const quiet={parse:[]};
const selectId='winterhold:language';
function panel(){
 return {allowedMentions:quiet,embeds:[{title:'🌐 '+both('language.question'),color:0x5865f2,
  description:both('language.prompt',{},'\n\n')}],components:[{type:1,components:[{type:3,custom_id:selectId,
  placeholder:both('language.select'),options:locales.map(value=>({label:t('language.name',{},value),value}))}]}]};
}
function schoolPanel(){
 const {schools}=require('./agenda');
 const items=Object.entries(schools);
 return {allowedMentions:quiet,embeds:[{title:both('school.title'),description:both('school.description',{},'\n\n'),color:0x5865f2,
  fields:items.map(([k])=>({name:both('agenda.school.'+k),value:both('school.'+k,{},'\n'),inline:true})),
  footer:{text:both('school.footer')}}],components:[{type:1,components:[{type:3,custom_id:'school_choice',
  placeholder:both('agenda.choose'),options:items.map(([k,v])=>({label:both('agenda.school.'+k),value:v[2]}))}]}]};
}
async function ensureRoles(guild,cfg={}){
 const available=await guild.roles.fetch(),ids={};
 for(const loc of locales){
  const name=names[loc],saved=loc==='es'?cfg.espanhol:cfg.portugues;
  let role=available.get(saved)||available.find(r=>r.name===name);
  if(!role){
   const options={name,permissions:[],colors:{primaryColor:0},hoist:false,mentionable:false};
   if(guild.features.includes('ROLE_ICONS'))options.unicodeEmoji='🌐';
   role=await guild.roles.create(options);
  }
  if(role.name!==name||role.permissions.bitfield!==0n||role.hoist||role.mentionable||role.color!==0||!role.editable)
   throw Error('Unsafe language role');
  protectedIds.add(role.id);
  ids[loc]=role.id;
 }
 return ids;
}
async function getMessage(channel,id){
 if(!id)return;
 try{return await channel.messages.fetch({message:id,force:true});}
 catch(e){if(e.code!==10008)throw e;}
}
function contains(msg,id){
 return msg?.components.some(row=>row.components.some(c=>c.customId===id));
}
async function ensurePanel(channel,id,old){
 let msg=await getMessage(channel,id);
 if(!msg){
  let before;
  for(;;){
   const batch=await channel.messages.fetch({limit:100,before,cache:false});
   msg=batch.find(m=>m.author.id===channel.client.user.id&&contains(m,selectId));
   if(msg||batch.size<100)break;
   before=batch.lastKey();
  }
 }
 // Reuse the earlier pinned slot. Existing links then lead to the first step.
 if(!msg&&old){
  const first=await getMessage(channel,old);
  if(first?.author.id===channel.client.user.id&&contains(first,'reg:start'))msg=await first.edit(panel());
 }
 if(!msg)msg=await channel.send({...panel(),flags:MessageFlags.SuppressNotifications});
 if(msg.edit&&(msg.embeds?.[0]?.title!==panel().embeds[0].title||msg.embeds?.[0]?.description!==panel().embeds[0].description))
  await msg.edit(panel());
 if(!msg.pinned)await msg.pin();
 return msg.id;
}
async function setup(guild,db,old){
 const {rows:[cfg]}=await db.query('SELECT * FROM public.corvo_idiomas_config WHERE guild_id=$1',[guild.id]);
 const ids=await ensureRoles(guild,cfg);
 const channel=await guild.channels.fetch(ENTRY);
 const message=await ensurePanel(channel,cfg?.mensagem,old);
 await db.query('INSERT INTO public.corvo_idiomas_config(guild_id,portugues,espanhol,mensagem) VALUES($1,$2,$3,$4) ON CONFLICT(guild_id) DO UPDATE SET portugues=excluded.portugues,espanhol=excluded.espanhol,mensagem=excluded.mensagem',[guild.id,ids['pt-BR'],ids.es,message]);
 return {ids,message};
}
async function school(guild){
 const channel=await guild.channels.fetch('1581932194308563085');
 const msg=await getMessage(channel,'1581932237568606260');
 if(msg?.author.id===guild.client.user.id&&contains(msg,'school_choice')&&msg.embeds[0]?.description!==schoolPanel().embeds[0].description)
  await msg.edit(schoolPanel());
}
async function preference(db,g,u){
 return (await db.query('SELECT * FROM public.corvo_idiomas WHERE guild_id=$1 AND discord_user_id=$2',[g,u])).rows[0];
}
async function storeChoice(db,m,locale,actor){
 if(locale!==null&&!locales.includes(locale))throw Error('Invalid locale');
 await db.query(`INSERT INTO public.corvo_idiomas(guild_id,discord_user_id,locale,alterado_por,entrada)
 VALUES($1,$2,$3,$4,$5) ON CONFLICT(guild_id,discord_user_id) DO UPDATE SET
 locale=excluded.locale,alterado_por=excluded.alterado_por,entrada=excluded.entrada,atualizado_em=now(),pendente=true`,
 [m.guild.id,m.id,locale,actor,m.joinedTimestamp]);
}
const held=(m,ids)=>locales.filter(loc=>m.roles.cache.has(ids[loc]));
async function apply(db,m,ids,locale){
 // Never replace the full role set. Only touch the two language roles.
 if(locale&&!m.roles.cache.has(ids[locale]))await m.roles.add(ids[locale],'Winterhold · language');
 for(const loc of held(m,ids))if(loc!==locale)await m.roles.remove(ids[loc],'Winterhold · language');
 const fresh=await m.guild.members.fetch({user:m.id,force:true});
 if(held(fresh,ids).join()!==(locale||''))throw Error('Language role mismatch');
 await db.query('UPDATE public.corvo_idiomas SET pendente=false,entrada=$3 WHERE guild_id=$1 AND discord_user_id=$2',[m.guild.id,m.id,m.joinedTimestamp]);
}
async function choose(db,m,ids,locale,actor){
 await storeChoice(db,m,locale,actor);
 await apply(db,m,ids,locale);
}
function roleGuide(professors){
 const pair=k=>both('guide.'+k,{},'\n\n');
 return {title:both('guide.title'),color:0x5865f2,
  description:'**'+both(professors?'guide.team':'guide.council')+'**\n\n'+pair(professors?'enroll':'promote'),
  fields:[['profile','how'],['slash','use'],['limits','roles'],['study','studyText'],['rules','ruleText'],['language','languageText']]
   .map(([k,v])=>({name:both('guide.'+k),value:pair(v)}))};
}
async function guides(guild){
 const targets=[['1581939247424999534','1581939249970810932'],['1581938912878788658','1581938917370765384']];
 for(const [n,[channel,id]] of targets.entries()){
  const msg=await getMessage(await guild.channels.fetch(channel),id);
  if(msg?.author.id===guild.client.user.id&&msg.embeds[0]?.title===t('guide.title'))
   await msg.edit({embeds:[roleGuide(n===1)],allowedMentions:quiet});
 }
}
async function auditChange(m,ids,since){
 const {entries}=await m.guild.fetchAuditLogs({type:AuditLogEvent.MemberRoleUpdate,limit:100});
 for(const e of entries.values()){
  if(e.targetId!==m.id||e.createdTimestamp<since-2000)continue;
  const updates=e.changes.filter(c=>['$add','$remove'].includes(c.key)&&c.new?.some(r=>Object.values(ids).includes(r.id)));
  if(!updates.length)continue;
  if(e.executorId===m.client.user.id)return null;
  const actor=await m.guild.members.fetch({user:e.executorId,force:true});
  const admin=actor.permissions.has(P.Administrator);
  const added=locales.find(l=>updates.some(c=>c.key==='$add'&&c.new.some(r=>r.id===ids[l])));
  return {admin,actor:actor.id,added};
 }
 return null;
}
async function reconcile(db,m,ids,audit=auditChange){
 if(m.user.bot)return;
 const record=await preference(db,m.guild.id,m.id);
 const actual=held(m,ids),desired=record?.locale||null;
 if(record&&Number(record.entrada)!==m.joinedTimestamp)return;
 if(!record&&actual.length===1)return choose(db,m,ids,actual[0],m.id);
 if(record&&record.pendente)
  return apply(db,m,ids,desired);
 if(actual.join()===(desired||''))return;
 const change=await audit(m,ids,record?+record.atualizado_em:m.joinedTimestamp);
 // Missing evidence is ambiguous, especially after an offline administrator removal.
 if(!change)return;
 if(change.admin){
  const next=actual.includes(change.added)?change.added:actual[0]||null;
  return choose(db,m,ids,next,change.actor);
 }
 await apply(db,m,ids,desired);
}
async function manage(pool,target,role,add,actor){
 const {locked}=require('./registration');
 const g=target.guild.id;
 return locked(pool,'character:'+g+':'+target.id,async db=>{
  const {rows:[row]}=await db.query('SELECT * FROM public.corvo_idiomas_config WHERE guild_id=$1',[g]);
  const ids={'pt-BR':row.portugues,es:row.espanhol};
  const locale=locales.find(l=>ids[l]===role.id);
  if(!locale)throw Error('Unknown language role');
  const m=await target.guild.members.fetch({user:target.id,force:true});
  await require('./character-lifecycle').bind(db,m);
  if(!add&&!m.roles.cache.has(role.id))return;
  await choose(db,m,ids,add?locale:null,actor);
 });
}
function canInteract(pref,m,ids){
 return !!(pref?.locale&&ids&&!pref.pendente&&held(m,ids).join()===pref.locale);
}
function install(client,g,pool){
 const {locked}=require('./registration');
 let cfg,busy=false,ready=false;
 const guild=()=>client.guilds.cache.get(g);
 const log=e=>console.error('Language',e.code||e.name);
 async function user(id,fn){
  return locked(pool,'character:'+g+':'+id,async db=>{
   const m=await guild().members.fetch({user:id,force:true});
   if(!m.user.bot){await require('./character-lifecycle').bind(db,m);return fn(db,m);}
  });
 }
 async function scan(){
  if(!pool||busy||!client.isReady()||g!==SERVER)return;
  busy=true;
  try{
   if(!cfg){
    await migrate(pool);
    const result=await pool.query('SELECT * FROM public.corvo_idiomas_config WHERE guild_id=$1',[g]);
    const row=result.rows[0];
    if(!row)return;
    cfg={message:row.mensagem,ids:{'pt-BR':row.portugues,es:row.espanhol}};
    await school(guild());
    await guides(guild()).catch(log);
   }
   const members=await require('./infra/members').listMembers(guild());
   const saved=await pool.query('SELECT discord_user_id,locale,entrada,pendente FROM public.corvo_idiomas WHERE guild_id=$1',[g]);
   const rows=new Map(saved.rows.map(r=>[r.discord_user_id,r]));
   for(const m of members){
    if(m.user.bot)continue;
    const row=rows.get(m.id);
    if(held(m,cfg.ids).join()!==(row?.locale||'')||row&&(row.pendente||Number(row.entrada)!==m.joinedTimestamp))
     await user(m.id,(db,fresh)=>reconcile(db,fresh,cfg.ids)).catch(log);
   }
   ready=true;
  }catch(e){log(e);ready=false;cfg=null;}
  finally{busy=false;}
 }
 client.on('languageReady',scan);
 setInterval(scan,60000).unref();
 const timers=new Map();
 function changed(m){
  if(!cfg||m.guild.id!==g||m.user.bot)return;
  clearTimeout(timers.get(m.id));
  timers.set(m.id,setTimeout(()=>{
   timers.delete(m.id);
   if(cfg)user(m.id,(db,fresh)=>reconcile(db,fresh,cfg.ids)).catch(log);
  },1800));
 }
 client.on('guildMemberAdd',changed);
 client.on('guildMemberUpdate',(old,m)=>{
  if(cfg&&held(old,cfg.ids).join()!==held(m,cfg.ids).join())changed(m);
 });
 async function route(i){
  if(i.guildId!==g||i.user.bot)return;
  if(i.customId===selectId){
   if(!cfg||i.channelId!==ENTRY||i.message.id!==cfg.message||!locales.includes(i.values[0]))throw Error('Language panel unavailable');
   await i.deferReply({flags:MessageFlags.Ephemeral});
   await user(i.user.id,(db,m)=>choose(db,m,cfg.ids,i.values[0],m.id));
   return i.editReply(t('language.changed',{},i.values[0]));
  }
  const pref=await preference(pool,g,i.user.id);
  if(i.customId?.startsWith('admit:')&&!/^admit:(request|consult):/.test(i.customId)&&!require('./admission').authorized(i.member)){
   const content=pref?.locale?t('admission.denied',{},pref.locale):both('admission.denied',{},'\n');
   return i.reply({content,flags:MessageFlags.Ephemeral,allowedMentions:quiet});
  }
  const restricted=i.commandName==='pd'||i.customId?.startsWith('pd:');
  if(restricted&&!require('./staff-actions').authorized(i.member)){
   require('./staff-actions').revoke(i.user.id);
   const content=pref?.locale?t('staff.denied',{},pref.locale):both('staff.denied',{},'\n');
   return i.reply({content,flags:MessageFlags.Ephemeral,allowedMentions:quiet});
  }
  if(!canInteract(pref,i.member,cfg?.ids)||Number(pref.entrada)!==i.member.joinedTimestamp)
   return i.reply({content:both('language.required',{channel:ENTRY},'\n'),flags:MessageFlags.Ephemeral,allowedMentions:quiet});
  // AsyncLocalStorage keeps simultaneous users and their modal submissions isolated.
  return run(pref.locale,()=>client.emit('localizedInteraction',i));
 }
 client.on('interactionCreate',i=>route(i).catch(async e=>{
  log(e);
  const text=both('common.error');
  if(i.deferred)await i.editReply(text).catch(log);
  else if(!i.replied)await i.reply({content:text,flags:MessageFlags.Ephemeral}).catch(log);
 }));
 return ()=>ready;
}
module.exports={roleGuide,manage,canInteract,install,migrate,setup,ensurePanel,ensureRoles,choose,reconcile,isLanguage,preference,schoolPanel,panel,auditChange};
