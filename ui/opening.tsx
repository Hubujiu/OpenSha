import { Image, Text, View, safeArea, windowSize } from "nsh";
import { Tooltip } from "nsh/base";
import { tabDepth } from "./paper/material.tsx";
import round from "../style-review/assets/paper/round-seal.webp";
import river from "../art/ui/opening/river.webp";
import album from "../art/ui/opening/river-square.webp";
import scroll from "../art/ui/opening/river-tall.webp";
import title from "../art/ui/opening/calligraphy.webp";
import seal from "../art/ui/opening/seal.webp";
import cinnabar from "../art/ui/opening/cinnabar.webp";
import launchInk from "../art/ui/opening/launch.webp";
import soundInk from "../art/ui/opening/sound.webp";
import musicInk from "../art/ui/opening/music.webp";

interface OpeningAudio {
  sound(): boolean;
  toggleSound(): void;
  music?(): boolean;
  toggleMusic?(): void;
}

const focus = { outlineColor: "#334961", outlineWidth: 2, outlineOffset: 3 };

function soundSeal(kind: "music" | "sound", on: boolean, change: () => void, size: number, enabled = true) {
  const music = kind === "music";
  const label = music ? (on ? "配乐开" : "配乐关") : (on ? "声音开" : "静音");
  return <View testID={music ? "title-music" : "title-mute"} role="switch"
    accessibilityLabel={label} accessibilityState={{ checked: on }}
    tooltip={<Tooltip placement="bottom" offset={8}
      style={{ backgroundColor: "#29333b", borderRadius: 4, paddingHorizontal: 9, paddingVertical: 5 }}>
      <Text style={{ color: "#fff6df", fontSize: 14 }}>{enabled ? label : "已静音"}</Text>
    </Tooltip>}
    disabled={!enabled} onPress={change} focusVisibleStyle={focus}
    hoverStyle={{ scale: 1.06 }} activeStyle={{ scale: .94 }}
    style={{ width: size, height: size, borderRadius: size / 2,
      opacity: enabled ? 1 : .5, cursor: enabled ? "pointer" : "default" }}>
    {tabDepth(size, true)}
    <Image src={round} class="absolute inset-0 w-full h-full" />
    <Image src={music ? musicInk : soundInk} class="absolute inset-0 w-full h-full"
      style={{ opacity: on ? 1 : .55 }} />
    {!on && <View class="absolute" style={{ left: size * .17, top: size * .46, width: size * .66,
      height: 2.5, borderRadius: 2, transform: "rotate(-45deg)", backgroundColor: "#ab392a" }} />}
  </View>;
}

export function soundControls(fx: OpeningAudio, size: number, gap = 9) {
  return <View class="flex-row" style={{ gap }}>
    {fx.music && fx.toggleMusic && soundSeal("music", fx.music(), fx.toggleMusic, size, fx.sound())}
    {soundSeal("sound", fx.sound(), fx.toggleSound, size)}
  </View>;
}

export function opening(fx: OpeningAudio, busy: boolean, launch: () => void) {
  const win = windowSize(), inset = safeArea();
  const w = win.width - inset.left - inset.right;
  const h = win.height - inset.top - inset.bottom;
  // Each painting leaves a different area of bare paper for the inscription.
  const ratio = win.width / Math.max(1, win.height);
  const tall = ratio < .86, wide = ratio >= 1.46;
  const painting = tall ? scroll : wide ? river : album;
  const position = tall ? "34% 69%" : wide ? "34% 46%" : "34% 78%";
  const token = Math.max(44, Math.min(54, Math.round(Math.min(w, h) * .063)));
  const margin = Math.max(8, Math.min(w, h) * .03);
  const startWidth = tall ? Math.min(w * .525, h * .297) : Math.min(w * .344, Math.max(184, h * .351));
  const startHeight = Math.max(44, startWidth * .235);
  // The trailing bristles put the optical center at 46% of the brush stroke.
  const center = Math.min(win.width * (tall ? .655 : wide ? .785 : .76),
    win.width - inset.right - margin - startWidth * .54);
  // Keep the stroke above the fleet when the landscape crops in from the sides.
  const landscapeY = ratio < 1.9 && startHeight > h * .09
    ? win.height * .718 - startHeight / 2
    : win.height * Math.min(.756, .35 + ratio * .217);
  const buttonY = tall ? win.height * .567 : wide ? landscapeY : win.height * .721;
  const top = inset.top + Math.max(margin + token + 8, h * (tall ? .11 : .1));
  const height = Math.max(0, buttonY - startHeight / 2 - h * (tall ? .039 : .05) - top);
  const width = height / 3;
  const stamp = Math.max(17, height * .071);

  return <View class="flex-1 overflow-hidden" style={{ backgroundColor: "#f5e9d8" }}>
    <Image src={painting} class="absolute inset-0 w-full h-full object-cover"
      style={{ objectPosition: position }} />
    <View class="absolute" role="header" accessibilityLabel="江山弈"
      style={{ width, height, left: center - width / 2, top }}>
      <Image src={title} class="absolute inset-0 w-full h-full object-contain" style={{ opacity: .9 }} />
      <Image src={seal} class="absolute object-contain" style={{ width: stamp, height: stamp * 1.75,
        bottom: height * .052, left: -stamp * 1.065, transform: "rotate(-4deg)" }} />
    </View>
    <View testID="title-start" role="button" accessibilityLabel="启动游戏"
      accessibilityState={{ busy }} disabled={busy} onPress={launch}
      class="absolute" focusVisibleStyle={focus} hoverStyle={{ scale: 1.035 }} activeStyle={{ scale: .97 }}
      style={{ left: center - startWidth * .46, top: buttonY - startHeight / 2,
        width: startWidth, height: startHeight, cursor: busy ? "wait" : "pointer", opacity: busy ? .65 : 1 }}>
      <Image src={cinnabar} class="absolute inset-0 w-full h-full" style={{ objectFit: "fill" }} />
      <Image src={launchInk} class="absolute object-contain" style={{ left: startWidth * .145,
        top: startHeight * .16, width: startWidth * .63, height: startHeight * .69 }} />
    </View>
    <View class="absolute" style={{ right: inset.right + margin, top: inset.top + margin }}>
      {soundControls(fx, token)}
    </View>
  </View>;
}
