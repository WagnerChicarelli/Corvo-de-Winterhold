const {t,both,run,command:translateCommand}=require('./i18n');
const institutional=['1581897775904202862','1581897783558803468','1581897785140314243','1581897785869869119','1581897788101361774'];
const PROFESSOR='1581897781981741157';
// Highest first, independently of Discord role positions and event order.
const degrees=['1581897792643932211','1581897798515687586','1581897801988702348','1581897805247553606','1581897806212370442'];
const schools=['1581897807164350544','1581897808120778803','1581897808703787222','1581897812596101120','1581897813296681152'];
const LISTENER='1581897785869869119';
const STUDENT='1581897785140314243',NOVICE='1581897806212370442';
const RESEARCHER='1581897783558803468',MASTER='1581897792643932211';
const SENIOR_ACADEMIC=[PROFESSOR,'1581897777217019964','1581897775904202862'];
const {SUSPENDED,installTimeouts}=require('./timeout-role');
const STAFF='1581897774822068396',ARCH='1581897775904202862',COUNCIL='1581897777217019964',CANDIDATE='1581897791112745080',VISITOR='1581897788101361774',AUDIT='1581922200166867106';
const exclusive=[...institutional,COUNCIL,PROFESSOR,...degrees,...schools,CANDIDATE];
const managed=new Set([...exclusive,STAFF]);
const PENDING='1582194953101115493';
const paused=m=>m.roles.cache.has(PENDING)||m.roles.cache.has(SUSPENDED)||m.communicationDisabledUntilTimestamp>Date.now()||require('./role-hold').working.has(m.id);
function needsNovice(ids){
 return ids.has(STUDENT)&&![PENDING,STAFF,SUSPENDED,...SENIOR_ACADEMIC,...degrees].some(id=>ids.has(id));
}
function shouldAssignNovice(before,after){return !before.has(STUDENT)&&needsNovice(after);}
// Admission uses the same role reconciliation path, with no automatic grade.
function admissionBase(m){
 const ids=m.roles.cache;
 if(m.user.bot||[PENDING,STAFF,SUSPENDED,STUDENT,RESEARCHER,CANDIDATE,...SENIOR_ACADEMIC].some(id=>ids.has(id)))return null;
 return ids.has(LISTENER)?'Ouvinte':ids.has(VISITOR)?'Visitante':null;
}
async function admit(m,target){
 const base=admissionBase(m);
 if(!base||![LISTENER,STUDENT].includes(target)||base==='Ouvinte'&&target===LISTENER)throw Error('Invalid admission');
 const desired=new Set(m.roles.cache.keys());
 desired.delete(m.guild.id);
 desired.add(target);
 normalizeBase(desired);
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
// Only positions determine the base role. @everyone, integrations, grades,
// schools and registration metadata do not imply an admission as Listener.
const positions=[STUDENT,RESEARCHER,...SENIOR_ACADEMIC];
function normalizeBase(ids){
 if(ids.has(PENDING)||ids.has(STAFF)||ids.has(SUSPENDED))return;
 const higher=positions.some(id=>ids.has(id));
 if(higher)ids.delete(LISTENER);
 if(ids.has(LISTENER)||higher)ids.delete(VISITOR);
 else ids.add(VISITOR);
}
function needsVisitor(ids){
 const target=new Set(ids.keys());
 normalizeBase(target);
 return target.has(VISITOR)&&!ids.has(VISITOR);
}
async function restoreVisitor(member){
 if(member.user.bot||!needsVisitor(member.roles.cache))return false;
 const fresh=await member.guild.members.fetch({user:member.id,force:true});
 if(!needsVisitor(fresh.roles.cache))return false;
 await fresh.roles.add(VISITOR,'Corvo · Reconciliação de Visitante');
 return true;
}
function lowerDegrees(ids){
 return degrees.filter(id=>ids.has(id)).slice(1);
}
async function repairDegrees(member){
 if(member.user.bot||paused(member)||member.roles.cache.has(STAFF)||!lowerDegrees(member.roles.cache).length)return;
 const fresh=await member.guild.members.fetch({user:member.id,force:true});
 if(paused(fresh)||fresh.roles.cache.has(STAFF))return;
 for(const id of lowerDegrees(fresh.roles.cache))
  await fresh.roles.remove(id,'Corvo · Manter apenas o grau mais alto');
}
function resolve(before,after){
 const removed=new Set();
 const normalized=new Set(after);
 normalizeBase(normalized);
 for(const id of [VISITOR,LISTENER])if(after.has(id)&&!normalized.has(id))removed.add(id);
 const process=ids=>{const added=ids.filter(id=>after.has(id)&&!before.has(id));if(added.length===1)for(const id of ids)if(id!==added[0]&&after.has(id))removed.add(id);};
 for(const id of lowerDegrees(after))removed.add(id);
 process(schools);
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
// Registration is independent of grades, base roles and timeouts.
const control=role=>require('./language').isLanguage(role)||role?.name==='📋・Registro Pendente';
const academicIds=m=>new Set([...m.roles.cache.values()].filter(r=>r.id!==m.guild?.id&&!control(r)).map(r=>r.id));
function install(client,guildId,pool){
 const queues=new Map();
 function enqueue(key,work){
  const task=(queues.get(key)||Promise.resolve()).then(work)
   .catch(e=>console.error('Role compatibility failed:',e.code||e.name));
  queues.set(key,task);
  task.finally(()=>{if(queues.get(key)===task)queues.delete(key);});
  return task;
 }
 const timeouts=installTimeouts(client,guildId,enqueue,pool);
 function recover(member){
  if(member.guild.id!==guildId||member.user.bot)return;
  return enqueue(member.id,async()=>{
   if(paused(member))return false;
   await repairDegrees(member);
   if(needsVisitor(member.roles.cache))return restoreVisitor(member);
   await recoverStudent(member,pool);
   return false;
  });
 }
 client.on('degreeConflict',m=>{if(m.guild.id===guildId)return enqueue(m.id,()=>repairDegrees(m));});
 client.on('guildMemberAvailable',m=>{timeouts.check(m);return recover(m);});
 client.on('clientReady',async()=>{
  try{
   const members=await client.guilds.cache.get(guildId).members.fetch();
   await timeouts.scan(members);
   const retained=new Set((await pool?.query("SELECT user_id FROM corvo.character_sessions WHERE guild_id=$1 AND held_roles IS NOT NULL",[guildId]).catch(e=>{if(e.code!=='42703'&&e.code!=='42P01')throw e;}))?.rows?.map(x=>x.user_id));
   let humans=0,restored=0;
   for(const member of members.values()){
    if(member.user.bot)continue;
    humans++;
    if(!retained.has(member.id)&&await recover(member))restored++;
   }
   console.log('Base roles checked',humans,'restored',restored);
  }catch(e){console.error('Role warmup failed:',e.code||e.name);}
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
  const sync=timeouts.update(old,m);
  const before=academicIds(old),after=academicIds(m);
  if(before.size===after.size&&[...before].every(id=>after.has(id)))return sync;
  logRoleChanges(old,m).catch(()=>{});
  if(paused(m)&&!after.has(STAFF))return sync;
  if(![...managed].some(id=>before.has(id)!==after.has(id)))return sync;
  const key=m.id;
  return enqueue(key,async()=>{
   const fresh=await m.guild.members.fetch({user:key,force:true});
   const hasStaff=fresh.roles.cache.has(STAFF);
   if(!hasStaff&&paused(fresh))return;
   let remove=hasStaff?exclusive.filter(id=>fresh.roles.cache.has(id)):resolve(before,academicIds(fresh));
   remove=[...new Set(remove)].filter(id=>fresh.roles.cache.has(id)&&id!==STAFF&&id!==SUSPENDED);
   const currentIds=academicIds(fresh);
   const add=getDemotionAdds(before,currentIds);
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
   normalizeBase(desired);
   if(pool&&before.has(STUDENT)&&!desired.has(SUSPENDED)&&(!desired.has(STUDENT)||degrees.some(id=>desired.has(id))))
    await pool.query('UPDATE public.corvo_admissoes SET defer_grade=false WHERE guild_id=$1 AND user_id=$2 AND defer_grade',[guildId,key]);
   if(needsNovice(desired)&&!await deferredGrade(pool,fresh))desired.add(NOVICE);
   for(const role of fresh.roles.cache.values())if(control(role))desired.add(role.id);
   desired.delete(guildId);
   const actual=[...fresh.roles.cache.keys()].filter(id=>id!==guildId).sort();
   const target=[...desired].sort();
   if(actual.length!==target.length||actual.some((id,i)=>id!==target[i])){
    const dropped=actual.filter(id=>!desired.has(id));
    if(dropped.length&&dropped.every(id=>degrees.includes(id))&&target.every(id=>currentIds.has(id)||fresh.roles.cache.has(id))){
     for(const id of dropped)await fresh.roles.remove(id,'Corvo · Manter apenas o grau mais alto');
    }else if(target.length===actual.length+1&&needsVisitor(fresh.roles.cache)&&actual.every(id=>desired.has(id)))
     await fresh.roles.add(VISITOR,'Corvo · Reconciliação de Visitante');
    else await fresh.roles.set(target,'Corvo · Reconciliação acadêmica');
    console.log('Reconciled roles for '+key+'; removed '+actual.filter(id=>!desired.has(id)).length+', added '+target.filter(id=>!actual.includes(id)).length);
   }
  });
 });
}
module.exports={lowerDegrees,PENDING,admissionBase,admit,deferredGrade,academicIds,recoverStudent,needsNovice,institutional,degrees,schools,exclusive,managed,resolve,getDemotionAdds,normalizeBase,needsVisitor,restoreVisitor,shouldAssignNovice,install,STAFF,ARCH,COUNCIL,PROFESSOR,RESEARCHER,MASTER,CANDIDATE,VISITOR,LISTENER,STUDENT,NOVICE,SUSPENDED};
