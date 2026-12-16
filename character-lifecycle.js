'use strict';
const {readFileSync}=require('node:fs');
const {STAFF}=require('./exclusive-roles');
async function migrate(db){
 for(const file of ['character-lifecycle.sql','admission.sql'])await db.query(readFileSync(__dirname+'/'+file,'utf8'));
}
async function cancelAdmissions(db,g,u,reason,actor=null){
 await db.query("UPDATE public.corvo_admissoes SET status='cancelled',intent=NULL,reviewer=$4,reviewed_at=now(),cancellation_reason=$3,defer_grade=false WHERE guild_id=$1 AND user_id=$2 AND status='pending'",[g,u,reason,actor]);
}
const reg=()=>require('./registration');
const lock=(pool,g,u,fn)=>reg().locked(pool,'character:'+g+':'+u,fn);
async function transaction(db,fn){
 await db.query('BEGIN');
 try{const result=await fn();await db.query('COMMIT');return result;}
 catch(e){await db.query('ROLLBACK');throw e;}
}
async function live(guild,id){
 try{
  const member=await guild.members.fetch({user:id,force:true});
  if(!member||member.id!==id||!member.joinedTimestamp)throw Error('Incomplete member');
  return member;
 }catch(e){
  // Only an authoritative Unknown Member from this endpoint proves absence.
  if(e.code===10007&&e.status===404)return null;
  throw e;
 }
}
async function session(db,g,u){
 return (await db.query('SELECT * FROM corvo.character_sessions WHERE guild_id=$1 AND user_id=$2',[g,u])).rows[0];
}
async function queue(db,record,epoch=null){
 if(!record||record.stage==='draft')return;
 const result=await db.query(`INSERT INTO corvo.character_cleanup
 (character_id,guild_id,user_id,archive_id,council_id,message_id,council_message_id,reset_epoch,search_missing)
 SELECT $1,guild_id,$3,archive_id,council_id,$4,$5,$6,$7 FROM corvo.registration_config WHERE guild_id=$2`,
 [record.character_id,record.guild_id,record.user_id,record.message_id,record.council_message_id,epoch,record.stage==='named']);
 if(!result.rowCount)throw Error('Missing archive configuration');
}
// Must run under the same member lock used by registration, language changes and PD.
async function depart(db,g,u){
 const args=[g,u];
 await transaction(db,async()=>{
  const removed=await db.query('DELETE FROM corvo.characters WHERE guild_id=$1 AND user_id=$2 RETURNING *',args);
  await cancelAdmissions(db,g,u,'Saída do servidor');
  await queue(db,removed.rows[0]);
  await db.query('DELETE FROM public.corvo_idiomas WHERE guild_id=$1 AND discord_user_id=$2',args);
  await db.query('DELETE FROM corvo.registration_invites WHERE guild_id=$1 AND user_id=$2',args);
  await db.query('DELETE FROM corvo.character_sessions WHERE guild_id=$1 AND user_id=$2',args);
 });
}
async function bind(db,m){
 const g=m.guild.id,u=m.id;
 if(!m.joinedTimestamp||m.user.bot)throw Error('Invalid membership');
 const prev=await session(db,g,u);
 if(prev){
  if(+prev.joined_at===m.joinedTimestamp)return prev;
  if(+prev.joined_at>m.joinedTimestamp)throw Error('Stale membership');
  await depart(db,g,u);
 }
 // The first deployment adopts live members without deleting their current profiles.
 return (await db.query('INSERT INTO corvo.character_sessions(guild_id,user_id,joined_at) VALUES($1,$2,$3) RETURNING *',[g,u,m.joinedTimestamp])).rows[0];
}
async function inspect(db,guild,u){
 const m=await live(guild,u);
 if(!m)return depart(db,guild.id,u);
 if(!m.user.bot)await bind(db,m);
}
async function blocked(db,g,u){
 return (await db.query('SELECT 1 FROM corvo.character_cleanup WHERE guild_id=$1 AND user_id=$2 AND reset_epoch IS NOT NULL',[g,u])).rowCount>0;
}
async function retire(db,m,request){
 const g=m.guild.id,u=m.id;
 return transaction(db,async()=>{
  const record=(await db.query("DELETE FROM corvo.characters WHERE guild_id=$1 AND user_id=$2 AND character_id=$3 AND stage='done' RETURNING *",[g,u,request.character])).rows[0];
  if(!record)return false;
  const state=(await db.query('UPDATE corvo.character_sessions SET epoch=gen_random_uuid() WHERE guild_id=$1 AND user_id=$2 AND joined_at=$3 RETURNING epoch',[g,u,m.joinedTimestamp])).rows[0];
  if(!state)throw Error('Membership changed');
  await db.query('DELETE FROM corvo.registration_invites WHERE guild_id=$1 AND user_id=$2',[g,u]);
  await db.query(`INSERT INTO public.corvo_pd(guild_id,discord_user_id,personagem_id_anterior,nome_personagem,raca,motivo,responsavel_discord_id)
   VALUES($1,$2,$3,$4,$5,$6,$7)`,[g,u,record.character_id,record.data.nome,require('./races').display(record.data.raca),request.reason,request.actor]);
  await cancelAdmissions(db,g,u,'Morte permanente',request.actor);
  await queue(db,record,state.epoch);
  return true;
 });
}
async function removeCopy(guild,job,council){
 const id=council?job.council_message_id:job.message_id;
 if(!id&&!job.search_missing)return;
 try{
  const channel=await guild.channels.fetch(council?job.council_id:job.archive_id,{force:true});
  if(!channel||channel.guild.id!==job.guild_id)throw Error('Archive mismatch');
  const tag='Ficha • '+job.user_id;
  const msg=id?await channel.messages.fetch({message:id,force:true}):
   await reg().findMessage(channel,m=>m.embeds[0]?.footer?.text===tag+' · '+job.character_id);
  if(!msg)return;
  const label=msg.embeds[0]?.footer?.text;
  if(msg.author.id!==guild.client.user.id||![tag,tag+' · '+job.character_id].includes(label))throw Error('Archive ownership mismatch');
  await msg.delete();
 }catch(e){if(![10008,10003].includes(e.code)||e.status!==404)throw e;}
}
async function drain(db,guild,u){
 const args=[guild.id,u];
 const jobs=await db.query('SELECT * FROM corvo.character_cleanup WHERE guild_id=$1 AND user_id=$2',args);
 for(const job of jobs.rows){
  await removeCopy(guild,job,false);
  await removeCopy(guild,job,true);
  if(job.reset_epoch){
   const state=await session(db,...args);
   if(state?.epoch===job.reset_epoch){
    const m=await live(guild,u);
    if(m&&m.joinedTimestamp===+state.joined_at&&!await reg().get(db,...args)){
     if(m.nickname)await m.setNickname(null,'Winterhold · PD');
     const cfg=(await db.query('SELECT role_id FROM corvo.registration_config WHERE guild_id=$1',[guild.id])).rows[0];
     await reg().mark(m,cfg.role_id,!m.roles.cache.has(STAFF));
    }
   }
   await require('./permanent-death').publish(db,guild,job);
  }
  await db.query('DELETE FROM corvo.character_cleanup WHERE guild_id=$1 AND user_id=$2 AND character_id=$3',[...args,job.character_id]);
 }
}
async function reconcile(pool,guild,members){
 const stored=await pool.query(`SELECT user_id FROM corvo.character_sessions WHERE guild_id=$1
  UNION SELECT user_id FROM corvo.characters WHERE guild_id=$1
  UNION SELECT discord_user_id FROM public.corvo_idiomas WHERE guild_id=$1
  UNION SELECT user_id FROM corvo.registration_invites WHERE guild_id=$1`,[guild.id]);
 const tracked=await pool.query('SELECT user_id,joined_at FROM corvo.character_sessions WHERE guild_id=$1',[guild.id]);
 const sessions=new Map(tracked.rows.map(x=>[x.user_id,+x.joined_at]));
 const online=new Map(members.map(m=>[m.id,m]));
 const candidates=new Set(stored.rows.map(x=>x.user_id));
 for(const m of members)if(!m.user.bot)candidates.add(m.id);
 for(const u of candidates){
  const m=online.get(u);
  if(m&&(m.user.bot||m.joinedTimestamp===sessions.get(u)))continue;
  await lock(pool,guild.id,u,db=>inspect(db,guild,u));
 }
}
function install(client,g,pool){
 const guild=()=>client.guilds.cache.get(g);
 let ready=false,busy=false;
 const log=e=>console.error('Lifecycle',e.code||e.name);
 async function retry(){
  if(!ready||busy||!client.isReady())return;
  busy=true;
  try{
   const jobs=await pool.query('SELECT DISTINCT user_id FROM corvo.character_cleanup WHERE guild_id=$1',[g]);
   for(const {user_id:u} of jobs.rows)await lock(pool,g,u,db=>drain(db,guild(),u)).catch(log);
  }catch(e){log(e);}finally{busy=false;}
 }
 client.on('languageReady',()=>{ready=true;void retry();});
 client.on('guildMemberRemove',m=>{
  if(!ready||m.guild.id!==g||m.user.bot)return;
  lock(pool,g,m.id,async db=>{
   await inspect(db,m.guild,m.id);
   await drain(db,m.guild,m.id);
  }).catch(log);
 });
 setInterval(retry,30000).unref();
}
module.exports={migrate,session,lock,live,bind,inspect,blocked,retire,drain,reconcile,install};
