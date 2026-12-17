'use strict';
const {canonical}=require('./races');
// Use a dedicated connection. No changes to PD, admissions, timestamps or other profile fields.
async function normalize(db,guild,apply=false){
 await db.query('BEGIN');
 try{
  const result={changes:[],review:[]};
  const {rows}=await db.query("SELECT user_id,data->>'raca' AS race FROM corvo.characters WHERE guild_id=$1 ORDER BY user_id"+(apply?' FOR UPDATE':''),[guild]);
  for(const {user_id,race} of rows){
   const name=canonical(race);
   if(!name){result.review.push({user_id,race});continue;}
   if(name===race)continue;
   if(apply){
    const saved=await db.query("UPDATE corvo.characters SET data=jsonb_set(data,'{raca}',to_jsonb($3::text),false) WHERE guild_id=$1 AND user_id=$2 AND data->>'raca'=$4",[guild,user_id,name,race]);
    if(saved.rowCount!==1)throw Error('Unexpected profile change');
   }
   result.changes.push({user_id,from:race,to:name});
  }
  await db.query('COMMIT');
  return result;
 }catch(e){await db.query('ROLLBACK');throw e;}
}
module.exports={normalize};
if(require.main===module){
 const pool=require('./db');
 (async()=>{
  const db=await pool.connect();
  try{
   const apply=process.argv.includes('--apply');
   const {changes,review}=await normalize(db,process.env.GUILD_ID,apply);
   console.log({apply,changes:changes.map(({from,to})=>[from,to]),review});
  }finally{db.release();}
 })().catch(e=>{console.error(e.code||e.name);process.exitCode=1;}).finally(()=>pool.end()).catch(()=>{console.error('Database close failed');process.exitCode=1;});
}
