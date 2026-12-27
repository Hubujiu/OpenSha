// Force every portable card-name edit in a real match, with all offered
// commands checked at each boundary and independent Lean prefix replay.
import assert from "node:assert/strict";
import {execFileSync,spawnSync} from "node:child_process";
import {join,resolve} from "node:path";
import {appendFileSync,writeFileSync,unlinkSync} from "node:fs";
import {act,createGame,chooseBotAction,perspective,legalActions,checkState,asFace,definePack} from "../engine/index.ts";
import {authorize,certify,project,command} from "../engine/kernel.ts";
import {aliases} from "../engine/generated.ts";
import {identity} from "../standard/identity.ts";

function converted(face,seed) {
  const raw=face==="闪"?"桃":"闪";
  const family=["无懈可击","乐不思蜀","兵粮寸断","铁索连环","酒","闪电"].includes(face);
  const rulePack=definePack([{id:941,point:"@cardName",title:"试验",bindTo:"actor",replace:asFace(face),
    requireAll:[family?{family:{name:"基本"}}:{isCard:{name:raw}}]}]);
  let g=createGame({...identity(5),rulePack},seed);
  const initial=project(g),moves=[];
  let uses=0,seen=false,offers=0;
  const extra=family?32:2;
  for(let i=0;i<180 && g.prompt;i++){
    const v=perspective(g,g.prompt.actor);
    const frame=project(g);
    for(const a of legalActions(g)){authorize(frame,command(a));offers++}
    const a=v.actions.find(a=>a.as===face)??(family?v.actions[0]:chooseBotAction(v));
    const as=a.as===face&&g.scenario.cards[a.card].name!==face;
    if(as)uses++;
    const stop=as&&!seen;
    if(stop)seen=i+extra;
    g=act(g,a);checkState(g);
    moves.push({action:command(a),next:project(g)});
    if(seen && i>=seen)break;
  }
  if(uses)return {trace:{initial,moves},offers,uses};
}

export function verifyConversions(work,runner) {
  const path=join(work,"faces.ndjson"),bad=join(work,"wrong-face.ndjson");
  writeFileSync(path,"");
  let offers=0,uses=0,steps=0,rejected=0;
  const reject=(trace,index,mutate)=>{
    const t=JSON.parse(JSON.stringify({initial:trace.initial,moves:trace.moves.slice(0,index+1)}));
    const e=t.moves[index],before=t.moves[index-1].next;
    mutate(e.next,before);
    authorize(before,e.action);
    assert.throws(()=>certify(before,e.next,e.action));
    writeFileSync(bad,JSON.stringify(t)+"\n");
    const result=spawnSync(runner,["prefix",bad],{windowsHide:true,encoding:"utf8"});
    assert.equal(result.status,1);
    assert.ok(result.stderr.includes("rejected after revision "+index+","),result.stderr);
    rejected++;
  };
  for(const face of aliases){
    let test;
    for(const seed of [7,39,243,5,16]){
      test=converted(face,seed);
      if(test)break;
    }
    assert.ok(test,"No conversion to "+face);
    const {trace}=test;
    offers+=test.offers;uses+=test.uses;steps+=trace.moves.length;
    appendFileSync(path,JSON.stringify(trace)+"\n");
    if(["闪电","无懈可击","乐不思蜀","兵粮寸断"].includes(face)){
      const i=trace.moves.findIndex(e=>e.action.name===face && e.next.receipts.some(r=>r.id===e.action.costs[0]));
      assert.ok(i>0,"No retained "+face);
      reject(trace,i,s=>s.receipts.pop());
      reject(trace,i,s=>s.receipts.at(-1).kind=6);
      reject(trace,i,s=>s.receipts.push(s.receipts.at(-1)));
    }
  }
  console.log(execFileSync(runner,["prefix",path],{windowsHide:true,encoding:"utf8"}).trim());
  unlinkSync(path);unlinkSync(bad);
  console.log("Checked "+aliases.length+" card face edits across "+steps+" moves, "+offers+
    " offers and "+uses+" conversions. Rejected "+rejected+" corrupted receipts.");
}

if(import.meta.main)verifyConversions(resolve(".nsh/ci"),resolve("formal/.lake/build/bin",process.platform==="win32"?"rules.exe":"rules"));
