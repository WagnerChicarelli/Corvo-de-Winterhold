'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {Events}=require('discord.js');
const {VISITOR,STAFF,STUDENT,SUSPENDED}=require('./exclusive-roles');
const {install}=require('./member-audit');
function fixture(){
 const listeners={},posts=[],adds=[];
 install({on:(key,fn)=>{assert.ok(!listeners[key]);listeners[key]=fn;}},'g');
 const m={id:'123',user:{username:'Luna',createdTimestamp:100000},joinedTimestamp:Date.now()-86400010,
  roles:{cache:new Map([['g',{id:'g',name:'everyone'}]]),add:async id=>adds.push(id)}};
 m.guild={id:'g',members:{fetch:async()=>m},channels:{fetch:async id=>({guild:m.guild,send:async p=>{
  assert.deepEqual(p.allowedMentions,{parse:[]});assert.ok(p.enforceNonce);
  posts.push({id,...p.embeds[0].toJSON()});
 }})}};
 return {m,posts,adds,join:()=>listeners[Events.GuildMemberAdd](m),leave:()=>listeners[Events.GuildMemberRemove](m)};
}
test('entrada única, sem retroativos ou menções, com Visitante',async()=>{
 const {join,posts,adds}=fixture();
 assert.deepEqual(posts,[]);
 await Promise.all([join(),join()]);
 assert.deepEqual(adds,[VISITOR]);assert.equal(posts.length,1);
 const p=posts[0];
 assert.equal(p.id,'1581914941080739963');assert.equal(p.color,0x57F287);
 assert.equal(p.description,'<@123> | Luna');assert.ok(p.timestamp);
 assert.equal(p.fields[1].value,'<t:100:F>');assert.equal(p.fields[2].value,'Atribuído');
});
test('saída usa cópia anterior à limpeza e admite retorno',async()=>{
 const {m,posts,leave,join}=fixture();
 m.roles.cache.set(STUDENT,{id:STUDENT,name:'Estudante'});
 const result=leave();m.roles.cache.clear();await result;await leave();
 assert.equal(posts.length,1);
 const p=posts[0];assert.equal(p.id,'1581915146647900310');assert.equal(p.color,0xED4245);
 assert.equal(p.fields[2].value,'Estudante');assert.equal(p.fields[4].value,'1 dia');
 assert.ok(p.timestamp);assert.match(p.fields[3].value,/^<t:/);
 m.joinedTimestamp=Date.now();await join();await leave();assert.equal(posts.length,3);
});
test('dados ausentes e falha de permissão não produzem sucesso fictício',async()=>{
 const {m,join,leave,posts}=fixture();
 m.partial=true;m.joinedTimestamp=null;m.user.createdTimestamp=null;
 m.roles.add=async()=>{throw {code:50013};};
 await join();await leave();
 assert.match(posts[0].fields[2].value,/Falha/);
 assert.ok(posts[1].fields.slice(1).every(f=>f.value==='Não disponível'));
});
test('preserva cargos, ignora bots e outros servidores',async()=>{
 for(const id of [VISITOR,STAFF,STUDENT,SUSPENDED]){
  const {m,join,adds,posts}=fixture();m.roles.cache.set(id,{id,name:'role'});
  await join();assert.equal(adds.length,0);assert.ok(posts[0].fields[2].value!=='Atribuído');
 }
 const {m,join,leave,posts,adds}=fixture();
 m.user.bot=true;await join();await leave();m.user.bot=false;m.guild.id='other';await join();await leave();
 assert.equal(posts.length+adds.length,0);
});
test('falha de canal não impede Visitante ou propaga erro de saída',async()=>{
 const {m,join,leave,adds}=fixture();m.guild.channels.fetch=async()=>{throw {code:50001};};
 await join();await leave();assert.deepEqual(adds,[VISITOR]);
});
