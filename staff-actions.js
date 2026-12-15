'use strict';
const {randomUUID}=require('node:crypto');
const {MessageFlags}=require('discord.js');
const {STAFF}=require('./exclusive-roles');
const {t}=require('./i18n');
const quiet={parse:[]};
const privateReply={flags:MessageFlags.Ephemeral,allowedMentions:quiet};
const authorized=m=>!!m&&!m.user.bot&&m.roles.cache.has(STAFF);
const pending=new Map();
function open(kind,actor,data,now=Date.now()){
 const id=randomUUID();
 const entry={...data,id,kind,actor,expires:now+180000};
 pending.set(id,entry);
 setTimeout(()=>pending.delete(id),180000).unref();
 return entry;
}
function claim(kind,id,actor,now=Date.now()){
 const req=pending.get(id);
 if(!req||req.kind!==kind||req.actor!==actor)return null;
 pending.delete(id);
 return req.expires>now?req:null;
}
function revoke(actor){
 for(const [key,item] of pending)if(item.actor===actor)pending.delete(key);
}
function buttons(req){
 const prefix=req.kind+':'+req.id+':';
 return [{type:1,components:[
  {type:2,custom_id:prefix+'yes',style:req.kind==='pd'?4:1,label:t(req.kind+'.confirm')},
  {type:2,custom_id:prefix+'no',style:2,label:t('common.cancel')}
 ]}];
}
async function result(i,key){
 return i.editReply({content:t(key),embeds:[],components:[],allowedMentions:quiet});
}
async function guard(i,check=authorized,denied='staff.denied'){
 const m=await i.guild.members.fetch({user:i.user.id,force:true});
 if(check(m))return true;
 revoke(i.user.id);
 if(i.deferred)await result(i,denied);
 else await i.reply({...privateReply,content:t(denied)});
 return false;
}
async function once(channel,embed,tag){
 const {findMessage}=require('./registration');
 const previous=await findMessage(channel,m=>m.embeds[0]?.footer?.text.endsWith(tag));
 if(previous)return previous.id;
 const {createHash}=require('node:crypto');
 const nonce=createHash('sha256').update(tag).digest('hex').slice(0,24);
 const sent=await channel.send({allowedMentions:quiet,nonce,enforceNonce:true,
  embeds:[{...embed,footer:{text:embed.footer.text+' · '+tag}}]});
 return sent.id;
}
function listen(client,g,kind,handle){
 client.on('localizedInteraction',i=>{
  if(i.guildId!==g||!(i.commandName===kind||i.customId?.startsWith(kind+':')))return;
  handle(i).catch(async e=>{
   console.error(kind,e.code||e.name);
   if(i.deferred)await result(i,'common.error').catch(()=>{});
   else if(!i.replied)await i.reply({...privateReply,content:t('common.error')}).catch(()=>{});
  });
 });
}
module.exports={quiet,privateReply,authorized,open,claim,revoke,buttons,result,guard,once,listen};
