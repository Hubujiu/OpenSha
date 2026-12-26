// Only the sample inventory imports its assets. The components accept
// resource handles, not addresses or a dictionary of known game rules.
import { identities, teams as teamNames, sizes } from "./imprints.ts";
import type { Skin } from "../ui/paper/skin.ts";
import stock from "./assets/paper/base.webp";
import art from "./assets/paper/storm-ink.webp";
import title from "./assets/paper/thunder-title.webp";
import basic from "./assets/paper/basic-seal.webp";
import ranks from "./assets/paper/ranks.webp";
import suits from "./assets/paper/suits.webp";
import strip from "./assets/paper/binding.webp";
import xiahou from "./assets/paper/portrait.webp";
import wei from "./assets/paper/wei.webp";
import name from "./assets/paper/xiahou-name.webp";
import filled from "./assets/paper/life.webp";
import spent from "./assets/paper/spent.webp";
import shield from "./assets/paper/shield.webp";
import identityStock from "./assets/paper/ivory-seal.webp";
import teamStock from "./assets/paper/round-seal.webp";
import roles from "./assets/paper/roles.webp";
import teams from "./assets/paper/teams.webp";

export const inkSet:Skin={
  face:{stock,art:{"雷杀":art},titles:{"雷杀":title},families:{"基本":basic},ranks,suits},
  hero:{portraits:{"夏侯惇":xiahou},strip,emblems:{"魏":wei},names:{"夏侯惇":name},
    filled,spent,shield,
    roles:{stock:identityStock,ink:roles,labels:identities.map(row=>row[0]),sizes},
    teams:{stock:teamStock,ink:teams,labels:teamNames.map(row=>row[0]),sizes}
  }
};
