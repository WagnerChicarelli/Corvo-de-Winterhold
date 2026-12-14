require('dotenv').config({quiet:true});
const {Client,GatewayIntentBits,Events,SlashCommandBuilder}=require('discord.js');
const token=process.env.DISCORD_TOKEN,guildId=process.env.GUILD_ID;
if(!token||!guildId)process.exit(1);
const client=new Client({intents:[GatewayIntentBits.Guilds,GatewayIntentBits.GuildMembers]});
client.once(Events.ClientReady,async c=>{try{const guild=await c.guilds.fetch(guildId);await guild.commands.create(new SlashCommandBuilder().setName('corvo').setDescription('Verifica o estado do Corvo de Winterhold').toJSON());console.log('Corvo conectado: '+c.user.tag);}catch(e){console.error(e.code||e.name);client.destroy();process.exitCode=1;}});
client.on(Events.InteractionCreate,async i=>{if(i.isChatInputCommand()&&i.guildId===guildId&&i.commandName==='corvo')await i.reply({content:'O Corvo de Winterhold esta online.',flags:64});});
client.on(Events.GuildMemberAdd,async m=>{if(m.guild.id!==guildId||m.user.bot)return;try{await m.roles.add('1581897788101361774','Automatic visitor role');console.log('Visitor assigned');}catch(e){console.error('Visitor assignment failed:',e.code||e.name);}});
client.login(token).catch(e=>{console.error(e.code||e.name);process.exitCode=1;});
