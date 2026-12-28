import { Scroll, Text, View } from "nsh";
import { pip } from "../engine/cards.ts";
import type { Perspective } from "../engine/view.ts";
import { describe } from "./labels.ts";
import { face, gold, ivory, soft } from "./pieces.tsx";
import { empty, usesCard, type Selection } from "./selection.ts";
import { handLayout } from "./table-layout.ts";
import type { Controls } from "./board.tsx";

export function hand(v:Perspective,s:Selection,ctl:Controls,width:number,height:number) {
  const extras = Object.values(v.players[0].equipment).filter(id=>v.actions.some(a=>usesCard(a,id)));
  const cards = [...v.hand,...v.storage,...extras];
  const lift = Math.min(20,Math.round(height*.105));
  const {w,h,dx,span} = handLayout(width-8,height-lift-6,cards.length);
  const human = v.prompt?.actor===0 && !ctl.fast;
  return <Scroll testID="hand" horizontal scrollbar={span>width-8} style={{width,height}}>
    <View class="items-center justify-center" style={{height,width:Math.max(width,span+8)}}>
      {cards.map((id,i)=>{
        const usable = v.actions.some(a=>usesCard(a,id));
        const chosen = s.card===id;
        const c = v.scenario.cards[id];
        const select = () => ctl.select({...empty,card:id});
        const raised = ctl.media.motion() ? ctl.media.lift.mul(-lift) : -lift;
        return <View role="button" testID={"card-"+id} accessibilityLabel={pip(c)+c.name}
          accessibilityState={{selected:chosen}} accessibilityHint={describe(c)}
          class="absolute" style={{left:4+dx*i+Math.max(0,(width-8-span)/2),bottom:4,width:i===cards.length-1?w:Math.min(w,dx),height:h,
            zIndex:chosen?1000:i,transform:chosen?[{translateY:raised}]:[]}}
          hoverStyle={{zIndex:1001,transform:[{translateY:-lift}]}}
          activeStyle={{opacity:.94,transform:[{translateY:-lift*.55},{scale:.98}]}}
          onLongPress={()=>ctl.open({card:id})}
          onPress={()=>chosen?ctl.select(empty):select()}
          panActivation={{direction:"up",activeOffsetY:12,failOffsetX:24}}
          onPanEnd={e=>{if(!e.cancelled && e.translation.y < -24 && !chosen)select()}}>
          <View style={{width:w,height:h,pointerEvents:"none"}}>
            {face(c,w,h,chosen,usable || !human)}
          </View>
          {i>=v.hand.length && <Text class="absolute" style={{left:3,bottom:5,color:ivory,backgroundColor:"#871f0e",fontSize:12}}>
            {v.storage.includes(id)?"宝":"装"}
          </Text>}
          {chosen && <View class="absolute" style={{bottom:0,height:3,left:3,width:w-6,backgroundColor:gold}}/>}
        </View>;
      })}
      {!cards.length && <Text style={{color:soft}}>暂无手牌</Text>}
    </View>
  </Scroll>;
}
