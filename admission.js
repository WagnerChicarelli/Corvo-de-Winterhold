'use strict';
const {EmbedBuilder,PermissionFlagsBits:P,ModalBuilder,LabelBuilder,TextInputBuilder,TextInputStyle,escapeMarkdown}=require('discord.js');
const {createHash}=require('node:crypto');
const reg=require('./registration'),life=require('./character-lifecycle'),roles=require('./exclusive-roles');
const {t}=require('./i18n'),actions=require('./staff-actions');
const REQUEST='1581897829939679342',ADMIN='1581897831373865063';
const {quiet,privateReply}=actions;
const msg=(key,locale)=>t('admission.'+key,{},locale);
const authorized=m=>!!m&&!m.user.bot&&[roles.STAFF,roles.ARCH,roles.COUNCIL].some(id=>m.roles.cache.has(id));
const nonce=key=>({nonce:createHash('sha256').update(key).digest('hex').slice(0,24),enforceNonce:true});
const button=(id,label,style,disabled=false)=>({type:2,custom_id:'admit:'+id,label,style,disabled});
const row=components=>[{type:1,components}];
const log=e=>console.error('Admission',e.code||e.name);
function panel(){
 const langs=['pt-BR','es'];
 return {embeds:langs.map(l=>new EmbedBuilder().setColor(0x5865F2).setTitle(msg('title',l)).setDescription(msg('body',l))),
  components:langs.flatMap(l=>row([button('request:'+l,msg('button',l),1),button('consult:'+l,msg('consult',l),2)])),allowedMentions:quiet};
}
async function fetchMessage(channel,id){
 if(!id)return;
 try{return await channel.messages.fetch({message:id,force:true});}
 catch(e){if(e.code!==10008)throw e;}
}
async function ensurePanel(db,guild){
 const ch=await guild.channels.fetch(REQUEST);
 const {rows:[cfg]}=await db.query('SELECT admission_panel FROM corvo.registration_config WHERE guild_id=$1',[guild.id]);
 if(!cfg)throw Error('Registration missing');
 const isPanel=m=>m.components[0]?.components[0]?.customId==='admit:request:pt-BR';
 let m=await fetchMessage(ch,cfg.admission_panel);
 if(m&&(m.author.id!==guild.client.user.id||!isPanel(m)))throw Error('Unexpected panel');
 if(!m)m=await reg.findMessage(ch,isPanel);
 const body=panel();
 if(!m)m=await ch.send({...body,...nonce('panel'+REQUEST)});
 else if(m.components.length!==body.components.length||body.components.some((r,j)=>r.components.some((b,k)=>{
  const current=m.components[j]?.components[k];
  return current?.customId!==b.custom_id||current.label!==b.label;
 }))||body.embeds.some((e,i)=>e.data.description!==m.embeds[i]?.description||e.data.title!==m.embeds[i]?.title))
  await m.edit(body);
 if(cfg.admission_panel!==m.id)await db.query('UPDATE corvo.registration_config SET admission_panel=$2 WHERE guild_id=$1',[guild.id,m.id]);
 if(!m.pinned)await m.pin('Corvo · Admissão');
 return m.id;
}
const states={
 pending:[0xFEE75C,'🟡 Aguardando avaliação'],approved_listener:[0x5865F2,'🔵 Aprovado como Ouvinte'],
 approved_student:[0x57F287,'🟢 Aprovado como Aluno'],rejected:[0xED4245,'🔴 Solicitação recusada'],
 cancelled:[0x747F8D,'⚪ Solicitação cancelada']
};
const clean=s=>escapeMarkdown(String(s)).replaceAll('@','@\u200b').slice(0,1000);
const stamp=d=>'<t:'+Math.floor(+new Date(d)/1000)+':F>';
function card(a,ping=false){
 const [color,status]=states[a.status],done=a.status!=='pending',d=a.profile;
 const line='━━━━━━━━━━━━━━━━━━━━';
 const fields=[['Nome do personagem',clean(d.nome)],['Raça',clean(require('./races').display(d.raca))],['Jogador','<@'+a.user_id+'>'],
  ['ID do jogador',a.user_id],['Idade',clean(d.idade)],['Cidadania',clean(d.cidadania)],
  ['Facção / Clã / Corte',clean(d.faccao)],['Profissão',clean(d.profissao)],
  ['Situação acadêmica atual',a.initial_role],['Data da solicitação',stamp(a.created_at)],['Status',status]];
 if(done){
  fields.push(['Responsável pela avaliação',a.reviewer?'<@'+a.reviewer+'>':'Corvo de Winterhold'],['Data da decisão',stamp(a.reviewed_at)]);
  if(a.rejection_reason)fields.push(['Motivo da recusa',clean(a.rejection_reason)]);
  if(a.cancellation_reason)fields.push(['Motivo do cancelamento',clean(a.cancellation_reason)]);
 }
 const embed=new EmbedBuilder().setTitle('📜 NOVA SOLICITAÇÃO DE ADMISSÃO').setColor(color)
  .setDescription([line,...fields.map(([name,value])=>'**'+name+'**\n'+value),line,
   ...(done?[]:['*Selecione abaixo a decisão referente à solicitação.*'])].join('\n\n'))
  .setFooter({text:'Admissão · '+a.id});
 if(a.avatar)embed.setThumbnail(a.avatar);
 // Discord groups @here and @everyone in one flag. Only the constant below is ever parsed.
 return {content:ping?'@here':'',allowedMentions:ping?{parse:['everyone']}:quiet,embeds:[embed],
  components:row([button('listener:'+a.id,'Aprovar Ouvinte',1,done),button('student:'+a.id,'Aprovar Aluno',3,done),button('reject:'+a.id,'Recusar',4,done)])};
}
function resultText(status){
 if(!status)return msg('none');
 const title=msg('status.'+status);
 return ['pending','cancelled'].includes(status)?title:title+'\n\n'+msg(status);
}
async function consult(db,i){
 await i.deferReply(privateReply);
 const {rows:[latest]}=await db.query(`SELECT status FROM public.corvo_admissoes
  WHERE guild_id=$1 AND user_id=$2
  ORDER BY created_at DESC, (status='pending') DESC, reviewed_at DESC, id DESC LIMIT 1`,[i.guildId,i.user.id]);
 return i.editReply({content:resultText(latest?.status),allowedMentions:quiet});
}
async function render(db,guild,a,firstSend=false){
 const ch=await guild.channels.fetch(ADMIN);
 const done=a.status!=='pending';
 let m=await fetchMessage(ch,a.admin_message);
 const match=x=>x.embeds[0]?.footer?.text==='Admissão · '+a.id;
 if(m&&(m.author.id!==guild.client.user.id||!match(m)))throw Error('Unexpected admission message');
 if(!m&&!firstSend)m=await reg.findMessage(ch,match);
 if(!m){
  const first=!done&&!a.admin_message;
  if(first&&!ch.permissionsFor(guild.members.me).has(P.MentionEveryone)){console.error('Admission: missing MentionEveryone',ADMIN);return;}
  m=await ch.send({...card(a,first),...nonce('card'+a.id+(a.admin_message||''))});
 }else if(done&&!a.updated_card)await m.edit(card(a));
 if(m.id!==a.admin_message||done&&!a.updated_card)
  await db.query('UPDATE public.corvo_admissoes SET admin_message=$2,updated_card=$3 WHERE id=$1',[a.id,m.id,done]);
}
async function deliver(db,guild,a){
 await render(db,guild,a).catch(log);
}
async function active(db,guild,id){
 const m=await life.live(guild,id);
 if(!m)return {};
 const session=await life.session(db,guild.id,id);
 const record=await reg.get(db,guild.id,id);
 if(+session?.joined_at!==m.joinedTimestamp||record?.stage!=='done'||await life.blocked(db,guild.id,id))return {m};
 return {m,record};
}
async function request(db,guild,id){
 const {m,record}=await active(db,guild,id);
 if(!record)return 'register';
 const base=roles.admissionBase(m);
 if(!base)return 'invalid';
 const {rows:[a]}=await db.query(`INSERT INTO public.corvo_admissoes
  (guild_id,user_id,character_id,joined_at,profile,avatar,initial_role,admin_channel,created_at)
  VALUES($1,$2,$3,$4,$5,$6,$7,$8,clock_timestamp()) ON CONFLICT DO NOTHING RETURNING *`,
  [guild.id,id,record.character_id,m.joinedTimestamp,record.data,m.displayAvatarURL(),base,ADMIN]);
 if(!a)return 'pending';
 await render(db,guild,a,true).catch(log);
 return 'sent';
}
async function close(db,guild,a,status,actor,reason){
 const {rows:[done]}=await db.query(`UPDATE public.corvo_admissoes SET status=$2,reviewer=$3,reviewed_at=now(),
  rejection_reason=$4,cancellation_reason=$5,intent=NULL,defer_grade=($2='approved_student')
  WHERE id=$1 AND status='pending' AND (intent IS NULL OR intent=$2 OR $2='cancelled') RETURNING *`,[a.id,status,actor,status==='rejected'?reason:null,status==='cancelled'?reason:null]);
 if(!done)return 'closed';
 await deliver(db,guild,done);
 return status==='cancelled'?'closed':'saved';
}
function granted(m,decision){
 const r=m.roles.cache;
 return !r.has(roles.VISITOR)&&!r.has(roles.SUSPENDED)&&
  (decision==='approved_listener'?r.has(roles.LISTENER)&&!r.has(roles.STUDENT):r.has(roles.STUDENT)&&!r.has(roles.LISTENER));
}
async function reset(db,a){
 await db.query("UPDATE public.corvo_admissoes SET intent=NULL,reviewer=NULL,defer_grade=false WHERE id=$1 AND status='pending'",[a.id]);
 return 'failed';
}
// Persist the intent before touching Discord. After an ambiguous failure, inspect the
// actual grant under the same character lock before allowing a second decision.
async function decide(db,guild,a,actor,action,reason){
 if(a.status!=='pending')return 'closed';
 if(action!=='recover'&&!authorized(await life.live(guild,actor)))return 'denied';
 const {m,record}=await active(db,guild,a.user_id);
 const cancel=why=>close(db,guild,a,'cancelled',null,why);
 if(!m)return cancel('Saída do servidor');
 if(record?.character_id!==a.character_id||+a.joined_at!==m.joinedTimestamp)return cancel('Ficha ou vínculo substituído');
 if(a.intent){
  if(granted(m,a.intent))return close(db,guild,a,a.intent,a.reviewer);
  return reset(db,a);
 }
 const base=roles.admissionBase(m);
 if(!base)return cancel('Situação acadêmica incompatível');
 if(action==='recover')return render(db,guild,a);
 if(action==='reject'){
  if(!reason?.trim()||reason.length>450)return 'required';
  return close(db,guild,a,'rejected',actor,reason.trim());
 }
 if(action==='listener'&&base==='Ouvinte')return 'listener';
 if(!['listener','student'].includes(action))return 'closed';
 const decision='approved_'+action;
 const {rowCount}=await db.query(`UPDATE public.corvo_admissoes SET intent=$2,reviewer=$3,defer_grade=($2='approved_student')
  WHERE id=$1 AND status='pending' AND intent IS NULL`,[a.id,decision,actor]);
 if(!rowCount)return 'closed';
 try{await roles.admit(m,action==='student'?roles.STUDENT:roles.LISTENER);}
 catch(e){log(e);}
 const fresh=await life.live(guild,a.user_id);
 if(!fresh||fresh.joinedTimestamp!==m.joinedTimestamp)return cancel('Vínculo encerrado');
 if(!granted(fresh,decision))return reset(db,a);
 return close(db,guild,a,decision,actor);
}
async function load(db,g,id){
 return (await db.query('SELECT * FROM public.corvo_admissoes WHERE guild_id=$1 AND id=$2',[g,id])).rows[0];
}
function modal(id){
 return new ModalBuilder().setCustomId('admit:reason:'+id).setTitle(msg('reason'))
  .addLabelComponents(new LabelBuilder().setLabel(msg('reason')).setTextInputComponent(
   new TextInputBuilder().setCustomId('reason').setStyle(TextInputStyle.Paragraph).setMaxLength(450).setRequired(true)));
}
function install(client,g,pool){
 let panelId,busy=false,ready=false,lastCheck=0;
 async function tick(){
  if(!ready||busy||!client.isReady())return;
  busy=true;
  try{
   const guild=client.guilds.cache.get(g);
   const check=Date.now()-lastCheck>300000;
   if(!panelId||check){
    panelId=await reg.locked(pool,'admission-panel:'+g,db=>ensurePanel(db,guild));
    if(!lastCheck)console.log('Admission ready',panelId);
    lastCheck=Date.now();
   }
   const jobs=await pool.query(`SELECT id,user_id FROM public.corvo_admissoes WHERE guild_id=$1 AND
    ((status='pending' AND ($2 OR admin_message IS NULL OR intent IS NOT NULL))
    OR (status<>'pending' AND NOT updated_card))`,[g,check]);
   for(const job of jobs.rows)await life.lock(pool,g,job.user_id,async db=>{
    const a=await load(db,g,job.id);
    if(a.status==='pending')await decide(db,guild,a,null,'recover');
    else await deliver(db,guild,a);
   }).catch(log);
  }catch(e){log(e);}finally{busy=false;}
 }
 client.on('languageReady',()=>{ready=true;void tick();});
 setInterval(tick,30000).unref();
 client.on('messageDelete',m=>{
  if(m.guildId!==g)return;
  if(m.id===panelId)panelId=null;
  else if(m.channelId!==ADMIN)return;
  lastCheck=0;void tick();
 });
 actions.listen(client,g,'admit',i=>handle(pool,panelId,i));
}
// Use the same ephemeral acknowledgement as /pd. editReply inherits its visibility.
async function handle(pool,panelId,i){
  const g=i.guildId;
  const [,action,id]=i.customId.split(':');
  const reply=key=>i.deferred?i.editReply({content:msg(key),allowedMentions:quiet}):i.reply({...privateReply,content:msg(key)});
  if(action==='request'||action==='consult'){
   if(i.channelId!==REQUEST||i.message.id!==panelId)return reply('closed');
   if(action==='consult')return consult(pool,i);
   await i.deferReply(privateReply);
   return reply(await life.lock(pool,g,i.user.id,db=>request(db,i.guild,i.user.id)));
  }
  if(i.channelId!==ADMIN||!i.message||!authorized(i.member))return reply('denied');
  if(action!=='reject')await i.deferReply(privateReply);
  const a=await load(pool,g,id);
  if(a?.status!=='pending'||a.admin_message!==i.message.id||a.admin_channel!==ADMIN)return reply('closed');
  if(action==='reject'){
   if(!authorized(await life.live(i.guild,i.user.id)))return reply('denied');
   return i.showModal(modal(id));
  }
  const reason=action==='reason'?i.fields.getTextInputValue('reason'):null;
  const result=await life.lock(pool,g,a.user_id,async db=>{
   const current=await load(db,g,id);
   if(current.admin_message!==i.message.id)return 'closed';
   return decide(db,i.guild,current,i.user.id,action==='reason'?'reject':action,reason);
  });
  return reply(result);
}
module.exports={install,handle,request,decide,authorized,ensurePanel,panel,card,resultText,consult,modal,load,deliver,REQUEST,ADMIN};
