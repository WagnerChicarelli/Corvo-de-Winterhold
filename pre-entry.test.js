'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {PermissionFlagsBits:P}=require('discord.js');
const gate=require('./pre-entry'),reg=require('./registration'),roles=require('./exclusive-roles');
const entry='1581897827653787789';
test('pendência independe da hierarquia e respeita Staff e bots',()=>{
 for(const id of [roles.STUDENT,roles.PROFESSOR,roles.ARCH,roles.COUNCIL,roles.RESEARCHER,roles.MASTER,...roles.schools]){
  const m={roles:{cache:new Set([id])},user:{bot:false}};
  assert.ok(reg.pending(m));assert.ok(reg.pending(m,{stage:'draft'}));
  assert.ok(!reg.pending(m,{stage:'done'}));m.roles.cache.add(roles.STAFF);
  assert.ok(!reg.pending(m));m.roles.cache.delete(roles.STAFF);assert.ok(reg.pending(m));
  m.user.bot=true;assert.ok(!reg.pending(m));
 }
});
test('restrições persistem, restauram permissões individuais e voltam após PD',{skip:!process.env.AGENDA_TEST_DB},async()=>{
 const pool=process.env.AGENDA_TEST_DB==='supabase'?require('./db'):new (require('pg').Pool)({connectionString:process.env.AGENDA_TEST_DB});
 const conn=await pool.connect();
 try{
  await conn.query('BEGIN');
  const schema='test_gate_'+process.pid;
  const db={query:(sql,args)=>conn.query(sql.replace(/\bcorvo\b/g,schema).replaceAll('public.',schema+'.'),args)};
  await reg.migrate(db);await require('./announcements').migrate(db);
  await db.query("INSERT INTO public.corvo_canais_avisos(guild_id,pt,es) VALUES ('g','pt','es')");
  const channels=[entry,'pt','es','school','voice','category','admin'].map(id=>({id,type:id==='category'?4:id==='voice'?2:0,
   permission_overwrites:[{id:roles.PROFESSOR,type:0,allow:String(P.ViewChannel),deny:'0'}]}));
  channels[3].permission_overwrites.push({id:'u',type:1,allow:String(P.ViewChannel|P.SendMessages),deny:String(P.AddReactions)});
  channels[0].permission_overwrites.push({id:'u',type:1,allow:'0',deny:String(P.ViewChannel)});
  const original=structuredClone(channels);
  let edits=0,fail=true;
  function edit(route,opts){
   edits++;
   const id=route.split('/')[2],ch=channels.find(c=>c.id===id);
   if(fail&&id==='voice')throw Error('simulated');
   ch.permission_overwrites=ch.permission_overwrites.filter(o=>o.id!=='u');
   if(opts.body)ch.permission_overwrites.push(opts.body);
  }
  const guild={id:'g',client:{rest:{get:async()=>structuredClone(channels),put:edit,delete:edit}}};
  const sync=needed=>gate.apply(db,guild,new Set(needed?['u']:[]));
  await assert.rejects(sync(true));fail=false;
  await sync(true);const count=edits;await sync(true);assert.equal(edits,count);
  for(const ch of channels){
   const rule=ch.permission_overwrites.find(o=>o.id==='u');
   if(['pt','es'].includes(ch.id))assert.ok(!rule);
   else if(ch.id===entry)assert.ok(BigInt(rule.allow)&P.ReadMessageHistory);
   else assert.equal((P.ViewChannel|BigInt(rule.allow))&~BigInt(rule.deny),BigInt(rule.allow)&~P.ViewChannel);
  }
  await sync(false);assert.deepEqual(channels,original);
  await sync(true);assert.notDeepEqual(channels,original);
  await sync(false);assert.deepEqual(channels,original);
 }finally{await conn.query('ROLLBACK');conn.release();await pool.end();}
});
