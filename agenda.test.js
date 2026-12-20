const test=require('node:test');
const assert=require('node:assert/strict');
const a=require('./agenda');
const roles=new Set(['1581897781981741157']);
test('Brasília, data inválida e passado',()=>{
 assert.equal(a.parse('29/02/2028','23:30',0).toISOString(),'2028-03-01T02:30:00.000Z');
 for(const [d,t] of [['31/04/2030','10:00'],['01/05/2030','24:00'],['01/01/2000','10:00']])
  assert.throws(()=>a.parse(d,t,Date.UTC(2026,0,1)));
});
test('painel, cinco escolas e formulário de edição',()=>{
 assert.equal(a.panel().components[0].toJSON().components.length,2);
 const modal=a.form({id:'1',versao:2,tema:'Luz',escola:'R',inicio:new Date('2030-01-01T01:00Z')}).toJSON();
 assert.equal(modal.components.length,4);
 const choices=modal.components[1].component.options;
 assert.equal(choices.length,5);
 assert.deepEqual(choices.filter(c=>c.default).map(c=>c.value),['R']);
 assert.equal(modal.components[2].component.value,'31/12/2029');
 assert.equal(modal.components[3].component.value,'22:00');
});
test('permissões e menções',()=>{
 assert.ok(a.allowed(roles,'1','1'));
 assert.ok(!a.allowed(roles,'1','2'));
 assert.ok(a.allowed(new Set(['1581897774822068396']),'1','2'));
 assert.ok(!a.allowed(new Set([...roles,'1581897789636354229']),'1','1'));
 assert.ok(!a.allowed(new Set(),'1'));
 for(const [escola,[,channel,role]] of Object.entries(a.schools)){
  assert.ok(channel);
  const msg=a.notice({id:'8',escola,tipo:'Agendada',dados:{tema:'@everyone',inicio:new Date(),professor:'2'}});
  assert.deepEqual(msg.allowedMentions,{parse:[],roles:[role]});
 }
});
test('ciclo de aula com PostgreSQL e envio simulado',{skip:!process.env.AGENDA_TEST_DB},async t=>{
 const pool=require('./test-db').testPool();
 const db=await pool.connect();
 try{
  await db.query('BEGIN');
  // Isolate all test objects from live tables, including delivery jobs.
  const schema='teste_corvo_'+process.pid;
  await db.query('CREATE SCHEMA '+schema);
  const query=(sql,args)=>db.query(sql.replaceAll('public.',schema+'.'),args);
  const client={query:(sql,args)=>query(({BEGIN:'SAVEPOINT op',COMMIT:'RELEASE SAVEPOINT op',ROLLBACK:'ROLLBACK TO SAVEPOINT op'})[sql]||sql,args),release(){}};
  const api={query,connect:async()=>client};
  await a.migrate(api);
  await a.migrate(api);
  const data={tema:'Teste',escola:'D',inicio:new Date(Date.now()+3600000)};
  const ctx={guild:'fake',actor:'1',roles,id:'0',version:'0',data};
  const saved=await a.change(api,ctx);
  const notices=[];
  let permitted=false;
  const clientDiscord={channels:{fetch:async id=>{
   assert.equal(id,'1582171501237374976');
   return {guildId:'fake',guild:{members:{me:{}}},permissionsFor:()=>({has:bits=>permitted&&bits.includes('MentionEveryone')}),
    send:async body=>({id:String(notices.push(body))})};
  }}};
  const ping=lesson=>a.notifyCalendar(api,clientDiscord,'fake',lesson);
  await assert.rejects(ping(saved),/permissão/);
  permitted=true;
  await Promise.all([ping(saved),ping(saved)]);
  assert.equal(notices.length,1);
  assert.equal(notices[0].content,'@here');
  assert.deepEqual(notices[0].allowedMentions,{parse:['everyone']});
  assert.deepEqual(notices[0].embeds,a.notice({tipo:'Agendada',escola:'D',dados:saved}).embeds);
  const same=await a.change(api,{...ctx,id:saved.id,version:1});
  assert.ok(same.unchanged);await ping(same);
  assert.equal(notices.length,1);
  const cal=require('./calendar');
  const read=async()=> (await cal.week(api,'fake',cal.monday(data.inicio),a.schools)).embeds[0].description;
  assert.match(await read(),/Teste/);
  const log=[];
  const send=async(ch,msg)=>log.push([ch,msg.embeds[0].title]);
  const next=()=>a.deliver(api,ctx.guild,send);
  await assert.rejects(a.change(api,ctx),{code:'23505'});
  assert.equal((await a.list(api,'fake','1',roles,0)).components.length,1);
  assert.ok(await next());assert.ok(!await next());
  const edit={...ctx,id:saved.id,version:1,data:{...data,escola:'I'}};
  const edited=await a.change(api,edit);
  await ping(edited);await ping(edited);
  assert.equal(notices.length,2);
  assert.match(notices[1].embeds[0].title,/atualizada/);
  assert.notEqual(notices[0].nonce,notices[1].nonce);
  await assert.rejects(a.change(api,edit),/mudou/);
  assert.match(await read(),/Ilusão/);
  await next();await next();
  assert.deepEqual(log.map(x=>x[0]),['D','D','I'].map(k=>a.schools[k][1]));
  await query("UPDATE public.corvo_avisos SET enviar=now() WHERE tipo='Lembrete'");
  assert.ok(await next());assert.ok(!await next());
  assert.match(log.at(-1)[1],/Lembrete/);
  const cancelled=await a.change(api,{...edit,version:2,data:null});
  await ping(cancelled);await ping(edited);
  assert.equal(notices.length,3);
  assert.match(notices[2].embeds[0].title,/cancelada/);
  assert.ok(notices.every(m=>m.enforceNonce&&m.content==='@here'));
  assert.ok(await next());assert.ok(!await next());
  assert.match(log.at(-1)[1],/cancelada/);
  assert.equal((await a.list(api,'fake','1',roles,0)).components.length,0);
  assert.doesNotMatch(await read(),/Teste/);
  const deleted=[];
  const cleanup=()=>a.cleanupCalendar(api,{user:{id:'bot'},channels:{fetch:async()=>({guildId:'fake',messages:{
   fetch:async({message:id})=>{
    if(id==='2')throw {code:10008};
    return {author:{id:id==='other'?'other':'bot'},content:'@here',embeds:[{}],components:id==='panel'?[{}]:[],delete:async()=>deleted.push(id)};
   }
  }})}},'fake');
  assert.equal(await cleanup(),false);
  await query("UPDATE public.corvo_aulas SET inicio=now()-interval '1 minute',avisos_calendario=avisos_calendario||ARRAY['other','panel'] WHERE id=$1",[saved.id]);
  assert.ok(await cleanup());assert.deepEqual(deleted,['1','3']);
  assert.equal(await cleanup(),false);
  let sent=0;
  const channel={id:'fake',messages:{fetch:async id=>assert.equal(id,'10')},send:async()=>{sent++;return {id:'10'}}};
  await a.ensurePanel(api,channel);await a.ensurePanel(api,channel);
  assert.equal(sent,1);
  await t.test('sábado e domingo completos em Brasília, sem incluir a próxima segunda',async()=>{
   const start=cal.monday()+14;
   const from=start*86400000+10800000;
   for(const [tema,offset] of [['Sabado',5*86400000],['Domingo',7*86400000-60000],['Segunda',7*86400000]]){
    await a.change(api,{...ctx,data:{...data,tema,inicio:new Date(from+offset)}});
   }
   const text=(await cal.week(api,'fake',start,a.schools)).embeds[0].description;
   assert.match(text,/Sábado.*\n.*00:00.*Sabado/);
   assert.match(text,/Domingo.*\n.*23:59.*Domingo/);
   assert.ok(!text.includes(' · Segunda · '));
   assert.ok((await cal.week(api,'fake',start+7,a.schools)).embeds[0].description.includes(' · Segunda · '));
  });
 }finally{await db.query('ROLLBACK');db.release();await pool.end();}
});
