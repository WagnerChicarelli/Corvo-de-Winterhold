const { Pool } = require('pg');
/** @param {string | undefined} value */
function testPool(value = process.env.AGENDA_TEST_DB) {
  const url = new URL(value || 'about:blank');
  if (
    url.protocol !== 'postgresql:' ||
    !['localhost', '127.0.0.1'].includes(url.hostname) ||
    url.username !== 'postgres' ||
    !url.port ||
    url.port === '0' ||
    url.pathname !== '/postgres' ||
    url.search ||
    url.hash
  )
    throw Error('Use PostgreSQL local isolado');
  return new Pool({
    host: '127.0.0.1',
    port: Number(url.port),
    user: 'postgres',
    database: 'postgres',
    password: url.password,
    ssl: false,
  });
}
module.exports = { testPool };
