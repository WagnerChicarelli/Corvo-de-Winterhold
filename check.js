const db=require('./db');
(async()=>{try{const r=await db.query('SELECT guild_id FROM corvo.guild_config WHERE guild_id=$1',[process.env.GUILD_ID]);if(r.rowCount!==1)throw Error('Missing guild config');console.log('Database integration OK');}catch(e){console.error(e.code||e.name);process.exitCode=1}finally{await db.end()}})();
