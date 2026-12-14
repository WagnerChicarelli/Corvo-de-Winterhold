const institutional=['1581897775904202862','1581897783558803468','1581897785140314243','1581897785869869119','1581897788101361774'];
const PROFESSOR='1581897781981741157';
const degrees=['1581897792643932211','1581897798515687586','1581897801988702348','1581897805247553606','1581897806212370442'];
const schools=['1581897807164350544','1581897808120778803','1581897808703787222','1581897812596101120','1581897813296681152'];
const LISTENER='1581897785869869119';
const STUDENT='1581897785140314243',NOVICE='1581897806212370442';
const SUSPENDED='1581897789636354229';
const STAFF='1581897774822068396',ARCH='1581897775904202862',COUNCIL='1581897777217019964',CANDIDATE='1581897791112745080',VISITOR='1581897788101361774',AUDIT='1581922200166867106';
const exclusive=[...institutional,COUNCIL,PROFESSOR,...degrees,...schools,CANDIDATE];
const managed=new Set([...exclusive,STAFF]);
function shouldAssignNovice(before,after){return !before.has(STUDENT)&&after.has(STUDENT)&&!after.has(PROFESSOR)&&!degrees.some(id=>after.has(id));}
function resolve(before,after){
 const removed=new Set();
 const process=ids=>{const added=ids.filter(id=>after.has(id)&&!before.has(id));if(added.length===1)for(const id of ids)if(id!==added[0]&&after.has(id))removed.add(id);};
 process(institutional);process(degrees);process(schools);
 const newProfessor=!before.has(PROFESSOR)&&after.has(PROFESSOR);
 if(newProfessor&&after.has(STUDENT))removed.add(STUDENT);
 if(newProfessor&&after.has(NOVICE))removed.add(NOVICE);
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
  const removed=[...before.keys()].filter(id=>id!==newMember.guild.id&&!after.has(id));
  const added=[...after.keys()].filter(id=>id!==newMember.guild.id&&!before.has(id));
  if(!removed.length&&!added.length)return;
  try{
   const ch=await client.channels.fetch(AUDIT);
   if(!ch||!ch.isTextBased()||!ch.send)throw new Error('Role audit channel is not writable');
   const avatar=newMember.user.displayAvatarURL({size:128});
   const common={description:'**Membro:** <@'+newMember.id+'> ('+newMember.user.tag+')\n**ID:** '+newMember.id,thumbnail:{url:avatar},timestamp:new Date().toISOString()};
   const fmt=ids=>ids.map(id=>'<@&'+id+'>').join('\n').slice(0,1024);
   if(removed.length)await ch.send({embeds:[{...common,title:'\u{1F534} Cargos removidos',color:0xe74c3c,fields:[{name:'Removidos',value:fmt(removed)}]}],allowedMentions:{parse:[]}});
   if(added.length)await ch.send({embeds:[{...common,title:'\u{1F7E2} Cargos adicionados',color:0x2ecc71,fields:[{name:'Adicionados',value:fmt(added)}]}],allowedMentions:{parse:[]}});
   await ch.send({embeds:[{...common,title:'\u{1F7E1} Atualização de cargos',color:0xf1c40f,fields:[{name:'Adicionados',value:added.length?fmt(added):'Nenhum'},{name:'Removidos',value:removed.length?fmt(removed):'Nenhum'}]}],allowedMentions:{parse:[]}});
  }catch(e){console.error('Role change log failed:',e.code||e.message||e.name);}
 }
 client.on('guildMemberUpdate',(old,m)=>{
  if(m.guild.id!==guildId||m.user.bot)return;
  const before=new Set(old.roles.cache.keys()),after=new Set(m.roles.cache.keys());
  logRoleChanges(old,m).catch(()=>{});
  const gainedStaff=!before.has(STAFF)&&after.has(STAFF),lostStaff=before.has(STAFF)&&!after.has(STAFF);
  const changed=exclusive.some(id=>before.has(id)!==after.has(id))||before.has(COUNCIL)!==after.has(COUNCIL)||before.has(STAFF)!==after.has(STAFF)||before.has(SUSPENDED)!==after.has(SUSPENDED)||after.has(SUSPENDED)&&[...after].some(id=>id!==m.guild.id&&id!==SUSPENDED);
  if(!changed)return;
  const key=m.id;
  const task=(queues.get(key)||Promise.resolve()).then(async()=>{
   const fresh=await m.guild.members.fetch({user:key,force:true});
   const hasStaff=fresh.roles.cache.has(STAFF);
   let remove=[];
   if(fresh.roles.cache.has(SUSPENDED))remove=fresh.roles.cache.filter(role=>role.id!==fresh.guild.id&&role.id!==SUSPENDED).map(role=>role.id);
   else if(hasStaff)remove=exclusive.filter(id=>fresh.roles.cache.has(id));
   else remove=resolve(before,new Set(fresh.roles.cache.keys()));
   remove=[...new Set(remove)].filter(id=>fresh.roles.cache.has(id)&&(fresh.roles.cache.has(SUSPENDED)?id!==SUSPENDED:id!==STAFF));
   const add=lostStaff&&!hasStaff&&!fresh.roles.cache.has(VISITOR)?[VISITOR]:[];
   if(!hasStaff&&!fresh.roles.cache.has(SUSPENDED)&&shouldAssignNovice(before,new Set(fresh.roles.cache.keys()))&&!fresh.roles.cache.has(NOVICE))add.push(NOVICE);
   if(remove.length)await fresh.roles.remove(remove,'Corvo: enforce role compatibility');
   if(add.length&&!fresh.roles.cache.has(SUSPENDED))await fresh.roles.add(add,'Corvo: visitor/Novato after role transition');
  }).catch(e=>console.error('Role compatibility failed:',e.code||e.name));
  queues.set(key,task);task.finally(()=>{if(queues.get(key)===task)queues.delete(key);});
 });
}
module.exports={institutional,degrees,schools,exclusive,managed,resolve,shouldAssignNovice,install,STAFF,ARCH,COUNCIL,PROFESSOR,CANDIDATE,VISITOR,LISTENER,STUDENT,NOVICE,SUSPENDED};






