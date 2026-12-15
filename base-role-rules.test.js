'use strict';
const assert=require('node:assert/strict');
const {Collection}=require('discord.js');
const R=require('./exclusive-roles');
const {VISITOR:V,LISTENER:L,STUDENT:S,STAFF,SUSPENDED,NOVICE}=R;
const guildId='1581867137860108483';
const extras=['language','pending','compatible'];
const role=id=>({id,name:({language:'🌐・Português (Brasil)',pending:'📋・Registro Pendente'})[id]||id});
function fixture(){
 const handlers={},members=new Map(),writes=[],reads=[];
 const guild={id:guildId,members:{fetch:async options=>{
  if(!options)return members;
  reads.push(options.user);
  return members.get(options.user);
 }}};
 const client={guilds:{cache:new Map([[guildId,guild]])},on:(e,f)=>handlers[e]=f,
  channels:{fetch:async()=>({isTextBased:()=>true,send:async()=>{}})}};
 R.install(client,guildId,{query:async()=>({rowCount:0})});
 function member(id,ids,bot=false){
  const m={id,guild,communicationDisabledUntilTimestamp:ids.includes(SUSPENDED)?Date.now()+60000:null,user:{bot,displayAvatarURL:()=>''},roles:{
   cache:new Collection([guildId,...ids].map(k=>[k,role(k)])),
   remove:async k=>{writes.push(['remove',id,k]);return member(id,[...members.get(id).roles.cache.keys()].filter(x=>x!==k&&x!==guildId));},
   set:async target=>{writes.push(['set',id]);return member(id,target);},
   add:async k=>{writes.push(['add',id,k]);return member(id,[...ids,k]);}
  }};
  members.set(id,m);return m;
 }
 return {member,members,handlers,writes,reads};
}
async function transition(before,after,expected){
 const {member,members,handlers,writes}=fixture();
 const old=member('u',[...before,...extras]),now=member('u',[...after,...extras]);
 await handlers.guildMemberUpdate(old,now);
 const final=members.get('u');
 assert.deepEqual(new Set(final.roles.cache.keys()),new Set([guildId,...extras,...expected]));
 assert.equal(writes.length,1);
 await handlers.guildMemberUpdate(now,final);
 await handlers.guildMemberUpdate(final,final);
 assert.equal(writes.length,1,'no second write on Discord echo or duplicate');
}
(async()=>{
 const onlyEveryone=new Set([guildId]);
 assert.ok(R.needsVisitor(onlyEveryone));
 for(const id of [STAFF,SUSPENDED,V,L,S,R.PROFESSOR,R.COUNCIL,R.ARCH,R.RESEARCHER])
  assert.ok(!R.needsVisitor(new Set([guildId,id])));
 for(const id of [NOVICE,R.schools[0],'compatible'])assert.ok(R.needsVisitor(new Set([guildId,id])));
 for(let i=0;i<R.degrees.length-1;i++){
  const high=R.degrees[i],low=R.degrees[i+1];
  await transition([S,low],[S,low,high],[S,high]);
  await transition([S,high],[S,high,low],[S,high]);
 }
 const duplicate=fixture();
 duplicate.member('grades',[S,...R.degrees.slice().reverse(),...extras]);
 await duplicate.handlers.clientReady();
 await duplicate.handlers.clientReady();
 assert.deepEqual(new Set(duplicate.members.get('grades').roles.cache.keys()),new Set([guildId,S,R.MASTER,...extras]));
 assert.equal(duplicate.writes.length,4);
 const mixed=duplicate.member('batch',[S,NOVICE,R.degrees[3],R.degrees[1]]);
 await duplicate.handlers.degreeConflict(mixed);
 assert.deepEqual([...duplicate.members.get('batch').roles.cache.keys()],[guildId,S,R.degrees[1]]);
 await transition([L],[],[V]);
 await transition([V],[],[V]);
 await transition([V],[V,L],[L]);
 await transition([L],[L,S],[S,NOVICE]);
 await transition([V],[V,S],[S,NOVICE]);
 await transition([S],[],[V]);
 await transition([S,NOVICE],[NOVICE],[V,NOVICE]);
 await transition([R.PROFESSOR],[],[S,NOVICE]);
 await transition([R.PROFESSOR],[V],[S,NOVICE]);
 const exact=fixture();
 await exact.handlers.guildMemberUpdate(exact.member('test',[L,'pending']),exact.member('test',['pending']));
 assert.deepEqual(exact.writes,[['add','test',V]]);
 assert.ok(exact.members.get('test').roles.cache.has('pending'));
 const {member,handlers,writes,reads,members}=fixture();
 for(const id of [STAFF,SUSPENDED,V,L,R.ARCH])member(id,[id]);
 member('bot',[],true);
 const old=member('empty',[L,'pending']),now=member('empty',['pending']);
 assert.deepEqual(R.academicIds(now),new Set());
 assert.deepEqual(R.academicIds(old),new Set([L]));
 await handlers.clientReady();await handlers.clientReady();
 assert.deepEqual(writes,[['add','empty',V]]);assert.deepEqual(reads,['empty']);
 const stale=member('promoted',[]);member('promoted',[L]);
 await handlers.guildMemberAvailable(stale);
 assert.equal(writes.length,1);
 const v=member('admitted',[...extras,V]);
 await R.admit(v,L);
 assert.deepEqual(new Set(members.get(v.id).roles.cache.keys()),new Set([guildId,...extras,L]));
 await R.admit(members.get(v.id),S);
 assert.deepEqual(new Set(members.get(v.id).roles.cache.keys()),new Set([guildId,...extras,S]));
 console.log('Base-role event, restart and admission tests passed');
})().catch(e=>{console.error(e);process.exitCode=1;});
