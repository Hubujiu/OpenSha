// Hand-drawn foreground textures only. Each can move independently of a portrait.
import { createRequire } from "node:module";
const require=createRequire(new URL("../.nsh/art-tools/sprites.cjs",import.meta.url));
const {createCanvas,Path2D}=require("@napi-rs/canvas");
const sharp=require("sharp");
const sheet=createCanvas(256*4,256*2),g=sheet.getContext("2d");
function origin(index){
  g.resetTransform();g.translate((index%4+.5)*256,(Math.floor(index/4)+.5)*256);
}
function stops(x,a) {for(const [i,c] of a)x.addColorStop(i,c);return x}
function draw(path,fill,weight=0) {
  if(!weight){g.fillStyle=fill;g.fill(new Path2D(path))}
  else{g.strokeStyle=fill;g.lineWidth=weight;g.stroke(new Path2D(path))}
}
function halo(inside,outside,radius=126) {
  const gradient=stops(g.createRadialGradient(0,0,0,0,0,radius),[[0,inside],[.13,inside],[.42,outside+"96"],[.8,outside+"18"],[1,outside+"00"]]);
  g.fillStyle=gradient;g.fillRect(-128,-128,256,256);
}
origin(0);halo("#fffde8","#ffc235");  // sunlight
origin(1);halo("#f7fcff","#bb8eff");  // ionised air
origin(2);halo("#ffffda","#ed621d");  // cinder
draw("M-9 -21L4 -54L10 20L-5 54Z","#fffbc3");
origin(3);halo("#fbfffe","#ffdf85");
for(const scale of [1,.48]){
  g.save();g.scale(scale,scale);
  if(scale<1)g.rotate(.78);
  draw("M-126 0Q-6 -6 0 -126Q5 -5 126 0Q5 5 0 126Q-6 6 -126 0","#fffefa");
  g.restore();
}
origin(4);
const pink=stops(g.createLinearGradient(-71,-51,48,80),[[0,"#fff7f2"],[.41,"#ffcfcd"],[.78,"#ee7584"],[1,"#a02856"]]);
draw("M-10 97 C-76 19 -100 -72 -39 -97 Q-20 -102 -2 -74 C18 -113 41 -104 62 -88 C99 -57 48 49 -10 97",pink);
draw("M-10 96Q17 5 59 -78Q26 -40 -10 96","#cf395d62");
draw("M-11 93Q-59 -34 -80 -29 Q-64 9 -11 93","#fff9f980");
draw("M-9 94Q-16 -42 -3 -70 Q-11 -46 -9 94","#fff4e8af");
origin(5);
const leaf=stops(g.createLinearGradient(-25,-103,33,71),[[0,"#fff38f"],[.47,"#bedb53"],[1,"#355945"]]);
draw("M-18 116Q-76 -25 54 -112 C41 -34 55 42 -18 116Z",leaf);
draw("M-18 114Q-3 -20 54 -110Q12 -24 -18 114","#fff4b4");
draw("M-18 114Q51 -49 50 -98Q69 54 -18 114","#546e206c");
origin(6);
halo("#ecffff","#41d6bd");
draw("M0 -53C-8 -15 -41 -11 -36 18C-30 59 34 54 36 18C39 -10 7 -16 0 -53","#b2fffa");
draw("M-24 5Q-13 -7 -17 -16Q-40 16 -15 21Z","#ffffff");
origin(7);
halo("#ffe1b8","#d63512");
const flame=stops(g.createLinearGradient(0,-105,0,86),[[0,"#ff663414"],[.5,"#ff8d28cf"],[.82,"#fff5b9"],[1,"#fffad32f"]]);
draw("M-26 106 C-86 29 35 -33 -2 -114 C43 -82 6 -33 25 -24 Q39 -33 42 -55 Q69 55 -26 106Z",flame);
draw("M-26 93 Q15 19 4 -31 Q38 48 -26 93Z","#fffcb4b8");
await sharp(sheet.toBuffer("image/png")).resize(384,192).webp({quality:88,alphaQuality:88,effort:6}).toFile("art/ui/motes.webp");
