// Assets here are printing plates, never a flattened image of the card.
// The small atlases only group glyphs of the SAME kind for efficient sampling.
import {identities,teams as teamNames,sizes} from "./imprints.ts";
import {rankText} from "../ui/paper/model.ts";
export async function separate({svg,sharp,assets,glyph,cardArt,cardTitle,category}) {
  const save=async (id,s,px,lossless=true)=>{
    await sharp(Buffer.from(s),{density:144}).resize(px).webp({
      quality:91,lossless,smartSubsample:true,effort:6
    }).toFile(assets+id+".webp");
  };
  // The placement box is the lower 840x840 square, not the full stock.
  await save("storm-ink",svg(840,840,`<g transform="translate(0 -252)">${cardArt}</g>`),560,false);
  await save("thunder-title",svg(460,232,`<g transform="translate(-215 -22)">${cardTitle}</g>`),460);
  await save("basic-seal",svg(90,140,`<g transform="translate(-664 -99)">${category}</g>`),108);

  const colors=["#262828","#af392d"];
  const suitPaths=[
    "M-5 15C-29 44-60 8-36-16L0-51L35-17C61 9 29 44 5 15L4 20Q8 36 21 44H-21Q-7 35-4 20Z",
    "M0-26C18-57 57-39 44-7Q38 9 0 47Q-39 8-44-7C-57-39-18-57 0-26Z",
    "M-5 -6 C-29 -22 -20 -45 0 -45 C23 -45 28 -18 5 -6 L6 -3 Q28 -21 40 -4 C59 26 20 43 5 17 L4 18 Q5 30 17 41 H-17 Q-6 30 -4 18 L-5 17 C-20 43 -59 26 -40 -4 Q-28 -21 -6 -3Z",
    "M0-49L39 0 0 49 -39 0Z"
  ];
  const suits=suitPaths.map((d,i)=>`<path fill="${colors[i%2]}" d="${d}" transform="translate(${56+112*i} 56) scale(1.04)"/>`).join("");
  await save("suits",svg(448,112,suits),448);
  const ranks=colors.map((ink,j)=>Array.from({length:13},(_,i)=>{
    const cx=62+i*124,cy=60+j*120;
    if(i===4)return `<path fill="${ink}" d="M68 63h82l-6 20H80l-2 32q12-10 31-10 47 0 47 37 0 40-50 40-18 0-31-6-13-6-13-17c0-17 23-19 26 0 2 10 9 14 19 14 17 0 22-15 22-30 0-18-6-29-24-29q-18 0-31 17l-9-4z" transform="translate(${cx-97} ${cy-100}) scale(.89 .815)"/>`;
    if(i===9)return glyph("1",cx-30,cy,38,93,ink,"song",0,2)+glyph("0",cx+21,cy,56,96,ink,"song",0,2);
    return glyph(rankText(i+1),cx,cy,i===0?93:81,97,ink,"song",0,1.5);
  }).join("")).join("");
  await save("ranks",svg(124*13,240,ranks),124*13);

  // Physical stock, ink and live shadows stay independent. The highlight
  // below the impression and dark inner edge give the letters a pressed rim.
  for(const shape of ["ivory","round"]){
    await sharp("masters/"+shape+"-seal.png").resize(240,240,{fit:"contain",background:"#00000000"})
      .webp({quality:93,effort:6,alphaQuality:94}).toFile(assets+shape+"-seal.webp");
  }
  const imprint=([,label,light,dark],i,round=false)=>{
    const question=label==="?";
    const w=question?60:round?85:102,h=question?94:round?87:99;
    const stamp=(dy,c,weight)=>glyph(label,84,81+dy,w,h,c,question?"song":"brush",0,weight);
    const rim=round?'<circle cx="84" cy="81" r="61.5"/>':
      '<path d="M34 21H134V31H145V130H134V141H34V130H23V31H34Z"/>';
    return `<g transform="translate(${i*168} 0)">
      <linearGradient id="ink${i}" x1=".12" y1=".09" x2=".76" y2="1">
        <stop stop-color="${dark}"/><stop offset=".53" stop-color="${light}"/>
        <stop offset="1" stop-color="${dark}"/>
      </linearGradient>
      <g opacity=".62" stroke="${dark}" stroke-linejoin="round" stroke-width="2.4" fill="none">${rim}</g>
      ${stamp(2.4,"#fff7df",5)}
      ${stamp(-1.2,dark,4.2)}
      ${stamp(1,"url(#ink"+i+")",3)}
    </g>`;
  };
  const roles=identities.map((entry,i)=>imprint(entry,i)).join("");
  // Pre-filter the same plate at a few display sizes. Small badges no
  // longer alias when a renderer takes one sample from each 4x4 area.
  async function badges(id,cells,body){
    const width=168*cells;
    const rows=[];
    let y=0;
    const master=Buffer.from(svg(width,168,body));
    for(const size of sizes){
      const input=await sharp(master,{density:216}).resize(size*cells,size).png().toBuffer();
      rows.push({input,left:0,top:y});y+=size;
    }
    await sharp({create:{width,height:y,channels:4,background:"#00000000"}})
      .composite(rows).webp({lossless:true,effort:6}).toFile(assets+id+".webp");
  }
  await badges("roles",identities.length,roles);
  const teams=teamNames.map((entry,i)=>imprint(entry,i,true)).join("");
  await badges("teams",teamNames.length,teams);
  const outline="M65 6Q86 24 121 23L119 68Q116 105 65 137Q15 105 11 68L9 23Q39 24 65 6Z";
  await save("shield",svg(130,154,`
    <linearGradient id="paper" x2=".6" y2="1"><stop stop-color="#fff8e8"/><stop offset=".47" stop-color="#d8e9ef"/><stop offset="1" stop-color="#a2bcca"/></linearGradient>
    <path d="${outline}" transform="translate(4 12)" fill="#131d29" opacity=".8"/>
    <path d="${outline}" transform="translate(2 7)" fill="#82959f" stroke="#283a46" stroke-width="2"/>
    <path d="${outline}" fill="url(#paper)" stroke="#fcf7e7" stroke-width="3.7"/>
    <path d="M65 18Q86 32 111 32L109 67Q105 98 65 124Q25 98 21 67L19 32Q44 32 65 18Z" stroke="#477189" stroke-width="4" fill="none"/>
  `),130);
}
