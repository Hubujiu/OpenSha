import type {Slot} from "../cards.ts";
import {freezeData,integer,invalid,list,object,plainData,text} from "./data.ts";
import {checkProgramLayout} from "./channels.ts";

type Base=Readonly<{id:number;versionKey:string;key:string;title:string}>;
export type Deferred=Base&Readonly<{
  flow:"deferred";at:"closing";choose:readonly ["owned","reveal",string,number];
  bookmark:readonly ["sameCard","keepEquipUse","nextOwnPlay","expireAtClosing"];
  duel:readonly ["other","hand",string,string,"rankPriority"];
  rank:readonly ["add",number,"cap",number];win:readonly ["take",string,"searchPrintedLess",number];
  otherwise:readonly ["selfOnly","untilTurnChange"];cues:readonly [string,string,string,string,string];
}>;
export type Equip=Base&Readonly<{
  flow:"equip";at:"play";limit:"once";choose:readonly ["living","vacant",string];
  slots:readonly Slot[];run:readonly ["matchDeck","use","afterSettlement","recheckVacancy"];cue:string;
}>;
export type Extend=Base&Readonly<{
  flow:"extend";at:"playStart";pay:readonly ["owned","distinct",string,string];
  distance:readonly ["subtractPaid","phase"];first:readonly ["基本","锦囊"];
  add:readonly ["playable","other",number,"distinctPrimary","keepVictim","atMostPaid",string,string];
  after:readonly ["sameUse","actualDamage","drawOnce",number];cue:string;
}>;
export type StagedProgram=Deferred|Equip|Extend;
function ok(value:unknown):asserts value {if(!value)invalid("staged action");}
function tuple(input:unknown,...pattern:(string|null)[]){
  const xs=list(input,pattern.length);
  ok(xs.length===pattern.length&&pattern.every((x,i)=>x===null||x===xs[i]));
  return xs;
}
function cue(input:unknown){ok(/^[a-z][a-zA-Z0-9-]*$/.test(text(input,32)));}
export function compileStaged(input:unknown):readonly StagedProgram[]{
  plainData(input);
  const ids=new Set<number>(),keys=new Set<string>(),events=new Set<string>();
  for(const row of list(input,256)){
    const p=object(row),v=text(p.versionKey),id=integer(p.id,1500001,1599999),key=text(p.key);
    ok(/^msgs-[1-9]\d*-[a-z0-9-]+$/.test(v)&&key.startsWith(v+"/")&&/^sk-[1-9]\d*$/.test(key.slice(v.length+1)));
    text(p.title,32);
    const event=v+"/"+text(p.at);
    ok(!ids.has(id)&&!keys.has(key)&&!events.has(event));
    ids.add(id);keys.add(key);events.add(event);
    switch(p.flow){
      case "deferred":{
        object(row,"at bookmark choose cues duel flow id key otherwise rank title versionKey win");
        ok(p.at==="closing");
        const choose=tuple(p.choose,"owned","reveal",null,null);
        text(choose[2],64);integer(choose[3],0,9);
        tuple(p.bookmark,"sameCard","keepEquipUse","nextOwnPlay","expireAtClosing");
        const peer=tuple(p.duel,"other","hand",null,null,"rankPriority");
        text(peer[2],64);text(peer[3],64);
        const rank=tuple(p.rank,"add",null,"cap",null);
        integer(rank[1],0,12);integer(rank[3],1,13);
        const won=tuple(p.win,"take",null,"searchPrintedLess",null);
        text(won[1],64);integer(won[3],1,12);
        tuple(p.otherwise,"selfOnly","untilTurnChange");
        const names=list(p.cues,5);names.forEach(cue);ok(new Set(names).size===5);
        break;
      }
      case "equip":{
        object(row,"at choose cue flow id key limit run slots title versionKey");
        ok(p.at==="play"&&p.limit==="once");
        text(tuple(p.choose,"living","vacant",null)[2],64);
        const slots=list(p.slots,5);
        ok(slots.length>0&&new Set(slots).size===slots.length&&
          slots.every(k=>["weapon","armor","offensive","defensive","treasure"].includes(text(k))));
        tuple(p.run,"matchDeck","use","afterSettlement","recheckVacancy");cue(p.cue);
        break;
      }
      case "extend":{
        object(row,"add after at cue distance first flow id key pay title versionKey");
        ok(p.at==="playStart");
        const pay=tuple(p.pay,"owned","distinct",null,null);
        text(pay[2],64);text(pay[3],64);
        tuple(p.distance,"subtractPaid","phase");tuple(p.first,"基本","锦囊");
        const extra=tuple(p.add,"playable","other",null,"distinctPrimary","keepVictim","atMostPaid",null,null);
        integer(extra[2],1,9);text(extra[6],64);text(extra[7],64);
        integer(tuple(p.after,"sameUse","actualDamage","drawOnce",null)[3],1,20);cue(p.cue);
        break;
      }
      default:invalid("unknown staged operation");
    }
  }
  return checkProgramLayout<StagedProgram>(freezeData(JSON.parse(JSON.stringify(input))));
}

export function stagedOperations(a:StagedProgram){
  const ops=["announce","ask"];
  if(a.flow==="deferred")ops.push("revealCard","bookmarkCard","carryToPlay","selectCards","compareRanks","payCards","take","searchRank","adjustRank","printedOffset","scopeTarget");
  if(a.flow==="equip")ops.push("slotQueue","installNext","resumeQueue");
  if(a.flow==="extend")ops.push("selectCards","payCards","paidRadius","captureFirst","primaryVictim","spendAim","settleHit","draw");
  return ops.sort();
}
