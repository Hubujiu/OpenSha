import { rule } from "../vm.ts";

/** A table with three seats, one ascending bid per seat. A zero passes.
 * No currency or stake is involved. A tied all-pass table starts at seat 0. */
export function auction(offers:readonly number[]) {
  let host=0, high=0;
  for(const [i,offer] of offers.entries()) {
    if(!Number.isSafeInteger(offer) || offer<0 || offer>3 || i>2 || high===3 || offer!==0 && offer<=high)
      throw new Error("Invalid bid");
    if(offer) {high=offer;host=i;}
  }
  const done=offers.length===3 || high===3;
  return {done,host,high,firstCards:rule("openingBid",high),
    choices:done?[]:[0,1,2,3].filter(n=>!n || n>high)};
}

export function settleBids(open:number,next:(range:number)=>number) {
  const offers=[open];
  for(;;) {
    const round=auction(offers);
    if(round.done)return {...round,offers};
    const n=next(4);
    if(!Number.isInteger(n) || n<0 || n>3)throw Error("Invalid bid draw");
    offers.push(round.choices.includes(n)?n:0);
  }
}
