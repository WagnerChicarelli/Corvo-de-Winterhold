const groups=[
['1581897775904202862','1581897777217019964','1581897781981741157','1581897783558803468','1581897785140314243','1581897785869869119','1581897788101361774'],
['1581897792643932211','1581897798515687586','1581897801988702348','1581897805247553606','1581897806212370442'],
['1581897807164350544','1581897808120778803','1581897808703787222','1581897812596101120','1581897813296681152']];
const STAFF='1581897774822068396',CANDIDATE='1581897791112745080',VISITOR='1581897788101361774',AUDIT='1581897924328038402';
const academic=[...new Set([...groups.flat(),CANDIDATE])];
function plan(before,after){return groups.flatMap(group=>{const added=group.filter(id=>after.has(id)&&!before.has(id));return added.length===1?[{keep:added[0],remove:group.filter(id=>after.has(id)&&id!==added[0])}]:[];}).filter(x=>x.remove.length);}
function install(client,guildId){
const queues=new Map();
async function audit(client,member,title,removed,added){try{const ch=await client.channels.fetch(AUDIT);await ch.send({content:'**'+title+'**\nMembro: <@'+member.id+'>\nRemovidos: '+(removed.length?removed.map(x=>'<@&'+x+'>').join(', '):'Nenhum')+'\nAdicionados: '+(added.length?added.map(x=>'<@&'+x+'>').join(', '):'Nenhum'),allowedMentions:{parse:[]}});}catch(e){console.error('Role audit failed:',e.code||e.name);}}
client.on('guildMemberUpdate',(old,m)=>{
if(m.guild.id!==guildId||m.user.bot)return;
const before=new Set(old.roles.cache.keys()),after=new Set(m.roles.cache.keys());
const gainedStaff=!before.has(STAFF)&&after.has(STAFF),lostStaff=before.has(STAFF)&&!after.has(STAFF);
const staffNow=after.has(STAFF);
const changes=plan(before,after);
const forbiddenAdded=staffNow?academic.filter(id=>after.has(id)&&!before.has(id)):[];
if(!gainedStaff&&!lostStaff&&!changes.length&&!forbiddenAdded.length)return;
const key=m.id;
const task=(queues.get(key)||Promise.resolve()).then(async()=>{
const fresh=await m.guild.members.fetch({user:key,force:true});
let remove=[],add=[];
if(fresh.roles.cache.has(STAFF)){
remove=academic.filter(id=>fresh.roles.cache.has(id));
}else{
for(const c of changes){if(fresh.roles.cache.has(c.keep))remove.push(...c.remove.filter(id=>fresh.roles.cache.has(id)));}
}
if(gainedStaff||fresh.roles.cache.has(STAFF))remove=academic.filter(id=>fresh.roles.cache.has(id));
if(lostStaff&&!fresh.roles.cache.has(STAFF)&&!fresh.roles.cache.has(VISITOR))add.push(VISITOR);
if(fresh.roles.cache.has(STAFF))add=[];
remove=[...new Set(remove)].filter(id=>id!==STAFF);
if(remove.length)await fresh.roles.remove(remove,'Corvo: Staff is an exclusive institutional status');
if(add.length)await fresh.roles.add(add,'Corvo: visitor role after Staff removal');
if(remove.length||add.length)await audit(client,fresh,fresh.roles.cache.has(STAFF)?'Staff exclusivo aplicado':'Exclusividade de cargos aplicada',remove,add);
}).catch(e=>console.error('Role exclusivity failed:',e.code||e.name));
queues.set(key,task);task.finally(()=>{if(queues.get(key)===task)queues.delete(key);});
});
}
module.exports={groups,plan,install,STAFF,CANDIDATE,VISITOR};
