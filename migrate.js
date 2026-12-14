require('dotenv').config({quiet:true});
const fs=require('fs');
const {Client}=require('pg');
const u=new URL(process.env.DATABASE_URL);
for(const k of ['sslmode','sslcert','sslkey','sslrootcert','ssl'])u.searchParams.delete(k);
const c=new Client({connectionString:u.href,ssl:{ca:fs.readFileSync(__dirname+'/supabase-ca.crt','utf8'),rejectUnauthorized:true},connectionTimeoutMillis:10000});
(async()=>{try{
await c.connect();
await c.query(fs.readFileSync(__dirname+'/schema.sql','utf8'));
await c.query('INSERT INTO corvo.guild_config(guild_id) VALUES($1) ON CONFLICT DO NOTHING',[process.env.GUILD_ID]);
const r=await c.query("SELECT tablename,rowsecurity FROM pg_tables WHERE schemaname='corvo' ORDER BY tablename");
console.table(r.rows);
}catch(e){console.error('Migration failed: '+(e.code||e.name));process.exitCode=1}finally{await c.end()}})();
