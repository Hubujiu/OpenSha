import {perspective} from "../engine/index.ts";
import type {Game} from "../engine/model.ts";
import {decide07} from "./h207.ts";

export function giftDecision(g:Game,key:string){
  const v=perspective(g,g.prompt!.actor);
  const activate=v.actions.find(a=>a.type==="activate" && a.name.startsWith(key+"/"));
  if(activate)return activate;
  if(v.prompt?.kind==="pick" && /^(抚蛮|资援|秉清)/.test(v.prompt.title))return v.actions[0];
  return decide07(g,key);
}
