'use strict';
const {ButtonBuilder,ButtonStyle,ActionRowBuilder}=require('discord.js');
function invitation(guild,entry,panel){
 const link=new ButtonBuilder().setStyle(ButtonStyle.Link).setLabel('Abrir registro de personagem')
  .setURL('https://discord.com/channels/'+guild+'/'+entry+'/'+panel);
 return {content:'📜 **Boas-vindas ao Colégio de Winterhold!**\nAbra o painel e clique em **Registrar personagem**. As duas etapas são privadas. Não envie dados por esta conversa.',
  allowedMentions:{parse:[]},components:[new ActionRowBuilder().addComponents(link)]};
}
async function welcome(db,m,record,cfg,entry,pending){
 if(!pending(m,record)||(record&&record.stage!=='draft')||!m.joinedTimestamp)return;
 const args=[m.guild.id,m.id,m.joinedTimestamp];
 const {rowCount}=await db.query(`INSERT INTO corvo.registration_invites AS t(guild_id,user_id,joined_at)
 VALUES($1,$2,$3) ON CONFLICT(guild_id,user_id) DO UPDATE SET joined_at=excluded.joined_at
 WHERE t.joined_at < excluded.joined_at`,args);
 if(!rowCount)return;
 try{await m.send({...invitation(m.guild.id,entry,cfg.panel),nonce:'r'+m.id,enforceNonce:true});}
 catch(e){
  if(e.code===50007)return;
  await db.query('DELETE FROM corvo.registration_invites WHERE guild_id=$1 AND user_id=$2 AND joined_at=$3',args);
  throw e;
 }
}
module.exports={welcome,invitation};
