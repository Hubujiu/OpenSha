import { Text, View } from "nsh";
import type { Perspective } from "../engine/view.ts";
import { initialHp } from "../engine/codes.ts";
import { brush, button, gold, hp, ivory, line, panel, portrait, soft } from "./pieces.tsx";
import { objective, skills, skillTitle } from "./labels.ts";
import { groups,layoutName, layouts,practiceTable } from "./session.ts";
import { forms } from "../standard/contest.ts";
import { contestHp } from "../engine/contest/opening.ts";
import { crest } from "./contest.ts";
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

export function replacement(width: number, saved: string, begin: () => void, back: () => void) {
  return <View class="flex-1 items-center justify-center" style={{ backgroundColor: "#110c09a8" }}>
    <View style={{ ...panel, width: Math.min(418, width - 24), padding: 22, gap: 16 }}>
      <Text style={{ color: gold, fontFamily: brush, fontSize: 28 }}>开始新的对局？</Text>
      <Text style={{ color: ivory, fontSize: 16, lineHeight: 25 }}>
        {saved ? saved + " 尚未结束。选定新武将后将覆盖这份存档。"
          : "无法读取本机存档。完成选将后，新局首次保存成功时会覆盖已有的存档。"}
      </Text>
      <View class="flex-row justify-between">
        {button("keep",saved?"保留上局":"返回",back,true)}
        {button("replace","继续选将",begin)}
      </View>
    </View>
  </View>;
}

export function lobby(width: number, height: number, selected: number, select: (n: number) => void, begin: () => void,
  back: () => void, saved: string, resume: () => void, notice: string, gallery: () => void, trial: () => void) {
  const tiny = height < 490;
  const layout=selected===0 && practiceTable?practiceTable:layouts[selected], roles=layout.identity?.roles;
  const page=Math.floor(selected/6);
  const gap = tiny ? 7 : height<570 ? 12 : 18;
  return <View class="flex-1 justify-center" style={{ alignItems: width > 790 ? "flex-end" : "center",
    paddingHorizontal: width > 790 ? width * .1 : 8 }}>
    <View style={{ ...panel, padding: tiny ? 12 : width<430?15:24, gap, width: Math.min(468, width - 16),
      boxShadow: "0 14px 45px #090502a0", backgroundImage: "linear-gradient(180deg,#392c20,#171716)" }}>
      <View class="flex-row items-center justify-between">
        <Text style={{ color: ivory, fontFamily: brush, fontSize: tiny ? 26 : width<430?29:36 }}>{roles?"身份局":layoutName(selected)}</Text>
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
        <View class="flex-row items-center" style={{gap:4}}>
          {groups.map((label,i)=><View class="flex-1 items-center active:opacity-75" testID={"group-"+i}
            role="button" accessibilityLabel={label+"模式"} onPress={()=>select(i*6)}
            style={{paddingVertical:7,borderBottomWidth:2,borderColor:i===page?gold:"#83643964"}}>
            <Text style={{color:i===page?ivory:soft,fontSize:15,fontWeight:i===page?700:400}}>{label}</Text>
          </View>)}
        </View>
        {[6*page,6*page+3].map(start => <View class="flex-row" style={{ gap: 7 }}>
          {layouts.slice(start, start + 3).map((_, i) =>
            <View class="flex-1">{button("mode-" + (start+i), layoutName(start+i), () => select(start+i), selected === start+i, true, true)}</View>)}
        </View>)}
      </View>
      <Text testID="mode-detail" style={{ color: ivory, fontSize: 14, lineHeight:20,textAlign: "center" }}>
        {layout.training?"守将对战赵云、黄盖 · 仅限训练":roles?["主公", "忠臣", "反贼", "内奸"].map(r => r + " " + roles.filter(role => role === r).length).join("    ") :
          layout.seats.length+" 人 · "+forms[layout.contest!][1]}
      </Text>
      {notice !== "" && <Text style={{ color: "#ffb080", fontSize: 13 }}>{notice}</Text>}
      <View class="flex-row" style={{gap:10}}>
        <View class="flex-1">{button("trial","双人残局",trial,false,true,tiny||width<370)}</View>
        <View class="flex-1">{button("new",layout.training?"开始训练":"开始选将",begin,!saved,true,tiny||width<370)}</View>
      </View>
    </View>
  </View>;
}

export function draft(v: Perspective, width: number, height: number, select: (i: number) => void, back: () => void, fault = "") {
  const p=v.players[0],role=p.role!, c=v.contest;
  const narrow = width < 590;
  const tiny = height < 510;
  const stacked = narrow && height >= 620;
  const size = Math.max(46, Math.floor(Math.min(226, (width - 116) / 3, (height - (tiny ? 210 : 310)) / 1.38)));
  const artHeight = Math.round(size * 1.38);
  const side = Math.floor(Math.min(width * .28, (height - 250) / 3.9, 125));
  const lord = v.players[v.first].general;
  const heading = c ? forms[c.key][0]+" · "+crest(v,p) : "你的身份 · " + role;
  const another=c && p.general;
  const partner=c?.paired;
  const picking=c?.offers.length ? "叫阵 "+c.offers.map(n=>n||"过").join(" · ")+"    "+(v.first+1)+" 号位坐庄" :
    c?.bidding?"争选明将  ·  "+(7-v.candidates.length)+"/6" :
    another ? "已选 "+another.name+"  ·  "+(partner?"选择副将":"选择第 "+(c!.bench.length+1)+" 位后备") :
    c?.key==="court" && lord ? "明忠 "+lord.name+" 先手" : c ? forms[c.key][1] : "";
  const health = (base: number) => {
    const max = c ? contestHp(c.key,another && partner ? Math.floor((base+another.hp)/2) : base,
      c.leaders.includes(0),v.first===0) : initialHp(base,role,v.players.length);
    if(max>6) return <Text style={{color:ivory,fontSize:14}}>{"体力 "+max}</Text>;
    return hp(max,max,true);
  };
  if(c && (c.bidding || v.candidates.length>3)) {
    const columns=width<640?2:3;
    const cardWidth=Math.floor((Math.min(990,width)-42)/columns)-7;
    const cardHeight=Math.floor(Math.min(164,(height-(tiny?154:216))/Math.ceil(6/columns)));
    const thumb=Math.max(36,Math.min(cardWidth*.39,(cardHeight-10)*.72));
    return <View testID="draft-pool" class="flex-1 items-center justify-center"
      style={{backgroundColor:"#0d0d10cb",gap:tiny?7:14}}>
      <Text testID="role" style={{color:gold,fontFamily:brush,fontSize:tiny?24:32}}>{heading}</Text>
      <Text testID="draft-status" style={{color:ivory,maxWidth:width-30,fontSize:tiny?14:16,textAlign:"center"}}>{picking}</Text>
      {fault!=="" && <Text style={{color:"#ff9271",fontSize:14}}>{fault}</Text>}
      <View class="flex-row justify-center" style={{width:Math.min(990,width)-30,flexWrap:"wrap",gap:8}}>
        {v.candidates.map((h,i)=>
          <View testID={"general-"+i} accessibilityLabel={"选择"+h.name} role="button" onPress={()=>select(i)}
            class="flex-row items-center active:opacity-75"
            style={{...panel,width:cardWidth,height:cardHeight,padding:6,gap:width<420?5:12,
              backgroundImage:"linear-gradient(120deg,#3e3026,#1a1817)"}}>
            {portrait(h,thumb,thumb*1.32,true)}
            <View class="flex-1" style={{gap:tiny?3:7}}>
              <Text style={{color:ivory,fontFamily:brush,fontSize:width<420?18:tiny?21:25}}>{h.name}</Text>
              {health(h.hp)}
              <Text style={{color:gold,fontSize:width<420?12:14,numberOfLines:2}}>{h.skills.map(skillTitle).join(" · ")}</Text>
            </View>
          </View>)}
      </View>
      {c.bidding && <Text testID="draft-owned" style={{color:gold,fontSize:14,textAlign:"center",maxWidth:width-26}}>
        {"我方候选 · "+c.recruits.map(h=>h.name).join("、")}</Text>}
      {button("draft-back","返回",back,false,true,true)}
    </View>;
  }
  return <View class="flex-1 items-center justify-center" style={{ backgroundColor: "#080c10af", gap: tiny ? 8 : 18 }}>
    {fault !== "" && <Text style={{ color:"#ff9271", fontSize:14 }}>{fault}</Text>}
    <Text testID="role" style={{ color: gold, fontSize: tiny ? 25 : 35, fontFamily: brush }}>{heading}</Text>
    <Text style={{ color: ivory, fontSize: narrow ? 13 : 17, textAlign:"center", maxWidth:width-24 }}>
      {c ? picking :
        (lord ? "主公 " + lord.name + "  ·  " : "") + objective[role]}</Text>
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
          {h.skills.map(s => <Text style={{ color:soft,fontSize:13,lineHeight:17 }}>{skillTitle(s) + " · " + skills[s]}</Text>)}
        </View>
      </View> : <View testID={"general-" + i} role="button" accessibilityLabel={"选择" + h.name}
        onPress={() => select(i)} class="items-center active:opacity-70"
        style={{ ...panel, width: narrow ? Math.floor((width - 28) / 3) : size + 30, paddingVertical: tiny ? 6 : 12,
          gap: tiny ? 4 : 9, borderColor: line, backgroundImage: "linear-gradient(180deg,#242829,#201913)" }}>
        {portrait(h,size,artHeight,true)}
        <Text style={{ color: ivory, fontFamily: brush, fontSize: narrow ? 24 : tiny ? 22 : 31 }}>{h.name}</Text>
        {health(h.hp)}
        <Text style={{ color: gold, fontSize: narrow ? 12 : 15 }}>{h.skills.map(skillTitle).join(" · ")}</Text>
        {!tiny && !narrow && <View style={{ width: size, gap: 4 }}>
          {h.skills.map(s => <Text style={{ color: soft, fontSize: 13, lineHeight: 18 }}>{skills[s]}</Text>)}
        </View>}
      </View>)}
    </View>
    <View class="flex-row items-center" style={{ gap: 14 }}>
      {button("draft-back","返回",back,false,true,true)}
      <Text style={{ color: ivory, fontSize: 14 }}>{another?"确认人选":"点击武将出战"}</Text>
    </View>
  </View>;
}
