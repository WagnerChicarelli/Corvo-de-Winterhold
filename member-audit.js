'use strict';
const {EmbedBuilder,Events,escapeMarkdown}=require('discord.js');
const {createHash}=require('node:crypto');
const {VISITOR,needsVisitor}=require('./exclusive-roles');
const ENTRY='1581914941080739963',EXIT='1581915146647900310';
const missing='Não disponível';
const stamp=ms=>Number.isFinite(ms)?'<t:'+Math.floor(ms/1000)+':F>':missing;
function snapshot(m,now){
 const joined=m.joinedTimestamp;
 return {id:m.id,user:m.user?.username,created:m.user?.createdTimestamp,joined,now,
  roles:m.partial||!m.roles?.cache?null:[...m.roles.cache.values()]
   .filter(r=>r.id!==m.guild.id).map(r=>escapeMarkdown(r.name))};
}
function roleFields(roles){
 const chunks=[];
 let text='';
 for(const name of roles||[]){
  if(text.length+name.length+2>1024){chunks.push(text);text='';}
  text+=(text?', ':'')+name;
 }
 chunks.push(text||(roles?'Nenhum':missing));
 let budget=5400;
 return chunks.flatMap((value,i)=>{
  if(budget<=0)return [];
  if(value.length>budget)value=value.slice(0,budget-1)+'…';
  budget-=value.length;
  return [{name:i?'Cargos (continuação)':'Cargos',value}];
 });
}
function panel(data,visitor){
 const entry=visitor!==undefined;
 const {id,user,created,joined,now,roles}=data;
 const days=Number.isFinite(joined)&&now>=joined?Math.floor((now-joined)/86400000):null;
 const embed=new EmbedBuilder().setTitle(entry?'🟢 Entrada de membro':'🔴 Saída de membro')
  .setColor(entry?0x57F287:0xED4245).setTimestamp(now)
  .setDescription('<@'+id+'> | '+(user?escapeMarkdown(user):missing))
  .addFields({name:'ID',value:id},{name:'Conta criada',value:stamp(created)});
 if(entry)return embed.addFields({name:'Cargo Visitante',value:visitor});
 return embed.addFields(...roleFields(roles),{name:'Entrada no servidor',value:stamp(joined)},
  {name:'Permanência',value:days===null?missing:days+(days===1?' dia':' dias')});
}
async function visitorStatus(m){
 try{
  await require('./pre-entry').joins.get(m);
  const fresh=await m.guild.members.fetch({user:m.id,force:true});
  if(m.joinedTimestamp!=null&&fresh.joinedTimestamp!==m.joinedTimestamp)return missing;
  if(fresh.roles.cache.has(require('./exclusive-roles').PENDING))return 'Aguardando registro';
  if(fresh.roles.cache.has(VISITOR))return 'Já atribuído';
  if(!needsVisitor(fresh.roles.cache))
   return 'Não atribuído (cargo incompatível)';
  await fresh.roles.add(VISITOR,'Corvo · Entrada no servidor');
  return 'Atribuído';
 }catch(e){
  console.error('Visitor assignment',e.code||e.name);
  return e.code===50013?'Falha na atribuição (permissões insuficientes)':missing;
 }
}
function install(client,g){
 const recent=new Map();
 async function handle(m,entry){
  if(m.guild.id!==g||m.user?.bot)return;
  const now=Date.now(),event=entry?'join':'leave';
  const key=event+':'+m.id+':'+(m.joinedTimestamp??'unknown');
  const last=recent.get(m.id);
  if(last?.event===event&&(last.key===key||m.joinedTimestamp==null))return;
  const current={event,key};
  recent.set(m.id,current);
  setTimeout(()=>{if(recent.get(m.id)===current)recent.delete(m.id);},60000).unref();
  const status=entry?visitorStatus(m):undefined;
  const data=snapshot(m,now);
  const embed=panel(data,await status);
  const channel=await m.guild.channels.fetch(entry?ENTRY:EXIT);
  if(channel?.guild.id!==g)throw Error('Invalid audit channel');
  const nonce=createHash('sha256').update(key).digest('hex').slice(0,24);
  await channel.send({embeds:[embed],allowedMentions:{parse:[]},nonce,enforceNonce:true});
 }
 const log=e=>console.error('Member audit',e.code||e.name);
 client.on(Events.GuildMemberAdd,m=>handle(m,true).catch(log));
 client.on(Events.GuildMemberRemove,m=>handle(m,false).catch(log));
}
module.exports={install};
