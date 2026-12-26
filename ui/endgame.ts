import { newMatch } from "../engine/match.ts";
import { identity } from "../standard/identity.ts";
import { automatic } from "./session.ts";

// An independent, reproducible position with two survivors. Replay only
// checked, legal moves in the standard pack. Do not forge a state or branch
// the game rules. Keep uses of optional, user-defined packs in regular play.
export function endgame() {
  let m=newMatch(identity(4),247);
  for(let i=0;i<63;i++)m=automatic(m);
  const s=m.state;
  if(s.prompt?.kind!=="play" || s.prompt.actor!==0 ||
    s.players.filter(p=>p.life!=="dead").length!==2 ||
    s.players[0].general?.name!=="夏侯惇" || s.players[2].general?.name!=="貂蝉")
    throw Error("This position needs a new verified replay");
  return m;
}
