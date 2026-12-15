'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {Collection,PermissionFlagsBits:P}=require('discord.js');
const actions=require('./staff-actions'),pd=require('./permanent-death'),news=require('./announcements');
const roles=require('./exclusive-roles'),{run}=require('./i18n');
function actor(id){
 return {id:'actor',user:{bot:false},roles:{cache:new Set([id])},permissions:{has:()=>true}};
}
for(const [name,id] of Object.entries({Arquimago:roles.ARCH,Conselheiro:roles.COUNCIL,Professor:roles.PROFESSOR,Administrador:'admin',Estudante:roles.STUDENT})){
 test('PD recusa e aviso valida '+name+' sem Staff',async()=>{
  const m=actor(id);
  assert.ok(!actions.authorized(m));
  const guild={members:{fetch:async()=>({...m,joinedTimestamp:10})}};
  const allowed=[roles.ARCH,roles.COUNCIL].includes(id);
  assert.equal(news.canPublish(m),allowed);
  assert.equal(await news.publish(null,guild,{expires:0},{}),allowed?'staff.stale':'aviso.denied');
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
  assert.equal(news.definition().default_member_permissions,null);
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
test('criação idempotente, reaproveitamento e leitura pública',async()=>{
 const all=new Collection();
 const parentId='1581897814814887997';
 all.set(parentId,{type:4});
 const ch=(id,name)=>({id,name,parentId,type:0,setTopic:async()=>{},permissionOverwrites:{cache:new Map(),set:async()=>{}}});
 all.set('existing',ch('existing','📢・avisos'));
 let creates=0;
 const guild={id:'g',client:{user:{id:'bot'},rest:{put:async(route,{body})=>assert.equal(body.type,0)}},channels:{fetch:async()=>all,create:async opts=>{
  assert.ok(opts.permissionOverwrites.every(o=>o.type===0));
  const c=ch('new',opts.name);all.set(c.id,c);creates++;return c;
 }}};
 const ids=await news.ensureChannels(guild);
 assert.equal(ids.pt,'existing');
 assert.deepEqual(await news.ensureChannels(guild,ids),ids);assert.equal(creates,1);
 const perms=news.permissions(guild),rule=id=>perms.find(p=>p.id===id);
 assert.equal(perms.length,4);assert.ok(!rule('bot'));
 for(const id of [roles.STAFF,roles.ARCH,roles.COUNCIL])assert.ok(rule(id).allow.includes(P.SendMessages));
 assert.ok(rule('g').allow.includes(P.ViewChannel)&&rule('g').allow.includes(P.ReadMessageHistory));
 for(const p of [P.SendMessages,P.AddReactions,P.CreatePublicThreads,P.CreatePrivateThreads,P.SendMessagesInThreads])
  assert.ok(rule('g').deny.includes(p));
});
for(const key of ['pt','es'])test('boas-vindas '+key+' persistem, recuperam e atualizam sem duplicar',async()=>{
 let id,edits=0,pins=0,sends=0;
 const messages=new Collection();
 const ch={id:'c',guild:{id:'g'},client:{user:{id:'bot'}},messages:{fetch:async o=>{
  if(!o.message)return messages;
  if(!messages.has(o.message))throw {code:10008};
  return messages.get(o.message);
 }},send:async p=>{
  const m={author:{id:'bot'},id:String(++sends),embeds:[p.embeds[0].toJSON()],
   pin:async()=>{pins++;m.pinned=true;},edit:async()=>{edits++;}};
  messages.set(m.id,m);return m;
 }};
 const sync=()=>news.syncWelcome({query:async(sql,args)=>{assert.ok(sql.includes('welcome_'+key));id=args[1];}},ch,key,id);
 await sync();await sync();
 const m=messages.get(id),e=m.embeds[0];
 assert.ok(e.description.includes('<#1581897827653787789>')&&e.description.length<=4096);
 assert.ok(e.footer.text.includes(key==='pt'?'Português (Brasil)':'Español'));
 assert.equal(news.embed({titlePT:'a',titleES:'b',bodyPT:'c',bodyES:'d'},key).footer.text,e.footer.text);
 id=null;await sync();assert.equal(id,m.id);
 assert.deepEqual([sends,edits,pins],[1,0,1]);
 m.pinned=false;e.description='old';await sync();
 assert.deepEqual([sends,edits,pins],[1,1,2]);
 messages.clear();await sync();assert.equal(id,'2');
});
for(const role of [roles.STAFF,roles.ARCH,roles.COUNCIL])test('publicação e revalidação '+role,async()=>{
 let m=actor(role),saved=false;
 const guild={members:{fetch:async()=>m}};
 const db={query:async sql=>{if(sql.startsWith('INSERT'))saved=true;return {rows:[{mensagem_pt:'a',mensagem_es:'b'}]};}};
 const req={actor:m.id,expires:Date.now()+30000};
 assert.equal(await news.publish(db,guild,req,{}),'aviso.success');assert.ok(saved);
 m=actor(roles.PROFESSOR);saved=false;
 assert.equal(await news.publish(db,guild,req,{}),'aviso.denied');assert.ok(!saved);
});
