import type {Command,Frame} from "../kernel.ts";
import type {Game} from "../model.ts";
import {visible} from "../intent.ts";
import {sameData} from "../same-data.ts";
import {eventAt} from "../skill-dsl/event-editions.ts";
import {deck,hand,table} from "../movement.ts";

// A private point menu carries the ordered processing cards only in the
// full replay. The public view strips continuations and the ledger.
export function pointView(g:Game){
  const q=g.prompt;
  if(q?.kind!=="pick"||!q.pointOffer)return;
  const [id,n,...cards]=q.pointOffer;
  const a=eventAt(id,1)?.allocation;
  if(cards.length){
    const seats=order(q.actor,g.players.map(p=>p.life!=="dead"),a?.others??false);
    if(!a||q.options.length!==seats.length*cards.length||q.options.some((o,i)=>{
      const target=seats[i%seats.length],card=cards[Math.floor(i/seats.length)],rest=cards.filter(c=>c!==card);
      const [step,next]=o.steps;
      return o.card!==card||o.target!==target||step?.kind!=="gain"||step.card!==card||step.actor!==target||
        o.steps.length!==(rest.length?2:1)||rest.length>0&&(next?.kind!=="distribute"||next.actor!==q.actor||
          !sameData(next.ids,rest)||next.allocation?.id!==id||next.allocation.point!==n);
    }))throw Error("Invalid private card choice");
  }
  return q.pointOffer;
}

function order(actor:number,live:boolean[],others:boolean){
  return live.map((_,i)=>(actor+i)%live.length).filter(i=>live[i]&&(!others||i!==actor));
}
function seats(s:Frame,others:boolean){
  return order(s.actor,s.people.map(p=>p.life!==2),others);
}

export function pointWindow(s:Frame){
  const xs=s.pointOffer;
  if(!xs?.length)return true;
  const [id,amount,...cards]=xs,a=eventAt(id,1),p=s.people[s.actor];
  if(s.ruleEdition!==1||!(amount>=1&&amount<=255)||a?.repeat!=="point"||
      s.result!==0||s.prompt!==2||p?.life!==0||!visible(s,p,s.actor).includes(a.key))return false;
  if(!cards.length)return a.allocation?s.count===2:s.count>1;
  return !!a.allocation&&cards.length<=a.allocation.amount&&new Set(cards).size===cards.length&&
    cards.every(c=>s.resolving.includes(c)&&!s.market.includes(c))&&s.count>0&&
    s.count===cards.length*seats(s,a.allocation.others).length;
}

export function pointStep(s:Frame,t:Frame,c:Command){
  if(!pointWindow(s))return false;
  if(!s.pointOffer?.length||c.kind!==0)return true;
  const [id,left,...cards]=s.pointOffer,plan=eventAt(id,1)?.allocation;
  if(cards.length){
    if(!plan)return false;
    const targets=seats(s,plan.others),card=cards[Math.floor(c.choice/targets.length)];
    const target=targets[c.choice%targets.length],rest=cards.filter(x=>x!==card);
    const m=t.transfers[0];
    if(!m||m.src!==table||m.dst!==hand(target)||m.id!==card||m.bottom)return false;
    if(rest.length)return t.actor===s.actor&&sameData(t.pointOffer,[id,left,...rest]);
    return left===1||t.actor===s.actor&&sameData(t.pointOffer,[id,left-1]);
  }
  if(c.choice+1!==s.count){
    if(!plan||!seats(s,plan.others).length)return true;
    const count=Math.min(plan.amount,s.draw.length+s.discard.length);
    if(!count)return true;
    const opened=t.transfers.filter(m=>m.src===deck&&m.dst===table).map(m=>m.id);
    return t.actor===s.actor&&opened.length===count&&sameData(t.pointOffer,[id,left,...opened]);
  }
  if(left===1)return true;
  return t.actor===s.actor&&t.count===s.count&&t.turn===s.turn&&t.owner===s.owner&&t.phase===s.phase&&
    sameData(t.pointOffer,[id,left-1])&&!t.transfers.length&&
    sameData(s.people.map(p=>({...p,changes:[],edits:[]})),t.people)&&sameData(s.draw,t.draw)&&
    sameData(s.discard,t.discard)&&sameData(s.resolving,t.resolving);
}
