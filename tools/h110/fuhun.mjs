// Disposable classic pilot. Capture only the current turn's public grant.
// The host always elects Fuhun. The ledger requires the ordered table pair.
export function install(patch){
  patch("formal/OpenSha/State.lean",[
    ["  edits : List Status.Change","  edits : List Status.Change\n  fuhun : Bool"],
    ["p.edits.isEmpty)","p.edits.isEmpty && p.fuhun == false)"],
    ["p.edits = [])","p.edits = [] ∧ p.fuhun = false)"]]);
  patch("formal/OpenSha/Match.lean",[[',0,[],"",[],[]⟩',',0,[],"",[],[],false⟩']]);
  patch("formal/OpenSha/Intent.lean",[
    ["def has (p : Person) (skill : String) := Roster.has p.general skill",
     '$& ||\n  (p.general == "msgs-3256-classic" && p.fuhun && ["武圣","咆哮"].contains skill)']]);
  patch("formal/OpenSha/Kernel.lean",[
    ["def advances (s t : Frame)",`def mixedDraw (t : Frame) :=
  match t.transfers.reverse with
  | y :: x :: b :: a :: _ =>
    let hand := 3 + 4*t.owner
    a.src == 0 && b.src == 0 && !a.bottom && !b.bottom && a.dst == 2 && b.dst == 2 &&
    x.src == 2 && y.src == 2 && x.dst == hand && y.dst == hand &&
    a.id == x.id && b.id == y.id && a.id != b.id &&
    (Deck.card a.id).suit % 2 != (Deck.card b.id).suit % 2
  | _ => false

def grantStatus (s t : Frame) (c : Command) (p q : Person) :=
  let earn := t.ticks.any (fun k => k.kind == 2 && k.value == 2) && t.phase == 3 && mixedDraw t
  let valid := q.general == "msgs-3256-classic" && t.people[t.owner]?.map Person.general == some q.general &&
    ((s.turn == t.turn && p.fuhun) || earn)
  q.fuhun == valid && statusMatches (inUse s c) (activeCards s t) p q

def advances (s t : Frame)`],
    ["statusMatches (inUse s c) (activeCards s t) pair.1 pair.2","grantStatus s t c pair.1 pair.2"],
    ["statusMatches (inUse s e.action) (activeCards s e.next) pair.1 pair.2","grantStatus s e.next e.action pair.1 pair.2"]]);
  patch("engine/kernel.ts",[
    ["edits:g.edits[i],","edits:g.edits[i], fuhun:g.h110a?.owner===i && g.h110a.grantTurn===g.turn.number,"],
    ["!p.edits.length &&","!p.edits.length && !p.fuhun &&"]]);
  patch("engine/status.ts",[
    ["    let {linked,faceDown,shield}",`    const [a,b,x,y]=t.transfers.slice(-4);
    const hand=3+4*t.owner;
    const earn=t.phase===3 && t.ticks.some(k=>k.kind===2 && k.value===2) && !!y &&
      a.src===0 && b.src===0 && !a.bottom && !b.bottom && a.dst===2 && b.dst===2 &&
      x.src===2 && y.src===2 && x.dst===hand && y.dst===hand &&
      a.id===x.id && b.id===y.id && a.id!==b.id && catalog[a.id][2]%2!==catalog[b.id][2]%2;
    if(q.fuhun!==(q.general==="msgs-3256-classic" && i===t.owner &&
        (s.turn===t.turn && p.fuhun || earn)))return false;
    let {linked,faceDown,shield}`]]);
  patch("engine/intent.ts",[
    ["!!skills.get(p.general)?.includes(skill);",'!!skills.get(p.general)?.includes(skill) || p.general==="msgs-3256-classic" && p.fuhun && ["武圣","咆哮"].includes(skill);']]);
  patch("engine/rules.ts",[
    ["function conversions(", 'import {grantedA} from "./abilities/h110a.ts";\nfunction conversions('],
    ['has(p, "武圣")','(has(p, "武圣") || grantedA(g,p.seat,"武圣"))'],
    ['const waived=has(p,"咆哮")','const waived=grantedA(g,p.seat,"咆哮") || has(p,"咆哮")']]);
  patch("engine/abilities/h110a.ts",[["function announce(","export function announce("]]);
  patch("engine/game.ts",[
    ["export function transition(", 'import {announce as grantEvent,grantedA} from "./abilities/h110a.ts";\nexport function transition('],
    ["  const actor = action.actor;",`$&
  if((action.type==="play" || action.type==="respond") && !action.materials &&
     action.as==="杀" && grantedA(g,actor,"武圣"))grantEvent(g,g.h110a,"武圣","sk-3258",true);
  if(action.type==="play" && g.turn.attacks>0 && grantedA(g,actor,"咆哮") &&
     (action.as==="杀" || !action.as && ["杀","火杀","雷杀"].includes(g.scenario.cards[action.card].name)) &&
     g.scenario.cards[g.players[actor].equipment.weapon]?.name!=="诸葛连弩")
    grantEvent(g,g.h110a,"咆哮","sk-3259",true);`]]);
}
