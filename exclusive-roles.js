const institutional=['1581897775904202862','1581897781981741157','1581897783558803468','1581897785140314243','1581897785869869119','1581897788101361774'];
const degrees=['1581897792643932211','1581897798515687586','1581897801988702348','1581897805247553606','1581897806212370442'];
const schools=['1581897807164350544','1581897808120778803','1581897808703787222','1581897812596101120','1581897813296681152'];
const STAFF='1581897774822068396',ARCH='1581897775904202862',COUNCIL='1581897777217019964',PROFESSOR='1581897781981741157',CANDIDATE='1581897791112745080',VISITOR='1581897788101361774',AUDIT='1581897924328038402';
const exclusive=[...institutional,COUNCIL,...degrees,...schools,CANDIDATE];
function resolve(before,after){
 const removed=new Set();
 const added=(ids)=>ids.filter(id=>after.has(id)&&!before.has(id));
 const process=(ids)=>{const a=added(ids);if(a.length===1)for(const id of ids)if(id!==a[0]&&after.has(id))removed.add(id);};
 process(institutional);process(degrees);process(schools);
 const newCouncil=!before.has(COUNCIL)&&after.has(COUNCIL);
 const newArch=!before.has(ARCH)&&after.has(ARCH);
 if(newCouncil&&after.has(ARCH))removed.add(ARCH);
 if(newArch&&after.has(COUNCIL))removed.add(COUNCIL);
 return [...removed];
}
function install(client,guildId){
 const queues=new Map();
 async function audit(member,removed,added,title){
  try{const ch=await client.channels.fetch(AUDIT);await ch.send({content:'**'+title+'**\nMembro: <@'+member.id+'>\nRemovidos: '+(removed.length?removed.map(x=>'<@&'+x+'>').join(', '):'Nenhum')+'\nAdicionados: '+(added.length?added.map(x=>'<@&'+x+'>').join(', '):'Nenhum'),allowedMentions:{parse:[]}});}catch(e){console.error('Role audit failed:',e.code||e.name);}
 }
 client.on('guildMemberUpdate',(old,m)=>{
  if(m.guild.id!==guildId||m.user.bot)return;
  const before=new Set(old.roles.cache.keys()),after=new Set(m.roles.cache.keys());
  const gainedStaff=!before.has(STAFF)&&after.has(STAFF),lostStaff=before.has(STAFF)&&!after.has(STAFF);
  const changed=exclusive.some(id=>before.has(id)!==after.has(id))||before.has(COUNCIL)!==after.has(COUNCIL)||before.has(STAFF)!==after.has(STAFF);
  if(!changed)return;
  const key=m.id;
  const task=(queues.get(key)||Promise.resolve()).then(async()=>{
   const fresh=await m.guild.members.fetch({user:key,force:true});
   const hasStaff=fresh.roles.cache.has(STAFF);
   let remove=[];
   if(hasStaff)remove=exclusive.filter(id=>fresh.roles.cache.has(id)||id===COUNCIL&&fresh.roles.cache.has(id));
   else{
    const current=new Set(fresh.roles.cache.keys());
    // Only resolve conflicts if the triggering update added one of the conflicting roles.
    remove=resolve(before,current);
    if(fresh.roles.cache.has(ARCH)&&fresh.roles.cache.has(COUNCIL)){
     if(!before.has(ARCH)&&current.has(ARCH))remove.push(COUNCIL);
     else if(!before.has(COUNCIL)&&current.has(COUNCIL))remove.push(ARCH);
    }
   }
   remove=[...new Set(remove)].filter(id=>fresh.roles.cache.has(id)&&id!==STAFF);
   let add=[];
   if(lostStaff&&!hasStaff&&!fresh.roles.cache.has(VISITOR))add=[VISITOR];
   if(remove.length)await fresh.roles.remove(remove,'Corvo: enforce role compatibility');
   if(add.length)await fresh.roles.add(add,'Corvo: visitor after Staff removal');
   if(remove.length||add.length)await audit(fresh,remove,add,hasStaff?'Staff exclusivo aplicado':'Compatibilidade de cargos aplicada');
  }).catch(e=>console.error('Role compatibility failed:',e.code||e.name));
  queues.set(key,task);task.finally(()=>{if(queues.get(key)===task)queues.delete(key);});
 });
}
module.exports={institutional,degrees,schools,exclusive,resolve,install,STAFF,ARCH,COUNCIL,PROFESSOR,CANDIDATE,VISITOR};

