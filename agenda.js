'use strict';
const {t,both,run}=require('./i18n');
const {ActionRowBuilder,ButtonBuilder,ButtonStyle,ModalBuilder,LabelBuilder,
  TextInputBuilder,TextInputStyle,StringSelectMenuBuilder,MessageFlags,escapeMarkdown}=require('discord.js');
const {readFileSync}=require('node:fs');
const {join}=require('node:path');
const CALENDAR='1582171501237374976';
const PLAN='1581897848654536804';
const schools={
 D:[t('agenda.school.D'),'1581897884947849246','1581897807164350544'],
 C:[t('agenda.school.C'),'1581897887783067699','1581897808120778803'],
 R:[t('agenda.school.R'),'1581897891457400962','1581897808703787222'],
 I:[t('agenda.school.I'),'1581897895035015178','1581897812596101120'],
 A:[t('agenda.school.A'),'1581897898940170362','1581897813296681152']
};
const managers=['1581897774822068396','1581897775904202862','1581897777217019964'];
const professor='1581897781981741157', suspended='1581897789636354229';
const prefix='agenda:';
const quiet={parse:[]};
const footer=()=>({text:t('agenda.footer')});
class InputError extends Error {}
function allowed(roles,actor,owner){
 return !roles.has(suspended)&&(managers.some(id=>roles.has(id))||
   (roles.has(professor)&&(!owner||actor===owner)));
}
function format(date){
 const local=new Date(+new Date(date)-3*3600000).toISOString();
 return [local.slice(0,10).split('-').reverse().join('/'),local.slice(11,16)];
}
function parse(date,time,now=Date.now()){
 const iso=date.split('/').reverse().join('-')+'T'+time+':00-03:00';
 const start=new Date(iso);
 if(!Number.isFinite(+start)||format(start).join(' ')!==date+' '+time)
   throw new InputError(t('agenda.dateError'));
 if(+start<=now)throw new InputError(t('agenda.future'));
 return start;
}
function button(action,label,style=ButtonStyle.Secondary){
 return new ButtonBuilder().setCustomId(prefix+action).setLabel(label).setStyle(style);
}
const row=(...parts)=>new ActionRowBuilder().addComponents(...parts);
function panel(){return run('both',publicPanel);}
function publicPanel(){
 return {embeds:[{title:t('agenda.title'),color:0x5865f2,footer:footer(),
  description:both('agenda.intro',{},'\n\n')}],
  components:[row(button('new',t('agenda.schedule'),ButtonStyle.Primary),button('list:0',t('agenda.consult')))],
  allowedMentions:quiet};
}
function form(a){
 const [date,time]=a?format(a.inicio):['',''];
 function field(id,label,placeholder,n,value){
  const input=new TextInputBuilder().setCustomId(id).setStyle(TextInputStyle.Short)
    .setRequired(true).setPlaceholder(placeholder).setMaxLength(n);
  if(value)input.setValue(value);
  return new LabelBuilder().setLabel(label).setTextInputComponent(input);
 }
 const menu=new StringSelectMenuBuilder().setCustomId('school').setPlaceholder(t('agenda.choose'))
  .addOptions(Object.entries(schools).map(([value])=>({label:t('agenda.school.'+value),value,default:value===a?.escola})));
 return new ModalBuilder().setTitle(a?t('agenda.edit'):t('agenda.create'))
  .setCustomId(prefix+'save:'+(a?a.id+':'+a.versao:'0:0')).addLabelComponents(
    field('theme',t('agenda.topic'),t('agenda.sample'),100,a?.tema),
    new LabelBuilder().setLabel(t('agenda.school')).setStringSelectMenuComponent(menu),
    field('day',t('agenda.date'),'DD/MM/AAAA',10,date),field('time',t('agenda.time'),'HH:MM',5,time));
}
async function transaction(pool,fn){
 const db=await pool.connect();
 try{await db.query('BEGIN');const result=await fn(db);await db.query('COMMIT');return result;}
 catch(e){await db.query('ROLLBACK').catch(()=>{});throw e;}
 finally{db.release();}
}
async function current(db,guild,id,version,actor,roles,lock=false){
 const {rows:[a]}=await db.query('SELECT * FROM public.corvo_aulas WHERE guild_id=$1 AND id=$2 AND versao=$3 AND NOT cancelada AND inicio>now()'+(lock?' FOR UPDATE':''),[guild,id,version]);
 if(!a)throw new InputError(t('agenda.changed'));
 if(!allowed(roles,actor,a.professor))throw new InputError(t('agenda.owner'));
 return a;
}
async function change(pool,{guild,id,version,actor,roles,data}){
 if(!allowed(roles,actor))throw new InputError(t('agenda.denied'));
 return transaction(pool,async db=>{
  const old=id!=='0'?await current(db,guild,id,version,actor,roles,true):null;
  if(!data&&!old)throw new InputError(t('agenda.invalid'));
  if(data&&(!Object.hasOwn(schools,data.escola)||!data.tema.trim()||data.tema.length>100||!(+data.inicio>Date.now())))
    throw new InputError(t('agenda.check'));
  const {tema,escola,inicio}=data||old;
  if(old&&data&&old.tema===tema&&old.escola===escola&&+old.inicio===+inicio)return {...old,unchanged:true};
  const args=[guild,actor,tema,escola,inicio];
  const result=old?await db.query(
   'UPDATE public.corvo_aulas SET alterado_por=$2,tema=$3,escola=$4,inicio=$5,cancelada=$6,versao=versao+1 WHERE guild_id=$1 AND id=$7 RETURNING *',
   [...args,!data,id]):await db.query(
   'INSERT INTO public.corvo_aulas(guild_id,professor,alterado_por,tema,escola,inicio) VALUES($1,$2,$2,$3,$4,$5) RETURNING *',args);
  const a=result.rows[0];
  async function enqueue(tipo,event,when=null){
   await db.query('INSERT INTO public.corvo_avisos(aula,versao,escola,tipo,enviar,dados) VALUES($1,$2,$3,$4,COALESCE($5,now()),$6)',
    [a.id,a.versao,event.escola,tipo,when,event]);
  }
  if(old&&old.escola!==escola)await enqueue('Cancelada',old);
  await enqueue(!data?'Cancelada':old&&old.escola===escola?'Atualizada':'Agendada',a);
  const due=+inicio-1800000;
  if(data&&due>Date.now())await enqueue('Lembrete',a,new Date(due));
  return a;
 });
}
function notice(job){return run('both',()=>publicNotice(job));}
function publicNotice(job){
 const a=job.dados,[,,role]=schools[job.escola],name=both('agenda.school.'+job.escola);
 const title={Cancelada:t('agenda.noticeCancelled'),Agendada:t('agenda.noticeNew'),Atualizada:t('agenda.noticeEdit'),Lembrete:t('agenda.reminder')}[job.tipo];
 return {content:'<@&'+role+'>',allowedMentions:{parse:[],roles:[role]},
  nonce:'aula-'+job.id,enforceNonce:true,
  embeds:[{title,color:job.tipo==='Cancelada'?0xbe3b45:0x5865f2,footer:footer(),
    description:'**'+escapeMarkdown(a.tema)+'**\n'+name+'\n'+format(a.inicio).join(' • ')+' • <t:'+Math.floor(+new Date(a.inicio)/1000)+':R>\n'+both('audit.actor')+' • <@'+a.professor+'>'}]};
}
// Only a committed action from the planning panel calls this path. No replay on startup.
async function notifyCalendar(pool,client,guild,a){
 if(!a||a.unchanged||a.guild_id!==guild)return;
 const ch=await client.channels.fetch(CALENDAR);
 if(ch?.guildId!==guild||!ch.permissionsFor(ch.guild.members.me)?.has(['ViewChannel','SendMessages','EmbedLinks','MentionEveryone']))
  throw Error('Calendário sem permissão para notificar');
 const tipo=a.cancelada?'Cancelada':a.versao===1?'Agendada':'Atualizada';
 const {embeds}=notice({tipo,escola:a.escola,dados:a});
 // Reserve before sending: an ambiguous network failure must never cause a second broadcast.
 const claim=await pool.query('UPDATE public.corvo_aulas SET versao_notificada=$3 WHERE guild_id=$1 AND id=$2 AND versao=$3 AND versao_notificada<$3 RETURNING id',[guild,a.id,a.versao]);
 if(!claim.rowCount)return;
 const nonce=require('node:crypto').createHash('sha256').update('calendar:'+a.id+':'+a.versao).digest('hex').slice(0,24);
 // Discord shares this parse flag across broadcast mentions. Never interpolate user content here.
 const msg=await ch.send({content:'@here',allowedMentions:{parse:['everyone']},embeds,nonce,enforceNonce:true});
 await pool.query('UPDATE public.corvo_aulas SET avisos_calendario=array_append(avisos_calendario,$3) WHERE guild_id=$1 AND id=$2',[guild,a.id,msg.id]);
 return msg;
}
// Follow the current start time, including edits, cancellations and bot restarts.
async function cleanupCalendar(pool,client,guild){
 return transaction(pool,async db=>{
  const {rows:[lesson]}=await db.query('SELECT id,avisos_calendario FROM public.corvo_aulas WHERE guild_id=$1 AND inicio<=now() AND cardinality(avisos_calendario)>0 ORDER BY inicio LIMIT 1 FOR UPDATE SKIP LOCKED',[guild]);
  if(!lesson)return false;
  const ch=await client.channels.fetch(CALENDAR);
  if(ch?.guildId!==guild)throw Error('Calendário inválido');
  for(const id of lesson.avisos_calendario){
   try{
    const msg=await ch.messages.fetch({message:id,force:true});
    if(msg.author.id===client.user.id&&msg.content==='@here'&&msg.embeds.length===1&&!msg.components.length)
     await msg.delete();
   }catch(e){if(e.code!==10008)throw e;}
  }
  await db.query("UPDATE public.corvo_aulas SET avisos_calendario='{}' WHERE guild_id=$1 AND id=$2",[guild,lesson.id]);
  return true;
 });
}
async function deliver(pool,guild,send){
 return transaction(pool,async db=>{
  const {rows:[job]}=await db.query(
   "SELECT j.* FROM public.corvo_avisos j JOIN public.corvo_aulas a ON a.id=j.aula WHERE a.guild_id=$1 AND j.enviado IS NULL AND j.enviar<=now() AND (j.tipo<>'Lembrete' OR (a.versao=j.versao AND NOT a.cancelada)) AND (j.dados->>'inicio')::timestamptz>now() ORDER BY j.id LIMIT 1 FOR UPDATE OF j,a SKIP LOCKED",[guild]);
  if(!job)return false;
  try{await send(schools[job.escola][1],notice(job));}
  catch(e){
   console.error('Agenda: falha de envio',job.id,e.code||e.name);
   await db.query("UPDATE public.corvo_avisos SET enviar=now()+interval '1 minute' WHERE id=$1",[job.id]);
   return true;
  }
  await db.query('UPDATE public.corvo_avisos SET enviado=now() WHERE id=$1',[job.id]);
  return true;
 });
}
async function list(pool,guild,actor,roles,page){
 const {rows}=await pool.query('SELECT * FROM public.corvo_aulas WHERE guild_id=$1 AND inicio>now() AND NOT cancelada ORDER BY inicio,id LIMIT 5 OFFSET $2',[guild,page*4]);
 const components=[],entries=[];
 for(const [n,a] of rows.slice(0,4).entries()){
  const key=a.id+':'+a.versao;
  entries.push('**'+(n+1)+'. '+format(a.inicio).join(' • ')+' • '+t('agenda.school.'+a.escola)+'**\n'+escapeMarkdown(a.tema)+' — <@'+a.professor+'>');
  if(allowed(roles,actor,a.professor))components.push(row(button('edit:'+key,t('agenda.editItem')+(n+1)),button('ask:'+key,t('agenda.cancelItem')+(n+1),ButtonStyle.Danger)));
 }
 const nav=[];
 if(page)nav.push(button('list:'+(page-1),t('agenda.previous')));
 if(rows.length>4)nav.push(button('list:'+(page+1),t('agenda.next')));
 if(nav.length)components.push(row(...nav));
 return {embeds:[{title:t('agenda.upcoming')+(page+1),description:entries.join('\n\n')||t('agenda.empty'),color:0x5865f2,footer:footer()}],components,allowedMentions:quiet};
}
async function handle(i,pool,guild,tick){
 const actor=i.user.id,roles=i.member.roles.cache;
 const [action,id,version]=i.customId.slice(prefix.length).split(':');
 const reply=content=>({content,flags:MessageFlags.Ephemeral,allowedMentions:quiet});
 try{
  if(i.channelId!==PLAN||!allowed(roles,actor))throw new InputError(t('agenda.restricted'));
  if(!pool)throw new InputError(t('agenda.database'));
  if(i.isButton()&&action==='new')return await i.showModal(form());
  if(i.isButton()&&action==='edit')return await i.showModal(form(await current(pool,guild,id,version,actor,roles)));
  if(i.isButton()&&action==='keep')return await i.update({content:t('agenda.kept'),components:[]});
  await i.deferReply({flags:MessageFlags.Ephemeral});
  if(i.isButton()&&action==='list')return await i.editReply(await list(pool,guild,actor,roles,Number(id)));
  if(i.isButton()&&action==='ask'){
   const a=await current(pool,guild,id,version,actor,roles);
   return await i.editReply({content:t('agenda.cancel')+escapeMarkdown(a.tema)+'** de '+format(a.inicio).join(t('agenda.at'))+'?',
    allowedMentions:quiet,components:[row(button('cancel:'+id+':'+version,t('agenda.confirm'),ButtonStyle.Danger),button('keep',t('agenda.keep')))]});
  }
  let data=null;
  if(action==='save'&&i.isModalSubmit()){
   const field=k=>i.fields.getTextInputValue(k).trim();
   data={tema:field('theme'),escola:i.fields.getStringSelectValues('school')[0],inicio:parse(field('day'),field('time'))};
  }else if(action!=='cancel'||!i.isButton())throw new InputError(t('agenda.invalidAction'));
  const fresh=await i.guild.members.fetch({user:actor,force:true});
  const a=await change(pool,{guild,id,version,actor,roles:fresh.roles.cache,data});
  if(a.unchanged)return await i.editReply(reply(t('agenda.unchanged')));
  void tick(a);
  await i.editReply({content:(a.cancelada?t('agenda.cancelled'):id==='0'?t('agenda.scheduled'):t('agenda.edited'))+' • '+t('agenda.school.'+a.escola)+' • '+format(a.inicio).join(t('agenda.at'))+t('agenda.queued'),allowedMentions:quiet});
 }catch(e){
  if(!(e instanceof InputError))console.error('Agenda: interação',e.code||e.name);
  const msg=e instanceof InputError?e.message:e.code==='23505'?t('agenda.conflict'):t('agenda.error');
  if(i.deferred)await i.editReply(msg);else if(!i.replied)await i.reply(reply(msg));
 }
}
async function ensurePanel(pool,channel){
 return transaction(pool,async db=>{
  await db.query('SELECT pg_advisory_xact_lock(99261571)');
  const {rows:[existing]}=await db.query('SELECT mensagem FROM public.corvo_painel WHERE canal=$1',[channel.id]);
  if(existing){
   try{const msg=await channel.messages.fetch(existing.mensagem);if(msg?.edit&&msg.embeds[0]?.description!==panel().embeds[0].description)await msg.edit(panel());return;}
   catch(e){if(e.code!==10008)throw e;}
  }
  const msg=await channel.send(panel());
  await db.query('INSERT INTO public.corvo_painel(canal,mensagem) VALUES($1,$2) ON CONFLICT(canal) DO UPDATE SET mensagem=excluded.mensagem',[channel.id,msg.id]);
 });
}
const migrate=pool=>pool.query(readFileSync(join(__dirname,'agenda.sql'),'utf8'));
function install(client,guild,pool){
 const calendar=require('./calendar').install(client,guild,pool,schools,transaction);
 let busy=false,ready=false;
 async function tick(){
  if(!pool||busy||!client.isReady())return;
  busy=true;
  try{
   const get=async id=>{
    const ch=await client.channels.fetch(id);
    if(ch?.guildId!==guild||!ch.isTextBased())throw new Error('Canal inválido');
    return ch;
   };
   if(!ready){
    if(guild!=='1581867137860108483')throw new Error('Servidor inválido');
    await migrate(pool);
    await ensurePanel(pool,await get(PLAN));
    ready=true;
   }
   void calendar.refresh();
   await cleanupCalendar(pool,client,guild).catch(e=>console.error('Calendário: limpeza',e.code||e.name));
   for(let j=0;j<12;j++)if(!await deliver(pool,guild,async(id,body)=>(await get(id)).send(body)))break;
  }catch(e){console.error('Agenda: serviço',e.code||e.name);}
  finally{busy=false;}
 }
 client.once('clientReady',tick);
 const timer=setInterval(tick,20000);
 timer.unref();
 client.on('localizedInteraction',i=>{
  if(i.guildId===guild&&i.customId?.startsWith(prefix))
   handle(i,pool,guild,a=>{
    if(busy&&ready)void calendar.refresh();
    void tick();
    notifyCalendar(pool,client,guild,a).catch(e=>console.error('Calendário: aviso de aula',e.code||e.name));
   }).catch(e=>console.error('Agenda:',e.code||e.name));
 });
 return Object.assign(()=>ready,{calendar:calendar.ready});
}
module.exports={cleanupCalendar,notifyCalendar,install,parse,format,form,panel,allowed,change,deliver,notice,list,migrate,schools,ensurePanel,handle};
