const {t,both,run,command:translateCommand}=require('./i18n');
require('dotenv').config({quiet:true});
const http=require('node:http');
const {Client,Partials,GatewayIntentBits,Events,SlashCommandBuilder}=require('discord.js');
const BUILD_NUMBER='20261215.12';
const GIT_COMMIT=(process.env.RAILWAY_GIT_COMMIT_SHA||'local').slice(0,7);
const token=process.env.DISCORD_TOKEN,guildId=process.env.GUILD_ID;
if(!token||!guildId){console.error('Missing Discord configuration');process.exit(1);}
const client=new Client({partials:[Partials.GuildMember],intents:[GatewayIntentBits.Guilds,GatewayIntentBits.GuildMembers]});
let pool,dbReady=false,registered=false,checking=false;
try{pool=require('./db');}catch(e){console.error('Database configuration unavailable:',e.code||e.name);}
const hierarchy=require('./exclusive-roles');
hierarchy.install(client,guildId,pool); // Academic hierarchy, degree, school and suspension rules
const languages=require('./language');
const languageReady=languages.install(client,guildId,pool);
require('./permanent-death').install(client,guildId,pool);
const announcementsReady=require('./announcements').install(client,guildId,pool);
require('./admission').install(client,guildId,pool);
const registrationReady=require('./registration').install(client,guildId,pool);
require('./member-audit').install(client,guildId);
require('./character-lifecycle').install(client,guildId,pool);
const agendaReady=require('./agenda').install(client,guildId,pool);
async function checkDb(){if(!pool||checking)return;checking=true;try{await pool.query({text:'SELECT 1',query_timeout:5000});if(!dbReady)console.log('Database connected');dbReady=true;}catch(e){dbReady=false;console.error('Database check failed:',e.code||e.name);}finally{checking=false;}}
const server=http.createServer((req,res)=>{if(req.url!=='/health'&&req.url!=='/'){res.writeHead(404);return res.end();}const discord=client.isReady()&&registered;const healthy=discord&&dbReady;res.writeHead(healthy?200:503,{'Content-Type':'application/json','Cache-Control':'no-store'});res.end(JSON.stringify({status:healthy?'ok':'degraded',discord,database:dbReady,agenda:agendaReady(),calendar:agendaReady.calendar(),registration:registrationReady(),languages:languageReady(),announcements:announcementsReady(),build:BUILD_NUMBER,commit:GIT_COMMIT}));});
server.listen(Number(process.env.PORT||10000),'0.0.0.0',()=>console.log('HTTP listening'));
server.on('error',e=>{console.error('HTTP error:',e.code||e.name);process.exit(1);});
const ROLE_IDS={STAFF:'1581897774822068396',ARCH:'1581897775904202862',COUNCIL:'1581897777217019964',PROFESSOR:'1581897781981741157',RESEARCHER:'1581897783558803468',STUDENT:'1581897785140314243',LISTENER:'1581897785869869119',VISITOR:'1581897788101361774',NOVICE:'1581897806212370442',APPRENTICE:'1581897805247553606',ADEPT:'1581897801988702348',SPECIALIST:'1581897798515687586',MASTER:'1581897792643932211',DESTRUCTION:'1581897807164350544',CONJURATION:'1581897808120778803',RESTORATION:'1581897808703787222',ILLUSION:'1581897812596101120',ALTERATION:'1581897813296681152'};
const schoolChannel='1581932194308563085';
const roleSets={
  [ROLE_IDS.ARCH]:new Set([ROLE_IDS.COUNCIL,ROLE_IDS.PROFESSOR,ROLE_IDS.RESEARCHER,ROLE_IDS.STUDENT,ROLE_IDS.LISTENER,ROLE_IDS.VISITOR,ROLE_IDS.NOVICE,ROLE_IDS.APPRENTICE,ROLE_IDS.ADEPT,ROLE_IDS.SPECIALIST,ROLE_IDS.MASTER,ROLE_IDS.DESTRUCTION,ROLE_IDS.CONJURATION,ROLE_IDS.RESTORATION,ROLE_IDS.ILLUSION,ROLE_IDS.ALTERATION]),
  [ROLE_IDS.COUNCIL]:new Set([ROLE_IDS.PROFESSOR,ROLE_IDS.RESEARCHER,ROLE_IDS.STUDENT,ROLE_IDS.LISTENER,ROLE_IDS.VISITOR,ROLE_IDS.NOVICE,ROLE_IDS.APPRENTICE,ROLE_IDS.ADEPT,ROLE_IDS.SPECIALIST,ROLE_IDS.MASTER,ROLE_IDS.DESTRUCTION,ROLE_IDS.CONJURATION,ROLE_IDS.RESTORATION,ROLE_IDS.ILLUSION,ROLE_IDS.ALTERATION]),
  [ROLE_IDS.PROFESSOR]:new Set([ROLE_IDS.STUDENT,ROLE_IDS.LISTENER,ROLE_IDS.VISITOR,ROLE_IDS.NOVICE,ROLE_IDS.APPRENTICE,ROLE_IDS.ADEPT,ROLE_IDS.SPECIALIST,ROLE_IDS.MASTER,ROLE_IDS.DESTRUCTION,ROLE_IDS.CONJURATION,ROLE_IDS.RESTORATION,ROLE_IDS.ILLUSION,ROLE_IDS.ALTERATION])
};
const cargoCommand=new SlashCommandBuilder().setName('cargo').setDescription(t('commands.roles')).addSubcommand(s=>s.setName('adicionar').setDescription(t('commands.grant')).addUserOption(o=>o.setName('membro').setDescription(t('commands.recipient')).setRequired(true)).addRoleOption(o=>o.setName('cargo').setDescription(t('commands.role')).setRequired(true))).addSubcommand(s=>s.setName('remover').setDescription(t('commands.remove')).addUserOption(o=>o.setName('membro').setDescription(t('commands.target')).setRequired(true)).addRoleOption(o=>o.setName('cargo').setDescription(t('commands.removedRole')).setRequired(true)));
const clearCommand=new SlashCommandBuilder().setName('clear').setDescription(t('commands.clear')).addIntegerOption(o=>o.setName('horas').setDescription(t('commands.hours')).setMinValue(1).setMaxValue(336).setRequired(true));
client.once(Events.ClientReady,async c=>{lastGatewayReadyAt=Date.now();disconnectedAt=0;try{const guild=await c.guilds.fetch(guildId);await guild.commands.create(translateCommand(new SlashCommandBuilder().setName('corvo').setDescription(t('commands.status'))));await guild.commands.create(translateCommand(cargoCommand));await guild.commands.create(translateCommand(clearCommand));registered=true;console.log('Corvo conectado: '+c.user.tag+'; commands registered');}catch(e){console.error('Registration failed:',e.code||e.name);process.exit(1);}});
client.on('localizedInteraction',async i=>{
 try{
  if(i.guildId!==guildId||i.commandName==='registro'||i.customId?.startsWith('reg:'))return;
  if(i.isStringSelectMenu()&&i.customId==='school_choice'){
   if(i.channelId!==schoolChannel){await i.reply({content:t('commands.wrongChannel'),ephemeral:true});return;}
   const member=await i.guild.members.fetch({user:i.user.id,force:true});
   const eligible=[ROLE_IDS.STUDENT,ROLE_IDS.RESEARCHER,ROLE_IDS.PROFESSOR,ROLE_IDS.COUNCIL,ROLE_IDS.ARCH,ROLE_IDS.STAFF];
   if(!eligible.some(id=>member.roles.cache.has(id))||member.roles.cache.has('1581897789636354229')){await i.reply({content:t('commands.schoolDenied'),ephemeral:true});return;}
   const selected=i.values[0];
   const schoolIds=[ROLE_IDS.DESTRUCTION,ROLE_IDS.CONJURATION,ROLE_IDS.RESTORATION,ROLE_IDS.ILLUSION,ROLE_IDS.ALTERATION];
   if(!schoolIds.includes(selected)){await i.reply({content:t('commands.invalid'),ephemeral:true});return;}
   await i.deferUpdate();
   try {
    const oldSchools=schoolIds.filter(id=>member.roles.cache.has(id)&&id!==selected);
    if(!member.roles.cache.has(selected))await member.roles.add(selected,'Corvo: escola escolhida');
    for(const id of oldSchools)await member.roles.remove(id,'Corvo: substituicao de escola');
    const verified=await i.guild.members.fetch({user:i.user.id,force:true});
    if(!verified.roles.cache.has(selected)||schoolIds.some(id=>id!==selected&&verified.roles.cache.has(id)))throw new Error('School assignment not retained');
    if(oldSchools.length||!member.roles.cache.has(selected))console.log('School selection completed');
   }catch(e){console.error('School selection failed:',e.code||e.message);await i.followUp({content:t('commands.failed'),flags:64}).catch(()=>{});}
   return;
  }
  if(!i.isChatInputCommand())return;
  if(i.commandName==='clear'){
   const actor=await i.guild.members.fetch(i.user.id);
   if(!actor.roles.cache.has(ROLE_IDS.STAFF)){await i.reply({content:t('commands.staff'),ephemeral:true});return;}
   if(!i.channel||!i.channel.isTextBased()||!i.channel.messages||!i.channel.bulkDelete){await i.reply({content:t('commands.channel'),ephemeral:true});return;}
   if(!i.channel.permissionsFor(i.guild.members.me)?.has('ManageMessages')){await i.reply({content:t('commands.manage'),ephemeral:true});return;}
   const hours=i.options.getInteger('horas',true);
   const cutoff=Date.now()-hours*60*60*1000;
   await i.deferReply({ephemeral:true});
   let before,deletedCount=0,scanned=0,done=false;
   while(!done){
    const page=await i.channel.messages.fetch({limit:100,...(before?{before}:{})});
    if(!page.size)break;
    scanned+=page.size;
    const recent=page.filter(m=>m.createdTimestamp>=cutoff);
    const oldPage=page.filter(m=>m.createdTimestamp<cutoff);
    if(recent.size){const result=await i.channel.bulkDelete(recent,true);deletedCount+=result.size;}
    if(oldPage.size||page.size<100)done=true;
    else before=page.last().id;
   }
   await i.editReply({content:t('commands.clearResult',{hours,count:deletedCount})});
   console.log('/clear by '+i.user.id+' in '+i.channelId+': '+deletedCount+' messages, '+hours+'h, scanned '+scanned);
   return;
  }
  if(i.commandName==='corvo'){await i.reply({content:t('commands.online'),flags:64});return;}
  if(i.commandName!=='cargo')return;
  const actor=i.member,sub=i.options.getSubcommand(),target=i.options.getMember('membro'),role=i.options.getRole('cargo');
  const actorRoleIds=actor.roles.cache.map(r=>r.id);
  const isStaff=actorRoleIds.includes(ROLE_IDS.STAFF);
  const managerId=[ROLE_IDS.ARCH,ROLE_IDS.COUNCIL,ROLE_IDS.PROFESSOR].find(id=>actorRoleIds.includes(id));
  const allowed=isStaff?new Set(i.guild.roles.cache.filter(r=>r.id!==i.guild.id&&!r.managed).map(r=>r.id)):(managerId?roleSets[managerId]:null);
  if(!allowed){await i.reply({content:t('commands.denied'),flags:64});return;}
  if(sub==='adicionar'&&role.id==='1581897791112745080'&&!isStaff){await i.reply({content:t('commands.candidate'),flags:64});return;}
  if(!allowed.has(role.id)){await i.reply({content:t('commands.forbidden'),flags:64});return;}
  if(target.user.bot&&!isStaff){await i.reply({content:t('commands.bots'),flags:64});return;}
  if(target.id===i.user.id&&sub==='remover'&&!isStaff){await i.reply({content:t('commands.self'),flags:64});return;}
  if(languages.isLanguage(role)){
   if(!actor.permissions.has('Administrator')||target.user.bot)return i.reply({content:t('commands.denied'),flags:64});
   await languages.manage(pool,target,role,sub==='adicionar',i.user.id);
  }else if(sub==='adicionar'){
   if(target.roles.cache.has(role.id)){await i.reply({content:t('commands.already'),flags:64});return;}
   if(hierarchy.lowerDegrees(new Set([...target.roles.cache.keys(),role.id])).includes(role.id))
    return i.reply({content:t('commands.higherDegree'),flags:64});
   await target.roles.add(role,'Gerenciado por /cargo por '+i.user.tag);
  }else{
   if(!target.roles.cache.has(role.id)){await i.reply({content:t('commands.absent'),flags:64});return;}
   await target.roles.remove(role,'Gerenciado por /cargo por '+i.user.tag);
  }
  const audit=await client.channels.fetch('1581922200166867106');
  if(audit?.isTextBased())await audit.send({embeds:[{title:both(sub==='adicionar'?'commands.auditAdded':'commands.auditRemoved'),color:sub==='adicionar'?0x2ecc71:0xe74c3c,description:both('audit.actor')+' • <@'+i.user.id+'>\n'+both('audit.member')+' • <@'+target.id+'>\n'+both('audit.role')+' • <@&'+role.id+'>',timestamp:new Date().toISOString()}],allowedMentions:{parse:[]}});
  await i.reply({flags:64,allowedMentions:{parse:[]},embeds:[{title:sub==='adicionar'?t('commands.added'):t('commands.removed'),color:sub==='adicionar'?0x2ecc71:0xe74c3c,description:t(sub==='adicionar'?'commands.granted':'commands.revoked',{actor:'<@'+i.user.id+'>',role:role.name,target:'<@'+target.id+'>'}),footer:{text:t('commands.footer')},timestamp:new Date().toISOString()}],allowedMentions:{parse:[]}});
 }catch(e){console.error('Interaction failed:',e.code||e.name);if(i.isRepliable()&&!i.replied&&!i.deferred)await i.reply({content:t('commands.error'),flags:64}).catch(()=>{});}
});
client.on(Events.Error,e=>console.error('Discord error:',e.code||e.name));
let lastGatewayReadyAt=0,disconnectedAt=0;
client.on('shardDisconnect',(event,shardId)=>{disconnectedAt=disconnectedAt||Date.now();console.warn('Discord gateway disconnected; shard '+shardId+'; code '+(event?.code||'unknown')+'. Discord.js will attempt to reconnect.');});
client.on('shardReconnecting',shardId=>console.warn('Discord gateway reconnecting; shard '+shardId));
client.on('shardReady',shardId=>{lastGatewayReadyAt=Date.now();disconnectedAt=0;console.log('Discord gateway ready; shard '+shardId);});
client.on('shardResume',(shardId,replayed)=>{lastGatewayReadyAt=Date.now();disconnectedAt=0;console.log('Discord gateway session resumed; shard '+shardId+'; replayed '+replayed+' events.');});
client.on('shardError',(error,shardId)=>console.error('Discord gateway shard error; shard '+shardId+':',error.code||error.name));
// Academic reconciliation is installed above.
checkDb();const timer=setInterval(checkDb,30000);
const gatewayWatchdog=setInterval(()=>{if(client.isReady()){disconnectedAt=0;lastGatewayReadyAt=Date.now();return;}if(!lastGatewayReadyAt)return;if(!disconnectedAt)disconnectedAt=Date.now();if(Date.now()-disconnectedAt>=180000){console.error('Discord gateway unavailable for 3 minutes; exiting so Render can restart the service.');process.exit(1);}},30000);
client.login(token).catch(e=>{console.error('Login failed:',e.code||e.name);process.exit(1);});
async function shutdown(){clearInterval(timer);clearInterval(gatewayWatchdog);client.destroy();server.close();if(pool)await pool.end();process.exit(0);}
process.once('SIGTERM',shutdown);process.once('SIGINT',shutdown);
