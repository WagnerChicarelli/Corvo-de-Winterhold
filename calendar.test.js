const test=require('node:test'),assert=require('node:assert/strict');
const {monday,week,navigate,permissions}=require('./calendar');
const {schools}=require('./agenda');
const {PermissionFlagsBits:P}=require('discord.js');
const start=monday(new Date('2026-12-14T03:00:00Z'));
const empty={query:async()=>({rows:[]})};
test('virada em Brasília e semana vazia',async()=>{
 assert.equal(monday(new Date('2026-12-14T02:59:59Z')),start-7);
 const view=await week(empty,'g',start,schools);
 assert.match(view.embeds[0].title,/14\/12\/2026 a 20\/12\/2026/);
 assert.equal(view.embeds[0].description.match(/Sem aulas/g).length,7);
});
test('painel bilíngue e navegação entre meses e anos',async()=>{
 const {run}=require('./i18n');
 const last=monday(new Date('2026-12-31T12:00:00Z'));
 const panel=await run('both',()=>week(empty,'g',last,schools));
 const {title,description}=panel.embeds[0];
 assert.ok(title.endsWith('28/12/2026 a 03/01/2027'));
 assert.ok(description.includes('**Sábado / Sábado · 02/01**\nSem aulas / Sin clases'));
 assert.ok(description.includes('**Domingo / Domingo · 03/01**\nSem aulas / Sin clases'));
 const [prev,current,next]=panel.components[0].components;
 assert.equal(prev.custom_id,'week:'+(last-7)+':0');
 assert.equal(current.custom_id,'week:now:0');
 const following=await week(empty,'g',Number(next.custom_id.split(':')[1]),schools);
 assert.ok(following.embeds[0].title.endsWith('04/01/2027 a 10/01/2027'));
 assert.equal(following.components[0].components[0].custom_id,'week:'+last+':0');
});
test('muitas aulas, horário local, tema e professor sem ping',async()=>{
 const rows=Array.from({length:90},(_,j)=>({inicio:new Date(start*86400000+10800000+j*60000),tema:'x'.repeat(100),professor:'123',escola:'A'}));
 const db={query:async()=>({rows})};
 let total=0;
 for(let p=0;p<10;p++){
  const body=await week(db,'g',start,schools,p);
  assert.deepEqual(body.allowed_mentions.parse,[]);
  const text=body.embeds[0].description;
  assert.ok(text.length<=4096);
  if(!p)assert.match(text,/00:00.*Alteração.*xxx.*<@123>/);
  total+=text.match(/<@123>/g).length;
  if(!body.components[0].components.some(c=>c.label==='Mais aulas'))break;
 }
 assert.equal(total,90);
});
test('consulta privada e navegação sem editar o painel',async()=>{
 for(const ephemeral of [true,false]){
  let deferred=false;
  const i={customId:'week:'+(start+7)+':0',message:{flags:{has:()=>ephemeral}},
   deferReply:async o=>{assert.equal(o.flags,64);assert.ok(!ephemeral);deferred=true;},
   deferUpdate:async()=>{assert.ok(ephemeral);deferred=true;},
   editReply:async b=>{assert.ok(deferred);assert.match(b.embeds[0].title,/21\/12\/2026/);}};
  await navigate(i,empty,'g',schools);
 }
});
test('visibilidade herdada, escrita restrita',()=>{
 const mask=P.SendMessages|P.CreatePublicThreads|P.CreatePrivateThreads|P.AddReactions|P.SendMessagesInThreads;
 const list=permissions({guild_id:'g',permission_overwrites:[{id:'member',type:1},{id:'bot',type:1},{id:'pending',type:0},{id:'g',type:0,allow:'0',deny:String(P.ViewChannel)},{id:'student',type:0,allow:String(P.ViewChannel|mask),deny:'0'}]},'pending');
 assert.equal(list.length,3);assert.ok(list.every(o=>o.type===0&&o.id!=='pending'));
 assert.ok(BigInt(list[0].deny)&P.ViewChannel);
 assert.ok(BigInt(list[1].allow)&P.ViewChannel);
 for(const o of list.slice(0,2)){assert.equal(BigInt(o.allow)&mask,0n);assert.equal(BigInt(o.deny)&mask,mask);}
 for(const o of list.slice(2))assert.ok(BigInt(o.allow)&P.SendMessages);
});

test('só uma edição efetiva do painel após ação dispara a menção',async()=>{
 const events=[];
 let rows=[],message;
 const parent={id:'1581897858859147396',type:4,permission_overwrites:[]};
 const channel={id:'cal',type:0,parent_id:parent.id,name:'📅・calendário-acadêmico',
  permission_overwrites:permissions({...parent,guild_id:'g'})};
 const rest={
  get:async path=>path.endsWith('/channels')?[parent,channel]:message,
  patch:async(_, {body})=>{events.push('edit');message={...body,id:'panel'};}
 };
 message={id:'panel',embeds:[],components:[]};
 const db={query:async sql=>({rows:sql.includes('corvo_aulas')?rows:sql.includes('corvo_painel')?[{mensagem:'panel'}]:[]})};
 const tx=async(_,fn)=>{const result=await fn(db);events.push('commit');return result;};
 const calendar=require('./calendar').install({on(){},rest,user:{id:'bot'}},'g',db,schools,tx);
 const ping=async()=>events.push('ping');
 await calendar.refresh();
 await calendar.refresh(ping);
 assert.deepEqual(events,['edit','commit','commit']);
 rows=[{inicio:new Date(),tema:'Teste',escola:'D',professor:'1'}];
 await calendar.refresh(ping);
 await calendar.refresh();
 assert.deepEqual(events.slice(3),['edit','commit','ping','commit']);
});
