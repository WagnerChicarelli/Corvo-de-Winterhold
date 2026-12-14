// Organize installed bots without changing their existing permissions.
require('dotenv').config({quiet:true});
const {REST, Routes}=require('discord.js');
const rest=new REST({version:'10'}).setToken(process.env.DISCORD_TOKEN);
const guild=process.env.GUILD_ID;
const name='🤖・Automação';
async function main(){
  const roles=await rest.get(Routes.guildRoles(guild));
  const bots=roles.filter(r=>r.tags?.bot_id);
  let group=roles.find(r=>r.name===name);
  if(!group) group=await rest.post(Routes.guildRoles(guild),{body:{name,permissions:'0',hoist:false,mentionable:false},reason:'Organizacao de bots sem alterar permissoes existentes'});
  if(group.managed||group.permissions!=='0'||group.hoist||group.mentionable) throw new Error('Existing automation role has unexpected settings');
  for(const role of bots){
    const id=role.tags.bot_id;
    const member=await rest.get(Routes.guildMember(guild,id));
    if(!member.user.bot) continue;
    if(!member.roles.includes(group.id)) await rest.put(Routes.guildMemberRole(guild,id,group.id),{reason:'Organizacao de bots'});
    const verified=await rest.get(Routes.guildMember(guild,id));
    console.log(role.name+': '+(verified.roles.includes(group.id)?'OK':'NOT ASSIGNED')+'; original role hoist='+role.hoist);
  }
  console.log('Automation role: '+group.id+'; no additional permissions; does not hide administrators.');
}
main().catch(e=>{console.error('Configuration failed:',e.code||e.name);process.exitCode=1;});
