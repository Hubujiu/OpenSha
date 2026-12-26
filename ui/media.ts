import { AnimatedValue, Easing, Sound, Storage, batch, cleanup, effect, lifecycle, platform, signal } from "nsh";
import { clips } from "../art/clips.ts";
import type { Clip } from "../art/clips.ts";
import type { Cue } from "./feedback.ts";

export const MEDIA_KEY = "opensha.presentation.v1";
export type Media = ReturnType<typeof media>;

// One local player for the app. Only load a clip when requested, and never
// replay an old promise after mute, backgrounding, fast-forward, or exit.
export function media() {
  const sound = signal(true), motion = signal(true);
  const pulse = new AnimatedValue(1), lift = new AnimatedValue(1);
  const cue = signal<Cue | undefined>(undefined);
  const preferencesReady = signal(false);
  const bank = new Map<Clip, Sound>();
  const pending = new Map<Clip, Promise<Sound | null>>();
  let revision = 0, request = 0, disposed = false, failed = false;
  let writes = Promise.resolve();
  void Storage.getItem(MEDIA_KEY).then(value=>{
    if(value && !revision && !disposed && /^[01]{2}$/.test(value)){
      batch(()=>{ sound.set(value[0]==="1"); motion.set(value[1]==="1"); });
    }
  }).catch(()=>{}).finally(()=>{ if(!disposed)preferencesReady.set(true) });
  function persist(){
    revision++;
    const value=(sound()?"1":"0")+(motion()?"1":"0");
    writes=writes.then(()=>Storage.setItem(MEDIA_KEY,value)).catch(()=>{});
  }
  function stopAudio() {
    request++;
    for(const clip of bank.values()) clip.stop();
  }
  function still() {
    pulse.set(1); lift.set(1); cue.set(undefined);
  }
  function quiet(){stopAudio();still()}
  function stopAll(){
    quiet();
    for(const clip of bank.values())clip.dispose();
    bank.clear();
  }
  let primed=false;
  effect(()=>{
    const life=lifecycle();
    if(life==="background") { stopAll(); primed=false; return; }
    // NSH on Windows opens XAudio2 in the first play. Prime it silently
    // on the static title, after saved settings AND an active window.
    if(platform.name==="windows" && life==="active" && preferencesReady() && sound() && !primed){
      primed=true;
      listen("flick",1,0);
    }
  });
  cleanup(()=>{ disposed=true;stopAll(); });
  function listen(id: Clip, speed=1, volume=.56){
    if (!sound() || lifecycle()==="background" || disposed) return;
    const token=++request;
    function play(clip:Sound|null) {
      if(!clip || token!==request || disposed) return;
      clip.stop();
      clip.play({volume,rate:speed});
    }
    const ready=bank.get(id);
    if(ready){play(ready);return}
    let loading=pending.get(id);
    if(!loading) {
      loading=Sound.load(clips[id]).then(clip=>{
        if (disposed || lifecycle()==="background" || !sound()) {clip.dispose();return null}
        bank.set(id,clip);
        return clip;
      }).catch(()=>{
        if(!failed){console.warn("OpenSha: 本机暂不能播放短音效");failed=true}
        return null;
      }).finally(()=>{pending.delete(id)});
      pending.set(id,loading);
    }
    void loading.then(play);
  }
  function select(raise: boolean){
    listen("flick",raise?1.13:.86,.30);
    if(!motion() || !raise) return;
    lift.set(0);
    void lift.timing(1,{duration:155,easing:Easing.out(Easing.cubic)});
  }
  function show(next:Cue | undefined, length=760) {
    if(!next || lifecycle()==="background" || disposed)return;
    listen(next.sound,next.speed,next.sound==="flick"?.26:.57);
    if(!motion())return;
    cue.set(next);
    pulse.set(0);
    void pulse.timing(1,{duration:length,frameRate:60,easing:Easing.linear});
  }
  return {
    sound,motion,pulse,lift,cue,show,select,listen,quiet,
    toggleSound(){
      sound.set(!sound());
      if(sound()) listen("jade",1.03,.46);
      else stopAudio();
      persist();
    },
    toggleMotion(){
      motion.set(!motion());
      if(!motion())still();
      persist();
    }
  };
}
