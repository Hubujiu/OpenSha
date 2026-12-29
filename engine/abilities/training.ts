import {captainAbilities,limitedAbilities,openingDebits,parityActions,trainingLedgers} from "../../content/training-ledgers.ts";
import type {Game,Player} from "../model.ts";
import type {General} from "../cards.ts";
import {freezeData} from "../skill-dsl/data.ts";

freezeData(trainingLedgers);
freezeData(limitedAbilities);
freezeData(captainAbilities);
freezeData(openingDebits);
freezeData(parityActions);

// Unlike has(), this predicate never considers a portable subscription,
// a current grant, a temporary loan or the visible name. Muting disables
// use but does not erase the provenance of an existing receipt.
export function printedAbility(p:{readonly general?:General}|undefined,key:string){
  const h=p?.general;
  return !!h&&h.versionKey===undefined&&h.portable===undefined&&h.skills.includes(key);
}

export function accountOwner(g:Game,p:Player|undefined,ledger:keyof typeof trainingLedgers){
  return !!g.scenario.training&&!!p&&printedAbility(g.scenario.seats[p.seat],trainingLedgers[ledger]);
}

export function openingDebit(g:Game,p:Player){
  if(!g.scenario.training)return 0;
  const base=g.scenario.seats[p.seat];
  return openingDebits.reduce((n,d)=>n+(printedAbility(base,d.ability)?d.amount:0),0);
}

export function parityAction(marks:number){
  const row=parityActions.find(a=>a.parity===marks%2);
  if(!Number.isSafeInteger(marks)||marks<0||!row)throw Error("Invalid strategy balance");
  return row;
}

export function licensed(g:Game,p:Player,key:string){
  return !!g.scenario.training&&printedAbility(g.scenario.seats[p.seat],key)&&
    limitedAbilities.some(skill=>skill===key)&&
    (g.scenario.training.captain===p.seat||!captainAbilities.some(skill=>skill===key));
}
