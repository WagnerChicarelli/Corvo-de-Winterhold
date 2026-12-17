/** @param {'info'|'warn'|'error'} level @param {string} event @param {unknown} [cause] */
function log(level, event, cause) {
  const code = cause && typeof cause === 'object' && 'code' in cause ? cause.code : undefined;
  const safe = typeof code === 'number' && Number.isSafeInteger(code) ? code : undefined;
  console[level](JSON.stringify({ time: new Date().toISOString(), level, event, code: safe }));
}
module.exports = { log };
