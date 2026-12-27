// Only copied into the disposable identity replay. No policy reaches the UI.
import assert from "node:assert/strict";
import {emit} from "./zones.ts";
import {adapters} from "./adapters.mjs";

export function trial(g,hook,...args){
  if(hook==="start"){
    const p=g.players.find(p=>p.general?.versionKey);
    if(!p)return;
    const key=p.general.versionKey;
    assert.ok(adapters[key],key+" missing adapter");
    g.h209={key,i:p.seat,s:adapters[key].init?.(g,p.seat)??{}};
  }
  if(!g.h209)return;
  const {key,i,s}=g.h209,fn=adapters[key][hook];
  if(!fn)return;
  assert.equal(key,g.players[i].general.versionKey);
  if(hook==="handDelta" || hook==="choices")return fn(g,i,s,...args);
  const say=(address,name,seq)=>{
    if(!address)return;
    const {versionKey,sourceId,skillId,branchId}=address;
    assert.equal(key,versionKey);
    assert.equal(address.kind,"skill");
    const origin={versionKey,sourceId,skillId,branchId};
    if(hook==="beforeAction" && skillId==="sk-13880"){
      const flag="rule#zujin-"+args[0].as;
      assert.ok(!g.turn.flags.includes(flag));
      g.turn.flags.push(flag);
    }
    if(seq===undefined)return emit(g,{type:"skill",actor:i,name,origin});
    const index=g.events.findIndex(e=>e.seq===seq),e=g.events[index];
    assert.ok(e && e.type==="skill" && e.actor===i && e.name===name && !e.origin);
    g.events[index]={...e,origin};
  };
  if(hook==="beforeAction"){
    const [a,q]=args;
    return fn({...g,prompt:q,revision:g.revision-1},i,s,say,a);
  }
  return fn(g,i,s,say,...args);
}
