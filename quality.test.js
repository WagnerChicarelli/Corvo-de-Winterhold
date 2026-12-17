const { test } = require('node:test');
const assert = require('node:assert/strict');
const { ROLE_IDS: r, canManage } = require('./domain/access');
const { listMembers } = require('./infra/members');
const { testPool } = require('./test-db');
const { log } = require('./infra/log');
for (const action of ['adicionar', 'remover']) {
  test('hierarquia de /cargo ' + action, () => {
    assert.ok(canManage([r.ARCH], r.COUNCIL, action));
    assert.ok(canManage([r.COUNCIL], r.PROFESSOR, action));
    assert.ok(canManage([r.PROFESSOR], r.STUDENT, action));
    assert.ok(!canManage([r.PROFESSOR], r.RESEARCHER, action));
    assert.ok(!canManage([r.STUDENT], r.STAFF, action));
    assert.ok(!canManage([r.ARCH], r.CANDIDATE, action));
    assert.ok(canManage([r.STAFF], r.CANDIDATE, action));
  });
}
test('ação inválida mesmo para Staff', () =>
  assert.equal(canManage([r.STAFF], r.STUDENT, 'x'), false));
test('banco externo e redirecionamentos são recusados', () => {
  for (const uri of [
    'supabase',
    'postgresql://postgres@remote:5432/postgres',
    'postgresql://postgres@localhost:5432/postgres?host=remote',
  ])
    assert.throws(() => testPool(uri));
});
test('leituras simultâneas compartilham somente a operação em curso', async () => {
  let calls = 0;
  const guild = {
    members: {
      list: async () => {
        if (++calls === 1) throw Error('offline');
        return new Map([['x', 1]]);
      },
    },
  };
  const first = listMembers(guild);
  assert.equal(first, listMembers(guild));
  await assert.rejects(first);
  assert.deepEqual(await listMembers(guild), [1]);
  await listMembers(guild);
  assert.equal(calls, 3);
});
test('logs omitem a mensagem e códigos arbitrários', (t) => {
  const spy = t.mock.method(console, 'error', () => {});
  log('error', 'test', { message: 'private', code: 'private' });
  assert.doesNotMatch(spy.mock.calls[0].arguments[0], /private/);
});
