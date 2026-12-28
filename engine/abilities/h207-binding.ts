import {riding} from "../../content/skill-offers.ts";
import {skillKey} from "./skill-bundles.ts";
export const ma="msgs-3521-classic",huang="msgs-3525-classic";
function entry(versionKey:string,name:string,skills:[string,string][]){
  return {versionKey,name,version:"经典",skills:skills.map(([id,title])=>({id,title,key:skillKey(versionKey,id)}))};
}
export const riders=[entry(ma,"谋马超",[["sk-3522","马术"],["sk-3523","铁骑"]]),
  entry(huang,"谋黄忠",[["sk-3527","烈弓"]])];
export const maRule={...riding,id:23522,bindTo:{skill:{name:riders[0].skills[0].key}},requireAll:[...riding.requireAll]};
