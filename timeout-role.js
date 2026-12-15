'use strict';
const HOUR=3600000;
const SUSPENDED='1581897789636354229';
const until=m=>m.communicationDisabledUntilTimestamp||0;
const held=m=>m.roles.cache.has(SUSPENDED);

function installTimeouts(client,guildId,enqueue){
 const states=new Map();
 const eligible=m=>m.guild.id===guildId&&!m.user.bot;
 function forget(id){
  clearTimeout(states.get(id)?.timer);
  states.delete(id);
 }
 function schedule(m,state,deadline){
  if(state.timer&&state.deadline===deadline)return;
  clearTimeout(state.timer);
  state.deadline=deadline;
  // Discord allows 28 days, longer than Node's signed 32-bit timer.
  state.timer=setTimeout(()=>{
   if(states.get(m.id)!==state||state.deadline!==deadline)return;
   state.timer=null;
   return check(m,true);
  },Math.min(24*24*HOUR,Math.max(1,deadline-Date.now())));
  state.timer.unref();
 }
 function check(m,force=false){
  if(!eligible(m))return;
  const id=m.id;
  if(!force&&!held(m)&&until(m)<=Date.now()&&!states.has(id))return;
  const state=states.get(id)||{};
  states.set(id,state);
  const revision=state.revision=Symbol();
  const current=()=>states.get(id)===state&&state.revision===revision;
  return enqueue(id,async()=>{
   if(!current())return;
   try{
    // Never remove on the strength of a timer or a stale gateway payload.
    const mismatch=held(m)!==(until(m)>Date.now());
    const fresh=force||mismatch?await m.guild.members.fetch({user:id,force:true,cache:false}):m;
    if(!current())return;
    const end=until(fresh);
    const active=end>Date.now();
    if(active!==held(fresh)){
     if(active)await fresh.roles.add(SUSPENDED,'Corvo · Castigo ativo');
     else await fresh.roles.remove(SUSPENDED,'Corvo · Castigo encerrado ou ausente');
    }
    if(!current())return;
    if(active)schedule(fresh,state,end);
    else forget(id);
   }catch(e){
    if(!current())return;
    if(e.code===10007)return forget(id);
    console.error('Timeout sync failed',e.code||e.name);
    schedule(m,state,Date.now()+(e.code===50013?15:1)*60000);
   }
  });
 }
 function update(old,m){
  if(until(old)!==until(m)||held(old)!==held(m))return check(m);
 }
 client.on('guildMemberRemove',m=>{if(m.guild.id===guildId)forget(m.id);});
 client.on('guildMemberAdd',m=>check(m));
 let scanning=false;
 async function scan(members){
  if(scanning)return;
  scanning=true;
  try{
   const list=members||await client.guilds.cache.get(guildId).members.fetch();
   let active=0;
   for(const m of list.values()){
    if(!eligible(m))continue;
    if(until(m)>Date.now())active++;
    await check(m);
   }
   console.log('Timeouts checked, active',active);
  }catch(e){console.error('Timeout scan failed',e.code||e.name);}
  finally{scanning=false;}
 }
 setInterval(()=>{if(client.isReady())return scan();},HOUR).unref();
 return {update,scan,check};
}
module.exports={SUSPENDED,installTimeouts};
