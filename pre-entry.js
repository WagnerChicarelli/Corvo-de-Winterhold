'use strict';
const {Routes,PermissionFlagsBits:P}=require('discord.js');
const ENTRY='1581897827653787789';
const view=P.ViewChannel,read=view|P.ReadMessageHistory;
const mask=id=>id===ENTRY?read:view;
const key=(user,channel)=>user+':'+channel;
const reason='Winterhold · Pré-entrada';
const rule=(ch,user)=>ch.permission_overwrites.find(o=>o.type===1&&o.id===user);
function change(ch,user,saved,restrict){
 const current=rule(ch,user),bits=mask(ch.id);
 const a=BigInt(current?.allow||0),d=BigInt(current?.deny||0);
 const allow=(a&~bits)|(restrict?(ch.id===ENTRY?read:0n):BigInt(saved.prior_allow));
 const deny=(d&~bits)|(restrict?(ch.id===ENTRY?0n:view):BigInt(saved.prior_deny));
 if(allow===a&&deny===d)return;
 if(!allow&&!deny)return null;
 return {id:user,type:1,allow:String(allow),deny:String(deny)};
}
async function apply(db,guild,pending,only){
 const g=guild.id,rest=guild.client.rest;
 const {rows:[news]}=await db.query('SELECT pt,es FROM public.corvo_canais_avisos WHERE guild_id=$1',[g]);
 if(!news?.pt||!news.es)throw Error('Missing announcement channels');
 const fetch=()=>rest.get(Routes.guildChannels(g));
 const list=await fetch();
 // Server hub (20) is not a permission-bearing channel. Threads inherit their parent.
 const channels=list.filter(c=>c.type!==20&&c.id!==news.pt&&c.id!==news.es);
 if(!channels.some(c=>c.id===ENTRY))throw Error('Missing registration channel');
 const {rows}=await db.query('SELECT * FROM corvo.pre_entry WHERE guild_id=$1',[g]);
 const saved=new Map(rows.map(r=>[key(r.user_id,r.channel_id),r]));
 const users=only?[only]:[...new Set([...pending,...rows.map(r=>r.user_id)])];
 const backups=[];
 const original=new Set(saved.keys());
 // Snapshot every child before a category change can propagate to it.
 for(const ch of channels)for(const user of pending){
  const k=key(user,ch.id);
  if(saved.has(k))continue;
  const o=rule(ch,user),bits=mask(ch.id);
  const row={user_id:user,channel_id:ch.id,prior_allow:String(BigInt(o?.allow||0)&bits),prior_deny:String(BigInt(o?.deny||0)&bits)};
  if(ch.parent_id&&original.has(key(user,ch.parent_id))&&
     !rows.some(r=>r.channel_id===ch.id)&&ch.id!==ENTRY&&row.prior_deny===String(view)&&
     JSON.stringify(o)===JSON.stringify(rule(list.find(c=>c.id===ch.parent_id)||{permission_overwrites:[]},user)))
   row.prior_deny='0'; // new child inherited an active category restriction
  backups.push(row);saved.set(k,row);
 }
 if(backups.length)await db.query(`INSERT INTO corvo.pre_entry
  SELECT $1,user_id,channel_id,prior_allow,prior_deny FROM jsonb_to_recordset($2::jsonb)
  AS x(user_id text,channel_id text,prior_allow text,prior_deny text) ON CONFLICT DO NOTHING`,[g,JSON.stringify(backups)]);
 const failed=new Set();
 async function update(ch){
  for(const user of users){
   const prior=saved.get(key(user,ch.id));
   if(!prior)continue;
   const body=change(ch,user,prior,pending.has(user));
   if(body===undefined)continue;
   const route=Routes.channelPermission(ch.id,user);
   try{
    if(body)await rest.put(route,{body,reason});
    else await rest.delete(route,{reason});
   }catch(e){
    if(!body&&e.code===10009)continue;
    failed.add(user);console.error('Pre-entry channel',ch.id,e.code||e.name);
   }
  }
 }
 async function batch(items){
  const queue=items.slice();
  await Promise.all(Array.from({length:8},async()=>{while(queue.length)await update(queue.shift());}));
 }
 const dirty=ch=>users.some(u=>{
  const row=saved.get(key(u,ch.id));
  return row&&change(ch,u,row,pending.has(u))!==undefined;
 });
 const parents=channels.filter(c=>c.type===4&&dirty(c));
 if(parents.length)await batch(parents);
 const current=parents.length?new Map((await fetch()).map(c=>[c.id,c])):null;
 await batch(channels.filter(c=>c.type!==4).map(c=>current?current.get(c.id):c).filter(c=>c&&dirty(c)));
 const released=users.filter(u=>!pending.has(u)&&!failed.has(u));
 if(released.length)await db.query('DELETE FROM corvo.pre_entry WHERE guild_id=$1 AND user_id=ANY($2::text[])',[g,released]);
 if(failed.size)throw Error('Incomplete pre-entry permissions');
}
async function serialized(db,guild,work){
 const args=['pre-entry:'+guild.id];
 await db.query('SELECT pg_advisory_lock(hashtextextended($1,0))',args);
 try{return await work();}
 finally{await db.query('SELECT pg_advisory_unlock(hashtextextended($1,0))',args);}
}
async function member(db,m,needed){
 if(!m.guild.client?.rest)return;
 return serialized(db,m.guild,()=>apply(db,m.guild,new Set(needed?[m.id]:[]),m.id));
}
async function scan(pool,guild){
 const reg=require('./registration');
 return reg.locked(pool,'pre-entry:'+guild.id,async db=>{
  const {members,records}=await reg.roster(guild,db);
  const pending=new Set(members.filter(m=>reg.pending(m,records.get(m.id))).map(m=>m.id));
  await apply(db,guild,pending);
  console.log('Pre-entry verified',pending.size);
 });
}
module.exports={joins:new WeakMap(),member,scan,apply,change};
