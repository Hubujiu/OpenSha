import { Image, Text, View, safeArea, windowSize } from "nsh";
import { Tooltip } from "nsh/base";
import { classic, halls, roomIndex, type HallKey, type Room } from "./halls.ts";
import type { LobbyActions } from "./lobby.tsx";
import { tabDepth, tabStock } from "./paper/material.tsx";
import { brush, serif } from "./pieces.tsx";
import round from "../style-review/assets/paper/round-seal.webp";
import river from "../art/ui/opening/river.webp";
import stroke from "../art/ui/opening/cinnabar.webp";
import book from "../art/ui/halls/book.webp";
import back from "../art/ui/halls/back.webp";
import ring from "../art/ui/halls/ring.webp";
import fight from "../art/ui/halls/fight.webp";
import lock from "../art/ui/halls/lock.webp";
import identity from "../art/ui/halls/identity.webp";
import factions from "../art/ui/halls/factions.webp";
import supreme from "../art/ui/halls/supreme.webp";
import landlord from "../art/ui/halls/landlord.webp";
import identityTitle from "../art/ui/halls/identity-title.webp";
import factionsTitle from "../art/ui/halls/factions-title.webp";
import freeTitle from "../art/ui/halls/free-title.webp";
import supremeTitle from "../art/ui/halls/supreme-title.webp";
import landlordTitle from "../art/ui/halls/landlord-title.webp";

const ink = "#1c3043", paper = "#fff3d9";
const focus = { outlineColor: "#ad3829", outlineWidth: 2, outlineOffset: 2 };
const paintings = { identity, factions, free: factions, supreme, landlord };
const headings = { identity: identityTitle, factions: factionsTitle, free: freeTitle,
  supreme: supremeTitle, landlord: landlordTitle };

export function sealButton(id: string, label: string, size: number, press: () => void) {
  return <View testID={id} role="button" accessibilityLabel={label} onPress={press}
    tooltip={<Tooltip placement="bottom" style={{ backgroundColor: ink, borderRadius: 4, padding: 6 }}>
      <Text style={{ color: paper, fontSize: 14 }}>{label}</Text>
    </Tooltip>}
    focusVisibleStyle={focus} hoverStyle={{ scale: 1.06 }} activeStyle={{ scale: .94 }}
    style={{ width: size, height: size, borderRadius: size / 2, cursor: "pointer" }}>
    {tabDepth(size, true)}
    <Image src={round} class="absolute inset-0 w-full h-full" />
    <Image src={id === "gallery-open" ? book : back} class="absolute inset-0 w-full h-full" />
  </View>;
}

export function smallTab(id: string, label: string, press: () => void, height: number, accent = false) {
  return <View testID={id} role="button" accessibilityLabel={label} onPress={press}
    class="items-center justify-center" focusVisibleStyle={focus} hoverStyle={{ scale: 1.04 }}
    activeStyle={{ scale: .96 }} style={{ ...tabStock(height), height, minWidth: height,
      paddingHorizontal: height * .28, cursor: "pointer" }}>
    <Text style={{ color: accent ? "#a13224" : ink, fontFamily: serif,
      fontSize: Math.max(14, height * .42), fontWeight: 600 }}>{label}</Text>
  </View>;
}

function fightButton(size: number, enabled: boolean, press: () => void) {
  return <View testID="new" role="button" accessibilityLabel="开战" disabled={!enabled}
    accessibilityState={{ disabled: !enabled }} onPress={press} focusVisibleStyle={focus}
    hoverStyle={enabled ? { scale: 1.05 } : {}} activeStyle={enabled ? { scale: .96 } : {}}
    style={{ width: size, height: size, borderRadius: size / 2, cursor: enabled ? "pointer" : "default" }}>
    {tabDepth(size, true)}
    <Image src={round} class="absolute inset-0 w-full h-full" />
    <View class="absolute" style={{ left: size * .1, top: size * .1, width: size * .8, height: size * .8,
      borderRadius: size * .4, backgroundColor: enabled ? "#952d1e" : "#626560" }}>
      <Image src={ring} class="absolute inset-0 w-full h-full" style={{ opacity: enabled ? 1 : .08 }} />
      <Image src={fight} class="absolute" style={{ width: "79%", height: "79%", top: "9%", left: "10.5%",
        opacity: enabled ? 1 : .67 }} />
    </View>
  </View>;
}

function menuTab(id: string, name: string, width: number, height: number, selected: boolean,
  press: () => void, locked = false, category = false) {
  const size = Math.min(height * .48, width * (category ? .225 : .175), width / (name.length + 2.6));
  const accent = category ? "#9b3023" : "#1f3a52";
  return <View testID={id} role={category ? "tab" : "button"} accessibilityLabel={name}
    accessibilityHint={locked ? "暂未开放" : undefined} accessibilityState={{ selected }}
    onPress={press} class="items-center justify-center" focusVisibleStyle={focus}
    activeStyle={{ scale: .97 }} hoverStyle={{ scale: 1.025 }}
    style={{ ...tabStock(height), width, height, cursor: "pointer",
      ...(selected ? { backgroundColor: accent, backgroundImage: category
        ? "linear-gradient(160deg,#ba4e35,#8d2d24)" : "linear-gradient(160deg,#365973,#192f48)" } : {}) }}>
    <View class="absolute" style={{ left: 3, right: 3, top: 3, bottom: 3, borderRadius: height * .09, borderWidth: 1,
      borderColor: selected ? "#f3dcaa" : "#b9a580" }} />
    <Text style={{ color: selected ? paper : locked ? "#655941" : ink, fontSize: size, marginRight: locked ? width * .066 : 0,
      fontFamily: serif, fontWeight: selected ? 700 : 500 }}>{name}</Text>
    {locked && <Image src={lock} class="absolute" style={{ width: size * .8, height: size * .8,
      right: width * .054, tintColor: selected ? paper : ink, opacity: selected ? .94 : .68 }} />}
  </View>;
}

type Dialog = "rules" | "replace";
function message(width: number, kind: Dialog, room: Room, round: number | undefined, close: () => void, start: () => void) {
  const replace = kind === "replace";
  const title = replace ? "开始新的对局？" : room.name;
  return <View role="dialog" accessibilityLabel={title} class="flex-1 items-center justify-center">
    <View style={{ ...tabStock(56), padding: width < 400 ? 16 : 24, width: Math.min(width - 24, 444), gap: 15 }}>
      <Text style={{ fontFamily: brush, fontSize: 27, color: ink }}>{title}</Text>
      <Text style={{ color: ink, fontSize: 16, lineHeight: 25 }}>{replace
        ? "上局已进行到第 " + round + " 轮。完成选将后，新对局将覆盖上局存档。"
        : room.rules}</Text>
      <View class="flex-row justify-between">
        {replace ? smallTab("keep", "保留上局", close, 44) : smallTab("close-rules", "返回", close, 44)}
        {replace && smallTab("replace", "继续选将", start, 44, true)}
      </View>
    </View>
  </View>;
}

export function roomPage(active: { hall: HallKey; choice: number }, layouts: readonly {id: string}[],
  actions: LobbyActions, choose: (key: HallKey, choice?: number) => void, home: () => void,
  dialog: Dialog | null, show: (kind: Dialog | null) => void) {
  const key = active.hall, hall = halls[key], room = hall.rooms[active.choice];
  const index = roomIndex(room, layouts), playable = index >= 0;
  const win = windowSize(), inset = safeArea();
  const w = win.width - inset.left - inset.right, h = win.height - inset.top - inset.bottom;
  const portrait = w < h * .98 || w < 530 && h > 420;
  const solo = key === "landlord";
  const margin = Math.max(8, Math.min(w, h) * .024);
  const token = Math.max(44, Math.min(h * .085, w * .11, 70));
  const wide = w / h > 2;
  const width = portrait ? w - 2 * margin : Math.min(w * (wide ? .795 : w / h > 1.65 ? .887 : .932), h * 1.94);
  const topSpace = portrait ? margin + token + 9 : h * (solo ? .104 : .084);
  const tabHeight = Math.max(40, Math.min(width * .119, h * .106, 85));
  const gap = Math.max(6, Math.min(h * .018, 14));
  const available = h - topSpace - (solo ? portrait ? margin : topSpace : tabHeight + gap + margin * 1.32);
  const height = portrait ? available : Math.min(available, width * .626);
  const top = topSpace + (available - height) / 2;
  const column = portrait ? Math.min(width * .47, 247) : Math.max(width * .2, Math.min(145, width * .255));
  const left = width * (portrait ? .046 : .034);
  const caption = Math.max(38, Math.min(height * .14, portrait ? 61 : 96));
  const rowGap = Math.max(4, Math.min(height * .034, width * .024, 25));
  const rowHeight = Math.min(90, (height * (portrait ? .475 : .747) - 4 * rowGap) / 5);
  const first = portrait ? height * .974 - caption - (rowHeight + rowGap) * 5 - 6 : height * .196;
  const titleHeight = Math.min(column * .292, height * .117, 82);
  const size = Math.min(width * (portrait ? .367 : .178), height * (portrait ? .3 : .386));
  const mid = portrait ? first + (rowHeight + rowGap) * 2.5 : height * .545;
  const center = width * (portrait ? .743 : .881);
  const helper = Math.max(32, Math.min(52, titleHeight * .84));
  const artHeight = portrait ? Math.min(width * .6, Math.max(0, first - titleHeight + height * .033))
    : Math.min(height, width * .49);
  const artTop = portrait ? Math.max(0, first - artHeight + height * .066) : Math.max(0, height * .867 - artHeight);
  const headingWidth = solo ? Math.min(titleHeight * 4.6, width - left * 2 - helper * 3.2) : column;
  const subWidth = Math.min(width * .208, helper * 5);
  const tabWidth = Math.min((width - 3 * gap) / 4, width * .162 + 16, tabHeight * 2.6);
  const font = portrait ? Math.min(18, Math.max(13, width * .038)) : Math.max(12, Math.min(caption * .275, width * .024, 23));

  function begin() {
    if (!playable) return;
    show(null);
    actions.begin(index);
  }
  function pick(r: Room, i: number) {
    const layout = roomIndex(r, layouts);
    return menuTab(layout < 0 ? "locked-" + i : "mode-" + layout,
      r.name, column, rowHeight, active.choice === i, () => choose(key, i), layout < 0);
  }
  return <View class="flex-1 overflow-hidden" style={{ backgroundColor: "#253443" }}>
    <Image src={river} class="absolute inset-0 w-full h-full object-cover" />
    <View class="absolute inset-0" style={{ backgroundImage: "linear-gradient(175deg,#132c37a6,#121e29d4)" }} />
    <View class="absolute" style={{ left: inset.left, top: inset.top, width: w, height: h }}>
      {dialog ? message(w, dialog, room, actions.savedRound, () => show(null), begin) :
        <View class="flex-1">
          <View class="absolute" style={{ left: (w - width) / 2, top, width }}>
            <View testID="hall-sheet" class="overflow-hidden" style={{ ...tabStock(74), width, height,
              backgroundColor: "#efdfc8", borderRadius: 10, borderWidth: 2, borderColor: "#baa179" }}>
              <View class="absolute inset-0" style={{ backgroundColor: "#f5e6cf" }} />
              <View class="absolute" style={{ left: portrait ? 0 : width * .086, top: artTop,
                width: portrait ? width : width * .914, height: artHeight }}>
                <Image src={paintings[key]} class="absolute inset-0 w-full h-full object-cover"
                  style={{ objectPosition: "50% 13%" }} />
                {artTop > 0 && <View class="absolute inset-0" style={{
                  backgroundImage: "linear-gradient(180deg,#f5e6cf,#f5e6cf00 12%,#f5e6cf00 76%,#f5e6cf)" }} />}
              </View>
              {!portrait && <View class="absolute inset-0" style={{
                backgroundImage: "linear-gradient(90deg,#f5e6cf,#f5e6cf 15%,#f5e6cfce 21%,#f5e6cf00 33%)" }} />}
              <View class="absolute" style={{ left: portrait ? 0 : width * .246, bottom: height * .026,
                width: width * (portrait ? 1 : .754), height: caption,
                paddingLeft: width * (portrait ? .037 : .082), paddingRight: width * .048, justifyContent: "center",
                backgroundImage: "linear-gradient(90deg," + (portrait ? "#192833" : "#19283300") + ",#172532ed 14%,#192733e0 85%,#192833a6)" }}>
                <Text testID="description" style={{ color: paper, fontFamily: serif,
                  fontSize: font, lineHeight: font * 1.42, textAlign: "center" }}>
                  {playable ? room.summary : room.name + " · 暂未开放"}
                </Text>
              </View>
              <View class="absolute" style={{ left, top: height * .032, width: headingWidth,
                height: titleHeight }} role="header" accessibilityLabel={hall.name}>
                <Image src={headings[key]} class="absolute inset-0 w-full h-full object-contain" />
              </View>
              {!portrait && !solo && <View class="absolute justify-center items-center"
                style={{ left: left + column + gap, top: height * .04, width: subWidth, height: titleHeight * .88 }}>
                <Image src={stroke} class="absolute inset-0 w-full h-full" style={{ objectFit: "fill", tintColor: ink }} />
                <Text style={{ color: paper, fontFamily: serif, marginRight: subWidth * .11,
                  fontSize: Math.min(titleHeight * .498, subWidth * .73 / room.name.length) }}>{room.name}</Text>
              </View>}
              <View class="absolute" style={{ left, top: first, gap: rowGap }}>
                {hall.rooms.map(pick)}
              </View>
              <View class="absolute" style={{ left: center - size / 2, top: mid - size / 2, alignItems: "center" }}>
                {fightButton(size, playable, () => actions.savedRound === undefined ? begin() : show("replace"))}
                <Text style={{ color: paper, fontFamily: serif, fontSize: Math.min(19, size * .127), backgroundColor: "#182736ce",
                  paddingHorizontal: size * .098, paddingVertical: 2, marginTop: size * .034,
                  borderRadius: 3 }}>{playable ? "本地对局" : "暂未开放"}</Text>
              </View>
              <View class="absolute flex-row items-center" style={{ top: height * .032 + (titleHeight - helper) / 2, gap: gap * .65,
                right: width * .038 }}>
                {playable && room.rules && smallTab("rules", "？", () => show("rules"), helper)}
                {smallTab("generals", "将池", () => actions.gallery(true), helper)}
              </View>
              <View class="absolute" style={{ left: 5, right: 5, top: 5, bottom: 5, borderRadius: 6, borderWidth: 1,
                borderColor: "#81603988", pointerEvents: "none" }} />
            </View>
            {!solo && <View class="flex-row" role="tablist" style={{ marginTop: gap, gap,
              justifyContent: portrait ? "center" : "flex-start", paddingLeft: portrait ? 0 : left }}>
              {classic.map(t => menuTab("hall-" + t, halls[t].name, tabWidth, tabHeight, key === t, () => choose(t), false, true))}
            </View>}
          </View>
          <View class="absolute flex-row items-center" style={{ top: margin * .65, right: margin, gap }}>
            {actions.savedRound !== undefined && smallTab("resume", "继续对局", actions.resume, Math.min(44, token * .81))}
            {sealButton("hall-back", "返回主页", token, home)}
          </View>
          {actions.notice !== "" && <Text role="alert" class="absolute" style={{ left: margin, top: 0,
            fontSize: 13, color: paper, backgroundColor: "#331d16df", padding: 4 }}>{actions.notice}</Text>}
        </View>}
    </View>
  </View>;
}
