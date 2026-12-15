'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {Collection}=require('discord.js');
const lang=require('./language'),a=require('./agenda'),reg=require('./registration'),cal=require('./calendar'),roles=require('./exclusive-roles');
const {run,t,catalogs,command}=require('./i18n');
const ids={'pt-BR':'pt',es:'es'};
function member(){
 const cache=new Map([['student',{}]]);
 const m={guild:{id:'guild',members:{fetch:async()=>m}},id:'member',joinedTimestamp:10000,user:{bot:false},
  roles:{cache,add:async id=>cache.set(id,{}),remove:async id=>cache.delete(id)}};
 return m;
}
test('catálogos completos, fallback registrado e interpolação',()=>{
 assert.deepEqual(Object.keys(catalogs.es).sort(),Object.keys(catalogs['pt-BR']).sort());
 for(const key of Object.keys(catalogs.es)){
  assert.ok(catalogs.es[key]&&catalogs['pt-BR'][key]);
  const tokens=s=>(s.match(/\{\w+\}/g)||[]).sort();
  assert.deepEqual(tokens(catalogs.es[key]),tokens(catalogs['pt-BR'][key]));
 }
 const old=console.warn;let warnings=0;
 try{console.warn=()=>warnings++;assert.equal(t('language.required',{channel:123},'missing'),'Selecione primeiro seu idioma em <#123>.');assert.equal(warnings,1);}
 finally{console.warn=old;}
});
test('cargos e painel idempotentes, sem privilégios',async()=>{
 const cache=new Collection(),messages=new Collection();
 const guild={features:[],roles:{fetch:async()=>cache,create:async opts=>{
  assert.deepEqual(opts.permissions,[]);assert.ok(!opts.mentionable&&!opts.hoist);
  const role={id:String(cache.size+1),name:opts.name,editable:true,permissions:{bitfield:0n},color:0};
  cache.set(role.id,role);return role;
 }}};
 const first=await lang.ensureRoles(guild);
 assert.deepEqual(await lang.ensureRoles(guild,{portugues:first['pt-BR'],espanhol:first.es}),first);
 assert.equal(cache.size,2);
 const channel={client:{user:{id:'bot'}},messages:{fetch:async opts=>opts.message?messages.get(opts.message):messages},
  send:async body=>{
   const msg={id:'msg',author:{id:'bot'},components:[{components:[{customId:body.components[0].components[0].custom_id}]}],pin:async()=>{msg.pinned=true;}};
   assert.equal(messages.size,0);messages.set(msg.id,msg);return msg;
  }};
 assert.equal(await lang.ensurePanel(channel),'msg');
 assert.equal(await lang.ensurePanel(channel,'msg'),'msg');
 assert.equal(await lang.ensurePanel(channel),'msg');
});
test('isolamento acadêmico durante suspensão, promoção e troca de escola',()=>{
 for(const id of [roles.STUDENT,roles.SUSPENDED,roles.PROFESSOR,roles.LISTENER,...roles.schools,...roles.degrees]){
  const cache=new Map([[id,{id}],['lang',{id:'lang',name:'🌐・Español'}]]);
  assert.deepEqual([...roles.academicIds({roles:{cache}})],[id]);
 }
});
test('formulários, calendário e respostas privadas simultâneas',async()=>{
 const [pt,es]=await Promise.all(['pt-BR','es'].map(loc=>run(loc,async()=>{
  const i={user:{id:'1'},member:{roles:{cache:new Set()}},customId:'agenda:new',reply:async body=>{i.response=body;}};
  await a.handle(i,{},'g',()=>{});
  const view=await cal.week({query:async()=>({rows:[]})},'g',cal.monday(),a.schools);
  return [reg.modal(1).toJSON(),a.form().toJSON(),i.response,view,reg.mine({stage:'done',data:{nome:'Ágata',profissao:'Maga'}})];
 })));
 for(const result of [pt,es]){
  assert.equal(result[2].flags,64);
  assert.equal(result[4].embeds[0].fields[0].value,'Ágata');
 }
 assert.match(pt[0].title,/Identidade/);assert.match(es[0].title,/Identidad$/);
 assert.match(es[1].components[1].component.options[0].label,/Destrucción/);
 assert.match(es[2].content,/equipo académico/);assert.match(pt[2].content,/equipe acadêmica/);
 assert.match(es[3].embeds[0].description,/Lunes/);assert.doesNotMatch(es[3].embeds[0].description,/Segunda/);
});
test('painéis bilíngues, lembrete único e limites dos componentes',async()=>{
 const view=await run('both',()=>cal.week({query:async()=>({rows:[]})},'g',cal.monday(),a.schools));
 const notice=a.notice({tipo:'Lembrete',escola:'D',id:42,dados:{tema:'Luz',inicio:new Date(),professor:'p'}});
 assert.match(notice.embeds[0].title,/Lembrete.*Recordatorio/);
 assert.equal(notice.embeds.length,1);
 assert.match(view.embeds[0].description,/Segunda.*Lunes/);
 assert.match(lang.schoolPanel().embeds[0].title,/Escolha.*Elige/);
 assert.equal(lang.panel().embeds[0].title,'🌐 Qual é o seu idioma? / ¿Cuál es tu idioma?');
 function check(obj){
  if(!obj||typeof obj!=='object')return;
  for(const [k,v] of Object.entries(obj)){
   const limit={label:obj.type===18?45:80,custom_id:100,placeholder:100,title:obj.custom_id?45:256,description:4096}[k];
   if(limit)assert.ok(v.length<=limit,v);
   check(v);
  }
 }
 for(const langCode of ['pt-BR','es'])run(langCode,()=>check(JSON.parse(JSON.stringify([
  view,lang.panel(),lang.schoolPanel(),a.panel(),reg.panel(),reg.modal(1),reg.modal(2),a.form()
 ]))));
});
test('escolha e recuperação da preferência no PostgreSQL',{skip:!process.env.AGENDA_TEST_DB},async()=>{
 const pool=process.env.AGENDA_TEST_DB==='supabase'?require('./db'):new (require('pg').Pool)({connectionString:process.env.AGENDA_TEST_DB});
 const conn=await pool.connect();
 try{
  await conn.query('BEGIN');
  const schema='test_lang_'+process.pid;
  await conn.query('CREATE SCHEMA '+schema);
  const db={query:(q,args)=>conn.query(q.replaceAll('public.',schema+'.'),args)};
  await lang.migrate(db);await lang.migrate(db);
  const m=member(),read=()=>lang.preference(db,'guild','member');
  assert.ok(!lang.canInteract(await read(),m,ids));
  m.roles.cache.set('pt',{});
  await lang.reconcile(db,m,ids);
  assert.equal((await read()).locale,'pt-BR');
  assert.ok(lang.canInteract(await read(),m,ids));
  const add=m.roles.add;
  m.roles.add=async()=>{throw Error('network');};
  await assert.rejects(lang.choose(db,m,ids,'es',m.id));
  assert.ok((await read()).pendente);
  m.roles.add=add;
  await lang.reconcile(db,m,ids);
  assert.deepEqual([...m.roles.cache.keys()],['student','es']);
  m.roles.cache.delete('es');m.joinedTimestamp++;
  await lang.reconcile(db,m,ids);
  assert.ok(!m.roles.cache.has('es'));
  await lang.choose(db,m,ids,'es',m.id);
  m.roles.cache.delete('es');
  await lang.reconcile(db,m,ids,async()=>({admin:false}));
  assert.ok(m.roles.cache.has('es'));
  m.roles.cache.delete('es');
  await lang.reconcile(db,m,ids,async()=>({admin:true,actor:'admin'}));
  assert.equal((await read()).locale,null);
  assert.equal((await read()).alterado_por,'admin');
  await lang.reconcile(db,m,ids);
  assert.ok(!m.roles.cache.has('es'));
  m.roles.cache.set('pt',{});
  await lang.reconcile(db,m,ids,async()=>({admin:true,actor:'admin',added:'pt-BR'}));
  assert.equal((await read()).locale,'pt-BR');
 }finally{await conn.query('ROLLBACK');conn.release();await pool.end();}
});

test('menu e confirmação usam IDs estáveis e ignoram o idioma do cliente',()=>{
 const menu=lang.panel().components[0].components[0];
 assert.deepEqual(menu.options.map(o=>o.value),['pt-BR','es']);
 assert.match(t('language.changed',{},'es'),/¡Idioma actualizado!/);
 assert.match(t('language.changed',{},'pt-BR'),/Idioma atualizado!/);
 const m=member();m.roles.cache.set(ids.es,{});
 assert.ok(lang.canInteract({locale:'es',pendente:false},m,ids));
 assert.ok(!lang.canInteract(null,m,ids));
 assert.ok(!lang.canInteract({locale:'pt-BR'},m,ids));
 for(const flag of [true,false]){
  const guide=lang.roleGuide(flag);
  assert.ok(guide.fields.every(f=>f.value.length<=1024));
  assert.ok(JSON.stringify(guide).length<6000);
 }
});
test('localização nativa preserva nome original e opções',()=>{
 const {SlashCommandBuilder}=require('discord.js');
 const data=command(new SlashCommandBuilder().setName('cargo').setDescription(t('commands.roles'))
  .addSubcommand(s=>s.setName('adicionar').setDescription(t('commands.grant'))));
 assert.equal(data.name,'cargo');assert.equal(data.name_localizations['es-ES'],'rol');
 assert.equal(data.options[0].name_localizations['es-419'],'añadir');
});
test('auditoria identifica autor, alvo e cargo',async()=>{
 const m=member();
 m.client={user:{id:'corvo'}};
 m.guild.fetchAuditLogs=async()=>({entries:new Map([['event',{createdTimestamp:9000,executorId:'admin',targetId:m.id,
  changes:[{key:'$add',new:[{id:ids.es}]}]}]])});
 m.guild.members.fetch=async()=>({id:'admin',permissions:{has:()=>true}});
 assert.deepEqual(await lang.auditChange(m,ids,8000),{admin:true,actor:'admin',added:'es'});
});
