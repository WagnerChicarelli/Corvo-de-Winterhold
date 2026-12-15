const {t,both,run,command:translateCommand}=require('./i18n');
const institutional=['1581897775904202862','1581897783558803468','1581897785140314243','1581897785869869119','1581897788101361774'];
const PROFESSOR='1581897781981741157';
const degrees=['1581897792643932211','1581897798515687586','1581897801988702348','1581897805247553606','1581897806212370442'];
const schools=['1581897807164350544','1581897808120778803','1581897808703787222','1581897812596101120','1581897813296681152'];
const LISTENER='1581897785869869119';
const STUDENT='1581897785140314243',NOVICE='1581897806212370442';
const RESEARCHER='1581897783558803468',MASTER='1581897792643932211';
const SENIOR_ACADEMIC=[PROFESSOR,'1581897777217019964','1581897775904202862'];
const SUSPENDED='1581897789636354229';
const STAFF='1581897774822068396',ARCH='1581897775904202862',COUNCIL='1581897777217019964',CANDIDATE='1581897791112745080',VISITOR='1581897788101361774',AUDIT='1581922200166867106';
const exclusive=[...institutional,COUNCIL,PROFESSOR,...degrees,...schools,CANDIDATE];
const managed=new Set([...exclusive,STAFF]);
function needsNovice(ids){
 return ids.has(STUDENT)&&![STAFF,SUSPENDED,...SENIOR_ACADEMIC,...degrees].some(id=>ids.has(id));
}
function shouldAssignNovice(before,after){return !before.has(STUDENT)&&needsNovice(after);}
// Admission uses the same role reconciliation path, with no automatic grade.
function admissionBase(m){
 const ids=m.roles.cache;
 if(m.user.bot||[STAFF,SUSPENDED,STUDENT,RESEARCHER,CANDIDATE,...SENIOR_ACADEMIC].some(id=>ids.has(id)))return null;
 return ids.has(LISTENER)?'Ouvinte':ids.has(VISITOR)?'Visitante':null;
}
async function admit(m,target){
 const base=admissionBase(m);
 if(!base||![LISTENER,STUDENT].includes(target)||base==='Ouvinte'&&target===LISTENER)throw Error('Invalid admission');
 const before=academicIds(m),desired=new Set(m.roles.cache.keys());
 desired.delete(m.guild.id);
 desired.add(target);
 for(const id of resolve(before,new Set([...before,target])))if(id===VISITOR||id===LISTENER)desired.delete(id);
 desired.delete(VISITOR);
 if(target===STUDENT)desired.delete(LISTENER);
 await m.roles.set([...desired],'Corvo · Admissão acadêmica');
}
async function deferredGrade(pool,m){
 if(!pool)return false;
 const {rowCount}=await pool.query("SELECT 1 FROM public.corvo_admissoes WHERE guild_id=$1 AND user_id=$2 AND joined_at=$3 AND defer_grade LIMIT 1",[m.guild.id,m.id,m.joinedTimestamp]);
 return rowCount>0;
}
async function recoverStudent(member,pool){
 if(member.user.bot||!needsNovice(member.roles.cache))return;
 const fresh=await member.guild.members.fetch({user:member.id,force:true});
 if(!needsNovice(fresh.roles.cache)||await deferredGrade(pool,fresh))return;
 // Use individual role endpoints so a concurrent school choice survives.
 await fresh.roles.add(NOVICE,'Corvo: graduação inicial de Estudante');
 for(const id of [VISITOR,LISTENER]){
  if(fresh.roles.cache.has(id)&&fresh.roles.cache.has(STUDENT))
   await fresh.roles.remove(id,'Corvo: promoção para Estudante');
 }
}
function getDemotionAdds(before,after){
 const added=[];
 if(before.has(ARCH)&&!after.has(ARCH)){if(!after.has(COUNCIL))added.push(COUNCIL);return added;}
 if(before.has(COUNCIL)&&!after.has(COUNCIL)){if(!after.has(PROFESSOR))added.push(PROFESSOR);return added;}
 if(before.has(PROFESSOR)&&!after.has(PROFESSOR)&&!after.has(COUNCIL)&&!after.has(ARCH)){if(!after.has(STUDENT))added.push(STUDENT);return added;}
 return added;
}
function getBaseRoleAdds(before,after,remove=[],add=[],guildId=null){
 const hierarchy=[STUDENT,RESEARCHER,PROFESSOR,COUNCIL,ARCH];
 const hasHierarchy=hierarchy.some(id=>(after.has(id)&&!remove.includes(id))||add.includes(id));
 if(hasHierarchy)return [];
 if(after.has(SUSPENDED))return [];
 if(after.has(LISTENER)||add.includes(LISTENER))return [];
 const lostHierarchy=hierarchy.some(id=>before.has(id)&&!after.has(id));
 const onlyVisitor=after.has(VISITOR)&&!lostHierarchy&&[...after].every(id=>id===guildId||id===VISITOR||id===STAFF||id===SUSPENDED);
 if(onlyVisitor)return [];
 const remainingNonDefault=[...after].some(id=>id!==VISITOR&&id!==LISTENER&&id!==STAFF&&id!==SUSPENDED);
 if(lostHierarchy||remainingNonDefault)return [LISTENER];
 const hasAnyRole=[...after].some(id=>id!==guildId&&id!==STAFF&&id!==SUSPENDED);
 return hasAnyRole?[]:[VISITOR];
}
function resolve(before,after){
 const removed=new Set();
 const newListener=!before.has(LISTENER)&&after.has(LISTENER);
 const newVisitor=!before.has(VISITOR)&&after.has(VISITOR);
 if(after.has(LISTENER)&&after.has(VISITOR)){
  removed.add(VISITOR);
  if(!before.has(LISTENER))return [...removed];
 }
 if(before.has(LISTENER)&&after.has(LISTENER)){
  const gainedAbove=[...after].some(id=>id!==LISTENER&&!before.has(id)&&id!==VISITOR&&id!==SUSPENDED);
  if(gainedAbove)removed.add(LISTENER);
  else for(const id of after)if(id!==LISTENER)removed.add(id);
  return [...removed];
 }
 if(before.has(VISITOR)&&after.has(VISITOR)){
  const gainedAbove=[...after].some(id=>id!==VISITOR&&!before.has(id)&&id!==LISTENER&&id!==SUSPENDED);
  if(gainedAbove)removed.add(VISITOR);
  else for(const id of after)if(id!==VISITOR)removed.add(id);
  return [...removed];
 }
 if(after.has(LISTENER)||after.has(VISITOR)){
  const anchor=after.has(LISTENER)?LISTENER:VISITOR;
  for(const id of after)if(id!==anchor)removed.add(id);
  return [...removed];
 }
 const process=ids=>{const added=ids.filter(id=>after.has(id)&&!before.has(id));if(added.length===1)for(const id of ids)if(id!==added[0]&&after.has(id))removed.add(id);};
 process(institutional.filter(id=>id!==STUDENT&&id!==RESEARCHER));process(degrees);process(schools);
 const newProfessor=!before.has(PROFESSOR)&&after.has(PROFESSOR);
 if(newProfessor&&after.has(STUDENT))removed.add(STUDENT);
 if(newProfessor&&after.has(NOVICE))removed.add(NOVICE);
 const newCouncil=!before.has(COUNCIL)&&after.has(COUNCIL);
 const newArch=!before.has(ARCH)&&after.has(ARCH);
 if((newCouncil||newArch)&&after.has(STUDENT))removed.add(STUDENT);
 if(newCouncil&&after.has(ARCH))removed.add(ARCH);
 if(newArch&&after.has(COUNCIL))removed.add(COUNCIL);
 return [...removed];
}
// Registration is independent of grades, base roles and suspension snapshots.
const control=role=>require('./language').isLanguage(role)||role?.name==='📋・Registro Pendente';
const academicIds=m=>new Set([...m.roles.cache.values()].filter(r=>!control(r)).map(r=>r.id));
function install(client,guildId,pool){
 const seniorRoles=[STUDENT,PROFESSOR,ARCH,COUNCIL,institutional[1]];
 const ready=pool?pool.query(`CREATE TABLE IF NOT EXISTS corvo_suspended_roles (guild_id text NOT NULL,user_id text NOT NULL,role_ids jsonb NOT NULL,updated_at timestamptz NOT NULL DEFAULT now(),PRIMARY KEY(guild_id,user_id))`):Promise.reject(new Error("Database unavailable for suspension snapshots"));
 ready.catch(e=>console.error("Suspension snapshot table unavailable:",e.code||e.name));
 const queues=new Map();
 function recover(member){
  if(member.guild.id!==guildId)return;
  return recoverStudent(member,pool).catch(e=>console.error('Student recovery failed:',e.code||e.name));
 }
 client.on('guildMemberAvailable',recover);
 client.on('clientReady',async()=>{
  try{
   const members=await client.guilds.cache.get(guildId).members.fetch();
   for(const member of members.values())await recover(member);
  }catch(e){console.error('Student cache warmup failed:',e.code||e.name);}
 });
 async function logRoleChanges(oldMember,newMember){
  const before=academicIds(oldMember),after=academicIds(newMember);
  const removed=[...before.keys()].filter(id=>id!==newMember.guild.id&&!after.has(id));
  const added=[...after.keys()].filter(id=>id!==newMember.guild.id&&!before.has(id));
  if(!removed.length&&!added.length)return;
  try{
   const ch=await client.channels.fetch(AUDIT);
   if(!ch||!ch.isTextBased()||!ch.send)throw new Error('Role audit channel is not writable');
   const avatar=newMember.user.displayAvatarURL({size:128});
   const common={description:both('audit.member')+' • <@'+newMember.id+'> ('+newMember.user.tag+')\n**ID:** '+newMember.id,thumbnail:{url:avatar},timestamp:new Date().toISOString()};
   const fmt=ids=>ids.map(id=>'<@&'+id+'>').join('\n').slice(0,1024);
   if(removed.length)await ch.send({embeds:[{...common,title:both('audit.removed'),color:0xe74c3c,fields:[{name:both('audit.minus'),value:fmt(removed)}]}],allowedMentions:{parse:[]}});
   if(added.length)await ch.send({embeds:[{...common,title:both('audit.added'),color:0x2ecc71,fields:[{name:both('audit.plus'),value:fmt(added)}]}],allowedMentions:{parse:[]}});
   await ch.send({embeds:[{...common,title:both('audit.updated'),color:0xf1c40f,fields:[{name:both('audit.plus'),value:added.length?fmt(added):both('audit.none')},{name:both('audit.minus'),value:removed.length?fmt(removed):both('audit.none')}]}],allowedMentions:{parse:[]}});
  }catch(e){console.error('Role change log failed:',e.code||e.message||e.name);}
 }
 client.on('guildMemberUpdate',(old,m)=>{
  if(m.guild.id!==guildId||m.user.bot)return;
  const before=academicIds(old),after=academicIds(m);
  if(before.size===after.size&&[...before].every(id=>after.has(id)))return;
  logRoleChanges(old,m).catch(()=>{});
  const gainedStaff=!before.has(STAFF)&&after.has(STAFF),lostStaff=before.has(STAFF)&&!after.has(STAFF);
  const suspensionAdded=!before.has(SUSPENDED)&&after.has(SUSPENDED);
  const suspensionRemoved=before.has(SUSPENDED)&&!after.has(SUSPENDED);
  const lostSenior=seniorRoles.some(id=>before.has(id)&&!after.has(id));
  const changed=exclusive.some(id=>before.has(id)!==after.has(id))||before.has(COUNCIL)!==after.has(COUNCIL)||before.has(STAFF)!==after.has(STAFF)||before.has(SUSPENDED)!==after.has(SUSPENDED)||after.has(SUSPENDED)&&[...after].some(id=>id!==m.guild.id&&id!==SUSPENDED);
  if(!changed)return;
  const key=m.id;
  const task=(queues.get(key)||Promise.resolve()).then(async()=>{
   const fresh=await m.guild.members.fetch({user:key,force:true});
   const hasStaff=fresh.roles.cache.has(STAFF);
   if(suspensionAdded){
    if(!pool)throw new Error('Database unavailable; cannot safely suspend without saving roles');
    await ready;
    const snapshot=[...before].filter(id=>id!==guildId&&id!==SUSPENDED);
    await pool.query('INSERT INTO corvo_suspended_roles(guild_id,user_id,role_ids) VALUES($1,$2,$3::jsonb) ON CONFLICT(guild_id,user_id) DO UPDATE SET role_ids=EXCLUDED.role_ids,updated_at=now()',[guildId,key,JSON.stringify(snapshot)]);
   }
   if(suspensionRemoved){
    if(!pool)throw new Error('Database unavailable; cannot restore suspended roles');
    await ready;
    const saved=await pool.query('SELECT role_ids FROM corvo_suspended_roles WHERE guild_id=$1 AND user_id=$2',[guildId,key]);
    if(saved.rowCount){
     const ids=saved.rows[0].role_ids.filter(id=>id!==guildId&&id!==SUSPENDED);
     const valid=ids.filter(id=>fresh.guild.roles.cache.has(id)&&!control(fresh.guild.roles.cache.get(id)));
     if(valid.length)await fresh.roles.add(valid,'Corvo: restore roles after suspension');
     await pool.query('DELETE FROM corvo_suspended_roles WHERE guild_id=$1 AND user_id=$2',[guildId,key]);
     console.log('Restored '+valid.length+' roles after suspension for '+key);
    }else console.warn('No saved role snapshot for unsuspended member '+key);
   }
   let remove=[];
   if(fresh.roles.cache.has(SUSPENDED))remove=fresh.roles.cache.filter(role=>!control(role)&&role.id!==fresh.guild.id&&role.id!==SUSPENDED).map(role=>role.id);
   else if(hasStaff)remove=exclusive.filter(id=>fresh.roles.cache.has(id));
   else remove=resolve(before,academicIds(fresh));
   const exclusiveAnchor=fresh.roles.cache.has(SUSPENDED)?SUSPENDED:fresh.roles.cache.has(LISTENER)?LISTENER:fresh.roles.cache.has(VISITOR)?VISITOR:null;
   remove=[...new Set(remove)].filter(id=>fresh.roles.cache.has(id)&&id!==STAFF&&id!==SUSPENDED);
   const currentIds=academicIds(fresh);
   const add=getDemotionAdds(before,currentIds);
   // No hierarchy after a demotion => Listener; truly role-less => Visitor; Visitor-only stays Visitor.
   if(!hasStaff&&!currentIds.has(SUSPENDED))add.push(...getBaseRoleAdds(before,currentIds,remove,add,guildId));
   const hasResearcher=currentIds.has(RESEARCHER);
   const hasResearcherParent=[STUDENT,PROFESSOR,COUNCIL,ARCH].some(id=>currentIds.has(id)||add.includes(id));
   if(hasResearcher&&!hasResearcherParent)remove.push(RESEARCHER);
   const hasProfessorOrAbove=SENIOR_ACADEMIC.some(id=>currentIds.has(id)||add.includes(id));
   if(!hasStaff&&!currentIds.has(SUSPENDED)){
    if((currentIds.has(COUNCIL)||add.includes(COUNCIL)||currentIds.has(ARCH)||add.includes(ARCH))&&!currentIds.has(PROFESSOR)&&!add.includes(PROFESSOR))add.push(PROFESSOR);
   }
   const hasAnyDegree=degrees.some(id=>currentIds.has(id));
   if(!hasStaff&&!currentIds.has(SUSPENDED)&&hasProfessorOrAbove){
    for(const id of degrees)if(id!==MASTER&&currentIds.has(id))remove.push(id);
    if(!currentIds.has(MASTER))add.push(MASTER);
   }else if(!hasStaff&&!currentIds.has(SUSPENDED)&&hasResearcher&&!before.has(RESEARCHER)&&!hasAnyDegree){
    add.push(NOVICE);
   }

   // Central reconciliation: compute the final state, compare it with Discord, and send one update only if needed.
   const desired=new Set(currentIds);
   for(const id of remove)desired.delete(id);
   if(!desired.has(SUSPENDED))for(const id of add)desired.add(id);
   if(pool&&before.has(STUDENT)&&!desired.has(SUSPENDED)&&(!desired.has(STUDENT)||degrees.some(id=>desired.has(id))))
    await pool.query('UPDATE public.corvo_admissoes SET defer_grade=false WHERE guild_id=$1 AND user_id=$2 AND defer_grade',[guildId,key]);
   if(needsNovice(desired)&&!await deferredGrade(pool,fresh))desired.add(NOVICE);
   for(const role of fresh.roles.cache.values())if(control(role))desired.add(role.id);
   desired.delete(guildId);
   const actual=[...fresh.roles.cache.keys()].filter(id=>id!==guildId).sort();
   const target=[...desired].sort();
   if(actual.length!==target.length||actual.some((id,i)=>id!==target[i])){
    await fresh.roles.set(target,'Corvo build 20261214.1: reconcile member roles');
    console.log('[BUILD 20261214.1] Reconciled roles for '+key+'; removed '+actual.filter(id=>!desired.has(id)).length+', added '+target.filter(id=>!currentIds.has(id)).length);
   }
  }).catch(e=>console.error('Role compatibility failed:',e.code||e.name));
  queues.set(key,task);task.finally(()=>{if(queues.get(key)===task)queues.delete(key);});
 });
}
module.exports={admissionBase,admit,deferredGrade,academicIds,recoverStudent,needsNovice,institutional,degrees,schools,exclusive,managed,resolve,getDemotionAdds,getBaseRoleAdds,shouldAssignNovice,install,STAFF,ARCH,COUNCIL,PROFESSOR,RESEARCHER,MASTER,CANDIDATE,VISITOR,LISTENER,STUDENT,NOVICE,SUSPENDED};
