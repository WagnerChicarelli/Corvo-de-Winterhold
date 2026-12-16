'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {run}=require('./i18n'),r=require('./registration'),races=require('./races');
const submit=values=>r.readStep({getTextInputValue:id=>({nome:'Luna',idade:'21'})[id],getStringSelectValues:()=>values},1);
test('seleção obrigatória de uma raça nas duas línguas, com os mesmos nomes',()=>{
 const menus=['pt-BR','es'].map(lang=>run(lang,()=>r.modal(1).toJSON().components[1]));
 assert.deepEqual(menus.map(x=>x.label),['Raça do personagem','Raza del personaje']);
 assert.deepEqual(menus.map(x=>x.component.placeholder),['Selecione a raça do seu personagem','Selecciona la raza de tu personaje']);
 assert.deepEqual(menus[0].component.options,menus[1].component.options);
 for(const {component:m,type} of menus){
  assert.equal(type,18);assert.equal(m.type,3);assert.ok(m.required);
  assert.equal(m.min_values,1);assert.equal(m.max_values,1);
  assert.equal(new Set(m.options.map(o=>o.value)).size,10);
  assert.ok(!m.options.some(o=>o.default));
  const labels=m.options.map(o=>o.label);
  assert.deepEqual(labels,[...labels].sort((a,b)=>a.localeCompare(b,'pt-BR')));
  for(const {value,label} of m.options){
   const data=r.validate(submit([value]),1);
   assert.equal(data.raca,label);
   for(const lang of ['pt-BR','es'])run(lang,()=>{
    assert.equal(r.nickname(data),'Luna | '+label);
    assert.equal(r.mine({stage:'done',data}).embeds[0].fields[1].value,label);
   });
  }
 }
});
test('rejeita texto livre, seleção múltipla e identificador forjado',()=>{
 for(const input of [[],null,'nord',['Nord'],[' nord'],['orc','nord'],['Orsimer'],['constructor'],['__proto__'],['x']])assert.throws(()=>submit(input));
 assert.throws(()=>r.readStep({getTextInputValue:()=> 'Nord'},1));
 assert.throws(()=>r.validate({nome:'Luna',idade:'21',raca:'Custom'},1));
});
test('aliases antigos são apenas para leitura e migração',()=>{
 for(const [raw,name] of Object.entries({Orsimer:'Orc',Orco:'Orc','Bretón':'Bretão',Breton:'Bretão','Bretã':'Bretão','Nórdico':'Nord','Guardia Rojo':'Redguard',Argonian:'Argoniano','High Elf':'Altmer','Alto-Elfo':'Altmer','Wood Elf':'Bosmer','Dark Elf':'Dunmer',kajiit:'Khajiit',imperial:'Imperial'})){
  assert.equal(races.canonical(raw),name);
  assert.equal(r.mine({stage:'done',data:{raca:raw}}).embeds[0].fields[0].value,name);
 }
 assert.equal(races.display('Elfo'),'Elfo');
 assert.equal(races.canonical('Elfo'),undefined);
});
