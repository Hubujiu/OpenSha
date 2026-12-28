import { Canvas, Text, View, type AnimatedValue } from "nsh";
import { brush } from "./pieces.tsx";
import type { SeatBox } from "./table-layout.ts";
import type { Media } from "./media.ts";

// Alternating face-on and edge-on links, with a dark rim and a silver
// highlight on the upper edge. Reveal each link once, in winding order.
function chain(x1:number,y1:number,x2:number,y2:number,step:number,pulse?:AnimatedValue,offset=0,span=.48) {
  const dx=x2-x1,dy=y2-y1;
  const count=Math.max(2,Math.round(Math.hypot(dx,dy)/step));
  const links=Array.from({length:count+1},(_,i)=>{
    const t=i/count, start=offset+span*t;
    return {x:x1+dx*t,y:y1+dy*t+step*.55*Math.sin(t*Math.PI),
      alpha:pulse?.interpolate({inputRange:[0,start+.001,start+.065,1],outputRange:[0,0,1,1]})};
  });
  return <Canvas class="absolute inset-0" style={{pointerEvents:"none"}} draw={g=>{
    for(const [i,link] of links.entries()){
      g.save();g.translate(link.x,link.y);g.rotate(Math.atan2(dy,dx));
      g.globalAlpha=link.alpha??1;
      const a=.73*step,b=(i%2?.125:.36)*step;
      g.beginPath();g.moveTo(-a*.52,-b);g.lineTo(a*.52,-b);
      g.quadraticCurveTo(a*1.27,-b,a,0);g.quadraticCurveTo(a, b,a*.52,b);
      g.lineTo(-a*.52,b);g.quadraticCurveTo(-a,b,-a,0);g.quadraticCurveTo(-a,-b,-a*.52,-b);
      g.closePath();
      g.strokeStyle="#100e10";g.lineWidth=step*.49;g.stroke();
      g.strokeStyle=i%2?"#7a7772":"#999da1";g.lineWidth=step*.285;g.stroke();
      g.beginPath();g.moveTo(-a*.69,-b);g.lineTo(a*.45,-b);
      g.strokeStyle="#ffeed4";g.lineWidth=step*.11;g.stroke();
      g.restore();
    }
  }}/>;
}

export function bindPortrait(seat:number,w:number,h:number,media:Media) {
  const p=media.cue()?.links?.includes(seat)?media.pulse:undefined;
  return <View testID={"linked-"+seat} class="absolute inset-0 overflow-hidden" style={{pointerEvents:"none",borderRadius:5}}>
    {chain(-3,h*.46,w+3,h*.79,w*.114,p,.06,.23)}
    {chain(w+3,h*.45,-3,h*.79,w*.114,p,.29,.23)}
    <View class="absolute items-center justify-center" style={{top:h*.64-w*.092,left:w*.408,
      width:w*.184,height:w*.184,borderColor:"#e9c48a",borderWidth:1,backgroundColor:"#342b22",
      opacity:p?.interpolate({inputRange:[0,.43,.56,1],outputRange:[0,0,1,1]})??1,
      transform:[{rotate:"45deg"}]}}>
      <Text style={{fontSize:w*.13,color:"#fff2b2",transform:[{rotate:"-45deg"}]}}>锁</Text>
    </View>
  </View>;
}

export function connect(a:SeatBox,b:SeatBox,media:Media) {
  const p=media.pulse;
  return <View testID="chain-cast" class="absolute inset-0" style={{pointerEvents:"none",
    opacity:p.interpolate({inputRange:[0,.13,.48,.78,1],outputRange:[0,1,1,0,0]})}}>
    {chain(a.x+a.w*.5,a.y+a.h*.64,b.x+b.w*.5,b.y+b.h*.64,Math.max(12,a.w*.14),p,.015,.27)}
  </View>;
}

export function wine(seat:number,media:Media) {
  const p=media.cue()?.call==="酒" && media.cue()?.seat===seat ? media.pulse : undefined;
  return <View testID={"wine-"+seat} class="absolute inset-0" style={{pointerEvents:"none",borderRadius:5,
    backgroundImage:"linear-gradient(180deg,#ff1d0000 12%,#ed11002b 32%,#ff180282 60%,#bf0800dc 95%)",
    opacity:p?.interpolate({inputRange:[0,.23,.52,.8,1],outputRange:[0,1,.72,1,.94]})??.94}}/>;
}

export function floatText(media:Media, text:string, size:number, color:string) {
  const p=media.pulse;
  return <View class="absolute inset-0 items-center justify-center" style={{pointerEvents:"none",
    opacity:p.interpolate({inputRange:[0,.07,.53,.92,1],outputRange:[0,1,1,0,0]}),
    transform:[{translateY:p.mul(-size*.86).add(size*.34)},
      {scale:p.interpolate({inputRange:[0,.14,.25,1],outputRange:[.42,1.22,1,1]})}]}}>
    <Text style={{fontFamily:brush,color,fontSize:size,textShadow:"0 2px 4px #320500"}}>{text}</Text>
  </View>;
}
