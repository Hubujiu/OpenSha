// Lobby paintings, die-cut tabs and independent lettering plates.
import sharp from "sharp";
import { lettering, plates } from "./plates.mjs";

const { master, print } = plates("halls");
for (const name of ["lotus", "vertical", "identity", "factions", "supreme", "landlord"]) {
  await print(name, master(name), { quality: 92 });
}
await print("emblem", master("emblem").trim({ threshold: 2 }).resize(512), { quality: 94 });

const paper = "#fff4d7", ink = "#1f3146";
const precise = { lossless: true };
for (const [name, text, color] of [
  ["brand", "江山弈", ink], ["classic", "经典场", paper], ["farm", "斗地主", paper],
  ["identity-title", "身份场", ink], ["factions-title", "国战场", ink],
  ["free-title", "自由场", ink], ["supreme-title", "至尊场", ink],
  ["landlord-title", "欢乐斗地主", ink],
]) {
  await print(name, lettering(text.length * 148, 148, glyph => {
    [...text].forEach((char, i) => glyph(char, 74 + i * 148, 74, 147, color));
  }), precise);
}
await print("fight", lettering(384, 384, glyph => {
  glyph("开", 118, 135, 212, paper);
  glyph("战", 260, 224, 223, paper);
}), precise);

// Keep line work on its own stock, free of text. A turned cloud finishes
// the outer point of each wing. The inner ends tuck under the mountain seal.
const svg = (w, h, body) => sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">${body}</svg>`));
const cloud = "M0 0 H40 C75 0 76 -40 48 -40 C24 -40 23 -11 42 -11 C56 -11 56 -27 46 -27 M0 0 H40 C75 0 76 40 48 40 C24 40 23 11 42 11 C56 11 56 27 46 27 M72 0 H114 l14 -9 14 9 -14 9 -14 -9";
for (const [name, light, dark, flip] of [
  ["indigo", "#355675", "#182942", false],
  ["red", "#bc4c35", "#832824", true],
]) {
  const wing = svg(1000, 272, `
    <defs>
      <linearGradient id="wash" x2="0.25" y2="1">
        <stop stop-color="${light}"/><stop offset="1" stop-color="${dark}"/>
      </linearGradient>
      <path id="cut" d="M988 10H120 Q106 10 97 23 Q75 68 14 122 Q3 132 14 143 Q75 196 97 241 Q106 254 120 254 H988 Z"/>
    </defs>
    <g transform="${flip ? "translate(1000,0) scale(-1,1)" : ""}" stroke-linejoin="round" stroke-linecap="round">
      <use href="#cut" transform="translate(0,10)" fill="#a18c6b" stroke="#654c35" stroke-width="8"/>
      <use href="#cut" fill="url(#wash)" stroke="#ffefcd" stroke-width="13"/>
      <path d="M988 31H134 Q121 31 114 44 Q93 86 44 132 Q93 178 114 220 Q121 233 134 233H988" fill="none" stroke="#edce96" stroke-width="4"/>
      <path d="${cloud}" fill="none" transform="translate(44 132)" stroke="#f6ddb1" stroke-width="5"/>
      <path d="${cloud}" fill="none" transform="translate(849 132) scale(-1 1)" stroke="#f6ddb1" stroke-width="5"/>
    </g>`);
  await print(name, wing, precise);
}

const rings = svg(512, 512, `
  <defs>
    <radialGradient id="ink" cx=".4" cy=".28" r=".65">
      <stop stop-color="#c45337"/><stop offset="1" stop-color="#982e23"/>
    </radialGradient>
  </defs>
  <circle cx="256" cy="256" r="253" fill="url(#ink)"/>
  <g fill="none" stroke="#f9e3af">
    <circle cx="256" cy="256" r="238" stroke-width="6"/>
    <circle cx="256" cy="256" r="226" stroke-width="3"/>
    ${[0, 90, 180, 270].map(r => `<path transform="rotate(${r} 256 256)" fill="#9b3126" d="M224 26L256 10L288 26L256 42Z" stroke-width="5"/>`).join("")}
  </g>`);
await print("ring", rings, precise);
for (const [name, d] of [
  ["back", "M80 38 L44 72 L80 106 M45 72 H98 Q119 72 119 100"],
  ["book", "M72 50 Q49 36 28 41 V98 Q49 93 72 107 Q95 93 116 98 V41 Q95 36 72 50 V107"],
  ["lock", "M43 66 V49 A29 29 0 0 1 101 49 V66 M26 66 H118 V124 H26 Z M72 87 V101"],
]) {
  await print(name, svg(144, 144, `<path d="${d}" fill="none" stroke="${ink}" stroke-width="9" stroke-linecap="round" stroke-linejoin="round"/>`), precise);
}
