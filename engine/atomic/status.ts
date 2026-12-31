import type {CardId,Seat} from "../cards.ts";
import type {Game} from "../model.ts";
import {def} from "../zones.ts";
import {recognized} from "../conversions.ts";
import {permitted} from "./access.ts";
import {registeredContract} from "./commands.ts";
import type {Capability} from "./registry.ts";

// Only installed callers can bind these immediate commands. They have no
// portable rule syntax and cannot carry a continuation or a raw ledger edit.
export type Orientation=
  |readonly ["chain",card:CardId,as:string|null]
  |readonly ["release",cause:"fire"|"thunder"|"selection"]
  |readonly ["faceUp"]
  |readonly ["turnOver"]
  |readonly ["overlapCost"]
  |readonly ["restoreStatus"]
  |readonly ["turnTarget",source:Seat]
  |readonly ["turnOnFailure",card:CardId]
  |readonly ["penalizeSuit",card:CardId];
export type Shield=readonly ["absorb",amount:number]|readonly ["shield",credit:1];
export type StatusIntent=Orientation|Shield;
export type StatusName=StatusIntent[0];

// The numeric edit is part of the existing replay format. The two host
// mechanics have no operation in the installed skill language.
type Installed=Exclude<StatusName,"chain"|"absorb">;
type Description<K extends StatusName>={
  kind:number;
  size:Extract<StatusIntent,readonly [K,...unknown[]]>["length"];
} & (K extends Installed?{operation:K & Capability["operation"]}:{host:readonly string[]});
export const statusCommands=Object.freeze({
  chain:{kind:0,size:3,host:["OpenSha.Status.chain_iff"]},
  release:{kind:1,size:2,operation:"release"},
  faceUp:{kind:2,size:1,operation:"faceUp"},
  absorb:{kind:3,size:2,host:["OpenSha.Status.shield_nonincreasing"]},
  turnOver:{kind:4,size:1,operation:"turnOver"},
  overlapCost:{kind:5,size:1,operation:"overlapCost"},
  restoreStatus:{kind:6,size:1,operation:"restoreStatus"},
  turnTarget:{kind:7,size:2,operation:"turnTarget"},
  turnOnFailure:{kind:8,size:2,operation:"turnOnFailure"},
  penalizeSuit:{kind:9,size:2,operation:"penalizeSuit"},
  shield:{kind:10,size:2,operation:"shield"},
} as const satisfies {[K in StatusName]:Description<K>});

export function statusContract(name:StatusName){
  if(!Object.hasOwn(statusCommands,name))throw Error("Unknown status operation");
  const info=statusCommands[name];
  return "operation" in info ? registeredContract(info.operation) : info;
}

function requireStatus(ok:boolean){
  if(!ok)throw Error("Invalid status authority");
}
function physical(g:Game,id:CardId){
  return Number.isSafeInteger(id)&&id>=0&&id<g.scenario.cards.length;
}

// Authorization here covers current seat, arity, physical evidence and local
// flags. The caller binds the selected rule and the replay independently
// checks its program, owner, choice, payment and conversion receipts.
export function prepareStatus(g:Game,seat:Seat,c:StatusIntent){
  const name=c[0];
  statusContract(name);
  const {kind,size}=statusCommands[name];
  requireStatus(c.length===size&&permitted(g,"recipient",seat));
  let {linked,faceDown,shield}=g.players[seat];
  let value=0;
  switch(c[0]){
    case "chain":{
      value=c[1];
      requireStatus(physical(g,value)&&g.resolving.includes(value)&&
        (c[2]===null||typeof c[2]==="string"&&!!c[2]));
      const face=def(g,{card:value,as:c[2]??undefined});
      requireStatus(face.effect.kind==="status"&&face.effect.flag==="linked");
      if(g.scenario.identity)requireStatus(recognized(g.receipts??[],value,face.name,"铁索连环"));
      linked=!linked;break;
    }
    case "release":
      requireStatus(linked&&(c[1]==="fire"||c[1]==="thunder"||c[1]==="selection"));
      // Selected resets and fire propagation both used edit value 1.
      value=c[1]==="thunder"?2:1;
      linked=false;break;
    case "faceUp":
      requireStatus(faceDown);
      faceDown=false;break;
    case "absorb":
      value=c[1];
      requireStatus(Number.isSafeInteger(value)&&value>0&&value<=shield);
      shield-=value;break;
    case "turnOver":case "overlapCost":
      faceDown=!faceDown;break;
    case "restoreStatus":
      linked=faceDown=false;break;
    case "turnTarget":
      value=c[1];
      requireStatus(value!==seat&&permitted(g,"address",value));
      faceDown=!faceDown;break;
    case "turnOnFailure":case "penalizeSuit":
      value=c[1];
      requireStatus(physical(g,value)&&(c[0]==="turnOnFailure"?g.resolving:g.discardPile).includes(value));
      faceDown=!faceDown;break;
    case "shield":
      value=c[1];
      requireStatus(value===1&&Number.isSafeInteger(shield+1));
      shield++;break;
    default:throw Error("Unknown status operation");
  }
  return {edit:{kind,value},linked,faceDown,shield};
}
