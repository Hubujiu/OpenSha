import type {Frame} from "./kernel.ts";
import type {Prompt} from "./model.ts";

/** The seat providing a card is not always the user. In a delegated
 * evasion it only responds. A duel likewise demands a response, whereas
 * a forced attack, a rescue and a counter are uses. */
export function replyUse(kind:Prompt["kind"]):boolean{
  return kind==="borrow"||kind==="rescue"||kind==="counter"||kind==="evade";
}

export function userReplies(s:Frame):boolean{
  return s.borrowUse||s.demand===3||s.demand===4||
    s.demand===1&&s.actor===s.aidedTarget;
}
