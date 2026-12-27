// H3 isolated targetCheck hook, before recordTarget. Receipts are private,
// not ordinary fields (屯田) or treasure cargo. I must include these in the
// attached-zone ledger and inventory before enabling the hook in a match.
import {isBlack} from "../cards.ts";
import type {Game,Use} from "../model.ts";
import {attached,discard,move,receive,table} from "../movement.ts";
import {canTake} from "../ruleset/permissions.ts";
import {recordTarget} from "../triggers.ts";
import {def,detach,draw,emit,remove} from "../zones.ts";
import {printed} from "./filters.ts";
import {has} from "./loadout.ts";

export const wenPin={versionKey:"msgs-2768-classic",skillId:"sk-2771",name:"文聘",
  gender:"男",faction:"魏",hp:4,skills:["镇卫"]} as const;
type GuardGame=Game & {zhenwei?:{turn:number;user:number;cards:number[]}[]};
type Branch="redirect"|"hold";
type Decision={revision:number;seq:number;actor:number;skillId:string;branch:Branch|"pass";cost?:number};
export const supportsWenPin=(mode:string)=>mode==="身份" || mode==="欢乐";

function opportunity(g:GuardGame,actor:number){
  const p=g.players[actor],head=g.stack.at(-1);
  if(g.result!==null || g.prompt || head?.kind!=="targetCheck" || !p || p.life!=="alive" ||
    !p.general || !("versionKey" in p.general) || p.general.versionKey!==wenPin.versionKey ||
    !has(p,"镇卫") || (!g.scenario.identity && g.scenario.contest!=="auction"))return;
  const u=head.use,user=g.players[u.actor],target=u.target==null?undefined:g.players[u.target];
  if(!user || user.life!=="alive" || !target || target.life!=="alive" || target.hp>=p.hp ||
    p===user || target===user || target===p || u.judging || u.extra?.length || g.veil?.card===u.card)return;
  const cards=u.materials??[u.card],face=def(g,u);
  if(!cards.length || new Set(cards).size!==cards.length || !cards.every(id=>g.resolving.includes(id)))return;
  const slash=face.effect.kind==="attack" && face.effect.aim==="other";
  if(!slash && !((face.family==="锦囊" || face.family==="延时") &&
    cards.every(id=>isBlack(printed(g,user,id)))))return;
  const same=(v:Use)=>v.actor===u.actor && v.card===u.card;
  const targets=g.stack.filter(e=>e.kind==="target" && same(e.use));
  if(targets.length!==1 || targets[0].kind!=="target" || targets[0].use.target!==u.target)return;
  const costs=[...p.hand,...Object.values(p.equipment)].filter(id=>canTake(g,actor,actor,false,id));
  if(costs.length)return {p,u,cards,same,costs};
}

// Called with the authenticated viewer. No choice or card list for observers.
export function guardCosts(g:GuardGame,actor:number,viewer:number){
  return actor===viewer ? opportunity(g,actor)?.costs??[] : [];
}

export function guard(g:GuardGame,d:Decision){
  if(d.revision!==g.revision || d.seq!==g.sequence || d.skillId!==wenPin.skillId)return false;
  const window=opportunity(g,d.actor);
  if(!window)return false;
  const {p,u,cards,same,costs}=window;
  if(d.branch==="pass"){
    if(d.cost!==undefined)return false;
    // Leave normal target validation to the engine by consuming the check here.
    g.stack.pop();
    recordTarget(g,u);
    return true;
  }
  if((d.branch!=="redirect" && d.branch!=="hold") || d.cost===undefined || !costs.includes(d.cost))return false;
  const actor=p.seat,origin={versionKey:wenPin.versionKey,skillId:wenPin.skillId,
    sourceId:"printed" as const,branchId:d.branch};
  // Rebind by use key across JSON round trips, including all remaining
  // per-target timings. The use-level close and other uses must survive.
  const redirected={...u,target:actor};
  g.stack=g.stack.filter(e=>{
    if(e.kind==="settle" && d.branch==="hold" && cards.includes(e.card))return false;
    if((e.kind==="target" || e.kind==="targetCheck" ||
        (e.kind==="time" && (e.point==="指定目标后" || e.point==="成为目标后"))) && same(e.use)){
      if(d.branch==="hold")return false;
      e.use=redirected;
    }
    return true;
  });
  emit(g,{type:"skill",actor,name:"镇卫",...{origin}});
  discard(g,d.cost,detach(g,p,d.cost));
  emit(g,{type:"discard",actor,card:d.cost});
  if(d.branch==="redirect"){
    draw(g,p,1);
  }else{
    for(const id of cards){
      remove(g.resolving,id);
      move(g,id,table,attached(u.actor));
    }
    (g.zhenwei??=[]).push({turn:g.turn.number,user:u.actor,cards:[...cards]});
    emit(g,{type:"cancel",actor:u.actor,card:u.card,as:u.as});
  }
  return true;
}


// Just before the next turn (also extra turns), never at start of end phase.
export function returnGuarded(g:GuardGame){
  if(g.stack.at(-1)?.kind!=="next" || g.prompt || !g.zhenwei?.length ||
    g.zhenwei.some(r=>r.turn!==g.turn.number))return false;
  const due=g.zhenwei;
  delete g.zhenwei;
  for(const {user,cards} of due){
    const p=g.players[user];
    for(const id of cards){
      if(p.life==="dead")discard(g,id,attached(user));
      else receive(g,p,id,attached(user));
    }
  }
  return true;
}
