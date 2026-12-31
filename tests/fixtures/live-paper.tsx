import { mount, View } from "nsh";
import { pack } from "../../standard/pack.ts";
import { liveFace, liveHero } from "../../ui/live-paper.tsx";
import type { SeatView } from "../../ui/paper/model.ts";

function App() {
  const seat:SeatView={character:{portrait:"张辽",name:"张辽",faction:"魏"},
    status:{hp:3,maxHp:4,shield:2,role:"未知"},items:{}};
  const card=pack.find(c=>c.name==="杀")!;
  return <View class="flex-row" style={{gap:16,padding:20}}>
    {liveHero({id:"known",width:160,height:230},seat)}
    {liveHero({id:"held",width:160,height:230},
      {...seat,character:{...seat.character,portrait:"曹操",name:"曹操"}})}
    {liveHero({id:"missing",width:160,height:230},
      {...seat,character:{...seat.character,portrait:"未登记武将",name:"未登记武将"}})}
    {liveFace(card,140,200,false,true)}
    {liveFace({...card,name:"未登记牌"},140,200,false,true)}
  </View>;
}

mount(App);
