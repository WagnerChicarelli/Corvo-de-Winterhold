'use strict';
const {SlashCommandBuilder,escapeMarkdown}=require('discord.js');
const {t,both,command}=require('./i18n');
const life=require('./character-lifecycle');
const actions=require('./staff-actions');
const reg=require('./registration');
const line='━━━━━━━━━━━━━━━━━━━━━━';
function definition(){
 return command(new SlashCommandBuilder().setName('pd').setDescription(t('pd.description',{},'pt-BR')).setDefaultMemberPermissions(0n)
  .addUserOption(o=>o.setName('jogador').setDescription(t('pd.player',{},'pt-BR')).setRequired(true))
  .addStringOption(o=>o.setName('motivo').setDescription(t('pd.reason',{},'pt-BR')).setMinLength(1).setMaxLength(450).setRequired(true)));
}
function identity(name,race,reason,label){
 return [
  {name:label('registration.fields.name'),value:escapeMarkdown(name),inline:true},
  {name:label('registration.fields.race'),value:escapeMarkdown(require('./races').display(race)),inline:true},
  {name:label('pd.reason'),value:escapeMarkdown(reason)}
 ];
}
function preview(record,req){
 const fields=identity(record.data.nome,record.data.raca,req.reason,t);
 fields.splice(2,0,{name:t('pd.player'),value:'<@'+req.target+'> · '+req.target});
 fields.push({name:line,value:t('pd.warning')});
 return {title:t('pd.title'),description:line,color:0xbe3b45,fields,footer:{text:t('staff.expires')}};
}
async function publish(db,guild,job){
 const audit=(await db.query('SELECT * FROM public.corvo_pd WHERE guild_id=$1 AND personagem_id_anterior=$2',[guild.id,job.character_id])).rows[0];
 if(!audit)throw Error('Missing PD');
 if(audit.audit_message_id)return;
 const channel=await guild.channels.fetch(job.council_id,{force:true});
 reg.checkArchive(channel,true);
 const fields=identity(audit.nome_personagem,audit.raca,audit.motivo,both);
 fields.push({name:both('audit.actor'),value:'<@'+audit.responsavel_discord_id+'> · '+audit.responsavel_discord_id},
  {name:both('pd.date'),value:new Intl.DateTimeFormat('pt-BR',{dateStyle:'short',timeStyle:'short',timeZone:'America/Sao_Paulo'}).format(audit.criado_em)},
  {name:line,value:both('pd.closed',{},'\n')});
 const id=await actions.once(channel,{title:both('pd.registered'),description:line,color:0x582b52,fields,
  footer:{text:both('pd.footer')}},'PD '+audit.id);
 await db.query('UPDATE public.corvo_pd SET audit_message_id=$2 WHERE id=$1',[audit.id,id]);
}
async function execute(db,guild,req){
 const target=await life.live(guild,req.target);
 if(!target||target.user.bot||target.joinedTimestamp!==req.joined)return 'pd.missing';
 const actor=await life.live(guild,req.actor);
 if(!actions.authorized(actor))return 'staff.denied';
 if(Date.now()>=req.expires)return 'staff.stale';
 if(!await life.retire(db,target,req))return 'pd.missing';
 try{await life.drain(db,guild,target.id);return 'pd.success';}
 catch(e){console.error('PD pending',e.code||e.name);return 'pd.pending';}
}
function install(client,g,pool){
 actions.listen(client,g,'pd',async i=>{
  if(i.isChatInputCommand()){
   await i.deferReply(actions.privateReply);
   if(!await actions.guard(i))return;
   const user=i.options.getUser('jogador',true),reason=i.options.getString('motivo',true).trim();
   if(user.bot)return actions.result(i,'pd.bot');
   if(!reason)return actions.result(i,'pd.noReason');
   const record=await life.lock(pool,g,user.id,async db=>{
    const m=await life.live(i.guild,user.id);
    if(!m||m.user.bot)return;
    const state=await life.session(db,g,user.id);
    if(!state||+state.joined_at!==m.joinedTimestamp)return;
    const current=await reg.get(db,g,user.id);
    if(current?.stage==='done')return {...current,joined:m.joinedTimestamp};
   });
   if(!record)return actions.result(i,'pd.missing');
   const req=actions.open('pd',i.user.id,{target:user.id,character:record.character_id,joined:record.joined,reason});
   return i.editReply({embeds:[preview(record,req)],components:actions.buttons(req),allowedMentions:actions.quiet});
  }
  if(!i.isButton())return;
  const [,id,action]=i.customId.split(':');
  const req=actions.claim('pd',id,i.user.id);
  if(!req)return i.reply({...actions.privateReply,content:t('staff.stale')});
  await i.deferUpdate();
  if(!await actions.guard(i))return;
  if(action!=='yes')return actions.result(i,'staff.cancelled');
  const key=await life.lock(pool,g,req.target,db=>execute(db,i.guild,req));
  return actions.result(i,key);
 });
}
module.exports={definition,preview,publish,execute,install};
