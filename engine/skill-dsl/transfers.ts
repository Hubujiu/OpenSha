import {freezeData,integer,invalid,list,object,plainData,text} from "./data.ts";

export type TransferOp=readonly ["announce",string]|readonly ["draw",number]|
  readonly ["giveOther","owned"|"hand",string]|readonly ["revealCard","gift"]|
  readonly ["useEquipment","gift",string,number]|
  readonly ["moveSet","reply"|"use","recipient"|"owner"]|readonly ["banGains","turn"]|
  readonly ["extraUse",number]|readonly ["boostNext",number]|
  readonly ["followAttack","recipient",string,number];
export type TransferBranch=Readonly<{
  when:"always"|"answered"|"unanswered";
  recipient:"owner"|"target"|"exceptResponder"|"outsideTargets";
  label:string;priority:number;body:readonly TransferOp[];
}>;
export type TransferPlan=Readonly<{
  id:number;key:string;versionKey:string;title:string;prompt:string;decline:string;
  on:"attack";branches:readonly TransferBranch[];
}>&(Readonly<{trigger:"targeted";limit:number}>|Readonly<{trigger:"lastReply"|"useEnd";reply:"闪"}>);

function expect(ok:unknown):asserts ok {if(!ok)invalid("transfer");}
function branch(x:unknown,trigger:TransferPlan["trigger"]){
  const {when,recipient,label,priority,body}=object(x,"body label priority recipient when");
  text(label,48);integer(priority,0,8);
  const near=trigger==="targeted",closing=trigger==="useEnd";
  if(near)expect(when==="always"&&recipient==="target");
  else if(closing)expect((when==="answered"||when==="unanswered")&&(recipient==="owner"||recipient==="outsideTargets"));
  else expect(when==="answered"&&recipient==="exceptResponder");
  const seen=new Set<string>(),sources=new Set<string>();
  let gains=false,recipientUsed=false,sealed=false,cue="";
  for(const raw of list(body,10)){
    const op=list(raw,4),name=text(op[0]);
    expect(name==="moveSet"||!seen.has(name));
    // The targeted offer emits its cue before drawing or transferring,
    // and a follow-up opens a menu, so no instructions may follow it.
    expect((!near||seen.size>0||name==="announce")&&!seen.has("followAttack"));
    switch(name){
      case "announce":
        expect(op.length===2&&/^[a-z][a-zA-Z0-9_-]*$/.test(text(op[1],32)));
        cue=text(op[1]);break;
      case "draw":
        expect(near&&op.length===2&&!seen.has("giveOther"));integer(op[1],1,8);break;
      case "giveOther":
        expect(near&&op.length===3&&(op[1]==="owned"||op[1]==="hand"));
        text(op[2],48);break;
      case "revealCard":expect(op.length===2&&op[1]==="gift"&&seen.has("giveOther"));break;
      case "useEquipment":
        expect(op.length===4&&op[1]==="gift"&&seen.has("revealCard"));text(op[2],48);integer(op[3],0,8);break;
      case "moveSet":{
        const from=text(op[1]),to=text(op[2]);
        expect(op.length===3&&!near&&!sealed&&!sources.has(from));
        expect(from==="reply"&&when==="answered"||from==="use"&&closing);
        expect(to==="owner"&&closing||to==="recipient"&&recipient!=="owner");
        if(to==="owner")gains=true;else recipientUsed=true;
        sources.add(from);break;
      }
      case "banGains":expect(op.length===2&&op[1]==="turn"&&gains&&closing);sealed=true;break;
      case "extraUse":case "boostNext":
        expect(op.length===2&&sources.size>0&&closing);integer(op[1],1,8);sealed=true;break;
      case "followAttack":
        expect(op.length===4&&op[1]==="recipient"&&recipientUsed&&trigger==="lastReply");
        text(op[2],48);integer(op[3],0,8);sealed=true;break;
      default:invalid("transfer instruction");
    }
    seen.add(name);
  }
  expect(cue&&(near?seen.has("giveOther"):sources.size>0)&&
    (recipient!=="outsideTargets"||recipientUsed)&&
    (when!=="answered"||sources.has("reply")));
  return cue;
}
export function compileTransfers(input:unknown):readonly TransferPlan[]{
  plainData(input);
  const ids=new Set<number>(),skills=new Set<string>(),routes=new Set<string>();
  for(const raw of list(input,256)){
    const {trigger}=object(raw);
    const a=object(raw,"branches decline id key "+(trigger==="targeted"?"limit on prompt":"on prompt reply")+" title trigger versionKey");
    expect(trigger==="lastReply"||trigger==="useEnd"||trigger==="targeted");
    const id=integer(a.id,700001,799999),key=text(a.key),v=text(a.versionKey,80);
    expect(!ids.has(id)&&!skills.has(key)&&!routes.has(trigger+"/"+v));
    expect(/^msgs-[0-9]+-[a-z0-9-]+$/.test(v)&&key.startsWith(v+"/")&&/^sk-\d+$/.test(key.slice(v.length+1)));
    text(a.title,32);text(a.decline,48);if(a.prompt!=="")text(a.prompt,48);
    expect(a.on==="attack");
    if(trigger==="targeted")integer(a.limit,0,8);else expect(a.reply==="闪");
    const branches=list(a.branches,8),cues=new Set<string>();
    expect(branches.length>0&&(trigger==="useEnd"||branches.length===1));
    for(const b of branches){const cue=branch(b,trigger);expect(!cues.has(cue));cues.add(cue);}
    ids.add(id);skills.add(key);routes.add(trigger+"/"+v);
  }
  return freezeData(JSON.parse(JSON.stringify(input)));
}
export function transferOperations(a:TransferPlan){
  return ["ask",a.trigger==="targeted"?"targetRadius":"captureUse",
    ...a.branches.flatMap(b=>b.body.flatMap(op=>op[0]==="giveOther"?["giveOther","selectCards","giftCards"]:op[0]==="followAttack"?["followAttack","selectCards"]:[op[0]]))];
}
