import type { Seat } from "./cards.ts";

/** Stable participant IDs are never rewritten. A ring lists them counterclockwise
 * by physical position; dead roles retain positions but are skipped in play. */
export const staticSeatRingId="identity-seat-ring-pilot-1-5";
export const baiyiSeatRingId="identity-pilot-1-5-msgs-2211-classic-baiyi-no-lord-v3";
export const staticSeatRing=Object.freeze([0,2,1,4,3] as const);
export function validSeatRing(n:number,ring:readonly Seat[]){
 return Number.isSafeInteger(n)&&n>0&&ring.length===n&&new Set(ring).size===n&&ring.every(i=>Number.isSafeInteger(i)&&i>=0&&i<n);
}
export function sameSeatRing(a:readonly Seat[],b:readonly Seat[]){
 return a.length===b.length&&a.every((s,i)=>s===b[i]);
}
export function seating(n:number,ring?:readonly Seat[]):readonly Seat[]{
 return ring??Array.from({length:n},(_,i)=>i);
}
export function seatAt(n:number,start:Seat,offset:number,ring?:readonly Seat[]):Seat{
 if(!ring)return (start+offset)%n;
 const at=ring.indexOf(start%n);
 if(at<0)throw Error("Unseated participant");
 return ring[(at+offset)%n];
}
export function seatRank(n:number,first:Seat,seat:Seat,ring?:readonly Seat[]):number{
 if(!ring)return (seat+n-first)%n;
 const a=ring.indexOf(first),b=ring.indexOf(seat);
 if(a<0||b<0)throw Error("Unseated participant");
 return (b+n-a)%n;
}
export function seatAfter(g:{players:readonly unknown[];seatRing?:readonly Seat[]},seat:Seat):Seat{
 return seatAt(g.players.length,seat,1,g.seatRing);
}
/** Pure candidate transformation for a future authorized and audited seat
 * action. No live engine command is enabled by this function. */
export function swapRing(ring:readonly Seat[],a:Seat,b:Seat):readonly Seat[]{
 if(!validSeatRing(ring.length,ring)||a===b||!ring.includes(a)||!ring.includes(b))throw Error("Invalid seat swap");
 return ring.map(s=>s===a?b:s===b?a:s);
}
