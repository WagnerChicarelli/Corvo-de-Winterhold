require('dotenv').config({quiet:true});
const http=require('node:http');
const {Client,GatewayIntentBits,Events,SlashCommandBuilder}=require('discord.js');
const token=process.env.DISCORD_TOKEN,guildId=process.env.GUILD_ID;
if(!token||!guildId){console.error('Missing Discord configuration');process.exit(1);}
const client=new Client({intents:[GatewayIntentBits.Guilds,GatewayIntentBits.GuildMembers]});
let pool,dbReady=false,registered=false,checking=false;
try{pool=require('./db');}catch(e){console.error('Database configuration unavailable:',e.code||e.name);}
async function checkDb(){if(!pool||checking)return;checking=true;try{await pool.query({text:'SELECT 1',query_timeout:5000});if(!dbReady)console.log('Database connected');dbReady=true;}catch(e){dbReady=false;console.error('Database check failed:',e.code||e.name);}finally{checking=false;}}
const server=http.createServer((req,res)=>{if(req.url!=='/health'&&req.url!=='/'){res.writeHead(404);return res.end();}const discord=client.isReady()&&registered;const healthy=discord&&dbReady;res.writeHead(healthy?200:503,{'Content-Type':'application/json','Cache-Control':'no-store'});res.end(JSON.stringify({status:healthy?'ok':'degraded',discord,database:dbReady}));});
server.listen(Number(process.env.PORT||10000),'0.0.0.0',()=>console.log('HTTP listening'));
server.on('error',e=>{console.error('HTTP error:',e.code||e.name);process.exit(1);});
client.once(Events.ClientReady,async c=>{try{const guild=await c.guilds.fetch(guildId);await guild.commands.create(new SlashCommandBuilder().setName('corvo').setDescription('Verifica o estado do Corvo de Winterhold').toJSON());registered=true;console.log('Corvo conectado: '+c.user.tag);}catch(e){console.error('Registration failed:',e.code||e.name);process.exit(1);}});
client.on(Events.InteractionCreate,async i=>{try{if(i.isChatInputCommand()&&i.guildId===guildId&&i.commandName==='corvo')await i.reply({content:'O Corvo de Winterhold esta online.',flags:64});}catch(e){console.error('Interaction failed:',e.code||e.name);}});
async function memberLog(m,joined,visitor){
try{
const channel=await client.channels.fetch(joined?'1581914941080739963':'1581915146647900310');
const roles=m.roles.cache.filter(r=>r.id!==m.guild.id).map(r=>r.name).join(', ');
const fields=[{name:'ID',value:m.id},{name:'Conta criada',value:'<t:'+Math.floor(m.user.createdTimestamp/1000)+':F>'}];
if(joined)fields.push({name:'Cargo Visitante',value:visitor?'Atribuido':'Falha na atribuicao'});
else{fields.push({name:'Cargos',value:roles.slice(0,1024)||'Nenhum ou indisponivel'});if(m.joinedTimestamp)fields.push({name:'Entrada no servidor',value:'<t:'+Math.floor(m.joinedTimestamp/1000)+':F>'},{name:'Permanencia',value:Math.floor((Date.now()-m.joinedTimestamp)/86400000)+' dia(s)'});}
await channel.send({embeds:[{title:joined?'\u{1F7E2} Entrada de membro':'\u{1F534} Saida de membro',description:'<@'+m.id+'> | '+m.user.tag,color:joined?0x2ecc71:0xe74c3c,fields,timestamp:new Date().toISOString()}],allowedMentions:{parse:[]}});
}catch(e){console.error('Member log failed:',e.code||e.name);}
}
client.on(Events.GuildMemberAdd,async m=>{if(m.guild.id!==guildId||m.user.bot)return;let visitor=false;try{await m.roles.add('1581897788101361774','Automatic visitor role');visitor=true;}catch(e){console.error('Visitor assignment failed:',e.code||e.name);}await memberLog(m,true,visitor);});
client.on(Events.GuildMemberRemove,async m=>{if(m.guild.id===guildId&&!m.user.bot)await memberLog(m,false,false);});
client.on(Events.Error,e=>console.error('Discord error:',e.code||e.name));
require('./exclusive-roles').install(client,guildId);
checkDb();const timer=setInterval(checkDb,30000);
client.login(token).catch(e=>{console.error('Login failed:',e.code||e.name);process.exit(1);});
async function shutdown(){clearInterval(timer);client.destroy();server.close();if(pool)await pool.end();process.exit(0);}
process.once('SIGTERM',shutdown);process.once('SIGINT',shutdown);



