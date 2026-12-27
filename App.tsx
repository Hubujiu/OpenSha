import { Image, View, Storage, batch, computed, effect, mount, safeArea, signal, windowSize } from "nsh";
import type { Match } from "./engine/match.ts";
import { LegacyCourtPenalty } from "./engine/contest/types.ts";
import type { Action } from "./engine/model.ts";
import { perspective } from "./engine/view.ts";
import { localDecision, layoutIndex,layoutName, layouts, load, SAVE_KEY, saveQueue, serialize, startTable } from "./ui/session.ts";
import { board } from "./ui/board.tsx";
import type { Panel } from "./ui/board.tsx";
import { empty } from "./ui/selection.ts";
import { callBid,draft, lobby, replacement } from "./ui/setup.tsx";
import { endgame } from "./ui/endgame.ts";
import { media } from "./ui/media.ts";
import { button } from "./ui/pieces.tsx";
import { gallery } from "./ui/gallery.tsx";
import { heroCue, moveCue } from "./ui/feedback.ts";
import table from "./art/ui/table.webp";
import banquet from "./art/ui/banquet.webp";
import title from "./art/ui/title.webp";
import start from "./art/ui/start.webp";

function App() {
  const fx = media();
  const book = gallery(fx);
  const pressed = signal(false);
  const screen = signal<"title" | "lobby" | "replace" | "bid" | "table" | "gallery">("title");
  const match = signal<Match | null>(null);
  const saved = signal<Match | null>(null);
  const mode = signal(1);
  const selection = signal(empty);
  const panel = signal<Panel>(null);
  const fast = signal(false);
  const practice = signal(false);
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
        const current = load(text);
        if (current.state.result === null && !current.state.draft) {
          saved.set(current);
          mode.set(layoutIndex(current.state.scenario));
        }
      }
    } catch (error) {
      unreadable.set(text === null ? "无法确认本机存档状态。" : error instanceof LegacyCourtPenalty
        ? "旧版明忠存档包含已取消的误伤惩罚，无法原样恢复。"
        : "无法读取上局存档。");
    } finally {
      loaded = true;
      pressed.set(false);
      screen.set("lobby");
    }
  }
  function change(next: Match) {
    batch(() => {
      fx.battle(!next.state.draft);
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
      fx.battle(false);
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
    const previous = saved();
    const v = view();
    const deal = (opening=0) => change(startTable(mode(), Date.now() >>> 0,opening));
    const begin = () => layouts[mode()].contest==="auction" ? screen.set("bid") : deal();
    const saveLabel = previous
      ? (previous.state.scenario.training?previous.state.players[0].general!.name+"训练":previous.state.scenario.identity && previous.state.players.length===4?"4 人":layoutName(layoutIndex(previous.state.scenario))) + "局 · 第 " + previous.state.turn.round + " 轮" : "";
    if (screen() === "title") return <>
      <Image src={title} class="absolute object-contain" style={placement(true)} />
      <View class="absolute flex-row" style={{right:16,top:14,gap:8}}>
        {button("title-music",fx.music()?"配乐开":"配乐关",fx.toggleMusic,false,fx.sound(),true)}
        {button("title-mute",fx.sound()?"声音开":"静音",fx.toggleSound,false,true,true)}
      </View>
      <View role="button" accessibilityLabel="启动游戏" onPress={launch}
        class="absolute active:opacity-75" style={placement(false)}>
        <Image src={start} class="w-full h-full object-contain" />
      </View>
    </>;
    if (screen() === "gallery") return book.page(w,h,exit);
    if (screen() === "bid")return callBid(w,deal,()=>screen.set("lobby"));
    if (screen() === "replace") return replacement(w, saveLabel, begin, () => screen.set("lobby"));
    if (screen() === "lobby" || !v) return lobby(w, h, mode(), mode.set,
      () => previous || unreadable() ? screen.set("replace") : begin(), () => screen.set("title"), saveLabel,
      () => { if (previous) change(previous); }, notice() || unreadable(),
      () => batch(()=>{screen.set("gallery");book.open()}), trial);
    if (v.prompt?.kind === "draft") return draft(v,w,h,i => send(v.actions[i]),exit,fault());
    return board(v,w,h,selection(),panel(),{
      send, media:fx, practice:practice(), restart:trial, select: s => {
        if(s.card !== selection().card)fx.select(s.card!==null);
        else if(s.targets.length!==selection().targets.length)fx.listen("place",1.25,.24);
        selection.set(s);
      }, open: panel.set, exit,
      notice:[fault(),practice() ? "" : notice()].filter(Boolean).join(" "), fast: fast(),
      auto: () => batch(() => { fx.quiet(); fast.set(!fast()); selection.set(empty); panel.set(null); }),
    });
  }
  const backdrop = () => {
    const { width, height } = windowSize();
    const scaledWidth = Math.max(width, height * 1881 / 836);
    const offset = width < height ? width / 2 - scaledWidth * .404 : (width - scaledWidth) / 2;
    return { width: scaledWidth, height, left: offset, top: 0 };
  };
  const placement = (isTitle: boolean) => {
    const { width, height } = windowSize();
    const portrait = width < height;
    const size = Math.min(width * (portrait ? .74 : .315), height * .78);
    const center = height * (portrait ? .73 : .49);
    return {
      width: size, height: size * (isTitle ? .6 : .275),
      left: width * (portrait ? .5 : .812) - size / 2,
      top: center + size * (isTitle ? -.51 : .19),
      opacity: !isTitle && pressed() ? .7 : 1,
    };
  };
  return (
    <View class="flex-1 overflow-hidden bg-[#200b09]">
      {screen()==="table" || screen()==="gallery"
        ? <Image src={table} class="absolute inset-0 w-full h-full object-cover" />
        : <Image src={banquet} class="absolute object-cover" style={backdrop()} />}
      <View class="flex-1" style={{ paddingTop: safeArea().top, paddingBottom: safeArea().bottom,
        paddingLeft: safeArea().left, paddingRight: safeArea().right }}>
        {content()}
      </View>
    </View>
  );
}

mount(App);
