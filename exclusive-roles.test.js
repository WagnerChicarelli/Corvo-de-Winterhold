const assert=require('node:assert/strict');
const {resolve,shouldAssignNovice,ARCH,COUNCIL,PROFESSOR,STUDENT,NOVICE,VISITOR,LISTENER,SUSPENDED,STAFF,degrees,institutional}=require('./exclusive-roles');
const set=(...x)=>new Set(x);
assert.equal(VISITOR,'1581897788101361774','correct Visitor role ID');
assert.equal(LISTENER,'1581897785869869119','correct Listener role ID');
assert.ok(institutional.includes(VISITOR));assert.ok(institutional.includes(LISTENER));
assert.deepEqual(resolve(set(VISITOR,LISTENER),set(VISITOR,LISTENER,STUDENT)).sort(),[VISITOR,LISTENER].sort(),'Student removes Visitor and Listener');
assert.equal(shouldAssignNovice(set(),set(STUDENT)),true);
assert.equal(shouldAssignNovice(set(),set(STUDENT,PROFESSOR)),false);
assert.deepEqual(resolve(set(PROFESSOR),set(PROFESSOR,COUNCIL)),[]);
assert.deepEqual(resolve(set(PROFESSOR),set(PROFESSOR,ARCH)),[]);
assert.deepEqual(resolve(set(COUNCIL),set(COUNCIL,ARCH)),[COUNCIL]);
assert.deepEqual(resolve(set(ARCH),set(ARCH,COUNCIL)),[ARCH]);
assert.deepEqual(resolve(set(STUDENT),set(STUDENT,PROFESSOR)),[STUDENT]);
console.log('Student promotion role tests passed');

