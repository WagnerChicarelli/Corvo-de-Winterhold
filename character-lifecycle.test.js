'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {Collection,PermissionFlagsBits:P}=require('discord.js');
const life=require('./character-lifecycle'),reg=require('./registration'),langs=require('./language');
const news=require('./announcements'),pd=require('./permanent-death'),roles=require('./exclusive-roles');
const {randomUUID}=require('node:crypto');
function fixtures(){
 const people=new Map(),channels=new Map(),sent=[];
 const guild={id:'test',client:{user:{id:'bot'}},members:{fetch:async({user})=>{
  if(!people.has(user))throw {code:10007,status:404};
  return people.get(user);
 }},channels:{fetch:async id=>channels.get(id)}};
 function member(id,at=100){
  const cache=new Set([roles.STUDENT,roles.schools[0],roles.NOVICE,'es']);
  const m={guild,id,user:{bot:false},joinedTimestamp:at,roles:{cache,add:async id=>cache.add(id),remove:async id=>cache.delete(id)},
   nickname:'A | Nord',setNickname:async n=>{m.nickname=n;}};
  people.set(id,m);return m;
 }
 for(const id of ['a','c','pt','es']){
  const messages=new Collection();
  const cache=new Collection();
  for(const r of [guild.id,roles.ARCH,roles.COUNCIL])cache.set(r,{id:r,allow:{has:p=>r!==guild.id&&p===P.ViewChannel},deny:{has:()=>true}});
  const channel={guild,client:guild.client,type:0,parentId:id==='c'?'1581897832565178500':'1581897814814887997',
   permissionOverwrites:{cache},messages:{fetch:async opts=>{
    if(!opts.message)return messages;
    if(!messages.has(opts.message))throw {status:404,code:10008};
    return messages.get(opts.message);
   }},send:async body=>{
    assert.deepEqual(body.allowedMentions,{parse:[]});
    if(channel.fail)throw Error('simulated');
    const msg={author:{id:'bot'},id:randomUUID(),embeds:body.embeds,delete:async()=>messages.delete(msg.id)};
    messages.set(msg.id,msg);sent.push({id,msg});return msg;
   }};
  channels.set(id,channel);
 }
 return {guild,channels,people,member,sent};
}
test('ausência exige resposta autoritativa, nunca timeout, 403 ou consulta incompleta',async()=>{
 for(const error of [{status:403,code:50013},{status:404,code:10003},{code:'ETIMEDOUT'}]){
  await assert.rejects(life.live({members:{fetch:async()=>{throw error;}}},'u'));
 }
 await assert.rejects(life.live({members:{fetch:async()=>({})}},'u'));
});
test('ciclo de vida, PD e entrega em PostgreSQL isolado',{skip:!process.env.AGENDA_TEST_DB,timeout:180000},async t=>{
 const pool=process.env.AGENDA_TEST_DB==='supabase'?require('./db'):new (require('pg').Pool)({connectionString:process.env.AGENDA_TEST_DB});
 const conn=await pool.connect();
 const schema='test_lifecycle_'+process.pid;
 try{
  await conn.query('BEGIN');
  const query=(sql,args)=>conn.query(({BEGIN:'SAVEPOINT operation',COMMIT:'RELEASE SAVEPOINT operation',ROLLBACK:'ROLLBACK TO SAVEPOINT operation'})[sql]||
   sql.replace(/\bcorvo\b/g,schema).replaceAll('public.',schema+'.'),args);
  const db={query,release(){}},api={connect:async()=>db,query};
  for(let n=0;n<2;n++){
   await reg.migrate(db);await langs.migrate(db);await life.migrate(db);await news.migrate(db);await require('./agenda').migrate(db);
  }
  const {guild,channels,people,member,sent}=fixtures();
  const g=guild.id;
  await query("INSERT INTO corvo.registration_config(guild_id,role_id,archive_id,council_id) VALUES('test','pending','a','c')");
  await t.test('retenção persistente por sessão e descarte ao reentrar',async()=>{
   const hold=require('./role-hold');
   guild.roles={cache:new Set(roles.exclusive)};
   const m=member('retido');
   const session=()=>life.session(db,g,m.id);
   await hold.sync(db,m,await life.bind(db,m),true,'pending');
   assert.deepEqual(m.roles.cache,new Set(['es']));
   await hold.sync(db,m,await session(),false,'pending');
   assert.ok(m.roles.cache.has(roles.STUDENT));
   assert.equal((await session()).held_roles,null);
   await hold.sync(db,m,await session(),true,'pending');
   const {ownership}=require('./timeout-role');
   assert.equal(await ownership(db,m),false);
   await ownership(db,m,true);
   assert.equal(await ownership(db,m),true);
   const next=member(m.id,200);
   assert.equal((await life.bind(db,next)).held_roles,null);
   assert.equal(await ownership(db,next),false);
   await assert.rejects(ownership(db,m,true));
   assert.equal(await ownership(db,next),false);
   people.delete(m.id);await life.inspect(db,guild,m.id);
  });
  const data={nome:'Elara',raca:'Nord',idade:'22',cidadania:'Whiterun',faccao:'Nenhuma',profissao:'Maga'};
  const seed=async(id,stage='done')=>{
   const m=member(id);
   await life.bind(db,m);
   await langs.choose(db,m,{es:'es','pt-BR':'pt'},'es',id);
   await reg.save(db,g,id,data,stage==='draft'?1:2);
   if(stage==='done'){
    const msgs=[];
    for(const ch of ['a','c'])msgs.push((await channels.get(ch).send({allowedMentions:{parse:[]},embeds:[{footer:{text:'Ficha • '+id}}]})).id);
    await query("UPDATE corvo.characters SET stage='done',message_id=$3,council_message_id=$4 WHERE guild_id=$1 AND user_id=$2",[g,id,...msgs]);
   }
   return m;
  };
  const other=await seed('other');
  await query("INSERT INTO public.corvo_aulas(guild_id,professor,tema,escola,inicio,alterado_por) VALUES('test','left','Teste','D',now(),'left')");
  for(const [type,id] of [['saída voluntária','left'],['expulsão','kick'],['banimento','ban']]){
   await t.test(type+' e remoção das duas mensagens',async()=>{
    await seed(id);
    people.delete(id);
    await life.inspect(db,guild,id);
    await life.drain(db,guild,id);
    assert.ok(!await reg.get(db,g,id));assert.ok(!await langs.preference(db,g,id));
    for(const ch of ['a','c'])assert.equal((await channels.get(ch).messages.fetch({})).size,1);
   });
  }
  await t.test('saída offline elimina rascunhos e preserva membros ausentes da lista parcial e aulas',async()=>{
   await seed('draft','draft');
   people.delete('draft');
   await life.reconcile(api,guild,[]);
   assert.ok(!await reg.get(db,g,'draft'));
   assert.equal((await reg.get(db,g,other.id)).stage,'done');
   assert.equal((await query('SELECT * FROM public.corvo_aulas')).rowCount,1);
  });
  await t.test('retorno e evento atrasado não apagam o novo cadastro',async()=>{
   const old=await life.session(db,g,other.id);
   other.joinedTimestamp++;
   await life.inspect(db,guild,other.id);
   assert.ok(!await langs.preference(db,g,other.id));
   assert.notEqual((await life.session(db,g,other.id)).epoch,old.epoch);
   const next=await reg.save(db,g,other.id,data,1);
   await life.inspect(db,guild,other.id);await life.drain(db,guild,other.id);
   assert.equal((await reg.get(db,g,other.id)).character_id,next.character_id);
  });
  await t.test('PD preserva idioma e cargos, impede repetição e recupera auditoria',async()=>{
   const m=await seed('player'),actor=member('staff');actor.roles.cache.add(roles.STAFF);
   const old=await reg.get(db,g,m.id),req={actor:actor.id,target:m.id,joined:m.joinedTimestamp,reason:'Evento RP',character:old.character_id,expires:Date.now()+180000};
   actor.roles.cache.delete(roles.STAFF);
   assert.equal(await pd.execute(db,guild,req),'staff.denied');
   assert.equal((await reg.get(db,g,m.id)).character_id,old.character_id);
   actor.roles.cache.add(roles.STAFF);channels.get('c').fail=true;
   assert.equal(await pd.execute(db,guild,req),'pd.pending');
   assert.ok(await life.blocked(db,g,m.id));
   assert.ok(!await reg.get(db,g,m.id));
   assert.equal((await langs.preference(db,g,m.id)).locale,'es');
   assert.equal(m.nickname,null);
   for(const id of [roles.STUDENT,roles.schools[0],roles.NOVICE,'es','pending'])assert.ok(m.roles.cache.has(id));
   channels.get('c').fail=false;
   await life.drain(db,guild,m.id);await life.drain(db,guild,m.id);
   assert.ok(!await life.blocked(db,g,m.id));
   const audits=await query('SELECT * FROM public.corvo_pd');
   assert.equal(audits.rowCount,1);assert.ok(audits.rows[0].audit_message_id);
   assert.equal(sent.filter(x=>x.msg.embeds[0].title?.includes('PD')).length,1);
   const next=await reg.save(db,g,m.id,data,2);
   await query("UPDATE corvo.characters SET stage='done',message_id='new' WHERE user_id='player'");
   assert.equal(await pd.execute(db,guild,req),'pd.missing');
   assert.equal((await reg.get(db,g,m.id)).character_id,next.character_id);
  });
  await t.test('publicação parcial retoma só o idioma faltante e evita duplicação',async()=>{
   const req={id:randomUUID(),actor:'staff',expires:Date.now()+60000,data:{titlePT:'Título',titleES:'Título',bodyPT:'Teste @everyone',bodyES:'Prueba @here'}};
   channels.get('es').fail=true;
   assert.equal(await news.publish(db,guild,req,{pt:'pt',es:'es'}),'aviso.pending');
   channels.get('es').fail=false;
   await news.deliver(db,guild,req.id);
   await query('UPDATE public.corvo_comunicados SET mensagem_es=NULL');
   await news.deliver(db,guild,req.id);
   for(const key of ['pt','es'])assert.equal(sent.filter(x=>x.id===key).length,1);
  });
 }finally{await conn.query('ROLLBACK');conn.release();await pool.end();}
});
