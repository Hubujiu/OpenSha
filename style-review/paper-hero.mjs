import { heroLayout as L } from "../ui/paper/hero-layout.ts";

// The binding strip and portrait never use one another as input. The full
// rectangular illustration does not depend on the general’s state.
export function heroProof({ svg, paper, portrait, glyph }) {
  const { width: w, height: h, strip: s, radius: r, faction, name, life } = L;
  const ivory = "#fff2d9";
  const rail = `
    <defs>
      <linearGradient id="dye" x2="0" y2="1">
        <stop stop-color="#314964" stop-opacity=".93"/>
        <stop offset=".31" stop-color="#293d57" stop-opacity=".94"/>
        <stop offset=".62" stop-color="#293e56" stop-opacity=".89"/>
        <stop offset="1" stop-color="#1e3449" stop-opacity=".94"/>
      </linearGradient>
      <linearGradient id="mist" x2="0" y2="1">
        <stop stop-color="#000"/><stop offset=".42" stop-color="#a0a0a0"/>
        <stop offset=".62" stop-color="#fff"/><stop offset=".78" stop-color="#666"/>
        <stop offset="1" stop-color="#000"/>
      </linearGradient>
      <mask id="mountains"><rect width="136" height="227" y="531" fill="url(#mist)"/></mask>
    </defs>
    <image width="${s}" height="${h}" xlink:href="${paper}" preserveAspectRatio="xMinYMid slice"/>
    <rect width="${s}" height="${h}" fill="url(#dye)"/>
    <g mask="url(#mountains)" opacity=".24">
      <image x="-52" y="26" width="528" height="754" xlink:href="${paper}"/>
    </g>
    <path d="M22 164H58M78 164H114" fill="none" stroke="${ivory}" stroke-opacity=".55" stroke-width="2.3"/>
    <path d="M62 164l6 -5 6 5 -6 5Z" fill="${ivory}" opacity=".84"/>
    <path d="M${s-4} 0V1200" stroke="#fff0d1" stroke-opacity=".64" stroke-width="3"/>
  `;
  const art = `
    <image x="-78" y="-40" width="837" height="1255.5" xlink:href="${portrait}"/>
  `;
  const kingdom = `
    <g transform="rotate(-2 50 50)">
      <path d="M4 5Q43 2 94 4L97 48L95 97L4 95Q2 55 4 5Z" fill="${ivory}" opacity=".96"/>
      ${glyph("魏",50,50,78,79,"#283e56","brush",0,2.2)}
    </g>
  `;
  const writing = `
    ${glyph("夏",56,54,93,103,ivory,"brush",-1,2.5)}
    ${glyph("侯",54,182,96,103,ivory,"brush",-2,2.6)}
    <g transform="translate(56 311) scale(.774) translate(-108 -560)" fill="${ivory}">
      ${glyph("享",126,560,88,137,ivory,"brush",1,3.8)}
      <path d="M62 493q11-4 16 9l-3 31-1 82-8 14-7-12q8-72 3-124M53 519q9 23-3 42-10 1-11-5zM80 517q14 13 10 20l-9-3z"/>
    </g>
  `;
  const pip = "M9 82Q35 69 28 62C-4 54 5 7 42 6C88 7 89 74 9 82Z";
  const hp = (on) => on ? `
    <linearGradient id="celadon" x1="0" y1="0" x2=".43" y2="1">
      <stop stop-color="#c0e1be"/><stop offset=".56" stop-color="#84c6a3"/><stop offset="1" stop-color="#54977e"/>
    </linearGradient>
    <path d="${pip}" transform="translate(3 7)" fill="#142836" opacity=".79"/>
    <path d="${pip}" transform="translate(1 4)" stroke="#4a8872" stroke-width="3" stroke-linejoin="round" fill="#407661"/>
    <path d="${pip}" fill="url(#celadon)" stroke="#cce0b9" stroke-width="2.3" stroke-linejoin="round"/>
    <circle cx="38" cy="35" r="10.5" fill="#d8ead0"/>
    <circle cx="38" cy="33" r="9.9" fill="#274152"/>
    <path d="M14 44Q13 16 44 12Q22 19 14 44Z" fill="#f6f8e7" opacity=".54"/>
  ` : `
    <path d="${pip}" transform="translate(1 2)" fill="#21374b" stroke="#d4e7d3" stroke-opacity=".36" stroke-width="3.8" stroke-linejoin="round"/>
    <path d="${pip}" stroke="#102937" stroke-opacity=".68" stroke-width="3.8" stroke-linejoin="round" fill="#142939" opacity=".7"/>
  `;
  const part = (box, body, id) =>
    `<svg id="${id}" x="${box.x}" y="${box.y}" width="${box.width}" height="${box.height}" overflow="hidden">${body}</svg>`;
  const panel = {x:0,y:0,width:s,height:h};
  const picture = {x:s,y:0,width:w-s,height:h};
  const assemble = (current) => svg(w,h,`<title>夏侯惇 · 魏 · ${current}/${life.count}</title>
    <defs><clipPath id="corners"><rect width="${w}" height="${h}" rx="${r}"/></clipPath></defs>
    <g clip-path="url(#corners)">
      ${part(picture,art,"portrait")}
      ${part(panel,rail,"binding")}
      ${part(faction,kingdom,"faction")}
      ${part(name,writing,"name")}
      <g id="health">${Array.from({length:life.count},(_,i)=>
        part({...life,y:life.y+life.step*i},hp(i >= life.count-current),"life-"+i)).join("")}</g>
      <rect x="1" y="1" width="${w-2}" height="${h-2}" rx="${r-1}" fill="none" stroke="#544330" stroke-opacity=".20" stroke-width="2"/>
    </g>`);
  return {
    assemble,
    layers: {
      portrait:[picture,art], binding:[panel,rail], wei:[faction,kingdom],
      "xiahou-name":[name,writing], life:[life,hp(true)], spent:[life,hp(false)]
    }
  };
}
