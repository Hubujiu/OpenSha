import { expect,test } from "nsh/test";
import { finishYanyu,mouXiahoushi,qiaoshi,qiaoshiActor,recordQiaoshi,startYanyu,yanyu } from "../engine/abilities/msgs-5356.ts";
import type { XiahoushiState } from "../engine/abilities/msgs-5356.ts";
import { damage,lose } from "../engine/damage.ts";
import { perspective } from "../engine/view.ts";
import { checkPiles,checkTransfers } from "../engine/ledger.ts";
import { emit } from "../engine/zones.ts";
import type { Game } from "../engine/model.ts";
import { bench } from "./lab.ts";
import { choose,setup,take } from "./position.ts";

const clone=<T>(x:T):T=>JSON.parse(JSON.stringify(x));
const state=():XiahoushiState=>({owner:0,versionKey:"msgs-5356-classic",hits:[]});
function position(){
  const g=bench(["张飞","赵云","孙尚香"],[["杀","火杀","雷杀","桃"]]);
  const s=state();
  g.transfers=[];
  const phase=startYanyu(g,s)!;
  expect(phase).toBe(g.sequence);
  return {g,s,phase};
}
// Real native resolution, with the decision boundary inserted underneath
// the skill's effects. The integration host supplies its own continuation.
function settle(g:Game,base:number){
  g.stack.splice(base,0,{kind:"resume"});
  return choose({...g,prompt:{kind:"pick",actor:g.turn.seat,title:"continue",options:[{label:"continue",steps:[]}]}});
}
function hit(g:Game,s:XiahoushiState,source:number|null,amount=1){
  damage(g,{kind:"damage",source,target:0,damage:amount,nature:"normal",spread:false});
  return recordQiaoshi(g,s);
}

test("[msgs-5356-classic/sk-5359] 樵拾 only the source decides, heals actual damage before drawing, once per turn",()=>{
  const {g,s}=position();
  g.players[0].shield=1;
  const seq=hit(g,s,1,3)!;
  expect(qiaoshiActor(g,s,seq)).toBe(1);
  expect(s.hits[0].amount).toBe(2);
  const before=perspective(g,2),base=g.stack.length,at=g.events.length;
  expect(qiaoshi(g,s,seq,g.revision,0,true)).toBe(undefined);
  expect(qiaoshi(g,s,seq,g.revision-1,1,true)).toBe(undefined);
  expect(perspective(g,2)).toEqual(before);
  const restored=clone({g,s});
  for(const x of [{g,s},restored]){
    expect(qiaoshi(x.g,x.s,seq,x.g.revision,1,true)).toEqual({versionKey:"msgs-5356-classic",
      kind:"skill",sourceId:"printed",skillId:"sk-5359",branchId:"base"});
    expect(qiaoshi(x.g,x.s,seq,x.g.revision,1,true)).toBe(undefined);
    const q=settle(x.g,base);
    expect(q.events.slice(at).map(e=>e.type)).toEqual(["heal","draw"]);
    expect(q.players[0].hp).toBe(q.players[0].maxHp);
    expect(q.players[1].hand).toHaveLength(2);
    expect("hand" in perspective(q,2).players[1]).toBe(false);
    expect(hit(q,x.s,2)).toBe(undefined);
    q.turn.number++;
    expect(hit(q,x.s,2)).toBe(q.sequence);
  }
});

test("[msgs-5356-classic/sk-5359] 樵拾 rejection closes that hit only, prevention and HP loss are not damage",()=>{
  const {g,s}=position();
  g.players[0].shield=1;
  expect(hit(g,s,1)).toBe(undefined);
  lose(g,{kind:"loseHp",target:0,amount:1});
  expect(recordQiaoshi(g,s)).toBe(undefined);
  const seq=hit(g,s,1)!;
  const before=perspective(g,0);
  expect(qiaoshi(g,s,seq,g.revision,1,false)).toBe(undefined);
  expect(qiaoshi(g,s,seq,g.revision,1,true)).toBe(undefined);
  expect(recordQiaoshi(g,s)).toBe(undefined);
  expect(perspective(g,0)).toEqual(before);
  const next=hit(g,s,2)!;
  expect(qiaoshiActor(g,s,next)).toBe(2);
  expect(qiaoshi(g,s,next,g.revision,2,true)?.branchId).toBe("base");
  for(const source of [0,null]){
    const other=position();
    expect(hit(other.g,other.s,source)).toBe(undefined);
  }
});

test("[msgs-5356-classic/sk-5360] 燕语 pays one physical Slash per draw, only twice, then another woman draws six",()=>{
  const {g,s,phase}=position();
  const [a,b,c]=g.players[0].hand,base=g.stack.length,before=clone(g);
  expect(yanyu(g,s,phase,g.revision,a)?.branchId).toBe("cycle");
  expect(yanyu(g,s,phase,g.revision,b)).toBe(undefined);
  checkPiles(before,g);checkTransfers(before,g);
  const next=settle(g,base);
  expect(next.players[0].hand).toHaveLength(4);
  expect(yanyu(next,s,phase,next.revision,b)?.branchId).toBe("cycle");
  const q=settle(next,base);
  expect(q.discardPile).toEqual([a,b]);
  expect(q.events.filter(e=>e.type==="recast")).toHaveLength(0);
  expect(yanyu(q,s,phase,q.revision,c)).toBe(undefined);
  expect(finishYanyu(q,s,phase,q.revision,2)).toBe(undefined);
  q.prompt=null;
  expect(finishYanyu(q,s,phase,q.revision,0)).toBe(undefined);
  const saved=clone({g:q,s});
  for(const x of [{g:q,s},saved]){
    expect(finishYanyu(x.g,x.s,phase,x.g.revision,2)?.branchId).toBe("gift");
    expect(finishYanyu(x.g,x.s,phase,x.g.revision,2)).toBe(undefined);
    const done=settle(x.g,base);
    expect(done.players[2].hand).toHaveLength(6);
    expect(done.players[0].hand).toHaveLength(4);
    expect("hand" in perspective(done,1).players[2]).toBe(false);
  }
});

test("[msgs-5356-classic/sk-5360] 燕语 one thunder slash gives three, extra play phase resets, gift cancellation final",()=>{
  const {g,s,phase}=position(),base=g.stack.length;
  const [a,,c]=g.players[0].hand;
  expect(yanyu(g,s,phase,g.revision,c)?.branchId).toBe("cycle");
  const q=settle(g,base);
  q.prompt=null;
  expect(finishYanyu(q,s,phase,q.revision,1)?.branchId).toBe("gift");
  const next=settle(q,base);
  expect(next.players[1].hand).toHaveLength(3);
  emit(next,{type:"phase",phase:"play",actor:0});
  const second=startYanyu(next,s)!;
  expect(startYanyu(next,s)).toBe(undefined);
  expect(yanyu(next,s,phase,next.revision,a)).toBe(undefined);
  expect(yanyu(next,s,second,next.revision,a)?.branchId).toBe("cycle");
  const end=settle(next,base);
  end.prompt=null;
  const before=clone(end.stack);
  finishYanyu(end,s,second,end.revision,null);
  expect(finishYanyu(end,s,second,end.revision,1)).toBe(undefined);
  expect(end.stack).toEqual(before);
});

test("[msgs-5356-classic/sk-5360] 燕语 version, phase, stale, hidden, cancelled and invalid costs leave no public trace",()=>{
  const {g,s,phase}=position(),[a,,,peach]=g.players[0].hand,before=perspective(g,2);
  expect(Object.keys(mouXiahoushi.skills)).toEqual(["sk-5359","sk-5360"]);
  expect(yanyu(g,{...s,versionKey:"msgs-5356-other"},phase,g.revision,a)).toBe(undefined);
  expect(yanyu(g,s,phase,g.revision-1,a)).toBe(undefined);
  for(const id of [null,peach,g.drawPile[0]])expect(yanyu(g,s,phase,g.revision,id)).toBe(undefined);
  g.players[0].concealed=true;
  expect(yanyu(g,s,phase,g.revision,a)).toBe(undefined);
  delete g.players[0].concealed;
  g.turn.phase="discard";
  expect(yanyu(g,s,phase,g.revision,a)).toBe(undefined);
  g.turn.phase="play";
  expect(perspective(g,2)).toEqual(before);
  expect(s.phase?.count).toBe(0);
  g.prompt=null;
  expect(finishYanyu(g,s,phase,g.revision,1)).toBe(undefined);
});

test("[msgs-5356-classic/sk-5360] 燕语 obeys a material payment prohibition",()=>{
  const g=setup([],[{id:15360,title:"禁付",point:"@canPay",bindTo:"actor",
    requireAll:[{isCard:{name:"杀"}}],replace:{fix:{n:0}}}]);
  const s=state(),card=take(g,"杀"),phase=startYanyu(g,s)!;
  expect(phase).toBe(g.sequence);
  g.players[0].hand.push(card);
  expect(yanyu(g,s,phase,g.revision,card)).toBe(undefined);
  expect(g.players[0].hand).toEqual([card]);
});
