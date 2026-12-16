'use strict';
const {t,both,run,command:translateCommand}=require('./i18n');
const {SlashCommandBuilder,PermissionFlagsBits:P,ChannelType,escapeMarkdown,MessageFlags}=require('discord.js');
const {readFileSync}=require('node:fs');
const {STAFF,SUSPENDED,lowerDegrees}=require('./exclusive-roles');
const hold=require('./role-hold');
const {joins,mark}=require('./pre-entry');
const life=require('./character-lifecycle');
const ROLE='📋・Registro Pendente', ADMIN='1581897920117219478';
const quiet={parse:[]},privateReply={flags:MessageFlags.Ephemeral,allowedMentions:quiet};
const command=new SlashCommandBuilder().setName('registro').setDescription(t('registration.command'))
 .addSubcommand(s=>s.setName('pendentes').setDescription(t('registration.pendingCommand')));
const button=(id,label)=>({type:2,style:1,custom_id:'reg:'+id,label});
const row=(...items)=>[{type:1,components:items}];
const migrate=db=>db.query(readFileSync(__dirname+'/registration.sql','utf8'));
const staff=m=>m.roles.cache.has(STAFF);
const pending=(m,record)=>!m.user.bot&&!staff(m)&&record?.stage!=='done';
async function roster(guild,pool){
 const members=[];
 let after='0';
 for(;;){
  const page=await guild.members.list({limit:1000,after,cache:false});
  members.push(...page.values());
  if(page.size<1000)break;
  after=page.lastKey();
 }
 const result=await pool.query('SELECT user_id,stage FROM corvo.characters WHERE guild_id=$1',[guild.id]);
 return {members,records:new Map(result.rows.map(r=>[r.user_id,r]))};
}
function report({members,records},page=0){
 const humans=members.filter(m=>!m.user.bot);
 const exempt=humans.filter(staff).length;
 const todo=humans.filter(m=>pending(m,records.get(m.id))).sort((a,b)=>a.id.localeCompare(b.id));
 const required=humans.length-exempt,done=required-todo.length;
 const volunteers=humans.filter(m=>staff(m)&&records.get(m.id)?.stage==='done').length;
 const pages=Math.max(1,Math.ceil(todo.length/12));
 page=Math.min(page,pages-1);
 const lines=todo.slice(page*12,page*12+12).map(m=>'<@'+m.id+'> · '+m.id);
 const nav=[];
 if(page)nav.push(button('page:'+(page-1),t('registration.previous')));
 if(page+1<pages)nav.push(button('page:'+(page+1),t('registration.next')));
 return {allowedMentions:quiet,components:nav.length?row(...nav):[],embeds:[{title:t('registration.report'),color:0x5865f2,
 description:[t('registration.humans')+humans.length,t('registration.exempt')+exempt,t('registration.registered')+(done+volunteers)+t('registration.includes')+volunteers+t('registration.staff'),
 t('registration.pending')+todo.length,t('registration.progress')+done+'/'+required+' · '+(required?(100*done/required).toFixed(1).replace('.',',')+'%':t('registration.none')),
 '',...lines].join('\n'),footer:{text:t('registration.page')+(page+1)+' de '+pages}}]};
}
// Serialize across overlapping deployments. Each completed step commits independently.
async function locked(pool,key,fn){
 const db=await pool.connect();
 let discard=false;
 try{
  await db.query('SELECT pg_advisory_lock(hashtextextended($1,0))',[key]);
  return await fn(db);
 }finally{
  try{await db.query('SELECT pg_advisory_unlock(hashtextextended($1,0))',[key]);}
  catch{discard=true;}
  db.release(discard);
 }
}
async function findMessage(channel,match){
 let before;
 for(;;){
  const batch=await channel.messages.fetch({limit:100,before,cache:false});
  const found=batch.find(m=>m.author.id===channel.client.user.id&&match(m));
  if(found||batch.size<100)return found;
  before=batch.lastKey();
 }
}
const COUNCIL_CATEGORY='1581897832565178500';
const readers=['1581897777217019964','1581897775904202862'];
const blocked=[P.SendMessages,P.AddReactions,P.CreatePublicThreads,P.CreatePrivateThreads,P.SendMessagesInThreads];
function checkArchive(ch,council=false){
 if(!ch||ch.parentId!==(council?COUNCIL_CATEGORY:ADMIN)||ch.type!==ChannelType.GuildText)throw Error('Arquivo inválido');
 const rules=ch.permissionOverwrites.cache;
 const allowed=[STAFF,ch.client.user.id,...(council?readers:[])];
 if(!rules.get(ch.guild.id)?.deny.has(P.ViewChannel)||
  rules.some(o=>o.allow.has(P.ViewChannel)&&!allowed.includes(o.id))||
  (council&&readers.some(id=>!rules.get(id)?.deny.has(blocked)||!rules.get(id).allow.has(P.ViewChannel))))
  throw Error('Arquivo sem privacidade');
}
async function archiveChannel(guild,channels,id,council){
 const name=council?'📖・personagens-do-colégio':'📋・fichas-de-personagens';
 const parent=council?COUNCIL_CATEGORY:ADMIN;
 let ch=channels.get(id)||channels.find(c=>c?.name===name);
 if(!ch)ch=await guild.channels.create({name,parent,type:0,permissionOverwrites:[
  {id:guild.id,type:0,deny:[P.ViewChannel,...blocked]},
  {id:STAFF,type:0,allow:[P.ViewChannel,P.ReadMessageHistory,P.SendMessages]},
  ...(council?readers.map(id=>({id,type:0,allow:[P.ViewChannel,P.ReadMessageHistory],deny:blocked})):[])]});
 checkArchive(ch,council);
 return ch;
}

const ENTRY='1581897827653787789';
const fields=[
 ['nome','registration.fields.name',26],['raca','registration.fields.race',25],['idade','registration.fields.age',6],
 ['cidadania','registration.fields.citizenship',90],['faccao','registration.fields.faction',100],['profissao','registration.fields.profession',100]
];
const races=require('./races');
const nickname=data=>data.nome+' | '+races.display(data.raca);
const fieldValue=(data,id)=>escapeMarkdown(id==='raca'?races.display(data[id]):data[id]);
const {ActionRowBuilder,ButtonBuilder,ButtonStyle,ModalBuilder,LabelBuilder,StringSelectMenuBuilder,TextInputBuilder,TextInputStyle}=require('discord.js');
function panel(){return run('both',publicPanel);}
function publicPanel(){
 const action=(id,label,style)=>new ButtonBuilder().setCustomId('reg:'+id).setLabel(label).setStyle(style);
 return {allowedMentions:quiet,embeds:[{title:t('registration.title'),color:0x5865f2,
 description:both('registration.intro',{},'\n\n'),
 footer:{text:t('registration.footer')}}],
 components:[new ActionRowBuilder().addComponents(action('start',t('registration.open'),ButtonStyle.Primary),action('mine',t('registration.consult'),ButtonStyle.Secondary))]};
}
function modal(step,data={},epoch=''){
 const examples=['Elara',null,'25','Whiterun',t('registration.group'),'Alquimista'];
 return new ModalBuilder().setTitle(step===1?t('registration.identity'):t('registration.ties')).setCustomId('reg:save:'+step+':'+epoch)
  .addLabelComponents(...fields.slice((step-1)*3,step*3).map(([id,label,max],j)=>{
   if(id==='raca'){
    const menu=new StringSelectMenuBuilder().setCustomId(id).setRequired(true).setMinValues(1).setMaxValues(1)
     .setPlaceholder(t('registration.racePlaceholder')).addOptions(races.options(data.raca));
    return new LabelBuilder().setLabel(t(label)).setStringSelectMenuComponent(menu);
   }
   const input=new TextInputBuilder().setCustomId(id).setStyle(TextInputStyle.Short)
    .setPlaceholder(examples[(step-1)*3+j]).setRequired(true).setMinLength(id==='idade'?1:2).setMaxLength(max);
   if(data[id])input.setValue(data[id]);
   return new LabelBuilder().setLabel(t(label)).setTextInputComponent(input);
  }));
}
function mine(record){
 if(!record)return {content:t('registration.empty'),components:row(button('begin',t('registration.begin')))};
 const draft=record.stage==='draft',done=record.stage==='done';
 return {embeds:[{title:done?t('registration.mine'):draft?t('registration.saved'):t('registration.unfinished'),color:0x5865f2,
  fields:fields.filter(([key])=>record.data[key]).map(([id,name])=>({name:t(name),value:fieldValue(record.data,id)}))}],
  components:draft?row(button('next',t('registration.resume')),button('edit',t('registration.correct'))):done?[]:row(button('retry',t('registration.retry')))};
}
class Invalid extends Error{}
function readStep(inputs,step,previous={}){
 if(![1,2].includes(step))throw new Invalid(t('registration.reopen'));
 const data={...previous};
 for(const [id] of fields.slice((step-1)*3,step*3)){
  if(id!=='raca'){data[id]=inputs.getTextInputValue(id);continue;}
  try{data.raca=races.selected(inputs.getStringSelectValues(id));}
  catch{throw new Invalid(t('registration.racePlaceholder'));}
  if(!data.raca)throw new Invalid(t('registration.racePlaceholder'));
 }
 if(step===2)data.raca=races.canonical(previous.raca);
 return data;
}
function validate(data,step){
 if(![1,2].includes(step)||!races.official(data.raca))throw new Invalid(t('registration.racePlaceholder'));
 return validateFields(data,step*3);
}
function validateFields(data,count){
 const clean={};
 for(const [id,label,max] of fields.slice(0,count)){
  const value=String(data[id]??'').trim().replace(/\s+/gu,' ');
  if(value.length>max||!/[\p{L}\p{N}]/u.test(value)||/[<>@\p{Cc}\p{Cf}]/u.test(value)||
    (id==='idade'?!/^[1-9]\d{0,5}$/.test(value):value.length<2||!/[\p{L}]/u.test(value)))
   throw new Invalid(t('registration.check')+t(label)+'”. '+(id==='idade'?t('registration.years'):t('registration.text')));
  clean[id]=value;
 }
 if(clean.nome.includes('|')||clean.raca?.includes('|')||(clean.raca&&nickname(clean).length>32))
  throw new Invalid(t('registration.length'));
 return clean;
}
async function save(db,g,u,data,step){
 const clean=validate(data,step);
 const result=await db.query("INSERT INTO corvo.characters AS c(guild_id,user_id,data,stage) VALUES($1,$2,$3,$4) ON CONFLICT(guild_id,user_id) DO UPDATE SET data=excluded.data,stage=excluded.stage,updated_at=now() WHERE c.stage='draft' RETURNING *",[g,u,clean,step===1?'draft':'saved']);
 return result.rows[0]||get(db,g,u);
}

async function setup(guild,pool){
 return locked(pool,'registry:'+guild.id,async db=>{
  const {rows:[cfg]}=await db.query('SELECT * FROM corvo.registration_config WHERE guild_id=$1',[guild.id]);
  const roles=await guild.roles.fetch(),channels=await guild.channels.fetch();
  let role=roles.get(cfg?.role_id)||roles.find(r=>r.name===ROLE);
  if(!role)role=await guild.roles.create({name:ROLE,permissions:[],mentionable:false,hoist:false});
  if(role.name!==ROLE||role.permissions.bitfield!==0n||role.mentionable||role.hoist||!role.editable)throw Error('Cargo de registro inválido');
  const entry=channels.get(ENTRY);
  if(!entry||entry.type!==0)throw Error('Canal de entrada indisponível');
  if(entry.name!=='📜・registro-de-personagem')await entry.setName('📜・registro-de-personagem');
  const archive=await archiveChannel(guild,channels,cfg?.archive_id,false);
  const council=await archiveChannel(guild,channels,cfg?.council_id,true);
  const language=await require('./language').setup(guild,db,cfg?.panel_id);
  let msg;
  if(cfg?.panel_id&&language.message!==cfg.panel_id)try{msg=await entry.messages.fetch({message:cfg.panel_id,force:true});}catch(e){if(e.code!==10008)throw e;}
  if(!msg)msg=await findMessage(entry,m=>m.components[0]?.components.some(c=>c.customId==='reg:start'));
  if(!msg)msg=await entry.send({...panel(),flags:MessageFlags.SuppressNotifications});
  else if(msg.embeds[0]?.description!==panel().embeds[0].description)await msg.edit(panel());
  if(!msg.pinned)await msg.pin('Pré-entrada do Colégio').catch(e=>console.error('Registro: fixação',e.code));
  await db.query('INSERT INTO corvo.registration_config(guild_id,role_id,entry_id,archive_id,panel_id,council_id) VALUES($1,$2,$3,$4,$5,$6) ON CONFLICT(guild_id) DO UPDATE SET role_id=excluded.role_id,entry_id=excluded.entry_id,archive_id=excluded.archive_id,panel_id=excluded.panel_id,council_id=excluded.council_id',[guild.id,role.id,entry.id,archive.id,msg.id,council.id]);
  return {role:role.id,archive:archive.id,council:council.id,panel:msg.id};
 });
}
async function get(db,g,u){
 return (await db.query('SELECT * FROM corvo.characters WHERE guild_id=$1 AND user_id=$2',[g,u])).rows[0];
}
async function finish(db,m,cfg,record){
 const key=[m.guild.id,m.id];
 const nick=nickname(record.data);
 if(record.stage==='saved'){
  if(m.nickname!==nick)await m.setNickname(nick,'Corvo: registro de personagem');
  await db.query("UPDATE corvo.characters SET stage='named',updated_at=now() WHERE guild_id=$1 AND user_id=$2 AND stage='saved'",key);
  record.stage='named';
 }
 if(record.stage==='named'){
  for(const council of [false,true]){
  if(!council&&record.message_id)continue;
  const channel=await m.guild.channels.fetch(council?cfg.council:cfg.archive,{force:true});
  checkArchive(channel,council);
  const tag=both('registration.file')+' • '+m.id+' · '+record.character_id;
  const existing=await findMessage(channel,msg=>msg.embeds[0]?.footer?.text===tag);
  const msg=existing||await channel.send({allowedMentions:quiet,flags:MessageFlags.SuppressNotifications,
   nonce:(council?'c':'s')+record.character_id.slice(0,22),enforceNonce:true,embeds:[{title:both('registration.title'),color:0x5865f2,footer:{text:tag},
   fields:fields.map(([id,name])=>({name:both(name),value:fieldValue(record.data,id)}))}]});
  if(!council){
   await db.query("UPDATE corvo.characters SET message_id=$3 WHERE guild_id=$1 AND user_id=$2 AND stage='named'",[...key,msg.id]);
   continue;
  }
  await db.query("UPDATE corvo.characters SET stage='published',council_message_id=$3,updated_at=now() WHERE guild_id=$1 AND user_id=$2 AND stage='named'",[...key,msg.id]);
  record.stage='published';
  }
 }
 if(record.stage==='published'){
  await mark(m,cfg.role,false);
  await db.query("UPDATE corvo.characters SET stage='done',updated_at=now() WHERE guild_id=$1 AND user_id=$2 AND stage='published'",key);
  record.stage='done';
 }
}

function install(client,g,pool){
 let cfg,ready=false,busy=false,enabled=false;
 const guild=()=>client.guilds.cache.get(g);
 const log=e=>console.error('Registro:',e.code||e.name);
 const withUser=(u,fn)=>locked(pool,'character:'+g+':'+u,async db=>{
  const member=await guild().members.fetch({user:u,force:true});
  const state=await life.bind(db,member);
  const record=await get(db,g,u);
  return fn(db,member,record,state);
 });
 async function sync(m){
  if(!cfg||m.guild.id!==g||m.user.bot)return;
  await withUser(m.id,async(db,fresh,record,state)=>{
   const missing=pending(fresh,record);
   await mark(fresh,cfg.role,missing);
   if(enabled&&missing){
    if(!fresh.roles.cache.has(cfg.role))fresh=await guild().members.fetch({user:m.id,force:true});
    if(!fresh.roles.cache.has(cfg.role))throw Error('Missing pending role');
    await hold.sync(db,fresh,state,true,cfg.role);
   }
   if(record&&!['draft','done'].includes(record.stage))await finish(db,fresh,cfg,record);
   if(enabled&&!pending(fresh,record))await hold.sync(db,fresh,missing?await life.session(db,g,m.id):state,false,cfg.role);
  });
 }
 async function scan(){
  if(busy||!pool||!client.isReady()||g!=='1581867137860108483')return;
  busy=true;
  try{
   if(!cfg){
    await migrate(pool);
    await require('./language').migrate(pool);
    await life.migrate(pool);
    cfg=await setup(guild(),pool);
    await guild().commands.create(translateCommand(command));
    client.emit('languageReady');
   }
   const {members,records}=await roster(guild(),pool);
   await life.reconcile(pool,guild(),members);
   enabled=(await pool.query('SELECT holds_enabled FROM corvo.registration_config WHERE guild_id=$1',[g])).rows[0]?.holds_enabled;
   const saved=new Set(enabled?(await pool.query('SELECT user_id FROM corvo.character_sessions WHERE guild_id=$1 AND held_roles IS NOT NULL',[g])).rows.map(x=>x.user_id):[]);
   for(const m of members){
    const record=records.get(m.id);
    if(!m.user.bot&&!pending(m,record)&&!saved.has(m.id)&&lowerDegrees(m.roles.cache).length)client.emit('degreeConflict',m);
    if(!m.user.bot&&((enabled&&hold.needed(m,pending(m,record),saved.has(m.id)))||pending(m,record)!==m.roles.cache.has(cfg.role)||
      (record&&!['draft','done'].includes(record.stage))))await sync(m).catch(log);
   }
   ready=true;
  }catch(e){log(e);ready=false;cfg=null;}
  finally{busy=false;}
 }
 client.once('clientReady',scan);
 setInterval(scan,60000).unref();
 const update=m=>sync(m).catch(log);
 client.on('guildMemberAdd',m=>{
  if(m.guild.id!==g||m.user.bot)return;
  joins.set(m,update(m));
 });
 client.on('guildMemberAvailable',update);
 client.on('guildMemberUpdate',(old,m)=>{
  if(!cfg||m.guild.id!==g||m.user.bot)return;
  const changed=id=>old.roles.cache.has(id)!==m.roles.cache.has(id);
  if([STAFF,cfg.role,SUSPENDED].some(changed)||
    (enabled&&(m.roles.cache.has(cfg.role)||hold.suspended(m))&&hold.academic(m).some(changed)))update(m);
 });
 async function handle(i){
  const [,action,part,epoch]=(i.customId||'reg:page:0').split(':');
  if(!cfg)return i.reply({...privateReply,content:t('registration.starting')});
  if(action==='page'){
   await i.deferReply(privateReply);
   const actor=await guild().members.fetch({user:i.user.id,force:true});
   if(!staff(actor))return i.editReply(t('registration.denied'));
   return i.editReply(report(await roster(guild(),pool),Number(part)));
  }
  if(i.channelId!==ENTRY||i.user.bot)return;
  if(i.isButton()&&['start','mine'].includes(action)&&i.message.id!==cfg.panel)return;
  if(i.isButton()&&action==='mine'){
   await i.deferReply(privateReply);
   return i.editReply({...mine(await get(pool,g,i.user.id)),allowedMentions:quiet});
  }
  if(i.isButton()&&action!=='retry'){
   const record=await get(pool,g,i.user.id);
   if(record?.stage==='done')return i.reply({...privateReply,content:t('registration.done')});
   if(!record||record.stage==='draft'){
    const step=record&&action!=='edit'&&races.canonical(record.data.raca)?2:1;
    const state=await life.session(pool,g,i.user.id);
    if(!state||+state.joined_at!==i.member.joinedTimestamp||await life.blocked(pool,g,i.user.id))
     return i.reply({...privateReply,content:t('pd.wait')});
    return i.showModal(modal(step,record?.data,state.epoch));
   }
  }
  await i.deferReply(privateReply);
  const result=await withUser(i.user.id,async(db,m,record,state)=>{
   if(i.isModalSubmit()&&epoch!==state.epoch)throw new Invalid(t('registration.reopen'));
   if(await life.blocked(db,g,m.id))return {content:t('pd.wait')};
   if(i.isModalSubmit()&&action==='save'&&(!record||record.stage==='draft')){
    const step=Number(part);
    if(step===2&&!record)throw new Invalid(t('registration.reopen'));
    const data=readStep(i.fields,step,record?.data);
    record=await save(db,g,m.id,data,step);
   }
   if(!record)return {content:t('registration.start')};
   if(record.stage==='draft')return {content:t('registration.preview')+nickname(record.data),
    components:row(button('next',t('registration.continue')),button('edit',t('registration.correct')))};
   if(record.stage==='done')await mark(m,cfg.role,false);
   else await finish(db,m,cfg,record);
   if(enabled)await hold.sync(db,m,state,false,cfg.role);
   return {content:t('registration.success')};
  });
  return i.editReply({...result,allowedMentions:quiet});
 }
 client.on('localizedInteraction',i=>{
  if(i.guildId!==g||!(i.commandName==='registro'||i.customId?.startsWith('reg:')))return;
  handle(i).catch(async e=>{
   if(!(e instanceof Invalid))log(e);
   const body={content:e instanceof Invalid?e.message:t('registration.error'),
    allowedMentions:quiet};
   if(e.code===50013)body.content=t('registration.blocked');
   if(i.isModalSubmit()&&e instanceof Invalid)body.components=row(button(i.customId.startsWith('reg:save:1:')?'edit':'next',t('registration.fix')));
   if(i.deferred)await i.editReply(body).catch(log);
   else if(!i.replied)await i.reply({...body,...privateReply}).catch(log);
  });
 });
 return ()=>ready;
}
module.exports={readStep,nickname,findMessage,checkArchive,fields,panel,mine,install,validate,report,pending,modal,save,get,finish,migrate,mark,roster,command,setup,locked};
