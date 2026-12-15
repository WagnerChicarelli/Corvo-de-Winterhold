'use strict';
const {OverwriteType,Routes,PermissionsBitField}=require('discord.js');
const bits=value=>new PermissionsBitField(value??0n).bitfield;
// Update one managed role at a time. Never replace the channel's overwrite list.
async function syncRoles(rest,channelId,current,desired,reason){
 const existing=new Map([...current].map(row=>[row.id,row]));
 for(const rule of desired){
  const prior=existing.get(rule.id);
  if(rule.type!==OverwriteType.Role||prior&&prior.type!==OverwriteType.Role)
   throw Error('Expected a role overwrite');
  const allow=bits(rule.allow),deny=bits(rule.deny);
  if(prior&&bits(prior.allow)===allow&&bits(prior.deny)===deny)continue;
  await rest.put(Routes.channelPermission(channelId,rule.id),{
   body:{type:OverwriteType.Role,allow:String(allow),deny:String(deny)},reason
  });
 }
}
module.exports={syncRoles};
