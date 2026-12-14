const assert=require('node:assert/strict');
const {resolve,STUDENT,PROFESSOR,ARCH,COUNCIL,VISITOR,LISTENER,SUSPENDED,NOVICE,RESEARCHER,MASTER,degrees}=require('./exclusive-roles');
const set=(...x)=>new Set(x);
assert.deepEqual(resolve(set(VISITOR),set(VISITOR,STUDENT)),[VISITOR]);
assert.deepEqual(resolve(set(VISITOR),set(VISITOR,PROFESSOR)),[VISITOR]);
assert.deepEqual(resolve(set(LISTENER),set(LISTENER,STUDENT)),[LISTENER]);
assert.deepEqual(resolve(set(LISTENER),set(LISTENER,ARCH)),[LISTENER]);
assert.equal(RESEARCHER,'1581897783558803468');
assert.equal(MASTER,degrees[0]);
const hasDegree=roles=>degrees.some(id=>roles.has(id));
const researcherWithoutDegree=set(RESEARCHER);
const researcherWithAdept=set(RESEARCHER,'1581897801988702348');
assert.equal(hasDegree(researcherWithoutDegree),false);
assert.equal(hasDegree(researcherWithAdept),true);
for(const senior of [PROFESSOR,COUNCIL,ARCH]){const roles=set(senior,'1581897806212370442');assert.ok(roles.has('1581897806212370442'));assert.ok(!roles.has(MASTER));}
console.log('Academic degree policy constants and hierarchy tests passed');