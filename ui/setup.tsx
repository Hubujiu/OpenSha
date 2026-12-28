import { Text, View } from "nsh";
import { brush, button, gold, ivory, panel } from "./pieces.tsx";
import { auction } from "../engine/contest/auction.ts";

export function callBid(width:number,decide:(offer:number)=>void,back:()=>void) {
  return <View class="flex-1 items-center justify-center" style={{backgroundColor:"#100d0bd4"}}>
    <View style={{...panel,width:Math.min(464,width-20),padding:18,gap:16,
      backgroundImage:"linear-gradient(140deg,#33281f,#171716)"}}>
      <View class="flex-row items-center justify-between">
        <Text testID="auction" style={{color:gold,fontFamily:brush,fontSize:28}}>叫阵 · 请出价</Text>
        {button("bid-back","返回",back,false,true,true)}
      </View>
      <Text style={{color:ivory,fontSize:15,lineHeight:22}}>
        你先叫阵，每人一次。价高者为地主，叫三立即定局。全员不叫时由你坐庄。只影响起手牌。
      </Text>
      {[0,2].map(start=><View class="flex-row" style={{gap:8}}>
        {auction([]).choices.slice(start,start+2).map(n=><View class="flex-1">
          {button("bid-"+n,["不叫","叫一 · 六张","叫二 · 五张","叫三 · 四张"][n],()=>decide(n),n===2,true,true)}
        </View>)}
      </View>)}
    </View>
  </View>;
}

export function replacement(width: number, saved: string, begin: () => void, back: () => void,hero?:string) {
  return <View class="flex-1 items-center justify-center" style={{ backgroundColor: "#110c09a8" }}>
    <View style={{ ...panel, width: Math.min(418, width - 24), padding: 22, gap: 16 }}>
      <Text style={{ color: gold, fontFamily: brush, fontSize: 28 }}>开始新的对局？</Text>
      <Text style={{ color: ivory, fontSize: 16, lineHeight: 25 }}>
        {hero ? "已点将「"+hero+"」。新局开始后将覆盖"+(saved||"原有存档")+"。" :
          saved ? saved + " 尚未结束。选定新武将后将覆盖这份存档。"
            : "无法读取本机存档。完成选将后，新局首次保存成功时会覆盖已有的存档。"}
      </Text>
      <View class="flex-row justify-between">
        {button("keep",saved?"保留上局":"返回",back,true)}
        {button("replace",hero?"确认开局":"继续选将",begin)}
      </View>
    </View>
  </View>;
}
