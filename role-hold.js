'use strict';
// One snapshot per Discord membership. Call sync under the character advisory lock.
const R=require('./exclusive-roles');
const eligible=new Set(R.exclusive);
const working=new Set();
const academic=m=>[...m.roles.cache.keys()].filter(id=>eligible.has(id));
const suspended=m=>m.roles.cache.has(R.SUSPENDED)||m.communicationDisabledUntilTimestamp>Date.now();
const restricted=(m,missing)=>!m.roles.cache.has(R.STAFF)&&(missing||suspended(m));
function needed(m,missing,saved){
 if(m.user.bot||m.roles.cache.has(R.STAFF))return false;
 return restricted(m,missing)?!saved||academic(m).length>0:saved;
}
async function sync(db,m,state,missing,pending){
 if(m.user.bot||m.roles.cache.has(R.STAFF))return;
 if(!m.joinedTimestamp||+state.joined_at!==m.joinedTimestamp)throw Error('Membership changed');
 const key=[m.guild.id,m.id,m.joinedTimestamp];
 const held=state.held_roles;
 const present=academic(m);
 if(restricted(m,missing)){
  // Commit the original set before touching Discord. Never replace it on retries or overlaps.
  if(!held){
   const saved=await db.query('UPDATE corvo.character_sessions SET held_roles=$4 WHERE guild_id=$1 AND user_id=$2 AND joined_at=$3 AND held_roles IS NULL',[...key,present]);
   if(!saved.rowCount)throw Error('Snapshot unavailable');
  }
  for(const id of present)await m.roles.remove(id,'Corvo · Retenção temporária');
  return;
 }
 if(!held)return;
 const live=()=>m.guild.members.fetch({user:m.id,force:true});
 const blocked=x=>x.joinedTimestamp!==m.joinedTimestamp||x.roles.cache.has(R.STAFF)||x.roles.cache.has(pending)||suspended(x);
 const fresh=await live();
 if(blocked(fresh))return;
 const target=new Set(held.filter(id=>eligible.has(id)&&fresh.guild.roles.cache.has(id)));
 const combined=new Set([...target,...academic(fresh)]);
 for(const id of R.lowerDegrees(combined))target.delete(id);
 if(R.needsVisitor(combined))target.add(R.VISITOR);
 working.add(m.id);
 try{
  for(const id of target){
   if(blocked(fresh))return;
   if(!fresh.roles.cache.has(id))await fresh.roles.add(id,'Corvo · Devolução de cargos');
  }
  let verified=await live();
  if(!blocked(verified)){
   const lower=R.lowerDegrees(verified.roles.cache);
   for(const id of lower)await verified.roles.remove(id,'Corvo · Manter apenas o grau mais alto');
   if(lower.length)verified=await live();
  }
  if(blocked(verified)||R.lowerDegrees(verified.roles.cache).length||[...target].some(id=>!verified.roles.cache.has(id)))return;
  await db.query('UPDATE corvo.character_sessions SET held_roles=NULL WHERE guild_id=$1 AND user_id=$2 AND joined_at=$3',key);
 }finally{working.delete(m.id);}
}
module.exports={sync,needed,working,academic,suspended};
