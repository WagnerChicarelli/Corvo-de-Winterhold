'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const R=require('./exclusive-roles'),S=R.SUSPENDED;
const turn=()=>new Promise(resolve=>setImmediate(resolve));
const extras=[R.STUDENT,R.NOVICE,R.RESEARCHER,R.schools[0],'language','pending'];
function setup(t,initial=extras,end=null,automatic=false){
 t.mock.timers.enable({apis:['Date','setTimeout','setInterval'],now:100000});
 const handlers={},writes=[],reads=[];
 let current;
 const guild={id:'g',members:{fetch:async opts=>{
  if(!opts)return new Map([['u',current]]);
  assert.deepEqual(opts,{user:'u',force:true,cache:false});
  reads.push(opts);
  return current;
 }}};
 const client={on:(e,f)=>handlers[e]=f,isReady:()=>true,guilds:{cache:new Map([['g',guild]])},
  channels:{fetch:async()=>({isTextBased:()=>true,send:async()=>{}})}};
 R.install(client,'g',{query:async(sql,args)=>{
  if(!sql.includes('timeout_role'))return {rows:[],rowCount:0};
  assert.deepEqual(args.slice(0,3),['g','u',123]);
  if(args.length===4)automatic=args[3];
  return {rowCount:1,rows:[{timeout_role:automatic}]};
 }});
 function make(ids,until){
  const change=async add=>{
   writes.push(add?'add':'remove');
   current=make([...ids.filter(id=>id!==S),...add?[S]:[]],until);
   return current;
  };
  return {id:'u',joinedTimestamp:123,guild,user:{bot:false,displayAvatarURL:()=>''},communicationDisabledUntilTimestamp:until,roles:{
   cache:new Map(ids.map(id=>[id,{id,name:id==='pending'?'📋・Registro Pendente':id}])),
   add:id=>{assert.equal(id,S);return change(true);},
   remove:id=>{assert.equal(id,S);return change(false);},
   set:()=>writes.push('unsafe bulk write')
  }};
 }
 current=make(initial,end);
 async function event(until,ids=[...current.roles.cache.keys()]){
  const old=current;
  current=make(ids,until);
  await handlers.guildMemberUpdate(old,current);
 }
 return {event,handlers,writes,reads,member:()=>current,
  tick:async n=>{t.mock.timers.tick(n);await turn();},
  silent:until=>{current=make([...current.roles.cache.keys()],until);}};
}
test('castigo nativo, eco, expiração natural sem evento, preservação dos cargos',async t=>{
 const f=setup(t);
 const old=f.member();
 await f.event(101000);
 assert.deepEqual(f.writes,['add']);
 await f.handlers.guildMemberUpdate({...old,communicationDisabledUntilTimestamp:101000},f.member());
 await f.tick(999);
 assert.equal(f.reads.length,1);
 await f.tick(1);
 assert.deepEqual(f.writes,['add','remove']);
 assert.deepEqual([...f.member().roles.cache.keys()],extras);
 assert.equal(f.reads.length,2);
});
test('prorrogação, redução e renovação silenciosa antes da remoção',async t=>{
 const f=setup(t);
 await f.event(101000);
 await f.event(110000);
 await f.tick(1000);
 assert.equal(f.reads.length,1);
 await f.event(102000);
 f.silent(103000);
 await f.tick(1000);
 assert.deepEqual(f.writes,['add']);
 await f.tick(1000);
 assert.deepEqual(f.writes,['add','remove']);
 await f.tick(10000);
 assert.equal(f.reads.length,3);
});
test('retirada manual durante castigo repõe o cargo até o fim do prazo',async t=>{
 const f=setup(t,[R.STAFF,R.PROFESSOR,R.MASTER,R.COUNCIL,'language']);
 const ids=[...f.member().roles.cache.keys()];
 await f.event(null,[...ids,S]);
 await f.event(102000);
 await f.event(102000,ids);
 await f.event(null);
 await f.tick(3000);
 assert.deepEqual(f.writes,['add','remove']);
 assert.deepEqual([...f.member().roles.cache.keys()],ids);
 assert.equal(f.reads.length,3);
});
test('reinício durante castigo, reconciliação repetida e prazo longo',async t=>{
 const f=setup(t,extras,100000+28*86400000);
 await f.handlers.clientReady();
 await f.handlers.clientReady();
 assert.deepEqual(f.writes,['add']);
 await f.tick(1);
 assert.equal(f.reads.length,1);
 await f.event(100100);
 await f.tick(99);
 assert.deepEqual(f.writes,['add','remove']);
});
test('reinício após expiração e reconciliação horária de evento perdido',async t=>{
 const f=setup(t,[...extras,S],99000,true);
 await f.handlers.clientReady();
 f.silent(3800000);
 await f.tick(3600000);
 assert.deepEqual(f.writes,['remove','add']);
});
test('saída durante o castigo cancela a consulta de expiração',async t=>{
 const f=setup(t);
 await f.event(101000);
 f.handlers.guildMemberRemove(f.member());
 await f.tick(2000);
 assert.equal(f.reads.length,1);
 assert.deepEqual(f.writes,['add']);
});
test('nenhuma alteração de permissões de canais pelo sincronizador',()=>{
 assert.doesNotMatch(require('fs').readFileSync(require.resolve('./timeout-role'),'utf8'),/channels|permissionOverwrites|channelPermission/);
});

test('suspensão manual permanece sem prazo e termina ao retirar o cargo',async t=>{
 const f=setup(t);
 await f.event(null,[...extras,S]);
 await f.handlers.clientReady();
 await f.tick(3600000);
 assert.ok(f.member().roles.cache.has(S));
 await f.event(null,extras);
 assert.ok(!f.member().roles.cache.has(S));
 assert.deepEqual(f.writes,[]);
});
test('suspensão manual anterior sobrevive ao fim do castigo nativo',async t=>{
 const f=setup(t,[...extras,S]);
 await f.event(101000);
 await f.tick(1000);
 await f.handlers.clientReady();
 assert.ok(f.member().roles.cache.has(S));
 assert.deepEqual(f.writes,[]);
});
test('nova suspensão manual após um castigo automático',async t=>{
 const f=setup(t);
 await f.event(101000);
 await f.tick(1000);
 await f.event(null,[...extras,S]);
 await f.handlers.clientReady();
 assert.ok(f.member().roles.cache.has(S));
 assert.deepEqual(f.writes,['add','remove']);
});
