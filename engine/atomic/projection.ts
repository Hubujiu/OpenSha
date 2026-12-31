import type {Key,Operation,PublicSeat,Signal,View} from "../ruleset/language.ts";
import {resolve,sameKey} from "../ruleset/core.ts";
import {sameData} from "../same-data.ts";

// Predict the public boundary from the authored operation, independently of
// the emitted steps. The loss or hit that can open a native window returns
// null. Its settlement belongs to the damage, death and rescue ledgers.
export function expectedResult(v:View,e:Signal,k:Key,op:Operation):View|null{
  if(op==="announce")return v;
  if("signal" in op)return null;
  if("mark" in op){
    const mark={owner:k.owner,id:op.mark.n};
    return v.marks.some(m=>sameKey(m,mark))?v:{...v,marks:[mark,...v.marks]};
  }
  const subject="draw" in op?op.draw:"heal" in op?op.heal:"damage" in op?op.damage:
    "loseHp" in op?op.loseHp:"loseMaxHp" in op?op.loseMaxHp:"extraTurn" in op?op.extraTurn:op.takeJudgement;
  const i=resolve(v,e,k,subject.who);
  if(i===null||!v.people[i]?.alive)return v;
  const p=v.people[i];
  const update=(delta:Partial<PublicSeat>)=>{
    const people=v.people.slice();
    people[i]={...p,...delta};
    return {...v,people};
  };
  if("draw" in op){
    const n=Math.min(v.stock,op.draw.n);
    return {...update({hand:p.hand+n}),stock:v.stock-n};
  }
  if("heal" in op)return update({hp:Math.min(p.cap,p.hp+op.heal.n)});
  if("damage" in op)return p.hp>0?null:v;
  if("loseHp" in op){
    const hp=p.hp-op.loseHp.n;
    return p.hp>0&&hp<=0?null:update({hp});
  }
  if("loseMaxHp" in op){
    const cap=p.cap-op.loseMaxHp.n;
    return cap<=0?null:update({cap,hp:Math.min(p.hp,cap)});
  }
  if("extraTurn" in op)return v.extra?v:{...v,extras:[i,...v.extras]};
  if(e.point!=="判定牌生效后"||e.card===null)return v;
  const n=v.processing.indexOf(e.card);
  if(n<0)return v;
  const processing=v.processing.slice();
  processing.splice(n,1);
  return {...update({hand:p.hand+1}),processing};
}

export function requireResult(expected:View,actual:View){
  if(!sameData(expected,actual))throw Error("Primitive public state differs from its transfer contract");
}
