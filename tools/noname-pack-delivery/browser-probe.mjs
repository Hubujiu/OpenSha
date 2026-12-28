// SPDX-License-Identifier: GPL-3.0-only
// Synthetic surrounding fixture; original core modules and generated pack bundles execute.
import "vue/dist/vue.esm-browser.js";
import * as core from "./noname.js";
import {importCharacterPack} from "./noname/init/import.ts";
import "./noname/init/polyfill.ts";
import {loadSelected} from "./pack-load-source.mjs";
const {lib}=core;
lib.config={...lib.config,mode:"identity",ignore_error:false,debug:false,dev:false,touchscreen:false,autoskilllist:[]};
core.setStatus();core.setGame();
const {game,_status}=core;
if(typeof game.import!=="function"||!(lib.imported&&typeof lib.imported==="object"))throw Error("original native import method/registry missing");
function frames(){
 const out=[];
 for(const line of (new Error().stack??"").split("\n").slice(1)){
  if(line.includes("/pack-probe.js:"))continue;
  const m=line.match(/https?:\/\/[^/]+(\/[^)\s?:]+)(?:\?[^):\s]+)?:(\d+):(\d+)/);
  if(m)out.push({site:m[1]+":"+m[2]+":"+m[3],frame:line.slice(0,m.index).trim().replace(/^at\s+/,"").replace(/\($/,"").trim()});
  else out.push({site:null,frame:line.trim()});
 }
 return out;
}
window.__packReady=true;
window.__loadPacks=async names=>{
 if(!Array.isArray(names)||!names.length||new Set(names).size!==names.length||!names.every(n=>["xianding","sixiang"].includes(n)))throw Error("invalid fixture pack input");
 if(Object.keys(lib.imported.character??{}).length)throw Error("pack fixture requires fresh registry");
 const trace=[];let state=1974,draws=0;
 const nativeRandom=Math.random,nativeImport=game.import;
 const mark=(kind,value)=>trace.push({ordinal:trace.length,kind,value});
 // Fixed seed in every separate browser; never replay or reorder random values by source name.
 Math.random=()=>{state=(Math.imul(state,1664525)+1013904223)>>>0;draws++;const value=state/4294967296;mark("rng",{draw:draws,state,value,frames:frames()});return value;};
 game.import=function(...args){mark("native-game-import",{type:args[0],contentType:typeof args[1],frames:frames()});return Reflect.apply(nativeImport,this,args);};
 try{
  mark("actual-loader-input",{names:names.slice(),seed:1974});
  // The generated fixture executes the original concurrent loop and allSettled source fragments.
  await loadSelected({get:key=>{if(key!=="all")throw Error("unexpected fixture config read");return {characters:names};}},importCharacterPack,_status);
  const keys=Object.keys(lib.imported.character??{});
  const translation=Object.fromEntries(keys.map(k=>[k,k==="xianding"?lib.imported.character[k].translate?.dclaoyan:lib.imported.character[k].translate?.std_nanhualaoxian]));
  const result={names:names.slice(),registryOrder:keys,translation,trace,randomCalls:draws,seedState:state,loaderSettled:true,actualNativeImport:true,fullApplicationBootstrap:false};
  if(keys.length!==names.length||names.some(n=>!keys.includes(n)))return {...result,hold:"original pack registry incomplete"};
  return result;
 }finally{Math.random=nativeRandom;game.import=nativeImport;}
};
