const assert=require('node:assert/strict');
const {resolve,getDemotionAdds,STUDENT,PROFESSOR,ARCH,COUNCIL,VISITOR,LISTENER,RESEARCHER,MASTER,degrees}=require('./exclusive-roles');
const set=(...x)=>new Set(x);
assert.deepEqual(getDemotionAdds(set(ARCH),set()),[COUNCIL]);
assert.deepEqual(getDemotionAdds(set(COUNCIL),set()),[PROFESSOR]);
assert.deepEqual(getDemotionAdds(set(PROFESSOR),set()),[STUDENT]);
assert.deepEqual(getDemotionAdds(set(PROFESSOR),set(COUNCIL)),[],'Professor removal while Council remains must not add Student');
assert.deepEqual(getDemotionAdds(set(PROFESSOR),set(ARCH)),[],'Professor removal while Archmage remains must not add Student');
assert.deepEqual(getDemotionAdds(set(PROFESSOR,RESEARCHER),set(RESEARCHER)),[STUDENT]);
assert.deepEqual(getDemotionAdds(set(COUNCIL,RESEARCHER),set(RESEARCHER)),[PROFESSOR]);
assert.deepEqual(getDemotionAdds(set(ARCH,RESEARCHER),set(RESEARCHER)),[COUNCIL]);
assert.deepEqual(resolve(set(STUDENT,RESEARCHER),set(STUDENT,RESEARCHER,PROFESSOR)),[STUDENT]);
assert.deepEqual(resolve(set(STUDENT,RESEARCHER),set(STUDENT,RESEARCHER,COUNCIL)),[STUDENT]);
assert.deepEqual(resolve(set(STUDENT,RESEARCHER),set(STUDENT,RESEARCHER,ARCH)),[STUDENT]);
assert.deepEqual(resolve(set(ARCH,PROFESSOR,RESEARCHER),set(ARCH,PROFESSOR,RESEARCHER,COUNCIL)),[ARCH],'Archmage and Councilor are mutually exclusive');
assert.equal(MASTER,degrees[0]);
console.log('Professor/Council/Archmage compatibility tests passed');

const {recoverStudent,needsNovice,STAFF,SUSPENDED,NOVICE}=require('./exclusive-roles');
for(const id of [STAFF,SUSPENDED,PROFESSOR,ARCH,COUNCIL,...degrees])
 assert.equal(needsNovice(set(STUDENT,id)),false);
assert.equal(needsNovice(set(STUDENT,RESEARCHER)),true);
assert.equal(needsNovice(set(VISITOR)),false);
(async()=>{
 const cache=set(STUDENT,VISITOR);
 const member={user:{bot:false},roles:{cache,add:async id=>cache.add(id),remove:async id=>cache.delete(id)},
  guild:{members:{fetch:async()=>member}}};
 await recoverStudent(member);
 assert.deepEqual(cache,set(STUDENT,NOVICE));
 cache.delete(NOVICE);
 member.guild.members.fetch=async()=>{cache.add(MASTER);return member;};
 await recoverStudent(member);
 assert.deepEqual(cache,set(STUDENT,MASTER));
 console.log('Student recovery tests passed');
})().catch(e=>{console.error(e);process.exitCode=1;});
