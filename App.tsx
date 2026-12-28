import { atmosphere } from "./ui/atmosphere.tsx";
import { banquetScene } from "./ui/banquet.tsx";
import { AnimatedValue, Image, View, Storage, batch, computed, effect, lifecycle, mount, safeArea, signal, windowSize } from "nsh";
import type { Match } from "./engine/match.ts";
import { LegacyCourtPenalty } from "./engine/contest/types.ts";
import type { Action } from "./engine/model.ts";
import { tableView } from "./engine/table-view.ts";
import { turnClock } from "./ui/turn-clock.ts";
import { localDecision, layoutIndex,layoutName, layouts, load, nominatedTable, SAVE_KEY, saveQueue, serialize, startTable } from "./ui/session.ts";
import { board } from "./ui/board.tsx";
import type { Panel } from "./ui/board.tsx";
import { empty } from "./ui/selection.ts";
import { lobby } from "./ui/lobby.tsx";
import { muster } from "./ui/muster.tsx";
import { draftStage } from "./ui/draft.tsx";
import { callBid, replacement } from "./ui/setup.tsx";
import { endgame } from "./ui/endgame.ts";
import { media } from "./ui/media.ts";
import { button } from "./ui/pieces.tsx";
import { gallery } from "./ui/gallery.tsx";
import { heroCue, moveCue } from "./ui/feedback.ts";
import table from "./art/ui/table.webp";
import pavilion from "./art/ui/pavilion.webp";
import lanterns from "./art/ui/pavilion-tall.webp";
import title from "./art/ui/title.webp";
import start from "./art/ui/start.webp";

function App() {
  const fx = media();
  const clock = turnClock();
  const order=muster(fx);
  const draft=draftStage(fx);
  const book = gallery(fx);
  const pressed = signal(false);
  const depth = new AnimatedValue(0);
  const screen = signal<"title" | "lobby" | "replace" | "bid" | "table" | "gallery">("title");
  const air=atmosphere(()=>screen()==="title" && fx.motion());
  const reveal=new AnimatedValue(1);
  effect(()=>{
    if(screen()!=="lobby")return;
    if(!fx.motion()){reveal.set(1);return}
    reveal.set(0);void reveal.timing(1,{duration:380});
  });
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
    return m ? tableView(m.state, 0) : null;
  });
  async function launch() {
    fx.score();
    if (pressed()) return;
    fx.listen("latch",1,.74);
    pressed.set(true);
    if(fx.motion()){
      await depth.timing(1,{duration:56});
      await depth.timing(0,{duration:96});
    }
    if (loaded) { pressed.set(false);screen.set("lobby"); return; }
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
    const attempt = localDecision(m,input,order.chosen());
    if (attempt.accepted) {
      const next=attempt.match;
      batch(()=>{
        change(next);
        if(m.state.draft && !next.state.draft)order.consume();
        if(!m.state.draft && !fast())fx.show(moveCue(view()!,m.state.sequence));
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
    if (!m || m.state.draft || !m.state.prompt || panel() !== null || screen() !== "table" || lifecycle() !== "active") return;
    return clock.run(m, fast(), human => {
      if (match() !== m || panel() !== null || screen() !== "table" || lifecycle() !== "active") return;
      // Pass optional responses and end play. Only mandatory decisions
      // (e.g. discards) need a legal single-step bot choice.
      const fallback = human ? view()?.actions.find(a => a.type === "end" || a.type === "pass") : undefined;
      decide(m, fallback);
    });
  });
  function content() {
    const size = windowSize(), inset = safeArea();
    const w = size.width - inset.left - inset.right, h = size.height - inset.top - inset.bottom;
    const previous = saved();
    const v = view();
    const deal = (opening=0) => {
      const hero=order.chosen(),seed=Date.now()>>>0;
      if(!hero){change(startTable(mode(),seed,opening));return}
      try {
        const next=nominatedTable(mode(),seed,opening,hero);
        batch(()=>{
          change(next);
          if(!next.state.draft)order.consume();
          fx.show({...heroCue(hero),seat:0},1050);
        });
      } catch {
        notice.set("未能为"+hero.name+"安排出战，请重试或取消点将。");
        screen.set("lobby");
      }
    };
    const begin = () => layouts[mode()].contest==="auction" ? screen.set("bid") : deal();
    const saveLabel = previous
      ? layoutName(layoutIndex(previous.state.scenario)) + "局 · 第 " + previous.state.turn.round + " 轮" : "";
    if (screen() === "title") return <>
      {fx.motion() && air.motes}
      <Image src={title} class="absolute object-contain" style={placement(true)} />
      <View class="absolute flex-row" style={{right:16,top:14,gap:8}}>
        {button("title-music",fx.music()?"配乐开":"配乐关",fx.toggleMusic,false,fx.sound(),true)}
        {button("title-mute",fx.sound()?"声音开":"静音",fx.toggleSound,false,true,true)}
      </View>
      <View class="absolute" style={{right:12,bottom:10}}>
        {order.entry("title-muster",w<440?90:123,h<470?35:42)}
      </View>
      <View role="button" accessibilityLabel="启动游戏" onPress={launch}
        class="absolute" style={placement(false)}
        onPressDown={()=>{if(fx.motion())void depth.timing(1,{duration:65})}}
        onPressUp={()=>{if(!pressed())void depth.timing(0,{duration:105})}}>
        <View class="absolute" style={{left:"5%",right:"5%",top:"7%",bottom:0,borderRadius:500,
          backgroundColor:"#311409",boxShadow:"0 7px 14px #090301ac"}}/>
        <Image src={start} class="w-full h-full object-contain"
          style={{transform:[{translateY:depth.mul(6)},{scale:depth.mul(-.062).add(1)}]}}/>
      </View>
    </>;
    if (screen() === "gallery") return book.page(w,h,exit);
    if (screen() === "bid")return callBid(w,deal,()=>screen.set("lobby"));
    if (screen() === "replace") return replacement(w, saveLabel, begin, () => screen.set("lobby"),order.chosen()?.name);
    if (screen() === "lobby" || !v) return lobby(w, h, mode(), mode.set, reveal, ()=>fx.listen("latch",1.28,.32),
      () => previous || unreadable() ? screen.set("replace") : begin(), () => screen.set("title"), saveLabel,
      () => { if (previous) change(previous); }, notice() || unreadable(),
      () => batch(()=>{screen.set("gallery");book.open()}), trial,order);
    if (v.prompt?.kind === "draft") return draft(v,w,h,i => send(v.actions[i]),exit,fault(),order.chosen()?.name);
    return board(v,w,h,selection(),panel(),{
      send, clock, media:fx, practice:practice(), restart:trial, select: s => {
        if(s.card !== selection().card)fx.select(s.card!==null);
        else if(s.targets.length!==selection().targets.length)fx.listen("place",1.25,.24);
        selection.set(s);
      }, open: panel.set, exit,
      notice:[fault(),practice() ? "" : notice()].filter(Boolean).join(" "), fast: fast(),
      auto: () => batch(() => { fx.quiet(); fast.set(!fast()); selection.set(empty); panel.set(null); }),
    });
  }
  function backdrop() {
    const { width, height } = windowSize();
    if ((screen()==="table" && view()?.prompt?.kind!=="draft") || screen()==="gallery")
      return <Image src={table} class="absolute inset-0 w-full h-full object-cover" />;
    if (screen()!=="title")
      return <Image src={width<height?lanterns:pavilion} class="absolute inset-0 w-full h-full"
        style={{objectFit:"fill"}} />;
    return <>
      {banquetScene(width,height,air.phase,fx.motion())}
      {width<height && <View class="absolute inset-0" style={{pointerEvents:"none",
        backgroundImage:"linear-gradient(180deg,#200b0900 36%,#200b09 61%,#130906 100%)"}}/>}
    </>;
  }
  const placement = (isTitle: boolean) => {
    const { width, height } = windowSize();
    const portrait = width < height;
    const size = isTitle ? Math.min(width*(portrait ? .61:.28),height*(portrait ? .36:.48))
      : Math.min(width*(portrait ? .41:.186),height*(portrait ? .26:.39));
    const center = portrait ? (isTitle ? .57:.804) : (isTitle ? .32:.696);
    const tall = size*(isTitle ? .60:1.02);
    return { width:size,height:tall,left:width*(portrait ? .5:.818)-size/2,
      top:height*center-tall/2,opacity:pressed()&&!isTitle ? .85:1 };
  };
  return (
    <View class="flex-1 overflow-hidden bg-[#200b09]">
      {backdrop()}
      <View class="flex-1" style={{ paddingTop: safeArea().top, paddingBottom: safeArea().bottom,
        paddingLeft: safeArea().left, paddingRight: safeArea().right }}>
        <View class="flex-1" style={{pointerEvents:order.visible()?"none":"auto"}}>
          {content()}
        </View>
        {order.visible() && order.dialog(windowSize().width-safeArea().left-safeArea().right,
          windowSize().height-safeArea().top-safeArea().bottom)}
      </View>
    </View>
  );
}

mount(App);
