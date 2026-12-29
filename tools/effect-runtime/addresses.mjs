// Decode reference fields for the Lean projection. This reader only
// collects values. It does not ask the production host whether the job,
// address or program is allowed. Retain field paths for mutation probes.
import assert from "node:assert/strict";

export const contextOf=g=>({
  playerCount:g.players.length,cardCount:g.scenario.cards.length,
  identity:!!g.scenario.identity,training:!!g.scenario.training,
  contest:g.contest&&g.scenario.contest||null,
});

export function addresses(e,contractFor){
  const ports=[],nested=[];
  function read(x,path){
    const kind=x.kind,policy=contractFor(kind);
    const job={kind,program:null,seats:[],cards:[]};
    const add=(type,value,keys,encoded=false)=>{
      if(value==null)return;
      assert.ok(Number.isSafeInteger(value),"Expected a decoded address at "+[...path,...keys].join("."));
      if(type==="program")job.program=value;
      else job[type].push(value);
      if(!encoded)ports.push({type,path:[...path,...keys]});
    };
    // A path may cross an optional object or an array of choices.
    function visit(value,keys,op,at=[]){
      if(value==null)return;
      if(!keys.length){
        if(Array.isArray(value))value.forEach((v,i)=>op(v,[...at,i]));
        else op(value,at);
        return;
      }
      const [k,...rest]=keys;
      if(k==="*")value.forEach((v,i)=>visit(v,rest,op,[...at,i]));
      else visit(value[k],rest,op,[...at,k]);
    }
    const fields=(type,names,prefix=[])=>{
      for(const name of names.split(" "))visit(x,[...prefix,...name.split(".")],(v,p)=>add(type,v,p));
    };
    const seats=(names,prefix)=>fields("seats",names,prefix);
    const cards=(names,prefix)=>fields("cards",names,prefix);
    const use=p=>{
      seats("actor target chosen extra",p);cards("card materials",p);
      visit(x,[...p,"afterUse"],(child,q)=>nested.push(read(child,[...path,...q])));
    };
    const hit=p=>{seats("source target",p);cards("card materials",p)};
    const request=p=>visit(x,p,(q,at)=>{
      seats("actor target source rest",at);
      cards("card",at);
      if(q.kind==="assist")request([...at,"request"]);
      if(q.kind==="evade")hit([...at,"attack"]);
      if(q.kind==="counter"){use([...at,"use"]);use([...at,"chain","*"])}
    });
    const action=p=>{seats("actor target extra",p);cards("card materials",p)};
    const event=p=>{seats("actor source",p);cards("revealed costs",p);hit([...p,"strike"]);use([...p,"use"])};
    const selecting=kind==="offer"&&["select","confirm"].includes(x.stage);
    if(policy.programIds)fields("program","id" in x?"id":"program");
    seats("actor owner source recipient targets seats");
    // Offer selection stores seats in its historical 'cards' slot. The
    // reserved -1 is an unbound target only at the approved stages.
    if(!(kind==="offer"&&(selecting||x.stage==="choose")&&x.target===-1))seats("target");
    if(selecting)seats("cards");
    else cards("cards");
    cards("card revealed");
    if(x.use)use(["use"]);
    if(x.attack)hit(["attack"]);
    if(x.hit&&kind!=="recordReply")hit(["hit"]);
    if(x.request)request(["request"]);
    if(x.judge){
      seats("judge.actor judge.source");
      hit(["judge","attack"]);hit(["judge","intercept","hit"]);use(["judge","use"]);
      request(["judge","assist"]);event(["judge","cursor"]);
    }
    switch(kind){
      case "start":seats("seat");break;
      case "next":seats("after");break;
      case "bus":
        seats("frame.key.owner frame.event.actor frame.event.target frame.expected.anchor frame.expected.extras frame.expected.marks.*.owner");
        cards("frame.event.card frame.expected.processing");break;
      case "attack":case "damage":case "afterDamage":cards("materials");break;
      case "draw":seats("statusDraw.owner");break;
      case "show":cards("cause");break;
      case "payment":
        seats("to");visit(x,["after"],(child,q)=>nested.push(read(child,[...path,...q])));break;
      case "resolveReply":request(["prompt"]);action(["reply"]);break;
      case "assist":seats("rest");break;
      case "counter":use(["chain","*"]);break;
      case "swapJudge":cards("old");break;
      case "stars":cards("remaining top bottom");break;
      case "eventStart":case "eventChoice":case "eventGifts":case "eventCondition":
        cards("costs offer.card");seats("offer.target");hit(["strike"]);break;
      case "distribute":cards("ids");event(["then"]);break;
      case "reaction":seats("choice.target event.actor event.target event.source");cards("session.card choice.card event.card");break;
      case "recordReply":seats("hit.actor hit.source");break;
      case "handOrder":if(x.stage==="pay")cards("selected");break;
      case "collection":if(x.stage==="start")seats("first");
        seats("remaining");cards("selected");break;
      case "challenge":cards("first");if(x.stage==="choose")seats("chosen");break;
      case "field":cards("given taken discard");seats("dodger");break;
      case "reserve":cards("prefix");seats("victim receiver");break;
      case "donate":action(["action"]);seats("giver");break;
      case "staged":if(x.stage==="aim")seats("choice.seat choice.victim");break;
      case "claim":cards("paid");break;
      case "decisionChoice":if(x.code)add("cards",x.code-1,["code"],true);break;
      case "sequence":if(x.stage==="commit")action(["action"]);
        if(x.stage==="choose")seats("patient helper");break;
      case "replyAllocation":seats("receipt.actor receipt.defender");cards("receipt.dodge receipt.materials");
        hit(["receipt","attack"]);break;
      case "chooseAllocation":seats("choice.recipient");break;
      case "damageResponse":
        if(x.stage==="pay"||x.stage==="extra"){
          add("seats",Math.floor(x.value/163),["value"],true);
          if(x.value%163)add("cards",x.value%163-1,["value"],true);
        }
        break;
      case "trade":cards("returns");break;
      case "ability":cards("other");break;
      case "authority":seats("lord used chosen");break;
      case "bluff":
        if(x.origin.kind==="play")seats("origin.actor");else request(["origin"]);
        action(["choice"]);break;
      case "strategy":case "chain":seats("chosen");break;
      case "control":seats("excluded");break;
      case "economy":seats("first left right");break;
      case "four":seats("hits");break;
      case "inquiry":cards("kept");break;
      case "insist":seats("payer");break;
      case "inspection":cards("picked");break;
      case "invasionEnd":seats("user victims");cards("ids");break;
      case "maneuver":seats("from first");break;
      case "matching":cards("hand fields");break;
      case "seizure":seats("grant.owner grant.target window.owner window.target");break;
      case "study":cards("chosen remaining");break;
    }
    return job;
  }
  const job=read(e,[]);
  return {job,nested,ports};
}
