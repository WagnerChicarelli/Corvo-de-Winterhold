'use strict';
// Stable Discord values and language-independent character names.
const races=[
 ['altmer','Altmer','High Elf','Alto Elfo'],
 ['argonian','Argoniano'],
 ['bosmer','Bosmer','Wood Elf'],
 ['breton','Bretão','Bretón','Bretã'],
 ['dunmer','Dunmer','Dark Elf'],
 ['imperial','Imperial'],
 ['khajiit','Khajiit','kajiit'],
 ['nord','Nord','Nórdico'],
 ['orc','Orc','Orsimer','Orco'],
 ['redguard','Redguard','Guardia Rojo']
];
const names=new Map(races.map(([id,name])=>[id,name]));
const key=value=>value.trim().toLowerCase().normalize('NFD').replace(/\p{M}/gu,'').replace(/[-\s]+/g,' ');
const legacy=new Map();
for(const row of races)for(const alias of row)legacy.set(key(alias),row[1]);
const canonical=value=>typeof value==='string'?legacy.get(key(value)):undefined;
const display=value=>canonical(value)??value;
const options=value=>Array.from(names,([id,label])=>({label,value:id,default:label===canonical(value)}));
const selected=values=>Array.isArray(values)&&values.length===1?names.get(values[0]):undefined;
const official=value=>races.some(([,name])=>name===value);
module.exports={canonical,display,options,selected,official};
