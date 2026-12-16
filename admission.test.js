'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {Collection,MessageFlags}=require('discord.js');
const a=require('./admission'),r=require('./exclusive-roles'),reg=require('./registration'),life=require('./character-lifecycle'),lang=require('./language');
const {run}=require('./i18n');
const data={nome:'Luna',idade:'23',raca:'Nord',profissao:'Maga',cidadania:'Riften',faccao:'Corte'};
function fixture(){
 const guild={id:'g',client:{user:{id:'bot'}}},people=new Map(),channels=new Map(),sent=[];
 guild.members={fetch:async({user})=>people.get(user)||Promise.reject({code:10007,status:404})};
 guild.channels={fetch:async id=>channels.get(id)};
 function member(id,...ids){
  const m={id,guild,user:{bot:false},joinedTimestamp:101,displayAvatarURL:()=>null,roles:{}};
  m.roles.set=async list=>{m.roles.cache=new Map(list.map(role=>[role,{id:role,name:role}]));};
  m.roles.set(ids);people.set(id,m);return m;
 }
 for(const id of [a.ADMIN,a.REQUEST]){
  const list=new Collection();
  const channel={client:guild.client,list,permissionsFor:()=>({has:()=>true}),messages:{fetch:async o=>{
   if(!o.message)return list;
   if(!list.has(o.message))throw {code:10008};
   return list.get(o.message);
  }},send:async body=>{
   const m={id:String(sent.length+1),author:guild.client.user,pin:async()=>{m.pinned=true;},
    edit:async b=>{m.content=b.content;m.components=(b.components||[]).map(row=>({components:row.components.map(c=>({...c,customId:c.custom_id}))}));m.embeds=(b.embeds||[]).map(e=>e.toJSON());m.last=b;return m;}};
   await m.edit(body);sent.push(body);list.set(m.id,m);return m;
  }};
  channels.set(id,channel);
 }
 return {member,guild,people,sent,channels};
}
test('equipe, botões e traduções',()=>{
 const {member}=fixture();
 for(const role of [r.ARCH,r.STAFF,r.COUNCIL])assert.ok(a.authorized(member('x',role)));
 for(const role of [r.PROFESSOR,r.STUDENT,r.RESEARCHER,r.LISTENER,r.VISITOR])assert.ok(!a.authorized(member('x',role)));
 assert.equal(a.panel().embeds.length,2);
 assert.deepEqual(a.panel().components.map(row=>row.components.map(b=>b.label)),[
  ['📜 Solicitar admissão','🔎 Consultar solicitação'],['📜 Solicitar admisión','🔎 Consultar solicitud']
 ]);
 for(const l of ['pt-BR','es'])run(l,()=>{
  assert.equal(a.modal('id').toJSON().components.length,1);
  for(const [status,icon] of Object.entries({pending:'🟡',approved_student:'🟢',approved_listener:'🔵',rejected:'🔴',cancelled:'⚪'})){
   const content=a.resultText(status);
   assert.ok(content.startsWith(icon));
   assert.doesNotMatch(content,/Ref\.|@|[0-9a-f]{8}-|\{jogador\}/);
  }
  assert.match(a.resultText('approved_student'),l==='es'?/Alumno/:/Aluno/);
  assert.match(a.resultText('approved_listener'),l==='es'?/Oyente/:/Ouvinte/);
 });
 const card=a.card({id:'x',profile:{...data,raca:'Orsimer',nome:'@everyone <@123>'},user_id:'u',created_at:new Date(),status:'pending'},true);
 assert.match(JSON.stringify(card.embeds),/Orc/);assert.doesNotMatch(JSON.stringify(card.embeds),/Orsimer/);
 assert.equal(card.content,'@here');assert.deepEqual(card.allowedMentions,{parse:['everyone']});
 assert.doesNotMatch(card.embeds[0].data.description,/@everyone|<@123>/);
 assert.deepEqual(card.components[0].components.map(x=>x.style),[1,3,4]);
});
test('admissões no PostgreSQL com Discord simulado',{skip:!process.env.AGENDA_TEST_DB},async t=>{
 const pool=process.env.AGENDA_TEST_DB==='supabase'?require('./db'):new (require('pg').Pool)({connectionString:process.env.AGENDA_TEST_DB});
 const conn=await pool.connect(),schema='test_admit_'+process.pid;
 const query=(sql,args)=>conn.query(({BEGIN:'SAVEPOINT operation',COMMIT:'RELEASE SAVEPOINT operation',ROLLBACK:'ROLLBACK TO SAVEPOINT operation'})[sql]||
  sql.replace(/\bcorvo\b/g,schema).replaceAll('public.',schema+'.'),args);
 const db={query};
 try{
  await conn.query('BEGIN');
  await reg.migrate(db);await life.migrate(db);await life.migrate(db);await lang.migrate(db);
  await query("INSERT INTO corvo.registration_config(guild_id,role_id,archive_id,council_id) VALUES('g','pending','a','c')");
  const {member,guild,people,sent,channels}=fixture(),admin=channels.get(a.ADMIN);
  member('staff',r.STAFF);member('arch',r.ARCH);member('prof',r.PROFESSOR);
  async function seed(id,role=r.VISITOR){
   const m=member(id,role,'es','extra');
   await life.bind(db,m);
   await reg.save(db,'g',id,data,2);
   await query("UPDATE corvo.characters SET stage='done',message_id='f' WHERE user_id=$1",[id]);
   await lang.choose(db,m,{'pt-BR':'pt',es:'es'},'es',id);
   return m;
  }
  const lookup=(id,locale='pt-BR')=>run(locale,()=>a.consult(db,{
   guildId:guild.id,user:{id},customId:'admit:consult:other',
   deferReply:async opts=>assert.equal(opts.flags,MessageFlags.Ephemeral),
   editReply:async body=>{assert.deepEqual(body.allowedMentions,{parse:[]});return body.content;}
  }));
  const request=id=>a.request(db,guild,id);
  const latest=async id=>(await query('SELECT * FROM public.corvo_admissoes WHERE user_id=$1 ORDER BY (status=\'pending\') DESC',[id])).rows[0];
  const decide=async(id,action,actor='staff',reason)=>a.decide(db,guild,await latest(id),actor,action,reason);
  await t.test('painel permanente idempotente',async()=>{
   assert.equal(await a.ensurePanel(db,guild),await a.ensurePanel(db,guild));assert.equal(sent.length,1);
  });
  await t.test('sem ficha, Estudante e suspenso',async()=>{
   member('empty',r.VISITOR);assert.equal(await request('empty'),'register');
   for(const role of [r.STUDENT,r.SUSPENDED,r.PROFESSOR,r.RESEARCHER]){
    await seed(role,role);assert.equal(await request(role),'invalid');
   }
  });
  await t.test('respostas individuais nativas para envio, pendência, erro, consulta e decisão',async()=>{
   const player=await seed('private');
   const panelId=await a.ensurePanel(db,guild);
   const pool={query,connect:async()=>({query,release(){}})};
   async function click(m,action,channelId=a.REQUEST,messageId=panelId){
    let privateAck=false;
    const check=opts=>{assert.equal(opts.flags,MessageFlags.Ephemeral);privateAck=true;};
    const i={guild,guildId:guild.id,user:{id:m.id},member:m,channelId,message:{id:messageId},customId:'admit:'+action,
     reply:async body=>{check(body);return body.content;},
     deferReply:async opts=>{check(opts);i.deferred=true;},
     editReply:async body=>{assert.ok(privateAck);return body.content;}};
    const text=await a.handle(pool,panelId,i);
    assert.ok(privateAck);assert.doesNotMatch(text,/Ref\.|[0-9a-f]{8}-|@here|@everyone/);
    return text;
   }
   assert.match(await click(player,'request:pt-BR'),/registrada/);
   assert.match(await click(player,'request:es'),/avaliação/);
   const rec=await latest(player.id);
   assert.match(await click(player,'student:'+rec.id,a.ADMIN,rec.admin_message),/Somente/);
   assert.match(await click(people.get('staff'),'student:'+rec.id,a.ADMIN,rec.admin_message),/Decisão registrada/);
   assert.match(await run('es',()=>click(player,'consult:pt-BR')),/Alumno/);
   assert.equal(channels.get(a.REQUEST).list.size,1);
  });
  const player=await seed('u');
  await t.test('Visitante, duplicação, reinício e mensagem apagada',async()=>{
   assert.equal(await request('u'),'sent');assert.equal(await request('u'),'pending');
   const first=await latest('u');assert.equal(first.initial_role,'Visitante');
   assert.ok(admin.list.has(first.admin_message));
   const count=admin.list.size,pings=sent.filter(x=>x.content==='@here').length;
   await decide('u','recover');assert.equal(admin.list.size,count);
   admin.list.delete(first.admin_message);await decide('u','recover');assert.equal(admin.list.size,count);
   assert.equal(sent.filter(x=>x.content==='@here').length,pings);
   assert.equal(await decide('u','student','prof'),'denied');
  });
  await t.test('aprovar Ouvinte, depois promover para Estudante sem graduação',async()=>{
   assert.equal(await decide('u','listener'),'saved');
   assert.ok(player.roles.cache.has(r.LISTENER));assert.ok(!player.roles.cache.has(r.VISITOR));
   assert.equal(await request('u'),'sent');assert.equal(await decide('u','listener'),'listener');
   assert.equal(await decide('u','student','arch'),'saved');
   assert.deepEqual([...player.roles.cache.keys()].sort(),[r.STUDENT,'es','extra'].sort());
   assert.ok(await r.deferredGrade(db,player));
   await r.recoverStudent(player,db);assert.ok(!player.roles.cache.has(r.NOVICE));
   assert.equal(channels.get(a.REQUEST).list.size,1);
   assert.match(await lookup('u','es'),/Alumno/);
   assert.match(await lookup('empty'),/ainda não/);
  });
  await t.test('recusa privada, motivo obrigatório e nova solicitação',async()=>{
   const m=await seed('no');await request('no');
   assert.equal(await decide('no','reject','staff','  '),'required');
   assert.equal(await decide('no','reject','staff','secret'),'saved');
   const rec=await latest('no');assert.equal(rec.rejection_reason,'secret');
   assert.ok(m.roles.cache.has(r.VISITOR));assert.doesNotMatch(await lookup('no'),/secret|Ref\./);
   assert.match(await lookup('no'),/🔴/);
   assert.match(await lookup('u'),/🟢/);
   assert.equal(channels.get(a.REQUEST).list.size,1);
   const card=admin.list.get(rec.admin_message);
   assert.ok(card.components[0].components.every(c=>c.disabled));assert.equal(card.content,'');
   assert.equal(await request('no'),'sent');assert.match(await lookup('no'),/🟡/);
  });
  await t.test('avaliações concorrentes reservam uma única decisão',async()=>{
   await seed('race');await request('race');const rec=await latest('race');
   const results=await Promise.all(['staff','arch'].map(id=>a.decide(db,guild,rec,id,'student')));
   assert.deepEqual(results.sort(),['closed','saved']);
  });
  await t.test('falha de cargos e interrupção entre Discord e Supabase',async()=>{
   const m=await seed('fail');await request('fail');
   const set=m.roles.set;m.roles.set=async()=>{throw {code:50013};};
   assert.equal(await decide('fail','student'),'failed');assert.equal((await latest('fail')).status,'pending');
   m.roles.set=set;
   const broken={query:(sql,args)=>sql.includes('SET status=$2')?Promise.reject(Error('offline')):query(sql,args)};
   await assert.rejects(a.decide(broken,guild,await latest('fail'),'arch','student'));
   assert.ok(m.roles.cache.has(r.STUDENT));
   assert.equal(await decide('fail','recover'),'saved');
   const final=await latest('fail');assert.equal(final.reviewer,'arch');
   const count=sent.length;await a.deliver(db,guild,{...final,result_message:null});assert.equal(sent.length,count);
  });
  await t.test('PD, saída e troca de ficha cancelam sem promover',async()=>{
   for(const id of ['pd','exit','old']){
    const m=await seed(id);await request(id);const rec=await latest(id);
    if(id==='pd')await life.retire(db,m,{character:rec.character_id,actor:'staff',reason:'RP'});
    if(id==='exit'){people.delete(id);await life.inspect(db,guild,id);}
    if(id==='old')await query('UPDATE corvo.characters SET character_id=gen_random_uuid() WHERE user_id=$1',[id]);
    assert.equal(await decide(id,'student'),'closed');
    const result=await latest(id);assert.equal(result.status,'cancelled');
    assert.ok(result.cancellation_reason);assert.ok(!m.roles.cache.has(r.STUDENT));
    assert.match(await lookup(id),/⚪/);
    assert.equal(channels.get(a.REQUEST).list.size,1);
    await a.deliver(db,guild,result);assert.ok(admin.list.get(rec.admin_message).components[0].components.every(c=>c.disabled));
   }
  });
 }finally{await conn.query('ROLLBACK');conn.release();await pool.end();}
});
