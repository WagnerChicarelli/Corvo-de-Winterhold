const assert=require('node:assert/strict');
const {resolve,STUDENT,PROFESSOR,ARCH,COUNCIL,VISITOR,LISTENER,SUSPENDED,NOVICE}=require('./exclusive-roles');
const set=(...x)=>new Set(x);
assert.deepEqual(resolve(set(VISITOR),set(VISITOR,STUDENT)),[VISITOR],'adding Student removes Visitor');
assert.deepEqual(resolve(set(VISITOR),set(VISITOR,PROFESSOR)),[VISITOR],'adding Professor removes Visitor');
assert.deepEqual(resolve(set(LISTENER),set(LISTENER,STUDENT)),[LISTENER],'adding Student removes Listener');
assert.deepEqual(resolve(set(LISTENER),set(LISTENER,ARCH)),[LISTENER],'adding Archmage removes Listener');
console.log('Visitor/Listener promotion tests passed');