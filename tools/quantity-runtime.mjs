import assert from "node:assert/strict";
import {identity} from "../standard/identity.ts";
import {catalogHero} from "../content/hero-catalog.ts";
import {skillActions} from "../content/skill-actions.ts";
import {skillOffers} from "../content/skill-offers.ts";
import {skillSets} from "../content/skill-sets.ts";
import {skillEvents} from "../content/skill-events.ts";
import {act,createGame} from "../engine/game.ts";
import {legalActions} from "../engine/rules.ts";
import {resolveEffect} from "../engine/effects.ts";
import {snapshot} from "../engine/ruleset/core.ts";
import {definePack,readPack} from "../engine/ruleset/pack.ts";
import {runFrame,takeExpectation} from "../engine/triggers.ts";
import {requireResult} from "../engine/atomic/projection.ts";
import {popEffect,enqueueEffects} from "../engine/atomic/stack.ts";
import {selectAction} from "../engine/atomic/actions.ts";
import {chargeFamily,answerFamily} from "../engine/atomic/offers.ts";
import {commitSet} from "../engine/atomic/sets.ts";
import {startEvent} from "../engine/atomic/events.ts";
import {offerFor} from "../engine/skill-dsl/offer-book.ts";
import {compileProgram} from "../engine/skill-dsl/compiler.ts";
import {compileActions} from "../engine/skill-dsl/actions.ts";
import {compileOffers} from "../engine/skill-dsl/offers.ts";
import {compileSets} from "../engine/skill-dsl/sets.ts";
import {compileEvents} from "../engine/skill-dsl/events.ts";
import {selectionPrice} from "../engine/skill-dsl/quantities.ts";

// Hold the physical deck and public table fixed. Start at an isolated
// effect boundary so no following phase can alter the measured delta.
let initial=createGame(identity(5),0);
while(initial.draft)initial=act(initial,legalActions(initial)[0]);
assert.equal(initial.prompt.kind,"play");
assert.equal(initial.turn.seat,0);
const {scenario,rules,...template}=initial;
Object.assign(template,{prompt:null,stack:[],journal:[],events:[],trace:[],transfers:[],
  drawPile:scenario.cards.map((_,i)=>i)});
for(const p of template.players)Object.assign(p,{general:undefined,hand:[],hp:4,maxHp:4});
function fixture(owner){
  const g={...structuredClone(template),scenario,rules};
  if(owner)g.players[0].general=catalogHero(owner.versionKey).general;
  return g;
}
function deal(g,seat,n){
  const cards=g.drawPile.splice(0,n);
  g.players[seat].hand.push(...cards);
  return cards;
}
function dead(g,seat){Object.assign(g.players[seat],{hp:0,life:"dead"});}
function select(g,option){
  assert(option);
  g.prompt=null;
  enqueueEffects(g,...option.steps.slice().reverse());
}
function settle(g,before=()=>{}){
  for(let i=0;g.stack.length&&!g.prompt;i++){
    assert(i<200,"nonterminating quantity probe");
    const step=popEffect(g),expected=takeExpectation(g);
    before(step);
    resolveEffect(g,step);
    if(expected)requireResult(expected,snapshot(g));
  }
}

const find=(rows,id)=>rows.find(row=>row.id===id);
const action=find(skillActions,200002),offer=find(skillOffers,900003),set=find(skillSets,800006);
const replace=find(skillEvents,300004),bonus=find(skillEvents,300015);
const installed=(row,expr,sample,context={})=>({domain:"installed",id:row.id,expr,
  sample:{cards:0,loss:0,normal:0,amount:0,hp:0,maxHp:0,...sample},...context});

// Insert each expression into a whole instruction, including the choice
// or price that introduces its bindings. Only extract the compiled operand.
export function compileQuantity({slot,payment,point,subject,expr,position}){
  switch(slot){
    case "action":case "fixed32":{
      const row=structuredClone(payment===null?find(skillActions,200001):action);
      if(typeof payment==="number")row.cards.min=row.cards.max=payment;
      row.body=[slot==="action"?["draw","owner",expr]:["damage","owner","owner",expr,"normal"]];
      return compileActions([row])[0].body[0][slot==="action"?2:3];
    }
    case "offer":case "fixed8":{
      const row=structuredClone(payment===null?find(skillOffers,900004):offer);
      const i=payment===null?1:2;
      row.cases[0][i]=slot==="offer"?["draw","source",expr]:["heal",expr];
      return compileOffers([row])[0].cases[0][i].at(-1);
    }
    case "price":{
      // A fixed minimum and an exact HP loss have different selection modes.
      const row=structuredClone(selectionPrice(expr)==="loss"?set:find(skillSets,800004));
      row.price[1]=expr;
      return compileSets([row])[0].price[1];
    }
    case "ceiling":{
      const row=structuredClone(payment===null?find(skillSets,800001):set);
      row.seats[3]=expr;
      return compileSets([row])[0].seats[3];
    }
    case "hand":{
      const row=structuredClone(bonus);
      if(subject==="source")row.when=["livingSource"];
      row.body[0][5][2]=["ifHandBelow",subject,expr,[["draw","owner",1,0]]];
      return compileEvents([row])[0].blocks[1][2][2];
    }
    case "draw":{
      const row={...replace,point};
      const reward=typeof expr==="number"?["draw","owner",expr,0]:["draw","owner",expr];
      if(payment===null)return compileEvents([{...row,body:[reward]}])[0].body[0].slice(2);
      const pay=["pay","owner","batch"];
      const child=["choose","owner","",["button","摸牌",1],"放弃",[reward],[]];
      const accept=position==="before"?[reward,pay]:position==="child"?[pay,child]:
        position==="decline"?[pay]:[pay,reward];
      const reject=position==="decline"?[reward]:[];
      row.body=[["choose","owner","",["price","hand",payment,1],"放弃",accept,reject]];
      const root=compileEvents([row])[0].body[0];
      const op=position==="before"?root[5][0]:position==="child"?root[5][1][5][0]:
        position==="decline"?root[6][0]:root[5][1];
      return op.slice(2);
    }
    default:throw Error("unknown quantity destination");
  }
}

export function installedProbes(add){
  for(const cards of [1,2,3,5,9,32]){
    const g=fixture(action),selected=deal(g,0,cards);
    deal(g,0,1);
    selectAction(g,{kind:"selectSkill",name:action.key,actor:0,cards:selected,targets:[]});
    select(g,g.prompt.options.find(o=>o.steps.some(e=>e.kind==="payment")));
    settle(g);
    assert.deepEqual(g.discardPile,selected);
    add(installed(action,action.body[0][2],{cards}),[g.discardPile.length,g.players[0].hand.length-1]);

    const h=fixture(offer),price=deal(h,0,cards);
    deal(h,0,1);
    assert(chargeFamily(h,offerFor(offer.key),0,h.revision,1,price));
    assert(answerFamily(h,1,h.revision,null));
    settle(h);
    assert(h.players[1].faceDown);
    assert.deepEqual(h.discardPile,price);
    add(installed(offer,offer.cases[0][2][2],{cards}),[h.discardPile.length,h.players[1].hand.length]);
  }
  for(let loss=0;loss<=3;loss++)for(let cards=0;cards<=4;cards++)for(let targets=0;targets<=4;targets++){
    const g=fixture(set);
    g.players[0].hp-=loss;
    for(const p of g.players.slice(1))p.hp--;
    // Use red cards to isolate the two quantities from the black-card surcharge.
    g.drawPile.sort((a,b)=>Number("♥♦".includes(scenario.cards[b].suit))-Number("♥♦".includes(scenario.cards[a].suit)));
    const selected=deal(g,0,cards);
    const ok=commitSet(g,{kind:"setStep",id:set.id,actor:0,seq:g.sequence,
      targets:[1,2,3,4].slice(0,targets),cards:selected});
    settle(g);
    const healed=g.players.slice(1).filter(p=>p.hp===p.maxHp).length;
    assert.deepEqual(g.discardPile,ok?selected:[]);
    add(installed(set,set.price[1],{loss,cards},{targets,ceiling:set.seats[3]}),
      [ok,[g.discardPile.length,healed]]);
  }
  for(const normal of [0,1,2,3,17,32]){
    const g=fixture(replace);
    g.scenario={...scenario,drawCount:normal};
    startEvent(g,{id:replace.id,actor:0});
    settle(g);
    select(g,g.prompt.options[0]);
    settle(g);
    assert(g.turn.flags.includes(replace.key));
    add(installed(replace,replace.body[0][5][2][2],{normal}),g.players[0].hand.length);
  }
  for(const maxHp of [2,3,4,6])for(const hand of [0,1,2,3,5])for(const alive of [true,false]){
    const g=fixture(bonus);
    deal(g,1,hand);
    startEvent(g,{id:bonus.id,actor:0,amount:1});
    settle(g);
    select(g,g.prompt.options.find(o=>o.target===1));
    // Change both life and cap *after* the recipient's draw. The bonus
    // must use the live subject when this continuation actually executes.
    let resumed=false;
    settle(g,step=>{
      if(step.kind!=="eventCondition")return;
      assert.equal(g.players[1].hand.length,hand+2);
      resumed=true;
      Object.assign(g.players[1],{hp:1,maxHp});
      if(!alive)dead(g,1);
    });
    assert(resumed);
    add(installed(bonus,bonus.body[0][5][2][2],{maxHp},{hand,alive}),
      [g.players[1].hand.length-hand,g.players[0].hand.length]);
  }
}

const key={id:940201,owner:0};
const seat=index=>({seat:{index}});
const draw=(who,n)=>({act:{effect:{draw:{who,n}}}});
function execute(add,domain,g,source,{amount=0,actor=1,target=2,accept=true}={}){
  const event={point:"prepare",actor,target,amount,name:"",family:"",card:null};
  const body=compileProgram(source,{id:key.id,point:event.point});
  g.rules=readPack(definePack([{id:key.id,point:event.point,title:"调度",bindTo:seat(key.owner),body}]));
  const input={domain,view:snapshot(g),key,event,source,accept};
  const prompts=[];
  runFrame(g,{op:"open",event,root:true});
  settle(g);
  if(g.prompt){
    assert.equal(g.prompt.kind,"pick");
    prompts.push(g.prompt.actor);
    select(g,g.prompt.options[accept?0:1]);
    settle(g);
  }
  assert.equal(g.prompt,null);
  assert.equal(g.stack.length,0);
  const labels=g.journal.flatMap(row=>{
    const label=row.step?.label;
    return label?.answer||label?.automatic?.note?.execute?[label]:[];
  });
  assert.equal(g.events.filter(e=>e.type==="skill").length,
    labels.filter(l=>l.automatic?.note?.execute?.effect==="announce").length);
  add(input,{prompts,labels,after:snapshot(g)});
}

export function programProbes(add){
  const base={op:"draw",who:"owner",cap:4,offset:0};
  for(const from of ["amount",{hp:{who:"target"}},{hand:{who:"target"}}])
    for(const offset of [-16,-2,-1,0,1,2,16])for(const cap of [1,4,16])
      for(const n of [0,1,3,4,16,32]){
        const g=fixture();
        deal(g,2,from.hand?n:2);
        const hp=from.hp?n:5;
        Object.assign(g.players[2],{hp,maxHp:32,life:hp?"alive":"dying"});
        execute(add,"scale",g,{scale:{...base,from,offset,cap}},{amount:from==="amount"?n:1});
      }
  for(const op of ["draw","heal","loseHp","loseMaxHp"])for(const from of ["amount",
    {hp:{who:"target"}},{hand:{who:"target"}},{hand:{who:seat(9)}}])
    for(const kind of ["living","dead","missing","outer","dying"]){
      const g=fixture();
      Object.assign(g.players[0],{hp:8,maxHp:10});
      if(kind==="dead")dead(g,2);
      if(kind==="dying")Object.assign(g.players[2],{hp:-1,life:"dying"});
      deal(g,2,1);
      deal(g,3,2);
      const body={scale:{...base,from,op,offset:2}};
      const source=kind==="outer"?{forSeats:{seats:[3],body}}:body;
      execute(add,"scale",g,source,{amount:1,target:kind==="missing"?null:2});
    }

  const actor={isActor:{who:"target"}},living={living:{who:"target"}};
  for(const test of [
    {not:{test:actor}}, {handAtLeast:{who:"target",n:1}}, {injured:{who:"target"}},
    {hasSkill:{who:"target",name:action.key}},
    {all:{items:[living,{not:{test:actor}}]}},
    {any:{items:[{living:{who:"owner"}},{hasSkill:{who:"target",name:"制衡"}}]}},
  ])for(const mode of ["all","late","miss","none","deadOwner"])for(const amount of [0,1,2])
    for(const accept of [true,false])for(const outer of [true,false]){
      const g=fixture();
      if(mode==="deadOwner")dead(g,0);
      for(const i of [2,4]){
        if(mode!=="miss"||i!==2){
          deal(g,i,1);
          g.players[i].hp--;
          g.players[i].general=catalogHero(action.versionKey).general;
        }
        if(mode==="none"||mode==="late"&&i===2)dead(g,i);
      }
      const first={firstSeat:{seats:[9,2,4],test,body:draw("target",1),otherwise:draw("target",2)}};
      const body={choose:{cases:[{test:{amountAtLeast:{n:2}},body:first},
        {test:{amountAtLeast:{n:1}},body:draw("owner",3)}],otherwise:draw("actor",4)}};
      const source={invoke:{body:outer?{forSeats:{seats:[3],body}}:body}};
      execute(add,"branch",g,source,{amount,accept,target:1,actor:mode==="miss"?2:1});
    }
}
