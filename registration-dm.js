'use strict';
const {ChannelType,escapeMarkdown}=require('discord.js');
const intro='📜 **Colégio de Winterhold**\nRegistre seu personagem respondendo aqui, uma pergunta por vez. Use somente dados fictícios. Seu apelido será **Nome | Raça**. A Staff, o Conselho e o Arquimago poderão ler a ficha após sua confirmação.\nEscreva **registro** para continuar, **voltar** para corrigir ou **cancelar** para interromper.\n\n';
const hints=['Exemplo: Elara','Exemplo: Nord','Apenas números, em anos.','Exemplo: Whiterun','Se não pertencer a nenhum, escreva “Nenhuma”.','Exemplo: Alquimista'];
function prompt(fields,answers){
 const n=fields.findIndex(([key])=>!answers[key]);
 if(n<0)return '**Confira a ficha**\n'+fields.map(([key,label])=>label+' • '+escapeMarkdown(answers[key])).join('\n')+
  '\n\nDigite **confirmar** para publicar ou **voltar** para corrigir.';
 return '**'+(n+1)+'/6 · '+fields[n][1]+'**\n'+hints[n];
}
function advance(fields,answers,text,validate){
 const cmd=text.trim().toLowerCase();
 const data={...answers};
 const n=fields.findIndex(([key])=>!data[key]);
 if(cmd==='cancelar')return {data:{},stop:true};
 if(cmd==='voltar'){
  if(n!==0)delete data[fields[n<0?fields.length-1:n-1][0]];
 }else if(n===-1)return {data,confirm:cmd==='confirmar'};
 else if(cmd!=='registro'){
  const [id]=fields[n];
  data[id]=text;
  return {data:validate(data,n+1)};
 }
 return {data};
}
const send=(m,content)=>m.send({content,allowedMentions:{parse:[]}});
async function persist(db,m,data,active,id){
 await db.query(`INSERT INTO corvo.registration_dm(guild_id,user_id,joined_at,answers,active,last_id)
 VALUES($1,$2,$3,$4,$5,$6) ON CONFLICT(guild_id,user_id) DO UPDATE SET
 joined_at=excluded.joined_at,answers=excluded.answers,active=excluded.active,last_id=excluded.last_id`,
 [m.guild.id,m.id,m.joinedTimestamp,data,active,id]);
}
function create({fields,validate,Invalid,save,finish,pending,withUser,config,log}){
 async function run(uid,mode,msg){
  return withUser(uid,async(db,m,record)=>{
   if(m.user.bot)return;
   const auto=mode==='join';
   if(auto&&!pending(m,record))return;
   const {rows:[session]}=await db.query('SELECT * FROM corvo.registration_dm WHERE guild_id=$1 AND user_id=$2',[m.guild.id,uid]);
   if(auto&&Number(session?.joined_at)===m.joinedTimestamp)return;
   const text=msg?.content?.trim()||'';
   const start=!msg||text.toLowerCase()==='registro';
   if(msg&&BigInt(msg.id)<=BigInt(session?.last_id||0))return;
   if(!start&&!session?.active)return;
   const last=msg?.id||session?.last_id||'0';
   const complete=async()=>{
    if(record.stage!=='done')await finish(db,m,config(),record);
    await persist(db,m,{},false,last);
    await send(m,'✅ Registro concluído. Seu personagem já está cadastrado.');
   };
   if(record&&record.stage!=='draft'){
    if(auto)return;
    return complete();
   }
   const prior=session?.active?session.answers:(record?.data||{});
   let result={data:prior};
   if(!start){
    try{result=advance(fields,prior,text,validate);}
    catch(e){
     if(!(e instanceof Invalid))throw e;
     return send(m,e.message+'\n'+prompt(fields,prior));
    }
   }
   if(result.confirm){
    record=await save(db,m.guild.id,uid,result.data,2);
    return complete();
   }
   if(start){
    try{await send(m,intro+prompt(fields,prior));}
    catch(e){
     if(e.code===50007)await persist(db,m,prior,false,last);
     throw e;
    }
    await persist(db,m,prior,true,last);
   }else{
    await persist(db,m,result.data,!result.stop,last);
    await send(m,result.stop?'Cadastro interrompido. Escreva **registro** para recomeçar.':prompt(fields,result.data));
   }
  });
 }
 async function receive(msg){
  if(!config()||msg.author.bot||msg.channel.type!==ChannelType.DM||msg.webhookId||!msg.content?.trim())return;
  try{await run(msg.author.id,'answer',msg);}
  catch(e){
   if(e.code===10007||e.code===50007)return;
   log(e);
   const error=e.code===50013?'O Discord bloqueou a alteração. Confira seu apelido com a Staff.':'Não consegui concluir esta etapa.';
   await msg.channel.send({content:error+' Escreva **registro** para retomar.',allowedMentions:{parse:[]}}).catch(log);
  }
 }
 return {receive,run};
}
module.exports={create,advance,prompt};
