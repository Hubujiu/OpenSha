import OpenSha.Kernel
import OpenSha.Msgs2161

namespace OpenSha.Msgs2161

def privateStep (s t : Frame) :=
  s.actor == t.actor && t.transfers.isEmpty && t.flags == s.flags &&
    t.people[s.actor]?.map Person.hand == some s.activeHand

def zhi (s : Frame) (e : Entry) (source : Nat) :=
  let t := e.next
  let asked := t.pilot.tag == "xunyou/discard"
  let draw := (t.transfers.find? fun m => m.src == 0 && m.dst == 3+4*s.actor).map (·.id)
  let cards := s.activeHand ++ draw.toList
  let same := oneColor (cards.map fun id => (Deck.card id).suit)
  let other := source-1
  let live := source > 0 && s.people[other]?.any (fun p => p.life == 0 &&
    (!p.hand.isEmpty || (other == s.actor && draw.isSome)))
  let forced := same && live
  (s.draw.isEmpty && s.discard.isEmpty || draw.isSome) && asked == forced &&
    (!forced || (t.actor == other && t.count > 0 && t.pilot.xunOptions == t.activeHand.map (fun id => [id])))

def check (s : Frame) (e : Entry) : Bool :=
  let t := e.next
  let tag := s.pilot.tag
  let a := e.action
  if !tag.startsWith "xunyou/" then
    if a.kind == 1 && a.name == qi then t.pilot.tag == "xunyou/face" && privateStep s t
    else t.pilot.tag != "xunyou/confirm" && t.pilot.tag != "xunyou/discard"
  else
    s.prompt == 2 && a.kind == 0 && s.count == s.pilot.xunOptions.length &&
    if tag == "xunyou/discard" then
      s.pilot.xunOptions == s.activeHand.map (fun id => [id]) &&
      s.activeHand[a.choice]?.any fun id => t.transfers.head? == some ⟨id,3+4*s.actor,1,false⟩
    else
      s.generals[s.actor]? == some key && s.activeLife == 0 &&
      if tag == "xunyou/zhi" then
        s.count == 2 && (if a.choice == 1 then t.pilot.tag != "xunyou/discard"
          else zhi s e (Kernel.qiChoice s a |>.headD 0))
      else
        window key s.phase s.actor s.owner s.activeHand.length (s.flags.contains qi) &&
        if a.choice + 1 == s.count then
          (Kernel.qiChoice s a).isEmpty && privateStep s t && t.prompt == 3
        else if tag == "xunyou/face" then
          let index := (Kernel.qiChoice s a).headD 99
          index < names.length && privateStep s t && t.pilot.tag == "xunyou/confirm" &&
            t.count >= 2 && (t.pilot.xunOptions.dropLast.all fun xs => xs.head? == some index)
        else tag == "xunyou/confirm" && Kernel.qiPayment s t a

end OpenSha.Msgs2161
