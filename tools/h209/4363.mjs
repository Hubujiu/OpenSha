import {bindJiang,openDaoshu,disguise,daoshuChoice,guessDaoshu,daizui,returnShi} from "./abilities/msgs-4363.ts";
import {useTimings} from "./model.ts";
export function init(g,i){
  return {jiang:bindJiang(g.players[i].general.versionKey,i),serial:0,uses:[]};
}
export function play(g,i,s,say){
  if(i!==g.turn.seat||g.prompt?.kind!=="play")return;
  const j=s.jiang,target=g.players.find(p=>p.seat!==i&&p.life==="alive"&&p.hand.length>=2)?.seat;
  const cue=openDaoshu(g,j,g.revision,target??null);
  if(!cue)return;
  say(cue,"盗书");
  const q=daoshuChoice(g,j,target);
  const card=q.cards[0],name=q.names.find(n=>n!==g.scenario.cards[card].name);
  if(!disguise(g,j,g.revision,target,{card,name}))throw Error("Invalid disguise");
  // Guesser knows only the masked list; never inspect the private answer.
  const list=daoshuChoice(g,j,i);
  if(!list?.names.length)throw Error("Empty guess");
  g.prompt=null;
  g.stack.push({kind:"resume"});
  say(guessDaoshu(g,j,g.revision,i,0),"盗书");
}
export function step(g,i,s,say,e){
  if(e.kind!=="time")return;
  const u=e.use;
  if(e.point===useTimings[1])s.uses.push({card:u.card,virtual:!!u.as||!!u.materials});
  if(e.point===useTimings[11]){
    const index=s.uses.findLastIndex(x=>x.card===u.card);
    if(index>=0)s.uses.splice(index,1);
  }
}
export function preHp(g,i,s,say,e,amount){
  if(e.target!==i)return false;
  const use=s.uses.findLast(u=>u.card===e.card);
  if(g.scenario.id==="h209-msgs-4363-classic-38100-shi" || g.scenario.id==="h209-msgs-4363-classic-38100-shi-death"){
    if(g.scenario.id.endsWith("-death") && g.players[e.source]?.general?.name!=="黄盖")return false;
    // Accept only an unconverted physical use by the active source.
    if(!use || use.virtual || e.materials || e.source!==g.turn.seat || e.source===i ||
       g.players[i].hp!==1 || !g.resolving.includes(e.card))return false;
    const cue=daizui(g,s.jiang,++s.serial,e,amount,e.card,true);
    if(cue)say(cue,"戴罪");
    return !!cue;
  }
  // Original policy declines physical windows.
  if(e.card!=null&&!e.materials&&!use?.virtual)return false;
  const cue=daizui(g,s.jiang,++s.serial,e,amount,null,true);
  if(cue)say(cue,"戴罪");
  return !!cue;
}
export function before(g,i,s,say,e){
  if(e?.kind==="next")returnShi(g,s.jiang);
}
// Native fall owns physical cleanup, including terminal deaths with no next turn.
export function death(g,i,s,say,victim){
  if(s.jiang.shi?.source===victim)delete s.jiang.shi;
}
