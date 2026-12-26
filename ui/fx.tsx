import { Canvas } from "nsh";
import type { Accent } from "./feedback.ts";
import type { Media } from "./media.ts";

const light: Record<Accent,string> = {
  steel:"#fff2c1",fire:"#ff962d",thunder:"#bba5ff",wind:"#d1f8ff",
  jade:"#64ffcf",petal:"#ffacc9",gold:"#ffcf61",leaf:"#c9f67b",
};

// All movement is recorded once on the NSH canvas. Only pulse changes, natively.
// No changing texture, idle timer, JS requestAnimationFrame, or image deformation.
export function flourish(media: Media, accent: Accent, large = false) {
  if(!media.motion())return null;
  const p = media.pulse;
  const tone = light[accent];
  const alpha = p.interpolate({ inputRange:[0,.07,.42,1], outputRange:[0,1,.84,0] });
  return <Canvas testID="flourish" class="absolute inset-0" style={{ pointerEvents:"none",opacity:alpha }}
    draw={(g,{width:w,height:h})=>{
      const count = large ? 18 : 8;
      const edge = Math.min(w,h), size = Math.max(2,edge*.026);
      const a = accent==="petal" || accent==="leaf", cold=accent==="wind"||accent==="steel";
      const glow=g.createLinearGradient(0,h,0,h*.4);
      glow.addColorStop(0,tone+"c7");glow.addColorStop(.23,tone+"52");glow.addColorStop(1,tone+"00");
      g.fillStyle=glow;g.fillRect(0,.4*h,w,.6*h);
      if(accent==="thunder"){
        g.globalAlpha=p.interpolate({inputRange:[0,.06,.15,.24,.39,.59],outputRange:[0,1,.05,1,.61,0]});
        g.beginPath();
        [[.93,0],[.79,.21],[.84,.19],[.72,.37],[.76,.36],[.61,.57],[.65,.54],[.39,.77],[.42,.7],[.04,1]].forEach(([x,y],i)=>{
          if(!i)g.moveTo(x*w,y*h);else g.lineTo(x*w,y*h);
        });
        g.strokeStyle="#824bff";g.lineWidth=size*1.35;g.stroke();
        g.strokeStyle="#fcfaff";g.lineWidth=size*.43;g.stroke();
        g.globalAlpha=1;
      }
      if(cold || accent==="gold"){
        g.save();
        const x = p.interpolate({inputRange:[0,.46,1],outputRange:[-w*.8,w*1.6,w*1.7]});
        g.translate(x,0);
        const glint=g.createLinearGradient(-w*.32,h*.32,w*.09,h*.67);
        glint.addColorStop(0,tone+"00");glint.addColorStop(.72,tone+"32");glint.addColorStop(.93,"#fff9dfbd");glint.addColorStop(1,tone+"00");
        g.fillStyle=glint;g.fillRect(-w,-2,w*2,h+4);
        g.restore();
      }
      if(accent==="jade" || accent==="wind"){
        g.strokeStyle=tone;g.lineWidth=Math.max(1,size/3);
        g.beginPath();g.arc(w*.51,h*.60,p.mul(w*.74).add(size),0,Math.PI*2);g.stroke();
      }
      for(let i=0;i<count;i++){
        const dx=((i*73+19)%101)/101,dy=((i*47+2)%107)/107;
        const x=w*dx,base=h*(.65+dy*.45),end=h*(.06+dy*.61);
        const scale=(.36+dx*.75)*size;
        g.save();
        const drift=p.interpolate({inputRange:[0,.38,1],
          outputRange:[x,x+(dx-.5)*w*.22+Math.cos(i*23)*w*.1,x+(dx-.4)*w*.37]});
        const rise=p.interpolate({inputRange:[0,.38,1],outputRange:a?[end-.18*h,end+.13*h,base]:[base,base*.48+end*.52,end]});
        g.translate(drift,rise);
        g.rotate(p.mul(a?4+i%4:1).add(i*7.7));
        g.fillStyle=i%3===0?"#fff5cd":tone;
        g.beginPath();
        if(a){
          g.moveTo(0,scale*1.1);g.quadraticCurveTo(-scale*1.5,-scale*.15,0,-scale*1.1);
          g.quadraticCurveTo(scale*1.3,0,0,scale*1.1);
        }else{
          const radius=scale*(accent==="fire"?1:.78);
          g.moveTo(-radius*.37,0);g.lineTo(0,-1.4*radius);g.lineTo(radius*.37,0);g.lineTo(0,radius*1.25);
        }
        g.closePath();g.fill();g.restore();
      }
    }} />;
}
