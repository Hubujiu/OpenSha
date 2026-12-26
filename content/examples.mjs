// Regenerate the example data with node content/examples.mjs.
// This is an authoring convenience. The engine reads the resulting JSON only.
import { writeFileSync } from "node:fs";
import { definePack, actOn, askOwner, when, sequence } from "../engine/ruleset/pack.ts";

const write = (file,value) => writeFileSync(new URL(file, import.meta.url),JSON.stringify(value,null,2)+"\n");
const announce = actOn("announce");
const draw = (n,who="owner") => actOn({draw:{who,n}});
const owner = {who:"owner"};
const first = {seat:{index:0}};

// A once-per-turn ability, followed by a separate optional reaction.
// A marker written by the ability changes a pure query in the same turn.
const pack = JSON.parse(definePack([
  {id:101,title:"点兵",point:"主动发动",bindTo:"current",
    description:"出牌阶段限一次。摸一张牌，本回合你至其他角色的距离减一。随后发出点兵完成事件。",
    body:sequence(announce,draw(1),actOn({mark:{n:101}}),actOn({signal:{name:"点兵完成"}}))},
  {id:102,title:"鸣鼓",point:"signal/点兵完成",bindTo:"actor",
    description:"点兵完成后，你可以失去一点体力并摸两张牌。",
    body:askOwner(sequence(announce,actOn({loseHp:{who:"owner",n:1}}),draw(2)))},
  {id:103,title:"疾行",point:"@distance",bindTo:"actor",requireAll:[{marked:{n:101}}],
    description:"本回合点兵后，你至其他角色的距离减一，最小为一。",
    replace:{add:{n:-1}}},
]));
write("muster.rules.json",pack);

const board = {
  people:["甲","乙","丙"].map(general=>({general,hp:4,cap:4,equipment:[],linked:false,faceDown:false})),
  slots:["pile","pile","pile","pile","pile","discard"],anchor:0,turn:1,extra:false,
  marks:[],extras:[],stopped:false
};
const event = {point:"主动发动",actor:0,target:null,name:"",family:"",amount:101,card:null};
write("muster.run.json",{pack,board,event,choices:[true]});

// A completely separate table. Every card has a physical copy and a program.
// The target may draw before the suspended card executes its damage.
const duel = JSON.parse(definePack([
  {id:201,title:"试锋",point:"卡牌效果",bindTo:{card:{name:"试锋"}},
    description:"选择另一人。其可以先摸一张牌，随后受到一点伤害。",
    body:sequence(actOn({signal:{name:"迎击"}}),actOn({damage:{who:"target",n:1,element:"normal"}}))},
  {id:202,title:"应战",point:"signal/迎击",bindTo:"target",body:askOwner(sequence(announce,draw(1)))},
  {id:203,title:"养息",point:"卡牌效果",bindTo:{card:{name:"养息"}},
    description:"若你已受伤，回复一点体力。否则摸一张牌。",
    body:when({injured:owner},actOn({heal:{who:"owner",n:1}}),draw(1))},
  {id:204,title:"整阵",point:"扣减体力后",bindTo:{general:{name:"守将"}},requireAll:[{isActor:owner}],
    body:askOwner(sequence(announce,draw(1)))},
  {id:205,title:"先手",point:"@drawCount",bindTo:first,requireAll:[{isTurn:owner},{turnIs:{n:1}}],
    replace:{set:{n:1}}},
]));
const copies = (suit,n) => Array.from({length:n},(_,i)=>({suit,rank:i+1}));
write("duel.table.json",{
  version:1,id:"training-duel-1",seats:[{name:"先锋",team:0,hp:4},{name:"守将",team:1,hp:4}],
  cards:[{name:"试锋",aim:"other",copies:copies("♠",10)},{name:"养息",aim:"self",copies:copies("♥",3)}],
  initialHand:3,drawCount:2,pack:duel
});
