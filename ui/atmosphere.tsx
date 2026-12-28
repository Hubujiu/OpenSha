import { Animated, AnimatedValue, Canvas, Easing, effect, lifecycle } from "nsh";

export function atmosphere(active:()=>boolean) {
  const phase=new AnimatedValue(0);
  effect(()=>{
    if(!active() || lifecycle()!=="active")return;
    phase.set(0);
    const air=Animated.loop(Animated.timing(phase,{toValue:1,duration:9600,frameRate:30,easing:Easing.linear}));
    void air.start();
    return ()=>air.stop();
  });
  const motes=<Canvas class="absolute inset-0" style={{pointerEvents:"none"}} draw={(g,{width:w,height:h})=>{
    const glow=g.createLinearGradient(0,0,w*.6,h*.86);
    glow.addColorStop(0,"#ffd5788c");glow.addColorStop(1,"#ff982500");
    g.fillStyle=glow;
    g.globalAlpha=phase.interpolate({inputRange:[0,.2,.42,.77,1],outputRange:[.08,.33,.14,.38,.08]});
    g.fillRect(0,0,w,h);
    for(let i=0;i<54;i++){
      const x=w*((i*41)%59)/59,y=h*((i*79)%53)/53;
      const t=(i%9)*.061;
      g.save();
      g.globalAlpha=phase.interpolate({inputRange:[0,t+.03,t+.14,t+.36,t+.5,1],outputRange:[0,0,.85,.48,0,0]});
      g.translate(phase.mul(w*(.05+.03*(i%4))).add(x-w*.08),phase.mul(-h*.42).add(y+h*.21));
      g.fillStyle=i%3?"#ffcc73":"#fff2ba";
      g.beginPath();g.arc(0,0,.75+i%4*.45,0,Math.PI*2);g.fill();g.restore();
    }
  }}/>;
  return {phase,motes};
}
