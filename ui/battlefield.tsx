import { Text,View } from "nsh";
import type { Perspective } from "../engine/view.ts";
import type { Action } from "../engine/model.ts";
import { button,gold,ivory,line,portrait,soft } from "./pieces.tsx";
import { coordinate } from "../engine/contest/events.ts";

// A square can only send a choice already offered to this viewer.
// Changes of wording and localisation cannot alter the legal destinations.
export function battlefield(v:Perspective,w:number,h:number,send?:(a:Action)=>void){
  const q=v.prompt;
  const choices=send && q?.kind==="pick" ? q.options:[];
  const positions=v.contest!.cells;
  const pitch=Math.floor(Math.max(30,Math.min(76,(w-12)/5,(h-54)/5)));
  const edge=pitch-4;
  const small=pitch<50;
  const cancel=choices.findIndex(o=>o.cell===undefined);
  const occupants=new Map(v.players.filter(p=>p.life!=="dead").map(p=>[positions[p.seat],p]));
  function square(cell:number){
    const p=occupants.get(cell);
    const index=choices.findIndex(o=>o.cell===cell);
    const label=coordinate(cell);
    const mine=p?.seat===v.viewer;
    const color=mine?gold:p?.team===0?"#e27049":"#68b3db";
    if(p)return <View testID={"unit-"+p.seat} accessibilityLabel={label+" "+(p.general?.name??"暗将")}
      class="items-center justify-center" style={{height:edge,width:edge,borderRadius:5,overflow:"hidden"}}>
      {portrait(p.general,edge,edge)}
      <View class="absolute inset-0 justify-end" style={{borderRadius:5,borderWidth:2,borderColor:color}}>
        <Text style={{fontSize:small?10:12,textAlign:"center",color:ivory,backgroundColor:"#100907bf",numberOfLines:1}}>
          {mine?"你":p.general?.name??label}</Text>
      </View>
    </View>;
    if(index>=0)return <View role="button" testID={"cell-"+cell} accessibilityLabel={"行军至 "+label}
      class="items-center justify-center active:opacity-75" onPress={()=>send!(v.actions[index])}
      style={{height:edge,width:edge,borderWidth:1,borderColor:"#f2c77d",borderRadius:5,
        backgroundImage:"linear-gradient(145deg,#80542a,#482814)"}}>
      <Text style={{color:ivory,fontWeight:700,fontSize:small?13:17}}>{label}</Text>
    </View>;
    return <View class="items-center justify-center" style={{height:edge,width:edge,borderWidth:1,
      borderColor:"#795e3e65",borderRadius:4,backgroundColor:cell%5===2?"#28434477":"#271c1766"}}>
      <Text style={{color:"#b6a4858e",fontSize:small?10:12}}>{label}</Text>
    </View>;
  }
  return <View testID="battlefield" class="items-center" style={{gap:7}}>
    <View style={{padding:4,gap:4,borderWidth:1,borderRadius:7,borderColor:line,backgroundColor:"#100f0cbf"}}>
      {Array.from({length:5},(_,r)=><View class="flex-row" style={{gap:4}}>
        {Array.from({length:5},(_,c)=>square(r*5+c))}
      </View>)}
    </View>
    <View class="flex-row items-center" style={{gap:13}}>
      <Text style={{fontSize:small?12:14,color:soft}}>{send?"金色格可达 · 最多两步":"朱雀 · 红边     青龙 · 蓝边"}</Text>
      {send && cancel>=0 && button("march-cancel","取消",()=>send(v.actions[cancel]),false,true,true)}
    </View>
  </View>;
}
