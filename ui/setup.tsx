import { Text, View } from "nsh";
import type { Perspective } from "../engine/view.ts";
import { initialHp } from "../engine/codes.ts";
import { brush, button, gold, hp, ivory, line, panel, portrait, soft } from "./pieces.tsx";
import { objective, skills } from "./labels.ts";

export function draft(v: Perspective, width: number, height: number, select: (i: number) => void, back: () => void, fault = "") {
  const role = v.players[0].role!;
  const narrow = width < 590;
  const tiny = height < 510;
  const stacked = narrow && height >= 620;
  const size = Math.max(46, Math.floor(Math.min(226, (width - 116) / 3, (height - (tiny ? 210 : 310)) / 1.38)));
  const artHeight = Math.round(size * 1.38);
  const side = Math.floor(Math.min(width * .28, (height - 250) / 3.9, 125));
  const lord = v.players[v.first].general;
  const heading = "你的身份 · " + role;
  const health = (base: number) => {
    const max = initialHp(base,role,v.players.length);
    return hp(max,max,true);
  };
  return <View class="flex-1 items-center justify-center" style={{ backgroundColor: "#080c10af", gap: tiny ? 8 : 18 }}>
    {fault !== "" && <Text style={{ color:"#ff9271", fontSize:14 }}>{fault}</Text>}
    <Text testID="role" style={{ color: gold, fontSize: tiny ? 25 : 35, fontFamily: brush }}>{heading}</Text>
    <Text style={{ color: ivory, fontSize: narrow ? 13 : 17 }}>{(lord ? "主公 " + lord.name + "  ·  " : "") + objective[role]}</Text>
    <View style={{ gap: stacked ? 10 : narrow ? 5 : 16, flexDirection: stacked ? "column" : "row" }}>
      {v.candidates.map((h, i) => stacked ? <View testID={"general-" + i} role="button" accessibilityLabel={"选择" + h.name}
        onPress={() => select(i)} class="flex-row items-center active:opacity-70"
        style={{ ...panel, padding: 9, gap: 12, width: width - 28, backgroundImage: "linear-gradient(100deg,#252925,#211915)" }}>
        {portrait(h,side,Math.floor(side*1.25),true)}
        <View class="flex-1" style={{gap:5}}>
          <View class="flex-row items-center" style={{gap:8}}>
            <Text style={{color:gold,fontSize:15}}>{h.faction}</Text>
            <Text style={{color:ivory,fontFamily:brush,fontSize:24}}>{h.name}</Text>
            {health(h.hp)}
          </View>
          {h.skills.map(s => <Text style={{ color:soft,fontSize:13,lineHeight:17 }}>{s + " · " + skills[s]}</Text>)}
        </View>
      </View> : <View testID={"general-" + i} role="button" accessibilityLabel={"选择" + h.name}
        onPress={() => select(i)} class="items-center active:opacity-70"
        style={{ ...panel, width: narrow ? Math.floor((width - 28) / 3) : size + 30, paddingVertical: tiny ? 6 : 12,
          gap: tiny ? 4 : 9, borderColor: line, backgroundImage: "linear-gradient(180deg,#242829,#201913)" }}>
        {portrait(h,size,artHeight,true)}
        <Text style={{ color: ivory, fontFamily: brush, fontSize: narrow ? 24 : tiny ? 22 : 31 }}>{h.name}</Text>
        {health(h.hp)}
        <Text style={{ color: gold, fontSize: narrow ? 12 : 15 }}>{h.skills.join(" · ")}</Text>
        {!tiny && !narrow && <View style={{ width: size, gap: 4 }}>
          {h.skills.map(s => <Text style={{ color: soft, fontSize: 13, lineHeight: 18 }}>{skills[s]}</Text>)}
        </View>}
      </View>)}
    </View>
    <View class="flex-row items-center" style={{ gap: 14 }}>
      {button("draft-back","返回",back,false,true,true)}
      <Text style={{ color: ivory, fontSize: 14 }}>点击武将出战</Text>
    </View>
  </View>;
}
