import { AnimatedValue, Easing, Image, Text, View, safeArea, signal, windowSize } from "nsh";
import { type HallKey, halls } from "./halls.ts";
import type { Media } from "./media.ts";
import { soundControls } from "./opening.tsx";
import { tabDepth, tabStock } from "./paper/material.tsx";
import { roomPage, sealButton, smallTab } from "./room.tsx";
import lotus from "../art/ui/halls/lotus.webp";
import vertical from "../art/ui/halls/vertical.webp";
import brand from "../art/ui/halls/brand.webp";
import seal from "../art/ui/opening/seal.webp";
import emblem from "../art/ui/halls/emblem.webp";
import indigo from "../art/ui/halls/indigo.webp";
import red from "../art/ui/halls/red.webp";
import classic from "../art/ui/halls/classic.webp";
import landlord from "../art/ui/halls/farm.webp";

export interface LobbyActions {
  back(): void;
  gallery(heroes: boolean): void;
  begin(layout: number): void;
  resume(): void;
  savedRound?: number;
  notice: string;
}

export function lobby(fx: Media, layouts: readonly { id: string }[]) {
  const selection = signal<{ hall: HallKey; choice: number } | null>(null);
  const dialog = signal<"rules" | "replace" | null>(null);
  const unfold = new AnimatedValue(1);

  function home() {
    selection.set(null);
    if (!fx.motion()) { unfold.set(1); return; }
    unfold.set(0);
    void unfold.timing(1, { duration: 380, easing: Easing.out(Easing.cubic) });
  }
  function choose(hall: HallKey, choice = halls[hall].initial ?? 0) {
    fx.listen("place", 1.12, .32);
    selection.set({ hall, choice });
  }
  function page(actions: LobbyActions) {
    const active = selection();
    if (active) return roomPage(active, layouts, actions, choose, home, dialog(), dialog.set);
    const win = windowSize(), inset = safeArea();
    const w = win.width - inset.left - inset.right, h = win.height - inset.top - inset.bottom;
    const portrait = win.width < win.height * .98;
    const margin = Math.max(8, Math.min(w, h) * .032);
    const button = Math.max(44, Math.min(60, h * .073, w * .088));
    const gap = Math.min(11, w * .012);
    const brandHeight = Math.min(button, w * .119, (w - margin * 2 - (button + gap) * 4 - gap) / 3.1);
    const wing = Math.min(w * (w < 650 || portrait ? .467 : .39), h * .68);
    const height = Math.max(44, Math.min(h * .125, wing * .279));
    const diameter = height * 1.59;
    const lower = actions.savedRound !== undefined || actions.notice !== "";
    const footer = (actions.savedRound !== undefined ? 48 : 0) + (actions.notice ? 32 : 0);
    const center = Math.min(h * .755, h - diameter / 2 - Math.max(margin, footer + 12));
    const label = Math.min(height * .58, wing * .158);

    function entry(left: boolean) {
      const slide = unfold.interpolate({ inputRange: [0, 1], outputRange: [left ? wing : -wing, 0] });
      return <View class="absolute overflow-hidden" style={{ left: left ? 0 : wing, width: wing, height: diameter }}>
        <View class="absolute" style={{ top: (diameter - height) / 2, width: wing, height,
          transform: [{ translateX: slide }], pointerEvents: "none" }}>
          <View class="absolute" style={{ left: wing * .11, top: height * .18, width: wing * .78, height: height * .75,
            boxShadow: "3px 7px 12px #20130b8c" }} />
          <Image src={left ? indigo : red} class="absolute inset-0 w-full h-full" style={{ objectFit: "fill" }} />
          <Image src={left ? classic : landlord} class="absolute object-contain"
            style={{ width: label * 3, height: label, left: wing * (left ? .459 : .541) - label * 1.5,
              top: height * .48 - label / 2 }} />
        </View>
        <View role="button" testID={left ? "classic" : "landlord"} accessibilityLabel={left ? "经典场" : "斗地主"}
          onPress={() => choose(left ? "identity" : "landlord")} class="absolute"
          hoverStyle={{ backgroundColor: "#fff8df20" }} activeStyle={{ backgroundColor: "#100b0b36" }}
          focusVisibleStyle={{ outlineColor: "#fff3cb", outlineWidth: 2, outlineOffset: 2 }}
          style={{ width: wing - diameter * .48, height, top: (diameter - height) / 2,
            left: left ? 0 : diameter * .48, borderRadius: height / 2, cursor: "pointer" }} />
      </View>;
    }

    return <View class="flex-1 overflow-hidden" style={{ backgroundColor: "#e8e0c9" }}>
      <Image class="absolute inset-0 w-full h-full object-cover" src={portrait ? vertical : lotus}
        style={{ objectPosition: portrait ? "50% 29%" : "50% 0%" }} />
      <View class="absolute" style={{ left: inset.left, top: inset.top, width: w, height: h }}>
        {brandHeight >= 22 && <View class="absolute flex-row items-center" role="header" accessibilityLabel="江山弈"
          style={{ ...tabStock(brandHeight), left: margin, top: margin, height: brandHeight * 1.1,
            paddingHorizontal: brandHeight * .21, gap: brandHeight * .08 }}>
          <Image src={brand} class="object-contain" style={{ width: brandHeight * 2.19, height: brandHeight * .73 }} />
          <Image src={seal} class="object-contain" style={{ width: brandHeight * .34, height: brandHeight * .6 }} />
        </View>}
        <View class="absolute flex-row" style={{ top: margin, right: margin, gap }}>
          {sealButton("gallery-open", "图鉴", button, () => actions.gallery(false))}
          {soundControls(fx, button, gap)}
          {sealButton("home", "返回启动页", button, actions.back)}
        </View>
        <View class="absolute" style={{ width: wing * 2, height: diameter, top: center - diameter / 2, left: w / 2 - wing }}>
          {entry(true)}
          {entry(false)}
          <View class="absolute" testID="emblem" role="image" accessibilityLabel="江山弈山河徽"
            style={{ left: wing - diameter / 2, width: diameter, height: diameter, pointerEvents: "none" }}>
            {tabDepth(diameter, true)}
            <Image src={emblem} class="absolute inset-0 w-full h-full object-contain" />
          </View>
        </View>
        {lower && <View class="absolute items-center" style={{ width: w, top: center + diameter / 2 + 8 }}>
          {actions.savedRound !== undefined &&
            smallTab("resume", "继续对局 · 第 " + actions.savedRound + " 轮", actions.resume, 44)}
          {actions.notice !== "" && <Text role="alert"
            style={{ color: "#fff7e5", backgroundColor: "#281e19df", fontSize: 14, padding: 6 }}>{actions.notice}</Text>}
        </View>}
      </View>
    </View>;
  }
  return { home, page };
}
