import { Text, View } from "nsh";
import type { Perspective } from "../engine/view.ts";
import { initialHp } from "../engine/codes.ts";
import { brush, button, gold, hp, ivory, line, panel, portrait, soft } from "./pieces.tsx";
import { objective, skills } from "./labels.ts";
import { layoutName, layouts } from "./session.ts";

export function replacement(width: number, saved: string, begin: () => void, back: () => void) {
  return <View class="flex-1 items-center justify-center" style={{ backgroundColor: "#110c09a8" }}>
    <View style={{ ...panel, width: Math.min(418, width - 24), padding: 22, gap: 16 }}>
      <Text style={{ color: gold, fontFamily: brush, fontSize: 28 }}>开始新的对局？</Text>
      <Text style={{ color: ivory, fontSize: 16, lineHeight: 25 }}>
        {saved + " 尚未结束。选定新武将后将覆盖这份存档。"}
      </Text>
      <View class="flex-row justify-between">
        {button("keep","保留上局",back,true)}
        {button("replace","继续选将",begin)}
      </View>
    </View>
  </View>;
}

export function lobby(width: number, height: number, selected: number, select: (n: number) => void, begin: () => void,
  back: () => void, saved: string, resume: () => void, notice: string, gallery: () => void, trial: () => void) {
  const tiny = height < 490;
  const roles = layouts[selected].identity!.roles;
  const gap = tiny ? 10 : 20;
  return <View class="flex-1 justify-center" style={{ alignItems: width > 790 ? "flex-end" : "center",
    paddingHorizontal: width > 790 ? width * .1 : 8 }}>
    <View style={{ ...panel, padding: tiny ? 14 : 24, gap, width: Math.min(450, width - 16),
      boxShadow: "0 14px 45px #090502a0", backgroundImage: "linear-gradient(180deg,#392c20,#171716)" }}>
      <View class="flex-row items-center justify-between">
        <Text style={{ color: ivory, fontFamily: brush, fontSize: tiny ? 27 : 38 }}>身份局</Text>
        <View class="flex-row" style={{gap:7}}>
          {button("gallery-open","图鉴",gallery,false,true,true)}
          {button("home","返回",back,false,true,true)}
        </View>
      </View>
      {saved !== "" && <View class="flex-row items-center justify-between" style={{ gap: 6 }}>
        <Text style={{ color: gold, fontSize: 14 }}>{saved}</Text>
        {button("resume","继续对局",resume,true,true,true)}
      </View>}
      <View style={{ gap: 8 }}>
        <Text style={{ color: soft, fontSize: 14 }}>选择人数   ·   本地人机</Text>
        {[0, 3].map(start => <View class="flex-row" style={{ gap: 7 }}>
          {layouts.slice(start, start + 3).map((_, i) =>
            <View class="flex-1">{button("mode-" + (start+i), layoutName(start+i), () => select(start+i), selected === start+i, true, true)}</View>)}
        </View>)}
      </View>
      <Text style={{ color: ivory, fontSize: 14, textAlign: "center" }}>
        {["主公", "忠臣", "反贼", "内奸"].map(r => r + " " + roles.filter(role => role === r).length).join("    ")}
      </Text>
      {notice !== "" && <Text style={{ color: "#ffb080", fontSize: 13 }}>{notice}</Text>}
      <View class="flex-row" style={{gap:10}}>
        <View class="flex-1">{button("trial","双人残局",trial,false,true,tiny||width<370)}</View>
        <View class="flex-1">{button("new","开始选将",begin,!saved,true,tiny||width<370)}</View>
      </View>
    </View>
  </View>;
}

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
