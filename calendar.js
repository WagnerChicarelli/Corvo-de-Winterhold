'use strict';
const {t,run}=require('./i18n');
const {syncRoles}=require('./channel-roles');
const {Routes, PermissionFlagsBits:P, MessageFlags, escapeMarkdown}=require('discord.js');
const category='1581897858859147396', staff='1581897774822068396';
const name='📅・calendário-acadêmico', prefix='week:';
const day=86400000;
const date=t=>new Date(t).toISOString().slice(0,10).split('-').reverse().join('/');
function monday(now=Date.now()){
 const local=Math.floor((+now-3*3600000)/day);
 return local-(local+3)%7;
}
function permissions(parent,pendingRole){
 const blocked=P.SendMessages|P.AddReactions|P.CreatePublicThreads|P.CreatePrivateThreads|P.SendMessagesInThreads;
 const entries=new Map(parent.permission_overwrites.filter(o=>o.type===0&&o.id!==pendingRole).map(o=>[o.id,o]));
 for(const [id,type] of [[parent.guild_id,0],[staff,0]])
  if(!entries.has(id))entries.set(id,{id,type,allow:'0',deny:'0'});
 return [...entries.values()].map(({id,type,allow,deny})=>{
  const write=id===staff;
  const grant=write?P.ViewChannel|P.ReadMessageHistory|P.SendMessages:P.ReadMessageHistory;
  return {id,type,allow:String((BigInt(allow)&~blocked)|grant),
   deny:String((BigInt(deny)|(write?0n:blocked))&~grant)};
 });
}
async function week(db,guild,start,schools,page=0){
 const days=['monday','tuesday','wednesday','thursday','friday','saturday','sunday'].map(d=>t('calendar.'+d));
 const from=start*day+3*3600000;
 const {rows}=await db.query(
  'SELECT inicio,tema,escola,professor FROM public.corvo_aulas WHERE guild_id=$1 AND NOT cancelada AND inicio >= $2 AND inicio < $3 ORDER BY inicio,id',
  [guild,new Date(from),new Date(from+days.length*day)]);
 const pages=[''];
 function append(text){
  if(pages.at(-1).length+text.length>3850)pages.push('');
  pages[pages.length-1]+=text;
 }
 for(let d=0;d<days.length;d++){
  const heading='\n**'+days[d]+' · '+date((start+d)*day).slice(0,5)+'**\n';
  const lessons=rows.filter(a=>Math.floor((a.inicio-from)/day)===d);
  if(!lessons.length)append(heading+t('calendar.emptyDay')+'\n');
  lessons.forEach((a,j)=>{
   const time=new Date(+a.inicio-3*3600000).toISOString().slice(11,16);
   const line='**'+time+'** · '+t('agenda.school.'+a.escola)+' · '+escapeMarkdown(a.tema.replace(/\s+/g,' '))+' · <@'+a.professor+'>\n';
   append((!j||pages.at(-1).length+line.length>3850?heading:'')+line);
  });
 }
 page=Math.min(page,pages.length-1);
 const button=(label,target,p=0)=>({type:2,style:2,label,custom_id:prefix+target+':'+p});
 const buttons=[button(t('calendar.previous'),start-days.length),button(t('calendar.current'),'now'),button(t('calendar.next'),start+days.length)];
 if(page)buttons.push(button(t('calendar.page'),start,page-1));
 if(page+1<pages.length)buttons.push(button(t('calendar.more'),start,page+1));
 return {embeds:[{title:t('calendar.title')+' · '+date(start*day)+' a '+date((start+days.length-1)*day),
  description:pages[page].trim(),color:0x5865f2,footer:{text:t('calendar.footer')+
   (pages.length>1?t('calendar.pageLabel')+(page+1)+' de '+pages.length:'')}}],
  components:[{type:1,components:buttons}],allowed_mentions:{parse:[]}};
}
async function publish(rest,guild,bot,db,body){
 const channels=await rest.get(Routes.guildChannels(guild));
 const parent=channels.find(c=>c.id===category&&c.type===4);
 if(!parent)throw Error('Categoria ausente');
 const {rows:[config]}=await db.query('SELECT role_id FROM corvo.registration_config WHERE guild_id=$1',[guild]);
 const overwrites=permissions({...parent,guild_id:guild},config?.role_id);
 let ch=channels.find(c=>c.parent_id===category&&c.name===name&&c.type===0);
 if(!ch)ch=await rest.post(Routes.guildChannels(guild),{body:{name,type:0,parent_id:category,permission_overwrites:overwrites}});
 else await syncRoles(rest,ch.id,ch.permission_overwrites,overwrites,'Winterhold · calendário');
 const {rows:[saved]}=await db.query('SELECT mensagem FROM public.corvo_painel WHERE canal=$1',[ch.id]);
 let msg,edited=false;
 if(saved){
  try{msg=await rest.get(Routes.channelMessage(ch.id,saved.mensagem));}
  catch(e){if(e.code!==10008)throw e;}
 }
 // Recover a post even if the prior process stopped before committing its ID.
 if(!msg)msg=(await rest.get(Routes.channelMessages(ch.id),{query:new URLSearchParams({limit:'100'})}))
  .find(m=>m.author.id===bot&&m.components[0]?.components[0]?.custom_id?.startsWith(prefix));
 if(!msg)msg=await rest.post(Routes.channelMessages(ch.id),{body:{...body,flags:MessageFlags.SuppressNotifications}});
 else {
  const a=msg.embeds[0],b=body.embeds[0];
  const keys=m=>m.components.flatMap(r=>r.components.map(c=>c.custom_id+' '+c.label)).join('|');
  if(a?.title!==b.title||a.description!==b.description||a.footer?.text!==b.footer.text||keys(msg)!==keys(body)){
   await rest.patch(Routes.channelMessage(ch.id,msg.id),{body});
   edited=true;
  }
 }
 if(saved?.mensagem!==msg.id)await db.query('INSERT INTO public.corvo_painel(canal,mensagem) VALUES($1,$2) ON CONFLICT(canal) DO UPDATE SET mensagem=excluded.mensagem',[ch.id,msg.id]);
 return {channel:ch.id,message:msg.id,edited};
}
async function navigate(i,pool,guild,schools){
 const [,target,page]=i.customId.split(':');
 if(i.message.flags.has(MessageFlags.Ephemeral))await i.deferUpdate();
 else await i.deferReply({flags:MessageFlags.Ephemeral});
 const body=await week(pool,guild,target==='now'?monday():Number(target),schools,Number(page));
 await i.editReply({embeds:body.embeds,components:body.components,allowedMentions:{parse:[]}});
}
function install(client,guild,pool,schools,transaction){
 let pending;
 let running=false,again=false,last='',checked=0,ready=false;
 client.on('localizedInteraction',i=>{
  if(i.guildId===guild&&i.isButton()&&i.customId.startsWith(prefix))
   navigate(i,pool,guild,schools).catch(e=>console.error('Calendário: consulta',e.code||e.name));
 });
 async function refresh(onEdit){
  if(onEdit)pending=onEdit;
  if(running){again=true;return;}
  running=true;
  let notify;
  try{
   const result=await transaction(pool,async db=>{
    await db.query('SELECT pg_advisory_xact_lock(99261572)');
    notify=pending;pending=undefined;
    const body=await run('both',()=>week(db,guild,monday(),schools));
    const key=JSON.stringify(body);
    if(key===last&&Date.now()-checked<300000)return;
    const publication=await publish(client.rest,guild,client.user.id,db,body);
    last=key;checked=Date.now();
    return publication;
   });
   ready=true;
   if(result?.edited&&notify)void notify().catch(e=>console.error("Calendário: menção",e.code||e.name));
  }catch(e){pending??=notify;ready=false;last='';console.error('Calendário: publicação',e.code||e.message);}
  finally{running=false;if(again){again=false;void refresh();}}
 }
 return {refresh,ready:()=>ready};
}
module.exports={install,permissions,week,monday,publish,navigate};
