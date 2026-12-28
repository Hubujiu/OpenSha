import { Canvas, Image, Text, View, pixelRatio } from "nsh";
import type { General, Card } from "../engine/cards.ts";
import { portraits, smallPortraits } from "../art/assets.ts";
import { liveFace } from "./live-paper.tsx";
import tabs from "../art/ui/tabs.webp";
import jade from "../art/ui/jade.webp";

const heroes = Object.keys(portraits);

export const ink = "#141718";
export const ivory = "#fff1cc";
export const gold = "#e9bd74";
export const soft = "#c5b59c";
export const line = "#725936";
export const brush = "STXingkai, KaiTi, STKaiti, serif";
export const serif = "KaiTi, STKaiti, serif";
export const panel = { backgroundColor: "#17191afa", borderWidth: 1, borderColor: line, borderRadius: 8 };

export function button(id: string, text: string, press: () => void, highlighted = false, enabled = true, slim = false) {
  return <View testID={id} role="button" accessibilityLabel={text} onPress={press} disabled={!enabled}
    class="items-center justify-center active:opacity-70"
    style={{ backgroundColor: highlighted ? "#912d1a" : "#272522",
      backgroundImage: highlighted ? "linear-gradient(180deg,#bc4a2c,#802213)" : "linear-gradient(180deg,#38352e,#1d1c1a)",
      borderRadius: 5, borderColor: highlighted ? gold : line, borderWidth: 1,
      opacity: enabled ? 1 : .46, height: slim ? 34 : 44, paddingHorizontal: slim ? 11 : 19 }}>
    <Text style={{ color: highlighted ? ivory : gold, fontSize: slim ? 14 : 17, fontWeight: 600 }}>{text}</Text>
  </View>;
}

export function portrait(general: General | undefined, width: number, height = width, tab = false) {
  const label = general?.name ?? "";
  const art = (width*pixelRatio()<=192?smallPortraits:portraits)[label];
  const index = heroes.indexOf(label);
  const size = Math.min(width * .211, height * .155, 48);
  return <View style={{ width, height, overflow: "hidden", borderRadius: 5, backgroundColor: "#261e18" }}>
    {art ? <Image src={art} class="absolute object-cover" style={{ width, height, objectPosition: "center 22%" }} />
      : <Text style={{ color: gold }}>{label}</Text>}
    {tab && index >= 0 && <Canvas class="absolute" style={{ top:0, left:width*.025, width:size, height:size*3.8 }}
      draw={(g,rect) => g.drawImage(tabs,60*(index%5),228*Math.floor(index/5),60,228,0,0,rect.width,rect.height)} />}
  </View>;
}

export function hp(value: number, max: number, small = false, vertical = false, size = small ? 13 : 18) {
  return <View class="items-center" style={{ flexDirection: vertical ? "column" : "row", gap: small ? 0 : 2 }}>
    {Array.from({ length: max }, (_, i) => i >= value || value < 2
      ? <View class="items-center justify-center" style={{ width:size, height:size }}>
          <View style={{ width: size*.75, height: size*.75, borderRadius: size/2, borderColor: i>=value ? "#8c7958" : "#ffdfa1",
            borderWidth: 1, backgroundColor: i>=value ? "#2c231f" : "#e84529" }} />
        </View>
      : <Image src={jade} style={{ width:size, height:size }} />)}
  </View>;
}

export function face(c: Card, width: number, height: number, selected: boolean, usable: boolean) {
  return liveFace(c,width,height,selected,usable);
}
