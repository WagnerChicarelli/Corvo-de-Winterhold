require('dotenv').config({quiet:true});
const {Pool}=require('pg');
const fs=require('fs');
const u=new URL(process.env.DATABASE_URL);
for(const k of ['sslmode','sslcert','sslkey','sslrootcert','ssl'])u.searchParams.delete(k);
const pool=new Pool({connectionString:u.href,ssl:{ca:fs.readFileSync(__dirname+'/supabase-ca.crt','utf8'),rejectUnauthorized:true},max:5,connectionTimeoutMillis:10000});
pool.on('error',e=>console.error('Database pool error:',e.code||e.name));
module.exports=pool;
