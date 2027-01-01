import { Image, View, Storage, batch, computed, effect, safeArea, signal, windowSize } from "nsh";
import type { Match } from "../engine/match.ts";
import type { Action } from "../engine/model.ts";
import { perspective } from "../engine/view.ts";
import { localDecision, saveQueue, serialize, startProductTable, startChosenProductTable } from "./session.ts";
import { board } from "./board.tsx";
import type { Panel } from "./board.tsx";
import { empty } from "./selection.ts";
import { draft, lobby, replacement } from "./setup.tsx";
import { media } from "./media.ts";
import { gallery } from "./gallery.tsx";
import { opening } from "./opening.tsx";
import { heroPicker } from "./hero-picker.tsx";
import { heroCue, moveCue } from "./feedback.ts";
import table from "../art/ui/table.webp";
import banquet from "../art/ui/banquet.webp";

// Test shells can supply a picker without adding practice scenarios, seeds
// or alternate save keys to the product entry point.
export type TablePicker = (width:number, height:number, play:(match:Match)=>void,
  resume:(()=>void)|undefined, notice:string)=>ReturnType<typeof lobby>;

export function application(entry: string | {saveKey:string; picker:TablePicker}, loadAsync: (text: string) => Promise<Match>,
  description: (m: Match) => string, studio?:Parameters<typeof gallery>[1]) {
  const fx = media();
  const SAVE_KEY = typeof entry === "string" ? entry : entry.saveKey;
  const picker = typeof entry === "string" ? undefined : entry.picker;
  const book = gallery(fx,studio);
  const heroes = heroPicker();
  const pressed = signal(false);
  const screen = signal<"title" | "lobby" | "replace" | "table" | "gallery" | "heroes">("title");
  const nextGame = signal<"random" | "heroes">("random");
  const match = signal<Match | null>(null);
  const saved = signal<Match | null>(null);
  const selection = signal(empty);
  const panel = signal<Panel>(null);
  const fast = signal(false);
  // An unreadable slot still needs overwrite consent. Only saved() can be resumed.
  const unreadable = signal("");
  const notice = signal("");
  const fault = signal("");
  const save = saveQueue(async text => {
    if (text === null) {
      // If every write failed, ending the new match must not erase the old one.
      if (!unreadable()) await Storage.removeItem(SAVE_KEY);
    } else {
      await Storage.setItem(SAVE_KEY, text);
      unreadable.set("");
    }
  }, notice.set);
  let loaded = false;
  const view = computed(() => {
    const m = match();
    return m ? perspective(m.state, 0) : null;
  });
  async function launch() {
    fx.score();
    if (pressed()) return;
    if (loaded) { screen.set("lobby"); return; }
    pressed.set(true);
    let text: string | null = null;
    try {
      text = await Storage.getItem(SAVE_KEY);
      if (text !== null) {
        const current = await loadAsync(text);
        if (current.state.result === null && !current.state.draft) {
          saved.set(current);
        }
      }
    } catch {
      unreadable.set(text === null ? "无法确认本机存档状态。" : "无法读取上局存档。");
    } finally {
      loaded = true;
      pressed.set(false);
      screen.set("lobby");
    }
  }
  function change(next: Match) {
    if(!match())fx.stopPilot();
    batch(() => {
      fx.battle(!next.state.draft);
      selection.set(empty);
      panel.set(null);
      fault.set("");
      match.set(next);
      screen.set("table");
    });
    if (!next.state.draft) {
      saved.set(next.state.result === null ? next : null);
      void save(next.state.result === null ? serialize(next) : null);
    }
  }
  function exit() {
    fx.quiet();
    batch(() => {
      fx.battle(false);
      screen.set("lobby");
      fast.set(false);
      panel.set(null);
      selection.set(empty);
      fault.set("");
      match.set(null);
    });
  }
  function decide(m: Match, input?: Action) {
    const attempt = localDecision(m,input);
    if (attempt.accepted) {
      const next = attempt.match;
      const display = !fast() && !next.state.draft;
      batch(()=>{
        change(next);
        const shown = display && view();
        if (shown) {
          fx.heroEvents(shown,m.state.sequence);
          const hero = shown.players[0].general;
          if(m.state.draft && hero) fx.show({ ...heroCue(hero), seat:0 },1050);
          else fx.show(moveCue(shown,m.state.sequence));
        }
      });
      return;
    }
    console.error("OpenSha rejected revision " + m.state.revision + ": " + attempt.reason);
    batch(() => {
      fast.set(false);
      selection.set(empty);
      fault.set("第 " + m.state.revision + " 步后的操作未通过校验。已保留原局面。");
      if (!m.state.draft) panel.set("menu");
    });
  }
  function send(a: Action) {
    const m = match();
    if (!m || m.state.revision !== a.at || a.actor !== 0 || fast()) return;
    decide(m,a);
  }
  effect(() => {
    const m = match();
    if (!m || !m.state.prompt || panel() !== null || screen() !== "table") return;
    if (m.state.prompt.actor === 0 && !fast()) return;
    const delay = fast() || m.state.players[0].life === "dead" ? 65 : m.state.prompt.kind === "play" ? 540 : 300;
    const timer = setTimeout(() => {
      if (match() === m && panel() === null && screen() === "table") decide(m);
    }, delay);
    return () => clearTimeout(timer);
  });
  function content() {
    const size = windowSize(), inset = safeArea();
    const w = size.width - inset.left - inset.right, h = size.height - inset.top - inset.bottom;
    const previous = saved();
    const v = view();
    const begin = () => batch(() => {
      fx.stopPilot();
      fast.set(false);
      fault.set("");
      if (nextGame() === "heroes") {
        heroes.open();
        screen.set("heroes");
        return;
      }
      change(startProductTable(Date.now() >>> 0));
    });
    const requestNew = (kind: "random" | "heroes") => batch(() => {
      nextGame.set(kind);
      if (previous || unreadable()) screen.set("replace");
      else begin();
    });
    const playHero = (versionKey: string) => {
      try {
        const next = startChosenProductTable(versionKey, Date.now() >>> 0);
        batch(() => {
          fx.quiet();
          fast.set(false);
          change(next);
          const hero = view()?.players[0].general;
          if (hero) fx.show({...heroCue(hero),seat:0},1050);
        });
      } catch (error) {
        fault.set(error instanceof Error ? error.message : "无法开始所选武将的对局。");
      }
    };
    const saveLabel = previous
      ? description(previous) + "局 · 第 " + previous.state.turn.round + " 轮" : "";
    if (screen() === "gallery") return book.page(w,h,exit);
    if (screen() === "heroes") return heroes.page(w,h,playHero,exit,fault());
    if (screen() === "replace") return replacement(w, saveLabel, begin, () => screen.set("lobby"));
    if (screen() === "lobby" && picker) return picker(w,h,change,previous ? () => change(previous) : undefined,
      notice() || unreadable());
    if (screen() === "lobby" || !v) return lobby(w, h,
      () => requestNew("random"), () => screen.set("title"), saveLabel,
      () => { if (previous) {fx.stopPilot();change(previous)} }, notice() || unreadable(),
      () => batch(()=>{screen.set("gallery");book.open()}), () => requestNew("heroes"));
    if (v.prompt?.kind === "draft") return draft(v,w,h,i => send(v.actions[i]),exit,fault());
    return board(v,w,h,selection(),panel(),{
      send, media:fx, select: s => {
        if(s.card !== selection().card)fx.select(s.card!==null);
        else if(s.targets.length!==selection().targets.length)fx.listen("place",1.25,.24);
        selection.set(s);
      }, open: panel.set, exit,
      notice:[fault(),notice()].filter(Boolean).join(" "), fast: fast(),
      auto: () => batch(() => { fx.quiet(); fast.set(!fast()); selection.set(empty); panel.set(null); }),
    });
  }
  const backdrop = () => {
    const { width, height } = windowSize();
    const scaledWidth = Math.max(width, height * 1881 / 836);
    const offset = width < height ? width / 2 - scaledWidth * .404 : (width - scaledWidth) / 2;
    return { width: scaledWidth, height, left: offset, top: 0 };
  };
  return (
    <View class="flex-1 overflow-hidden">
      {screen() === "title" ? opening(fx, pressed(), launch) : <View class="flex-1 bg-[#200b09]">
        {screen()==="table" || screen()==="gallery" || screen()==="heroes"
          ? <Image src={table} class="absolute inset-0 w-full h-full object-cover" />
          : <Image src={banquet} class="absolute object-cover" style={backdrop()} />}
        <View class="flex-1" style={{ paddingTop: safeArea().top, paddingBottom: safeArea().bottom,
          paddingLeft: safeArea().left, paddingRight: safeArea().right }}>
          {content()}
        </View>
      </View>}
    </View>
  );
}
