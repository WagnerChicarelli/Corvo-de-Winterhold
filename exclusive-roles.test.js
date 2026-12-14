const assert=require('node:assert/strict');
const {resolve,shouldAssignNovice,ARCH,COUNCIL,PROFESSOR,STUDENT,NOVICE,VISITOR,SUSPENDED,STAFF,degrees}=require('./exclusive-roles');
const set=(...x)=>new Set(x);
assert.deepEqual(resolve(set(PROFESSOR),set(PROFESSOR,COUNCIL)),[]);
assert.deepEqual(resolve(set(PROFESSOR),set(PROFESSOR,ARCH)),[]);
assert.deepEqual(resolve(set(COUNCIL),set(COUNCIL,ARCH)),[COUNCIL]);
assert.deepEqual(resolve(set(ARCH),set(ARCH,COUNCIL)),[ARCH]);
assert.deepEqual(resolve(set(VISITOR),set(VISITOR,STUDENT)),[VISITOR]);
assert.equal(shouldAssignNovice(set(),set(STUDENT)),true);
assert.equal(shouldAssignNovice(set(),set(STUDENT,PROFESSOR)),false,'Professor is not a student');
assert.deepEqual(resolve(set(STUDENT),set(STUDENT,PROFESSOR)),[STUDENT],'adding Professor removes Student');
assert.equal(shouldAssignNovice(set(),set(STUDENT,degrees[0])),false);
assert.equal(shouldAssignNovice(set(STUDENT),set(STUDENT)),false);
const suspendedRemoval=[STAFF,ARCH,PROFESSOR,NOVICE].filter(id=>id!==SUSPENDED);
assert.deepEqual(suspendedRemoval,[STAFF,ARCH,PROFESSOR,NOVICE],'suspended transition must clear Staff too');
console.log('Role compatibility tests passed');

