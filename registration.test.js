'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const r=require('./registration'),a=require('./exclusive-roles');
const data={nome:'Luna',raca:'Nord',idade:'21',cidadania:'Riften',faccao:'Clã Lunar',profissao:'Maga'};
function member(id,ids=[],bot=false){
 const cache=new Map(ids.map(id=>[id,{id,name:id==='role'?'📋・Registro Pendente':id}]));
 return {id,user:{bot},roles:{cache,add:async id=>cache.set(id,{id}),remove:async id=>cache.delete(id)}};
}
test('formulário, validação e tamanho do apelido',()=>{
 for(const step of [1,2])assert.equal(r.modal(step).components.length,3);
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
  const db={query:(sql,args)=>conn.query(sql.replace(/\bcorvo\b/g,schema),args)};
  await r.migrate(db);await r.migrate(db);
  await exerciseDM(db);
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

async function exerciseDM(db){
 const dm=require('./registration-dm');
 const m=member('testDM');
 m.guild={id:'guild'};m.joinedTimestamp=1000;
 const sent=[];
 m.send=async o=>sent.push(o.content);
 const options={fields:r.fields,validate:r.validateFields,Invalid:r.Invalid,save:r.save,pending:r.pending,
  withUser:async(id,fn)=>fn(db,m,await r.get(db,'guild',m.id)),
  finish:async(db,m,cfg,record)=>{assert.deepEqual(record.data,data);record.stage='done';},
  config:()=>({}),log:e=>{throw e;}};
 let bot=dm.create(options);
 m.user.bot=true;await bot.run(m.id,'join');m.user.bot=false;
 m.roles.cache.set(a.STAFF,{});await bot.run(m.id,'join');m.roles.cache.clear();
 assert.equal(sent.length,0);
 await bot.run(m.id,'join');await bot.run(m.id,'join');
 assert.equal(sent.length,1);assert.match(sent[0],/1\/6/);
 let seq=0;
 const reply=content=>bot.receive({content,id:String(++seq),author:{id:m.id},channel:{type:1}});
 await reply(data.nome);await reply(data.raca);await reply('zero');
 assert.match(sent.at(-1),/3\/6/);
 bot=dm.create(options);
 await reply('registro');assert.match(sent.at(-1),/3\/6/);
 await reply(data.idade);await reply(data.cidadania);await reply(data.faccao);await reply('Outra');
 await reply('voltar');await reply(data.profissao);assert.match(sent.at(-1),/confirmar/);
 assert.ok(!await r.get(db,'guild',m.id));
 await reply('confirmar');assert.match(sent.at(-1),/concluído/);
 assert.deepEqual((await r.get(db,'guild',m.id)).data,data);
 m.id='blocked';let count=0;
 m.send=async()=>{count++;throw Object.assign(Error('blocked'),{code:50007})};
 await assert.rejects(bot.run(m.id,'join'),{code:50007});
 await bot.run(m.id,'join');assert.equal(count,1);
}
