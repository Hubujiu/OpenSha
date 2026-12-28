import { Image, View, Storage, batch, computed, effect, mount, safeArea, signal, windowSize } from "nsh";
import type { Match } from "./engine/match.ts";
import type { Action } from "./engine/model.ts";
import { perspective } from "./engine/view.ts";
import { localDecision, layouts, load, SAVE_KEY, saveQueue, serialize, startTable } from "./ui/session.ts";
import { board } from "./ui/board.tsx";
import type { Panel } from "./ui/board.tsx";
import { empty } from "./ui/selection.ts";
import { draft } from "./ui/setup.tsx";
import { lobby } from "./ui/lobby.tsx";
import { endgame } from "./ui/endgame.ts";
import { media } from "./ui/media.ts";
import { gallery } from "./ui/gallery.tsx";
import { heroCue, moveCue } from "./ui/feedback.ts";
import table from "./art/ui/table.webp";
import { opening } from "./ui/opening.tsx";

function App() {
  const fx = media();
  const book = gallery(fx);
  const pressed = signal(false);
  const screen = signal<"title" | "lobby" | "table" | "gallery">("title");
  const match = signal<Match | null>(null);
  const saved = signal<Match | null>(null);
  const menu = lobby(fx, layouts);
  const selection = signal(empty);
  const panel = signal<Panel>(null);
  const fast = signal(false);
  const practice = signal(false);
  const notice = signal("");
  const fault = signal("");
  const save = saveQueue(text => text == null ? Storage.removeItem(SAVE_KEY) : Storage.setItem(SAVE_KEY, text), notice.set);
  let loaded = false;
  const view = computed(() => {
    const m = match();
    return m ? perspective(m.state, 0) : null;
  });
  async function launch() {
    if (pressed()) return;
    if (loaded) { menu.home(); screen.set("lobby"); return; }
    pressed.set(true);
    try {
      const text = await Storage.getItem(SAVE_KEY);
      if (text) {
        const current = load(text);
        if (current.state.result === null && !current.state.draft) {
          saved.set(current);
        }
      }
    } catch {
      notice.set("无法读取上局，仍可开始新局。");
    } finally {
      loaded = true;
      pressed.set(false);
      menu.home();
      screen.set("lobby");
    }
  }
  function change(next: Match) {
    batch(() => {
      selection.set(empty);
      panel.set(null);
      fault.set("");
      match.set(next);
      screen.set("table");
    });
    if (!next.state.draft && !practice()) {
      saved.set(next.state.result === null ? next : null);
      void save(next.state.result === null ? serialize(next) : null);
    }
  }
  function trial() {
    try {
      const m=endgame();
      batch(()=>{
        practice.set(true);
        fast.set(false);
        change(m);
        fx.show({...heroCue(m.state.players[0].general!),seat:0},1150);
      });
    } catch {
      notice.set("无法载入残局，请检查标准牌组。");
    }
  }
  function exit() {
    fx.quiet();
    batch(() => {
      screen.set("lobby");
      practice.set(false);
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
    const v = view();
    if (screen() === "gallery") return book.page(w,h,exit);
    if (!v) return null;
    if (v.prompt?.kind === "draft") return draft(v,w,h,i => send(v.actions[i]),exit,fault());
    return board(v,w,h,selection(),panel(),{
      send, media:fx, practice:practice(), restart:trial, select: s => {
        if(s.card !== selection().card)fx.select(s.card!==null);
        else if(s.targets.length!==selection().targets.length)fx.listen("place",1.25,.24);
        selection.set(s);
      }, open: panel.set, exit,
      notice:[fault(),notice()].filter(Boolean).join(" "), fast: fast(),
      auto: () => batch(() => { fx.quiet(); fast.set(!fast()); selection.set(empty); panel.set(null); }),
    });
  }
  function lobbyPage() {
    const previous = saved();
    return menu.page({
      back: () => screen.set("title"),
      savedRound: previous?.state.turn.round,
      resume: () => { if (previous) change(previous); },
      notice: notice(),
      begin: index => change(startTable(index, Date.now() >>> 0)),
      gallery: heroes => batch(() => { screen.set("gallery"); book.open(heroes); }),
    });
  }
  return (
    <View class="flex-1 overflow-hidden">
      {screen() === "title" ? opening(fx, pressed(), launch) :
       screen() === "lobby" ? lobbyPage() : <View class="flex-1 bg-[#200b09]">
        <Image src={table} class="absolute inset-0 w-full h-full object-cover" />
        <View class="flex-1" style={{ paddingTop: safeArea().top, paddingBottom: safeArea().bottom,
          paddingLeft: safeArea().left, paddingRight: safeArea().right }}>
          {content()}
        </View>
      </View>}
    </View>
  );
}

mount(App);
