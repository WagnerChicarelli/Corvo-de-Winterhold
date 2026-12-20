'use strict';
const {AsyncLocalStorage}=require('node:async_hooks');
const context=new AsyncLocalStorage();
const catalogs={'pt-BR':require('./locales/pt-BR.json'),es:require('./locales/es.json')};
const run=(lang,fn)=>context.run(lang,fn);
function t(key,values={},lang=context.getStore()||'pt-BR'){
 if(lang==='both')return both(key,values);
 let text=catalogs[lang]?.[key];
 if(typeof text!=='string'){
  console.warn('i18n missing',lang,key);
  text=catalogs['pt-BR'][key]??key;
 }
 return text.replace(/\{(\w+)\}/g,(match,k)=>String(values[k]??match));
}
function both(key,values={},sep=' / '){
 const pt=t(key,values,'pt-BR'),es=t(key,values,'es');
 if(key==='calendar.saturday'||key==='calendar.sunday')return pt+sep+es;
 return pt===es?pt:pt+sep+es;
}
function command(builder){
 const data=builder.toJSON();
 function visit(obj){
  const key=Object.keys(catalogs['pt-BR']).find(k=>catalogs['pt-BR'][k]===obj.description);
  if(!key)throw Error('Missing command description '+obj.name);
  const name=({aviso:'aviso',jogador:'jugador',motivo:'motivo',cargo:'rol',adicionar:'añadir',remover:'quitar',membro:'miembro',clear:'limpiar',corvo:'cuervo',pendentes:'pendientes'})[obj.name]||obj.name;
  obj.name_localizations={'pt-BR':obj.name,'es-ES':name,'es-419':name};
  const es=t(key,{},'es');
  obj.description_localizations={'pt-BR':obj.description,'es-ES':es,'es-419':es};
  obj.options?.forEach(visit);
 }
 visit(data);
 return data;
}
module.exports={t,both,run,command,catalogs};
