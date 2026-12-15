'use strict';
// Registration manages membership of a single role. Channel access stays with server administrators.
const joins=new WeakMap();
async function mark(m,role,needed){
 if(m.user.bot||m.roles.cache.has(role)===needed)return;
 await m.roles[needed?'add':'remove'](role,'Corvo: registro de personagem');
}
module.exports={joins,mark};
