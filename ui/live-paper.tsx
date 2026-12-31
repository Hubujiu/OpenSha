// The live table uses the paper components with its registered illustrations.
// The sample inventory in style-review/ink.ts is never a fallback for a card
// or character whose illustration is missing.
import { Canvas, View, pixelRatio } from "nsh";
import type { Card } from "../engine/cards.ts";
import { faces, smallFaces, portraits, smallPortraits } from "../art/released.ts";
import { identities, teams as teamNames, sizes } from "../style-review/imprints.ts";
import { describe } from "./labels.ts";
import { stock } from "./paper/common.tsx";
import { family, point, suit, title } from "./paper/face.tsx";
import { heroCard } from "./paper/hero.tsx";
import { paperEdge, sheet } from "./paper/material.tsx";
import type { SeatView } from "./paper/model.ts";
import { toFace } from "./paper/project.ts";
import type { Page, Skin } from "./paper/skin.ts";
import paper from "../style-review/assets/paper/base.webp";
import ranks from "../style-review/assets/paper/ranks.webp";
import suits from "../style-review/assets/paper/suits.webp";
import strip from "../style-review/assets/paper/binding.webp";
import filled from "../style-review/assets/paper/life.webp";
import spent from "../style-review/assets/paper/spent.webp";
import shield from "../style-review/assets/paper/shield.webp";
import identityStock from "../style-review/assets/paper/ivory-seal.webp";
import teamStock from "../style-review/assets/paper/round-seal.webp";
import roles from "../style-review/assets/paper/roles.webp";
import teams from "../style-review/assets/paper/teams.webp";

const skin:Skin={
  face:{stock:paper,art:{},titles:{},families:{},ranks,suits},
  hero:{portraits,portraitFit:"cover",portraitPosition:"center 22%",strip,emblems:{},names:{},
    filled,spent,shield,
    roles:{stock:identityStock,ink:roles,labels:identities.map(row=>row[0]),sizes},
    teams:{stock:teamStock,ink:teams,labels:teamNames.map(row=>row[0]),sizes}},
};
const small:Skin={...skin,hero:{...skin.hero,portraits:smallPortraits}};

export function liveHero(p:Page,seat:SeatView,identity=true) {
  // The paper seal hangs above the cut. Reserve its overhang inside the
  // existing seat's hit box so it cannot cover a neighbour on narrow tables.
  const stamp=Math.max(25,p.width*.246);
  const top=Math.ceil(stamp*.242),right=Math.ceil(stamp*.295);
  const page={id:p.id+"-paper",width:p.width-right,height:p.height-top};
  return <View testID={p.id+"-print"} style={{width:p.width,height:p.height}}>
    <View class="absolute" style={{left:0,top,...sheet(page.width)}}>
      {heroCard(page,page.width*pixelRatio()<=192?small:skin,seat,{role:identity,team:identity})}
    </View>
  </View>;
}

export function liveFace(card:Card,width:number,height:number,selected:boolean,usable:boolean) {
  const c=toFace(card,describe),p={id:"print-"+c.title+"-"+c.suit+c.rank,width,height};
  const compact=width*pixelRatio()<=168;
  const asset=(compact?smallFaces:faces)[c.illustration],scale=compact?.6:1;
  const radius=width*.051,depth=sheet(width);
  return <View style={{width,height,...depth,
    boxShadow:selected?"0 0 16px #ffc252b8":depth.boxShadow}}>
    <View style={{width,height,overflow:"hidden",borderRadius:radius}}>
      {stock(p,skin.face.stock)}
      {asset && <Canvas testID={p.id+"-art"} class="absolute"
        style={{left:0,top:height*.21,width,height:width,pointerEvents:"none"}}
        draw={(ctx,box)=>{
          // tools/print.mjs puts each original artwork at (7,91), 266 square
          // in a 280x400 face. The central 236 square excludes the old title,
          // frame and bottom category plate, without changing image files.
          ctx.drawImage(asset,22*scale,108*scale,236*scale,236*scale,0,0,box.width,box.height);
        }}/>}
      {point(p,skin.face,c.rank,c.suit==="♥"||c.suit==="♦")}
      {suit(p,skin.face,c.suit)}
      {title(p,skin.face,c.title)}
      {family(p,skin.face,c.family)}
      {paperEdge(width)}
    </View>
    {selected ? <View class="absolute inset-0" style={{borderColor:"#ffeb8d",borderWidth:2.5,borderRadius:radius,pointerEvents:"none"}}/>
      :!usable && <View class="absolute inset-0" style={{backgroundColor:"#16151d47",borderRadius:radius,pointerEvents:"none"}}/>}
  </View>;
}
