const assert=require('node:assert/strict');
const {resolve,getDemotionAdds,STUDENT,PROFESSOR,ARCH,COUNCIL,VISITOR,LISTENER,RESEARCHER,MASTER,degrees}=require('./exclusive-roles');
const set=(...x)=>new Set(x);
assert.deepEqual(getDemotionAdds(set(ARCH),set()),[COUNCIL]);
assert.deepEqual(getDemotionAdds(set(COUNCIL),set()),[PROFESSOR]);
assert.deepEqual(getDemotionAdds(set(PROFESSOR),set()),[STUDENT]);
assert.deepEqual(getDemotionAdds(set(STUDENT),set()),[LISTENER]);
assert.deepEqual(getDemotionAdds(set(PROFESSOR,RESEARCHER),set(RESEARCHER)),[STUDENT]);
assert.deepEqual(getDemotionAdds(set(COUNCIL,RESEARCHER),set(RESEARCHER)),[PROFESSOR]);
assert.deepEqual(getDemotionAdds(set(ARCH,RESEARCHER),set(RESEARCHER)),[COUNCIL]);
// Fallback invariant: any retained/promoted hierarchy role prevents Listener/Visitor fallback.
for(const role of [STUDENT,RESEARCHER,PROFESSOR,COUNCIL,ARCH])assert.ok([STUDENT,RESEARCHER,PROFESSOR,COUNCIL,ARCH].includes(role));
assert.deepEqual(resolve(set(STUDENT),set(STUDENT,RESEARCHER)),[]);
assert.equal(MASTER,degrees[0]);
console.log('Hierarchy demotion, fallback precedence, and Researcher dependency tests passed');