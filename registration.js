'use strict';
const {SlashCommandBuilder,PermissionFlagsBits:P,ChannelType,escapeMarkdown,MessageFlags}=require('discord.js');
const {readFileSync}=require('node:fs');
const {STAFF}=require('./exclusive-roles');
const ROLE='📋・Registro Pendente', ADMIN='1581897920117219478';
const quiet={parse:[]},privateReply={flags:MessageFlags.Ephemeral,allowedMentions:quiet};
const command=new SlashCommandBuilder().setName('registro').setDescription('Registro de personagens')
 .addSubcommand(s=>s.setName('pendentes').setDescription('Staff • Consultar registros pendentes'));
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
 if(page)nav.push(button('page:'+(page-1),'Anterior'));
 if(page+1<pages)nav.push(button('page:'+(page+1),'Próxima'));
 return {allowedMentions:quiet,components:nav.length?row(...nav):[],embeds:[{title:'📋 Registros de personagens',color:0x5865f2,
 description:['Humanos • '+humans.length,'Isentos (Staff) • '+exempt,'Registrados • '+(done+volunteers)+' (inclui '+volunteers+' da Staff)',
 'Pendentes • '+todo.length,'Conclusão obrigatória • '+done+'/'+required+' · '+(required?(100*done/required).toFixed(1).replace('.',',')+'%':'sem membros obrigados'),
 '',...lines].join('\n'),footer:{text:'Página '+(page+1)+' de '+pages}}]};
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
  {id:guild.client.user.id,type:1,allow:[P.ViewChannel,P.ReadMessageHistory,P.SendMessages,P.EmbedLinks]},
  ...(council?readers.map(id=>({id,type:0,allow:[P.ViewChannel,P.ReadMessageHistory],deny:blocked})):[])]});
 checkArchive(ch,council);
 return ch;
}

const ENTRY='1581897827653787789';
const fields=[
 ['nome','Nome do personagem',26],['raca','Raça do personagem',25],['idade','Idade do personagem em anos',6],
 ['cidadania','Cidadania',90],['faccao','Facção / Clã / Corte',100],['profissao','Profissão',100]
];
const nickname=data=>data.nome+' | '+data.raca;
const {ActionRowBuilder,ButtonBuilder,ButtonStyle,ModalBuilder,LabelBuilder,TextInputBuilder,TextInputStyle}=require('discord.js');
function panel(){
 const action=(id,label,style)=>new ButtonBuilder().setCustomId('reg:'+id).setLabel(label).setStyle(style);
 return {allowedMentions:quiet,embeds:[{title:'📜 Registro de personagem',color:0x5865f2,
 description:'Clique em **Registrar personagem** e preencha duas etapas privadas. Para continuar de onde parou ou consultar seu cadastro, use **Minha ficha**.\n\n**1 · Identidade** — nome, raça e idade.\n**2 · Vínculos** — cidadania, facção/clã/corte e profissão.\n\nUse dados fictícios. Ao enviar a segunda etapa, seu apelido será **Nome | Raça** e a ficha ficará disponível para a Staff, o Conselho e o Arquimago.',
 footer:{text:'Colégio de Winterhold • Obrigatório para membros humanos, opcional para a Staff'}}],
 components:[new ActionRowBuilder().addComponents(action('start','➕ Registrar personagem',ButtonStyle.Primary),action('mine','📋 Minha ficha',ButtonStyle.Secondary))]};
}
function modal(step,data={}){
 const examples=['Elara','Nord','25','Whiterun','Nome do grupo ou Nenhuma','Alquimista'];
 return new ModalBuilder().setTitle(step===1?'1 de 2 · Identidade':'2 de 2 · Vínculos').setCustomId('reg:save:'+step)
  .addLabelComponents(...fields.slice((step-1)*3,step*3).map(([id,label,max],j)=>{
   const input=new TextInputBuilder().setCustomId(id).setStyle(TextInputStyle.Short)
    .setPlaceholder(examples[(step-1)*3+j]).setRequired(true).setMinLength(id==='idade'?1:2).setMaxLength(max);
   if(data[id])input.setValue(data[id]);
   return new LabelBuilder().setLabel(label).setTextInputComponent(input);
  }));
}
function mine(record){
 if(!record)return {content:'Você ainda não começou. Clique em Registrar personagem.',components:row(button('begin','Registrar personagem'))};
 const draft=record.stage==='draft',done=record.stage==='done';
 return {embeds:[{title:done?'📜 Minha ficha':draft?'Identidade salva · 1 de 2':'Ficha salva · Finalização pendente',color:0x5865f2,
  fields:fields.filter(([key])=>record.data[key]).map(([id,name])=>({name,value:escapeMarkdown(record.data[id])}))}],
  components:draft?row(button('next','Continuar cadastro'),button('edit','Corrigir identidade')):done?[]:row(button('retry','Tentar finalizar'))};
}
class Invalid extends Error{}
function validate(data,step){return validateFields(data,step*3);}
function validateFields(data,count){
 const clean={};
 for(const [id,label,max] of fields.slice(0,count)){
  const value=String(data[id]??'').trim().replace(/\s+/gu,' ');
  if(value.length>max||!/[\p{L}\p{N}]/u.test(value)||/[<>@\p{Cc}\p{Cf}]/u.test(value)||
    (id==='idade'?!/^[1-9]\d{0,5}$/.test(value):value.length<2||!/[\p{L}]/u.test(value)))
   throw new Invalid('Confira o campo “'+label+'”. '+(id==='idade'?'Use anos inteiros positivos.':'Use texto sem menções.'));
  clean[id]=value;
 }
 if(clean.nome.includes('|')||clean.raca?.includes('|')||(clean.raca&&nickname(clean).length>32))
  throw new Invalid('Nome e raça devem somar até 29 caracteres. Não use a barra vertical.');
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
  const archive=await archiveChannel(guild,channels,cfg?.archive_id,false);
  const council=await archiveChannel(guild,channels,cfg?.council_id,true);
  let msg;
  if(cfg?.panel_id)try{msg=await entry.messages.fetch({message:cfg.panel_id,force:true});}catch(e){if(e.code!==10008)throw e;}
  if(!msg)msg=await findMessage(entry,m=>m.components[0]?.components.some(c=>c.customId==='reg:start'));
  if(!msg)msg=await entry.send({...panel(),flags:MessageFlags.SuppressNotifications});
  else if(msg.embeds[0]?.description!==panel().embeds[0].description)await msg.edit(panel());
  if(!msg.pinned)await msg.pin('Pré-entrada do Colégio').catch(e=>console.error('Registro: fixação',e.code));
  await db.query('INSERT INTO corvo.registration_config(guild_id,role_id,entry_id,archive_id,panel_id,council_id) VALUES($1,$2,$3,$4,$5,$6) ON CONFLICT(guild_id) DO UPDATE SET role_id=excluded.role_id,entry_id=excluded.entry_id,archive_id=excluded.archive_id,panel_id=excluded.panel_id,council_id=excluded.council_id',[guild.id,role.id,entry.id,archive.id,msg.id,council.id]);
  const {rows:[state]}=await db.query('SELECT dm_since FROM corvo.registration_config WHERE guild_id=$1',[guild.id]);
  return {since:+state.dm_since,role:role.id,archive:archive.id,council:council.id,panel:msg.id};
 });
}
async function get(db,g,u){
 return (await db.query('SELECT * FROM corvo.characters WHERE guild_id=$1 AND user_id=$2',[g,u])).rows[0];
}
async function mark(m,role,needed){
 if(m.roles.cache.has(role)!==needed)
  await m.roles[needed?'add':'remove'](role,'Corvo: registro de personagem');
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
  const tag='Ficha • '+m.id;
  const existing=await findMessage(channel,msg=>msg.embeds[0]?.footer?.text===tag);
  const msg=existing||await channel.send({allowedMentions:quiet,flags:MessageFlags.SuppressNotifications,
   nonce:(council?'c':'s')+m.id,enforceNonce:true,embeds:[{title:'📜 Registro de personagem',color:0x5865f2,footer:{text:tag},
   fields:fields.map(([id,name])=>({name,value:escapeMarkdown(record.data[id])}))}]});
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
 let cfg,ready=false,busy=false;
 const guild=()=>client.guilds.cache.get(g);
 const log=e=>console.error('Registro:',e.code||e.name);
 const withUser=(u,fn)=>locked(pool,'character:'+g+':'+u,async db=>{
  const member=await guild().members.fetch({user:u,force:true});
  const record=await get(db,g,u);
  return fn(db,member,record);
 });
 const welcome=m=>withUser(m.id,(db,member,record)=>require('./registration-dm').welcome(db,member,record,cfg,ENTRY,pending)).catch(log);
 async function sync(m){
  if(!cfg||m.guild.id!==g||m.user.bot)return;
  await withUser(m.id,async(db,fresh,record)=>{
   if(!record||['draft','done'].includes(record.stage))await mark(fresh,cfg.role,pending(fresh,record));
   else{
    if(staff(fresh))await mark(fresh,cfg.role,false);
    else if(record.stage!=='published')await mark(fresh,cfg.role,true);
    await finish(db,fresh,cfg,record);
   }
  });
 }
 async function scan(){
  if(busy||!pool||!client.isReady()||g!=='1581867137860108483')return;
  busy=true;
  try{
   if(!cfg){
    await migrate(pool);
    cfg=await setup(guild(),pool);
    await guild().commands.create(command.toJSON());
   }
   const {members,records}=await roster(guild(),pool);
   const sessions=await pool.query('SELECT user_id,joined_at FROM corvo.registration_invites WHERE guild_id=$1',[g]);
   const greeted=new Map(sessions.rows.map(x=>[x.user_id,Number(x.joined_at)]));
   for(const m of members){
    const record=records.get(m.id);
    if(m.joinedTimestamp>=cfg.since&&greeted.get(m.id)!==m.joinedTimestamp&&pending(m,record)&&(!record||record.stage==='draft'))await welcome(m);
    if(!m.user.bot&&(pending(m,record)!==m.roles.cache.has(cfg.role)||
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
  update(m);
  if(cfg)void welcome(m);
 });
 client.on('guildMemberAvailable',update);
 client.on('guildMemberUpdate',(old,m)=>{
  if(cfg&&[STAFF,cfg.role].some(id=>old.roles.cache.has(id)!==m.roles.cache.has(id)))update(m);
 });
 async function handle(i){
  const [,action,part]=(i.customId||'reg:page:0').split(':');
  if(!cfg)return i.reply({...privateReply,content:'Registro iniciando. Tente novamente em instantes.'});
  if(action==='page'){
   await i.deferReply(privateReply);
   const actor=await guild().members.fetch({user:i.user.id,force:true});
   if(!staff(actor))return i.editReply('Consulta exclusiva da Staff.');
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
   if(record?.stage==='done')return i.reply({...privateReply,content:'Seu registro já está concluído.'});
   if(!record||record.stage==='draft'){
    const step=record&&action!=='edit'?2:1;
    return i.showModal(modal(step,record?.data));
   }
  }
  await i.deferReply(privateReply);
  const result=await withUser(i.user.id,async(db,m,record)=>{
   if(i.isModalSubmit()&&action==='save'&&(!record||record.stage==='draft')){
    const step=Number(part);
    if(step===2&&!record)throw new Invalid('Reabra o cadastro e preencha a primeira etapa.');
    const data={...record?.data};
    for(const [id] of fields.slice((step-1)*3,step*3))data[id]=i.fields.getTextInputValue(id);
    record=await save(db,g,m.id,data,step);
   }
   if(!record)return {content:'Abra o painel para começar.'};
   if(record.stage==='draft')return {content:'Identidade salva. Apelido previsto • '+nickname(record.data),
    components:row(button('next','Continuar'),button('edit','Corrigir identidade'))};
   if(record.stage==='done')await mark(m,cfg.role,false);
   else await finish(db,m,cfg,record);
   return {content:'✅ Registro concluído. Seu personagem está cadastrado no Colégio.'};
  });
  return i.editReply({...result,allowedMentions:quiet});
 }
 client.on('interactionCreate',i=>{
  if(i.guildId!==g||!(i.commandName==='registro'||i.customId?.startsWith('reg:')))return;
  handle(i).catch(async e=>{
   if(!(e instanceof Invalid))log(e);
   const body={content:e instanceof Invalid?e.message:'Não foi possível concluir. Use o painel para retomar. Se o Discord impedir o apelido, procure a Staff.',
    allowedMentions:quiet};
   if(e.code===50013)body.content='O Discord bloqueou a alteração. Se você é dono do servidor, ajuste seu apelido para Nome | Raça e reabra o painel. Nos demais casos, procure a Staff. Sua ficha salva será preservada.';
   if(i.isModalSubmit()&&e instanceof Invalid)body.components=row(button(i.customId.endsWith(':1')?'edit':'next','Corrigir'));
   if(i.deferred)await i.editReply(body).catch(log);
   else if(!i.replied)await i.reply({...body,...privateReply}).catch(log);
  });
 });
 return ()=>ready;
}
module.exports={fields,panel,mine,install,validate,report,pending,modal,save,get,finish,migrate,mark,roster,command,setup,locked};
