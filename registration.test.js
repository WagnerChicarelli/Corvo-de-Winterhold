'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const r=require('./registration'),a=require('./exclusive-roles');
const data={nome:'Luna',raca:'Nord',idade:'21',cidadania:'Riften',faccao:'Clã Lunar',profissao:'Maga'};
function member(id,ids=[],bot=false){
 const cache=new Map(ids.map(id=>[id,{id,name:id==='role'?'📋・Registro Pendente':id}]));
 return {id,user:{bot},roles:{cache,add:async id=>cache.set(id,{id}),remove:async id=>cache.delete(id)}};
}
test('formulário, validação e tamanho do apelido',()=>{
 for(const step of [1,2])assert.equal(r.modal(step).toJSON().components.length,3);
 assert.deepEqual(r.validate(data,2),data);
 for(const id of Object.keys(data))assert.throws(()=>r.validate({...data,[id]:'  '},2));
 for(const nome of ['a|b','@everyone','a'.repeat(26)])assert.throws(()=>r.validate({...data,nome},2));
});
test('controle isolado de escola, suspensão e grau',async()=>{
 for(const id of [a.SUSPENDED,a.STUDENT,a.VISITOR,a.LISTENER,...a.degrees,...a.schools]){
  const m=member('1',[id,'role']);
  assert.deepEqual(a.academicIds(m),new Set([id]));
  await r.mark(m,'role',false);
  assert.deepEqual([...m.roles.cache.keys()],[id]);
 }
 const m=member('1');
 assert.ok(r.pending(m));
 m.roles.cache.set(a.STAFF,{});
 assert.ok(!r.pending(m));
 m.roles.cache.delete(a.STAFF);
 assert.ok(r.pending(m));
 assert.ok(!r.pending(m,{stage:'done'}));
 assert.ok(!r.pending(member('2',[],true)));
});
test('auditoria paginada exclui Staff e bots do percentual',()=>{
 const members=Array.from({length:14},(_,i)=>member(String(i)));
 members.push(member('staff',[a.STAFF]),member('bot',[],true));
 const stats={members,records:new Map([['1',{stage:'done'}],['staff',{stage:'done'}]])};
 const first=r.report(stats),second=r.report(stats,1);
 assert.match(first.embeds[0].description,/Pendentes • 13/);
 assert.match(first.embeds[0].description,/1\/14/);
 assert.equal(second.embeds[0].description.match(/<@/g).length,1);
});
test('persistência e recuperação sem duplicar registro, apelido ou publicação',{skip:!process.env.AGENDA_TEST_DB},async()=>{
 const pool=process.env.AGENDA_TEST_DB==='supabase'?require('./db'):new (require('pg').Pool)({connectionString:process.env.AGENDA_TEST_DB});
 const conn=await pool.connect();
 try{
  await conn.query('BEGIN');
  const schema='test_registry_'+process.pid;
  const db={query:(sql,args)=>conn.query(sql.replace(/\bcorvo\b/g,schema).replaceAll('public.',schema+'.'),args)};
  await r.migrate(db);await r.migrate(db);await require('./character-lifecycle').migrate(db);
  const normalize=()=>require('./normalize-races').normalize({query:(sql,args)=>db.query(({BEGIN:'SAVEPOINT races',COMMIT:'RELEASE SAVEPOINT races',ROLLBACK:'ROLLBACK TO SAVEPOINT races'})[sql]||sql,args)},'guild',true);
  for(const race of ['Orsimer','Desconhecida'])await db.query("INSERT INTO corvo.characters(guild_id,user_id,data,stage) VALUES('guild',$1,$2,'draft')",[race,{...data,raca:race}]);
  const report=await normalize();
  assert.equal(report.changes.length,1);assert.equal(report.review.length,1);
  assert.deepEqual((await r.get(db,'guild','Orsimer')).data,{...data,raca:'Orc'});
  assert.equal((await r.get(db,'guild','Desconhecida')).data.raca,'Desconhecida');
  assert.equal((await normalize()).changes.length,0);
  const save=(values,step)=>r.save(db,'guild','user',values,step);
  const get=()=>r.get(db,'guild','user');
  await save(data,1);assert.equal((await get()).stage,'draft');
  await save(data,2);await save({...data,nome:'Outro'},2);
  assert.equal((await get()).data.nome,data.nome);
  const m=member('user',['role',a.SUSPENDED]);
  let sends=0,names=0;
  const archive={type:0,parentId:'1581897920117219478',guild:{id:'guild'},client:{user:{id:'bot'}},
   permissionOverwrites:{cache:{get:()=>({deny:{has:()=>true},allow:{has:()=>true}}),some:()=>false}},
   messages:{fetch:async()=>new MapWithFind()},send:async()=>{sends++;return {id:'msg'}}};
  class MapWithFind extends Map {find(){return undefined}}
  m.guild={id:'guild',channels:{fetch:async()=>null}};
  m.setNickname=async()=>{throw Error('permission')};
  const run=async()=>r.finish(db,m,{role:'role',council:'c'},await get());
  await assert.rejects(run);assert.equal((await get()).stage,'saved');
  m.setNickname=async nick=>{names++;assert.equal(nick,'Luna | Nord')};
  await assert.rejects(run);assert.equal((await get()).stage,'named');
  m.guild.channels.fetch=async id=>id==='c'?null:archive;
  await assert.rejects(run);assert.equal((await get()).message_id,'msg');
  m.guild.channels.fetch=async id=>id==='c'?{...archive,parentId:'1581897832565178500'}:archive;
  const remove=m.roles.remove;
  m.roles.remove=async()=>{throw Error('role')};
  await assert.rejects(run);assert.equal((await get()).stage,'published');
  m.roles.remove=remove;
  await run();await run();
  assert.equal((await get()).stage,'done');assert.equal(names,1);assert.equal(sends,2);
  assert.ok(m.roles.cache.has(a.SUSPENDED));assert.ok(!m.roles.cache.has('role'));
 }finally{await conn.query('ROLLBACK');conn.release();await pool.end();}
});

test('painel, seis campos e consulta individual',()=>{
 const buttons=r.panel().components[0].toJSON().components;
 assert.deepEqual(buttons.map(c=>c.custom_id),['reg:start','reg:mine']);
 const controls=[1,2].flatMap(step=>r.modal(step,data).toJSON().components.map(x=>x.component));
 assert.deepEqual(controls.map(x=>x.custom_id),Object.keys(data));
 assert.ok(controls.every(x=>x.required&&(x.custom_id==='raca'?x.options.find(o=>o.default)?.value==='nord':x.value===data[x.custom_id])));
 assert.equal(r.mine({stage:'done',data}).components.length,0);
 assert.equal(r.mine({stage:'draft',data}).components[0].components[0].custom_id,'reg:next');
});
