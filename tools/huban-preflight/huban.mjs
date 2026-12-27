// Pre-registration contract for classic Hu Ban (BWIKI page 13511@30878, skill 13552@41807).
// This isolated reducer does NOT register the hero or silently pick a target.
// The live host must supply the authenticated opening command and the actual post-mitigation hit.
export const key="msgs-13511-classic";
export const skill="sk-13552";
const nat=x=>Number.isSafeInteger(x)&&x>=0;
const seat=(frame,id)=>frame.players.find(p=>p.seat===id);
const owner=(frame,id)=>{const p=seat(frame,id);return frame.identity===true&&p?.versionKey===key&&p.life==="alive"&&p.enabled===true&&frame.result===null};
const alive=(frame,id)=>seat(frame,id)?.life==="alive";
const address=branchId=>({kind:"skill",versionKey:key,sourceId:"printed",skillId:skill,branchId});
export function opening(frame,state){
 if(!owner(frame,state.actor)||frame.turn!==0||state.ward!==null||!nat(frame.revision))return null;
 const targets=frame.players.filter(p=>p.seat!==state.actor&&p.life==="alive").map(p=>p.seat);
 return targets.length?{actor:state.actor,at:frame.revision,targets}:null;
}
export function bind(actor){if(!nat(actor))throw Error("Invalid Hu Ban actor");return {actor,ward:null,marks:0,before:-1,after:-1,end:-1};}
export function select(frame,state,cmd){
 const offer=opening(frame,state);
 if(!offer||!cmd||cmd.type!=="choose"||cmd.actor!==offer.actor||cmd.at!==offer.at||!nat(cmd.index)||cmd.index>=offer.targets.length)return null;
 return {state:{...state,ward:offer.targets[cmd.index]},cue:address("guard")};
}
export function prevent(frame,state,hit){
 if(!owner(frame,state.actor)||state.ward===null||hit.target!==state.ward||!alive(frame,hit.target)||
  hit.stage!=="post-mitigation-pre-hp"||!nat(hit.serial)||hit.serial<=state.before||!nat(hit.amount)||hit.amount===0)return null;
 if(state.marks!==0)return {state:{...state,before:hit.serial},cue:null,cancelHp:0};
 return {state:{...state,marks:hit.amount,before:hit.serial},cue:address("prevent"),cancelHp:hit.amount};
}
export function recover(frame,state,hit){
 if(!owner(frame,state.actor)||state.ward===null||hit.source!==state.ward||hit.source===hit.target||!seat(frame,hit.target)||
  hit.stage!=="committed-hp-damage"||!nat(hit.serial)||hit.serial<=state.after||!nat(hit.amount)||hit.amount===0)return null;
 const p=seat(frame,state.actor);
 if(p.hp>=p.maxHp)return {state:{...state,after:hit.serial},cue:null,heal:0};
 return {state:{...state,after:hit.serial},cue:address("recover"),heal:1};
}
export function pay(frame,state){
 if(!owner(frame,state.actor)||frame.turnSeat!==state.actor||frame.phase!=="end"||frame.skippedEnd||
  !nat(frame.turn)||frame.turn<=state.end||state.marks===0)return null;
 return {state:{...state,marks:0,end:frame.turn},cue:address("pay"),draw:1,loseHp:state.marks};
}
