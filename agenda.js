'use strict';
const {ActionRowBuilder,ButtonBuilder,ButtonStyle,ModalBuilder,LabelBuilder,
  TextInputBuilder,TextInputStyle,StringSelectMenuBuilder,MessageFlags,escapeMarkdown}=require('discord.js');
const {readFileSync}=require('node:fs');
const {join}=require('node:path');
const PLAN='1581897848654536804';
const schools={
 D:['🔥 Destruição','1581897884947849246','1581897807164350544'],
 C:['🌀 Conjuração','1581897887783067699','1581897808120778803'],
 R:['✨ Restauração','1581897891457400962','1581897808703787222'],
 I:['👁️ Ilusão','1581897895035015178','1581897812596101120'],
 A:['🌿 Alteração','1581897898940170362','1581897813296681152']
};
const managers=['1581897774822068396','1581897775904202862','1581897777217019964'];
const professor='1581897781981741157', suspended='1581897789636354229';
const prefix='agenda:';
const quiet={parse:[]};
const footer={text:'Colégio de Winterhold • Horário de Brasília'};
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
   throw new InputError('Use uma data válida em DD/MM/AAAA e um horário em HH:MM.');
 if(+start<=now)throw new InputError('Escolha um horário futuro, no horário de Brasília.');
 return start;
}
function button(action,label,style=ButtonStyle.Secondary){
 return new ButtonBuilder().setCustomId(prefix+action).setLabel(label).setStyle(style);
}
const row=(...parts)=>new ActionRowBuilder().addComponents(...parts);
function panel(){
 return {embeds:[{title:'📜 Agenda Acadêmica',color:0x5865f2,footer,
  description:'Registre uma aula para avisar a escola de magia correspondente. Consulte a agenda para editar, remarcar ou cancelar uma aula.\n\nO Corvo envia um lembrete 30 minutos antes do início.'}],
  components:[row(button('new','➕ Agendar aula',ButtonStyle.Primary),button('list:0','📅 Consultar agenda'))],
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
 const menu=new StringSelectMenuBuilder().setCustomId('school').setPlaceholder('Escolha uma escola')
  .addOptions(Object.entries(schools).map(([value,[label]])=>({label,value,default:value===a?.escola})));
 return new ModalBuilder().setTitle(a?'Editar aula':'Agendar aula')
  .setCustomId(prefix+'save:'+(a?a.id+':'+a.versao:'0:0')).addLabelComponents(
    field('theme','Tema da aula','Fundamentos da magia elemental',100,a?.tema),
    new LabelBuilder().setLabel('Escola de magia').setStringSelectMenuComponent(menu),
    field('day','Data','DD/MM/AAAA',10,date),field('time','Horário de Brasília','HH:MM',5,time));
}
async function transaction(pool,fn){
 const db=await pool.connect();
 try{await db.query('BEGIN');const result=await fn(db);await db.query('COMMIT');return result;}
 catch(e){await db.query('ROLLBACK').catch(()=>{});throw e;}
 finally{db.release();}
}
async function current(db,guild,id,version,actor,roles,lock=false){
 const {rows:[a]}=await db.query('SELECT * FROM public.corvo_aulas WHERE guild_id=$1 AND id=$2 AND versao=$3 AND NOT cancelada AND inicio>now()'+(lock?' FOR UPDATE':''),[guild,id,version]);
 if(!a)throw new InputError('A aula mudou ou não está mais disponível. Consulte a agenda novamente.');
 if(!allowed(roles,actor,a.professor))throw new InputError('Somente o responsável, a Staff, o Arquimago ou o Conselho podem alterar esta aula.');
 return a;
}
async function change(pool,{guild,id,version,actor,roles,data}){
 if(!allowed(roles,actor))throw new InputError('Sem permissão.');
 return transaction(pool,async db=>{
  const old=id!=='0'?await current(db,guild,id,version,actor,roles,true):null;
  if(!data&&!old)throw new InputError('Aula inválida.');
  if(data&&(!Object.hasOwn(schools,data.escola)||!data.tema.trim()||data.tema.length>100||!(+data.inicio>Date.now())))
    throw new InputError('Verifique tema, escola e horário.');
  const {tema,escola,inicio}=data||old;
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
function notice(job){
 const a=job.dados,[name,,role]=schools[job.escola];
 const title={Cancelada:'❌ Aula cancelada',Agendada:'📖 Nova aula agendada',Atualizada:'📝 Aula atualizada',Lembrete:'⏰ Lembrete de aula'}[job.tipo];
 return {content:'<@&'+role+'>',allowedMentions:{parse:[],roles:[role]},
  nonce:'aula-'+job.id,enforceNonce:true,
  embeds:[{title,color:job.tipo==='Cancelada'?0xbe3b45:0x5865f2,footer,
    description:'**'+escapeMarkdown(a.tema)+'**\n'+name+'\n'+format(a.inicio).join(' às ')+' • <t:'+Math.floor(+new Date(a.inicio)/1000)+':R>\nResponsável: <@'+a.professor+'>'}]};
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
  entries.push('**'+(n+1)+'. '+format(a.inicio).join(' • ')+' • '+schools[a.escola][0]+'**\n'+escapeMarkdown(a.tema)+' — <@'+a.professor+'>');
  if(allowed(roles,actor,a.professor))components.push(row(button('edit:'+key,'Editar '+(n+1)),button('ask:'+key,'Cancelar '+(n+1),ButtonStyle.Danger)));
 }
 const nav=[];
 if(page)nav.push(button('list:'+(page-1),'Anterior'));
 if(rows.length>4)nav.push(button('list:'+(page+1),'Próxima'));
 if(nav.length)components.push(row(...nav));
 return {embeds:[{title:'📅 Próximas aulas • '+(page+1),description:entries.join('\n\n')||'Não há aulas nesta página.',color:0x5865f2,footer}],components,allowedMentions:quiet};
}
async function handle(i,pool,guild,tick){
 const actor=i.user.id,roles=i.member.roles.cache;
 const [action,id,version]=i.customId.slice(prefix.length).split(':');
 const reply=content=>({content,flags:MessageFlags.Ephemeral,allowedMentions:quiet});
 try{
  if(i.channelId!==PLAN||!allowed(roles,actor))throw new InputError('Acesso restrito à equipe acadêmica no canal de planejamento.');
  if(!pool)throw new InputError('Banco indisponível. Tente novamente.');
  if(i.isButton()&&action==='new')return await i.showModal(form());
  if(i.isButton()&&action==='edit')return await i.showModal(form(await current(pool,guild,id,version,actor,roles)));
  if(i.isButton()&&action==='keep')return await i.update({content:'Nenhuma alteração feita.',components:[]});
  await i.deferReply({flags:MessageFlags.Ephemeral});
  if(i.isButton()&&action==='list')return await i.editReply(await list(pool,guild,actor,roles,Number(id)));
  if(i.isButton()&&action==='ask'){
   const a=await current(pool,guild,id,version,actor,roles);
   return await i.editReply({content:'Cancelar **'+escapeMarkdown(a.tema)+'** de '+format(a.inicio).join(' às ')+'?',
    allowedMentions:quiet,components:[row(button('cancel:'+id+':'+version,'Confirmar cancelamento',ButtonStyle.Danger),button('keep','Manter aula'))]});
  }
  let data=null;
  if(action==='save'&&i.isModalSubmit()){
   const field=k=>i.fields.getTextInputValue(k).trim();
   data={tema:field('theme'),escola:i.fields.getStringSelectValues('school')[0],inicio:parse(field('day'),field('time'))};
  }else if(action!=='cancel'||!i.isButton())throw new InputError('Ação inválida.');
  const a=await change(pool,{guild,id,version,actor,roles,data});
  void tick();
  await i.editReply({content:(a.cancelada?'Aula cancelada':id==='0'?'Aula agendada':'Aula atualizada')+' • '+schools[a.escola][0]+' • '+format(a.inicio).join(' às ')+'. Aviso na fila de envio.',allowedMentions:quiet});
 }catch(e){
  if(!(e instanceof InputError))console.error('Agenda: interação',e.code||e.name);
  const msg=e instanceof InputError?e.message:e.code==='23505'?'O professor ou a escola já tem aula nesse horário.':'Não foi possível concluir. Consulte a agenda antes de repetir.';
  if(i.deferred)await i.editReply(msg);else if(!i.replied)await i.reply(reply(msg));
 }
}
async function ensurePanel(pool,channel){
 return transaction(pool,async db=>{
  await db.query('SELECT pg_advisory_xact_lock(99261571)');
  const {rows:[existing]}=await db.query('SELECT mensagem FROM public.corvo_painel WHERE canal=$1',[channel.id]);
  if(existing){
   try{await channel.messages.fetch(existing.mensagem);return;}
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
   for(let j=0;j<12;j++)if(!await deliver(pool,guild,async(id,body)=>(await get(id)).send(body)))break;
  }catch(e){console.error('Agenda: serviço',e.code||e.name);}
  finally{busy=false;}
 }
 client.once('clientReady',tick);
 const timer=setInterval(tick,20000);
 timer.unref();
 client.on('interactionCreate',i=>{
  if(i.guildId===guild&&i.customId?.startsWith(prefix))
   handle(i,pool,guild,()=>{if(busy&&ready)void calendar.refresh();void tick();}).catch(e=>console.error('Agenda:',e.code||e.name));
 });
 return Object.assign(()=>ready,{calendar:calendar.ready});
}
module.exports={install,parse,format,form,panel,allowed,change,deliver,notice,list,migrate,schools,ensurePanel,handle};
