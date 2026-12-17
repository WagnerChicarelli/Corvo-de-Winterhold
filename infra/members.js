/** @typedef {import('discord.js').Guild} Guild */
/** @param {Guild} guild */
async function list(guild) {
  const members = [];
  let after = '0';
  for (;;) {
    const page = await guild.members.list({ limit: 1000, after, cache: false });
    members.push(...page.values());
    if (page.size < 1000) return members;
    const cursor = page.lastKey();
    if (!cursor || cursor === after) throw Error('Discord pagination stalled');
    after = cursor;
  }
}
/** @type {WeakMap<Guild,ReturnType<typeof list>>} */
const active = new WeakMap();
/** @param {Guild} guild */
function listMembers(guild) {
  const running = active.get(guild);
  if (running) return running;
  const task = list(guild).finally(() => active.delete(guild));
  active.set(guild, task);
  return task;
}
module.exports = { listMembers };
