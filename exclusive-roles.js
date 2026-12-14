const institutional=['1581897775904202862','1581897783558803468','1581897785140314243','1581897785869869119','1581897788101369119'];
const PROFESSOR='1581897781981741157';
const degrees=['1581897792643932211','1581897798515687586','1581897801988702348','1581897805247553606','1581897806212370442'];
const schools=['1581897807164350544','1581897808120778803','1581897808703787222','1581897812596101120','1581897813296681152'];
const STAFF='1581897774822068396',ARCH='1581897775904202862',COUNCIL='1581897777217019964',CANDIDATE='1581897791112745080',VISITOR='1581897788101369119',AUDIT='1581922200166867106';
const exclusive=[...institutional,COUNCIL,PROFESSOR,...degrees,...schools,CANDIDATE];
const managed=new Set([...exclusive,STAFF]);
function resolve(before,after){
 const removed=new Set();
 const process=ids=>{const added=ids.filter(id=>after.has(id)&&!before.has(id));if(added.length===1)for(const id of ids)if(id!==added[0]&&after.has(id))removed.add(id);};
 process(institutional);process(degrees);process(schools);
 const newCouncil=!before.has(COUNCIL)&&after.has(COUNCIL);
 const newArch=!before.has(ARCH)&&after.has(ARCH);
 if(newCouncil&&after.has(ARCH))removed.add(ARCH);
 if(newArch&&after.has(COUNCIL))removed.add(COUNCIL);
 return [...removed];
}
function install(client,guildId){
 const queues=new Map();
 async function logRoleChanges(oldMember,newMember){
  const before=oldMember.roles.cache,after=newMember.roles.cache;
  const removed=[...before.keys()].filter(id=>id!==guildId&&!after.has(id));
  const added=[...after.keys()].filter(id=>id!==guildId&&!before.has(id));
  if(!removed.length&&!added.length)return;
  try{
   const ch=await client.channels.fetch(AUDIT);
   const who=newMember.user.tag+' (<@'+newMember.id+'>)';
   const avatar=newMember.user.displayAvatarURL({size:128});
   const base={author:{name:'Registro de cargos • '+newMember.user.tag,icon_url:avatar},description:'**Membro:** '+who+'\n**ID:** `'+newMember.id+'`',thumbnail:{url:avatar},timestamp:new Date().toISOString()};
   if(removed.length)await ch.send({embeds:[{...base,title:'🔴 Cargos removidos',color:0xe74c3c,fields:[{name:'Removidos',value:removed.map(id=>' <@&'+id+'>').join('\n').slice(0,1024)}]}],allowedMentions:{parse:[]}});
   if(added.length)await ch.send({embeds:[{...base,title:'🟢 Cargos adicionados',color:0x2ecc71,fields:[{name:'Adicionados',value:added.map(id=>' <@&'+id+'>').join('\n').slice(0,1024)}]}],allowedMentions:{parse:[]}});
   await ch.send({embeds:[{...base,title:'🟡 Atualização de cargos',color:0xf1c40f,fields:[{name:'Adicionados',value:added.length?added.map(id=>'<@&'+id+'>').join(', ').slice(0,1024):'Nenhum'},{name:'Removidos',value:removed.length?removed.map(id=>'<@&'+id+'>').join(', ').slice(0,1024):'Nenhum'}]}],allowedMentions:{parse:[]}});
  }catch(e){console.error('Role change log failed:',e.code||e.name);}
 }
 client.on('guildMemberUpdate',(old,m)=>{
  if(m.guild.id!==guildId||m.user.bot)return;
  const before=new Set(old.roles.cache.keys()),after=new Set(m.roles.cache.keys());
  logRoleChanges(old,m).catch(()=>{});
  const gainedStaff=!before.has(STAFF)&&after.has(STAFF),lostStaff=before.has(STAFF)&&!after.has(STAFF);
  const changed=exclusive.some(id=>before.has(id)!==after.has(id))||before.has(COUNCIL)!==after.has(COUNCIL)||before.has(STAFF)!==after.has(STAFF);
  if(!changed)return;
  const key=m.id;
  const task=(queues.get(key)||Promise.resolve()).then(async()=>{
   const fresh=await m.guild.members.fetch({user:key,force:true});
   const hasStaff=fresh.roles.cache.has(STAFF);
   let remove=[];
   if(hasStaff)remove=exclusive.filter(id=>fresh.roles.cache.has(id));
   else remove=resolve(before,new Set(fresh.roles.cache.keys()));
   remove=[...new Set(remove)].filter(id=>fresh.roles.cache.has(id)&&id!==STAFF);
   const add=lostStaff&&!hasStaff&&!fresh.roles.cache.has(VISITOR)?[VISITOR]:[];
   if(remove.length)await fresh.roles.remove(remove,'Corvo: enforce role compatibility');
   if(add.length)await fresh.roles.add(add,'Corvo: visitor after Staff removal');
  }).catch(e=>console.error('Role compatibility failed:',e.code||e.name));
  queues.set(key,task);task.finally(()=>{if(queues.get(key)===task)queues.delete(key);});
 });
}
module.exports={institutional,degrees,schools,exclusive,managed,resolve,install,STAFF,ARCH,COUNCIL,PROFESSOR,CANDIDATE,VISITOR};
