'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const R=require('./exclusive-roles'),hold=require('./role-hold');
const {PENDING:P,SUSPENDED:S,STAFF}=R;
const original=[R.STUDENT,R.NOVICE,R.schools[1]];
function setup(ids=original){
 const cache=new Set([...ids,'es']);
 const m={id:'u',user:{bot:false},joinedTimestamp:100,roles:{cache,
  add:async id=>cache.add(id),remove:async id=>cache.delete(id)}};
 m.guild={id:'g',roles:{cache:new Set(R.exclusive)},members:{fetch:async()=>m}};
 const state={joined_at:'100',held_roles:null};
 const db={query:async(sql,args)=>{
  assert.deepEqual(args.slice(0,3),['g','u',100]);
  state.held_roles=args[3]??null;
  return {rowCount:1};
 }};
 return {m,state,cache,db,sync:()=>hold.sync(db,m,{...state},cache.has(P),P)};
}
for(const first of [P,S])test('dupla restrição, reinício e liberação em ordem '+first,async()=>{
 const {cache,state,sync}=setup();
 cache.add(P);cache.add(S);
 await sync();await sync();
 assert.deepEqual(state.held_roles,original);
 assert.deepEqual(cache,new Set(['es',P,S]));
 cache.delete(first);await sync();
 assert.deepEqual(state.held_roles,original);
 cache.delete(first===P?S:P);await sync();await sync();
 assert.deepEqual(cache,new Set([...original,'es']));
 assert.equal(state.held_roles,null);
});
test('falha no banco impede retirada, falha parcial permite tentar novamente',async()=>{
 const {m,cache,state,db,sync}=setup();
 cache.add(P);
 const query=db.query;
 db.query=async()=>{throw Error('offline');};
 await assert.rejects(sync);assert.ok(cache.has(R.STUDENT));db.query=query;
 const remove=m.roles.remove;
 m.roles.remove=async id=>{if(id===R.NOVICE)throw Error('discord');await remove(id);};
 await assert.rejects(sync);m.roles.remove=remove;await sync();
 cache.add(R.PROFESSOR);await sync();assert.ok(!cache.has(R.PROFESSOR));
 cache.delete(P);
 const add=m.roles.add;
 m.roles.add=async id=>{if(id===R.NOVICE)throw Error('discord');await add(id);};
 await assert.rejects(sync);assert.deepEqual(state.held_roles,original);
 m.roles.add=add;await sync();assert.deepEqual(cache,new Set([...original,'es']));
});
test('primeira ficha, PD, bloqueio de Visitante e sessão diferente',async()=>{
 const {cache,m,sync}=setup([]);
 cache.add(P);await sync();assert.ok(!R.needsVisitor(cache));
 cache.delete(P);await sync();assert.ok(cache.has(R.VISITOR));
 cache.add(P);await sync();assert.ok(!cache.has(R.VISITOR));
 m.joinedTimestamp++;cache.delete(P);await assert.rejects(sync);
 assert.ok(!cache.has(R.VISITOR));
});
test('Staff, bots, prazo nativo e reconciliação idempotente',async()=>{
 const {cache,m,state,sync}=setup();
 cache.add(STAFF);cache.add(P);await sync();assert.equal(state.held_roles,null);
 cache.delete(STAFF);m.user.bot=true;await sync();assert.equal(state.held_roles,null);
 m.user.bot=false;cache.delete(P);m.communicationDisabledUntilTimestamp=Date.now()+100000;
 assert.ok(hold.needed(m,false,false));await sync();assert.ok(!hold.needed(m,false,true));
 m.communicationDisabledUntilTimestamp=null;assert.ok(hold.needed(m,false,true));
 await sync();assert.deepEqual(cache,new Set([...original,'es']));
});

test('devolução mantém o grau superior, mesmo com duplicação antiga',async()=>{
 const {cache,sync,state}=setup([...original,R.degrees[3],R.degrees[1]]);
 cache.add(P);await sync();cache.delete(P);
 await sync();
 assert.deepEqual(cache,new Set(['es',R.STUDENT,R.schools[1],R.degrees[1]]));
 assert.equal(state.held_roles,null);
});
test('devolução parcial preserva promoção feita antes da confirmação',async()=>{
 const {cache,sync,state}=setup();
 cache.add(P);await sync();cache.delete(P);cache.add(R.MASTER);
 await sync();
 assert.deepEqual(cache,new Set(['es',R.STUDENT,R.schools[1],R.MASTER]));
 assert.equal(state.held_roles,null);
});
