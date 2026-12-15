'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {Collection,PermissionFlagsBits:P}=require('discord.js');
const actions=require('./staff-actions'),pd=require('./permanent-death'),news=require('./announcements');
const roles=require('./exclusive-roles'),{run}=require('./i18n');
function actor(id){
 return {id:'actor',user:{bot:false},roles:{cache:new Set([id])},permissions:{has:()=>true}};
}
for(const [name,id] of Object.entries({Arquimago:roles.ARCH,Conselheiro:roles.COUNCIL,Professor:roles.PROFESSOR,Administrador:'admin',Estudante:roles.STUDENT})){
 test('PD e aviso recusam '+name+' sem Staff',async()=>{
  const m=actor(id);
  assert.ok(!actions.authorized(m));
  const guild={members:{fetch:async()=>({...m,joinedTimestamp:10})}};
  assert.equal(await news.publish(null,guild,{},{}),'staff.denied');
  assert.equal(await pd.execute(null,guild,{actor:m.id,target:m.id,joined:10}),'staff.denied');
 });
}
for(const kind of ['pd','aviso']){
 test(kind+' valida autor, expiração, cancelamento, perda de Staff e clique duplicado',()=>{
  assert.ok(actions.authorized(actor(roles.STAFF)));
  const open=()=>actions.open(kind,'owner',{},100);
  const req=open();
  assert.ok(!actions.claim(kind,req.id,'other',110));
  assert.equal(actions.claim(kind,req.id,'owner',110),req);
  assert.ok(!actions.claim(kind,req.id,'owner',111));
  assert.ok(!actions.claim(kind,open().id,'owner',180101));
  const cancelled=open();
  const cancel=actions.buttons(cancelled)[0].components[1];
  assert.ok(cancel.custom_id.endsWith(':no'));
  actions.claim(kind,cancelled.id,'owner',120);
  assert.ok(!actions.claim(kind,cancelled.id,'owner',123));
  const lost=open();actions.revoke('owner');
  assert.ok(!actions.claim(kind,lost.id,'owner',115));
 });
}
test('bot, personagem antigo e troca de vínculo são recusados',async()=>{
 for(const target of [null,{user:{bot:true}},{user:{bot:false},joinedTimestamp:20}]){
  const guild={members:{fetch:async()=>target||Promise.reject({code:10007,status:404})}};
  if(target)Object.assign(target,{id:'m',joinedTimestamp:20});
  assert.equal(await pd.execute(null,guild,{target:'m',joined:10}),'pd.missing');
 }
});
test('formulários, prévia, identificação, idioma e limites Discord',()=>{
 for(const code of ['pt-BR','es'])run(code,()=>{
  const form=news.form('id').toJSON();
  assert.equal(form.components.length,4);
  assert.ok(form.components.every(c=>c.label.length<=45&&c.component.required));
  assert.equal(news.definition().default_member_permissions,'0');
  assert.equal(pd.definition().default_member_permissions,'0');
  assert.ok(pd.definition().options.every(o=>o.required));
  const view=pd.preview({data:{nome:'Luna',raca:'Nord'}},{target:'m',reason:'Morte em RP'});
  assert.equal(view.fields[3].value,'Morte em RP');
  assert.match(view.title,code==='es'?/MUERTE/:/CONFIRMAÇÃO/);
  const data={titlePT:'*'.repeat(100),titleES:'*'.repeat(100),bodyPT:'P'.repeat(2300),bodyES:'E'.repeat(2300)};
  const pair=['pt','es'].map(key=>news.embed(data,key));
  assert.ok(JSON.stringify(pair).length<6000);
  assert.match(pair[0].description,/PPP/);assert.match(pair[1].description,/EEE/);
 });
});
test('criação idempotente, reaproveitamento e leitura por idioma',async()=>{
 const all=new Collection();
 const parentId='1581897814814887997';
 all.set(parentId,{type:4});
 const ch=(id,name)=>({id,name,parentId,type:0,permissionOverwrites:{cache:new Map(),set:async()=>{}}});
 all.set('existing',ch('existing','📢・avisos'));
 let creates=0;
 const guild={id:'g',client:{user:{id:'bot'}},channels:{fetch:async()=>all,create:async opts=>{
  const c=ch('new',opts.name);all.set(c.id,c);creates++;return c;
 }}};
 const langs={pt:'pt',es:'es'};
 const ids=await news.ensureChannels(guild,langs);
 assert.equal(ids.pt,'existing');
 assert.deepEqual(await news.ensureChannels(guild,langs,ids),ids);assert.equal(creates,1);
 for(const [own,other] of [['pt','es'],['es','pt']]){
  const perms=news.permissions(guild,own,other),rule=id=>perms.find(p=>p.id===id);
  for(const id of ['g',other])assert.ok(rule(id).deny.includes(P.ViewChannel));
  for(const id of ['bot',roles.STAFF])assert.ok(rule(id).allow.includes(P.SendMessages));
  assert.ok(rule(own).allow.includes(P.ViewChannel)&&rule(own).allow.includes(P.ReadMessageHistory));
  for(const p of [P.SendMessages,P.AddReactions,P.CreatePublicThreads,P.CreatePrivateThreads,P.SendMessagesInThreads])
   assert.ok(rule(own).deny.includes(p));
 }
});
