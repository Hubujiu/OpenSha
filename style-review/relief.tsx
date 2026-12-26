import { Canvas } from "nsh";
import type { AnimatedValue } from "nsh";

// Native vector overlays in print coordinates. Paper, ink, lettering and
// character proportions stay fixed. No glow shaders or JavaScript frame loop.
const lightning=[
  [788,278,748,337,705,365,691,363,667,388,648,394,641,402,618,413,594,443,608,470,588,487,558,493,548,504,526,521,512,538,486,551,444,607],
  [701,365,670,371,650,375,642,384,610,379,591,366,581,352,560,350,532,365,509,381,480,378,458,385,429,392,401,416],
  [748,337,757,352,756,365,768,387,762,401,743,418,735,440,720,458],
  [593,452,608,467,603,481,608,498,599,519],
  [549,503,515,508,501,519,466,525,437,542],
];
export function relief(pulse: AnimatedValue,side: number) {
  return <Canvas class="absolute inset-0" testID="relief" style={{pointerEvents:"none"}}
    draw={(ctx,{width,height})=>{
      ctx.scale(width/840,height/1200);
      const map=(inputRange:number[],outputRange:number[])=>pulse.interpolate({inputRange,outputRange});
      const opacity=map([0,.16,.65,1],[0,1,.81,0]);
      if(side===1) {
        // One brief change of light inside the existing storm.
        const charge=map([0,.075,.20,.33,.7,1],[0,.55,1,.62,.14,0]);
        ctx.globalAlpha=charge;
        const wash=ctx.createRadialGradient(619,418,5,619,418,231);
        wash.addColorStop(0,"#fffbe8d4");wash.addColorStop(.32,"#f8f8ecc1");wash.addColorStop(1,"#e4ece000");
        ctx.fillStyle=wash;ctx.fillRect(310,250,515,424);
        ctx.lineCap="round";ctx.lineJoin="round";
        for(const [i,line] of lightning.entries()){
          ctx.beginPath();ctx.moveTo(line[0],line[1]);
          for(let j=2;j<line.length;j+=2)ctx.lineTo(line[j],line[j+1]);
          ctx.lineWidth=i===0?18:7;ctx.strokeStyle="#f4f9ff67";ctx.stroke();
          ctx.lineWidth=i===0?7:2.8;ctx.strokeStyle="#fffffa";ctx.stroke();
        }
        ctx.save();
        ctx.translate(617,416);ctx.rotate(-.225);
        ctx.fillStyle="#fffff5";ctx.beginPath();ctx.moveTo(0,-6);
        ctx.lineTo(pulse.mul(-560),0);ctx.lineTo(0,4);ctx.fill();ctx.restore();
      }
      // Small egrets in the distant landscape. The wings bend in flight.
      if(side!==1)for(const [i,x] of [0,-37,-85,-47].entries()){
        const amp=map([0,.19,.36,.55,.74,.92,1],[-10,5,-8,6,-6,3,-3]);
        const s=[1,.68,.52,.85][i];
        ctx.save();ctx.globalAlpha=opacity.mul(.76);
        ctx.translate(pulse.mul(side===0?241:141).add(x+(side===0?317:259)),
          pulse.mul(-60).add([0,19,4,-35][i]+(side===0?893:267)));
        ctx.scale(s,s);ctx.rotate(-.24);
        ctx.beginPath();ctx.moveTo(-17,amp);
        ctx.quadraticCurveTo(-6,amp.mul(.51),0,0);
        ctx.quadraticCurveTo(7,amp.mul(.67),18,amp);
        ctx.quadraticCurveTo(7,amp.mul(.79).add(2),1,4);
        ctx.quadraticCurveTo(-7,amp.mul(.77).add(1),-17,amp);
        ctx.fillStyle="#313a43";ctx.fill();ctx.restore();
      }
      for(let i=0;i<3;i++){
        ctx.save();ctx.globalAlpha=opacity;
        const sign=i===1?-1:1;
        ctx.translate(pulse.mul(sign*368).add(i===1?784:i===0?52:422),
          pulse.mul(-69).add((side===0?1011:side===1?987:1120)+i*37));
        ctx.scale(1,.245);
        const fog=ctx.createRadialGradient(0,0,0,0,0,417);
        fog.addColorStop(0,"#fff8e8ac");fog.addColorStop(.62,"#fff6e736");fog.addColorStop(1,"#fef7e700");
        ctx.fillStyle=fog;ctx.fillRect(-421,-420,842,840);ctx.restore();
      }
    }}/>;
}
