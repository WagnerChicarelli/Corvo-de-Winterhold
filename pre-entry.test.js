'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {PermissionFlagsBits:P}=require('discord.js');
const gate=require('./pre-entry'),reg=require('./registration'),roles=require('./exclusive-roles');
const {syncRoles}=require('./channel-roles');
test('pendência independe da hierarquia e respeita Staff e bots',()=>{
 for(const id of [roles.STUDENT,roles.PROFESSOR,roles.ARCH,roles.COUNCIL,roles.RESEARCHER,roles.MASTER,...roles.schools]){
  const m={roles:{cache:new Set([id])},user:{bot:false}};
  assert.ok(reg.pending(m));assert.ok(reg.pending(m,{stage:'draft'}));
  assert.ok(!reg.pending(m,{stage:'done'}));m.roles.cache.add(roles.STAFF);
  assert.ok(!reg.pending(m));m.roles.cache.delete(roles.STAFF);assert.ok(reg.pending(m));
  m.user.bot=true;assert.ok(!reg.pending(m));
 }
});

test('entrada, reinício, cadastro, PD e isenção alteram somente o cargo',async()=>{
 const writes=[],cache=new Set([roles.STUDENT,'lang']);
 const m={user:{bot:false},roles:{cache,add:async id=>{writes.push('+ '+id);cache.add(id);},
  remove:async id=>{writes.push('- '+id);cache.delete(id);}}};
 Object.defineProperty(m,'guild',{get(){throw Error('No channel access during registration');}});
 for(const stage of [null,null,'draft','done','done',null])await reg.mark(m,'pending',reg.pending(m,{stage}));
 cache.add(roles.STAFF);await reg.mark(m,'pending',reg.pending(m));
 assert.deepEqual(writes,['+ pending','- pending','+ pending','- pending']);
 assert.deepEqual([...cache],[roles.STUDENT,'lang',roles.STAFF]);
 assert.equal(gate.mark,reg.mark);
});
test('sincronização preserva membros, bot e regras manuais, sem substituir a lista',async()=>{
 const writes=[],rest={put:async(path,{body})=>writes.push({path,body})};
 const grant={type:0,id:'student',allow:[P.ViewChannel],deny:[P.SendMessages]};
 const current=[{id:'student',type:0,allow:'0',deny:'0'},
  {id:'player',type:1,allow:'1024',deny:'0'},{id:'bot',type:1,allow:'1024',deny:'0'},
  {id:'pending',type:0,allow:'0',deny:'1024'}];
 const initial=structuredClone(current);
 await syncRoles(rest,'school',current,[grant],'test');
 assert.deepEqual(current,initial);
 assert.deepEqual(writes,[{path:'/channels/school/permissions/student',body:{type:0,allow:'1024',deny:'2048'}}]);
 await syncRoles(rest,'school',[{id:'student',...writes[0].body}],[grant],'test');
 await assert.rejects(syncRoles(rest,'school',current,[{...grant,type:1}]));
 await assert.rejects(syncRoles(rest,'school',current,[{...grant,id:'player'}]));
 assert.equal(writes.length,1);
});
test('somente o módulo de cargos pode escrever nas permissões existentes',()=>{
 const fs=require('node:fs');
 for(const file of ['index','registration','member-audit','pre-entry','admission','exclusive-roles','character-lifecycle','language','permanent-death','announcements','calendar']){
  const code=fs.readFileSync(__dirname+'/'+file+'.js','utf8');
  assert.doesNotMatch(code,/channelPermission\(|permissionOverwrites\.(set|edit|create|delete)\(|patch\(Routes\.channel\(|type:\s*1,\s*(allow|deny):|corvo\.pre_entry/,file);
 }
});
