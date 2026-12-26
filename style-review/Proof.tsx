import { AnimatedValue, Easing, Image, Sound, Text, View, batch, cleanup, effect, lifecycle, mount, safeArea, signal, windowSize } from "nsh";
import { slotNames } from "../ui/paper/model.ts";
import { brush, cream } from "../ui/paper/skin.ts";
import { description } from "../ui/paper/common.tsx";
import { button } from "./chrome.tsx";
import { compare, prints } from "./pages.tsx";
import type { Actions } from "./pages.tsx";
import { inspect } from "./inspect.tsx";
import table from "./assets/paper/cloth.webp";
import paper from "../art/sfx/flick.wav";
import thunder from "../art/sfx/storm.wav";
import breath from "../art/sfx/breeze.wav";

function Proof(){
  const page=signal(0),chosen=signal(-1),small=signal(false),raw=signal(false),muted=signal(false);
  const note=signal(""),hp=signal(4),pip=signal(0),shield=signal(2);
  const inspector=inspect(),pulse=new AnimatedValue(1);
  const bank:(Sound|undefined)[]=[];
  let released=false;
  [paper,thunder,breath].forEach((file,i)=>{
    void Sound.load(file).then(sound=>{
      if(released)sound.dispose();
      else bank[i]=sound;
    }).catch(()=>{});
  });
  function stop(){
    pulse.set(1);chosen.set(-1);
    for(const snd of bank)snd?.stop();
  }
  cleanup(()=>{released=true;for(const snd of bank)snd?.dispose()});
  effect(()=>{if(lifecycle()==="background")stop()});
  function play(i:number){
    batch(()=>{
      stop();chosen.set(i);pulse.set(0);
      void pulse.timing(1,{duration:i===1?1200:1500,easing:Easing.linear,frameRate:60});
      if(!muted())bank[Math.min(2,i)]?.play({volume:i===1?.44:.36,rate:i>=2?.84:1});
    });
  }
  function toggle(key:Parameters<Actions["toggle"]>[0]){
    stop();note.set("");
    if(key==="raw")raw.set(!raw());
    if(key==="small")small.set(!small());
    if(key==="pip")pip.set(1-pip());
    if(key==="hp")hp.set(hp()>1?hp()-1:4);
    if(key==="shield")shield.set(shield()>0?shield()-1:2);
  }
  function stage(){
    const safe=safeArea(),win=windowSize();
    const width=win.width-safe.left-safe.right,height=win.height-safe.top-safe.bottom;
    const tight=height<500||width<650;
    const top=tight?43:66,footer=width<530?66:height<500?36:58;
    const body=height-top-footer;
    const a:Actions={pulse,chosen:chosen(),play,raw:raw(),small:small(),hp:hp(),pip:pip(),shield:shield(),toggle,
      detail:(slot,item)=>note.set(slotNames[slot]+"　"+item.card.title+"　·　"+item.card.effect)};
    const help=[tight?"点忠臣切换护甲　·　点装备看说明":"点中间的武将牌切换护甲　·　点装备查看作用",
      raw()?"点立绘返回武将牌":"点牌面播放动效　·　点左侧纸签切换体力","轻点任意图层切换显示"][page()];
    return <View class="flex-1" style={{paddingTop:safe.top,paddingLeft:safe.left,paddingRight:safe.right,paddingBottom:safe.bottom}}>
      <View class="flex-row items-center justify-center" style={{height:top,paddingHorizontal:tight?6:28,gap:tight?4:8}}>
        {width>640&&<View class="flex-1"><Text style={{fontSize:23,color:cream,fontFamily:brush}}>江山弈　·　纸上风云</Text></View>}
        {["对局状态","纸牌原样","拆看图层"].map((v,i)=>button("page-"+i,width<360?["对局","原样","拆层"][i]:v,
          ()=>{stop();note.set("");page.set(i)},page()===i,tight?30:36,tight))}
        {button("mute",muted()?"静音":"音效",()=>{muted.set(!muted());if(muted())stop()},false,tight?30:36,tight)}
      </View>
      {page()===0?compare(width,body,a):page()===1?prints(width,body,a):inspector(width,body)}
      <View class="items-center justify-center" style={{height:footer,paddingHorizontal:12}}>
        {description("footer",note()||help,tight?12:15,note()?"#fff2d3":"#dcd5c6")}
      </View>
    </View>;
  }
  return <View class="flex-1" style={{backgroundColor:"#474641"}}>
    <Image src={table} class="absolute inset-0 w-full h-full object-cover"/>{stage()}
  </View>;
}
mount(Proof);
