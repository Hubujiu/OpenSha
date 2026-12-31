import {pilotSpeech} from "./hero-voice.ts";
import {voicePlayback} from "./voice-playback.ts";
import type {PlaybackReceipt} from "./voice-playback.ts";
import {voiceMode} from "../engine/voice-origin.ts";
import type {Perspective} from "../engine/view.ts";
import { AnimatedValue, AudioPlayer, Easing, Sound, Storage, batch, cleanup, effect, lifecycle, signal } from "nsh";
import { channel } from "./audio-bank.ts";
import type { Load } from "./audio-bank.ts";
import { clips } from "../art/clips.ts";
import { foley, voices } from "../art/released.ts";
import river from "../art/music/river.mp3";
import march from "../art/music/march.mp3";
import type { Clip, Cue } from "./feedback.ts";

export const MEDIA_KEY = "opensha.presentation.v1";
export type Media = ReturnType<typeof media>;
const samples = {...clips,...foley};

export function media(load:Load=src=>Sound.load(src)) {
  const sound=signal(true), motion=signal(true), music=signal(true), voice=signal(true);
  const pulse=new AnimatedValue(1), lift=new AnimatedValue(1);
  const cue=signal<Cue | undefined>(undefined);
  const ready=signal(false), battle=signal(false);
  const fx=channel(10,load), speech=channel(4,load);
  let revision=0, disposed=false;
  let writes=Promise.resolve();
  void Storage.getItem(MEDIA_KEY).then(value=>{
    if(value && !revision && !disposed && /^[01]{2}([01]{2})?$/.test(value)){
      batch(()=>{
        sound.set(value[0]==="1");motion.set(value[1]==="1");
        music.set(value[2]!=="0");voice.set(value[3]!=="0");
      });
    }
  }).catch(()=>{}).finally(()=>{ if(!disposed)ready.set(true) });
  function persist(){
    revision++;
    const value=[sound(),motion(),music(),voice()].map(n=>n?"1":"0").join("");
    writes=writes.then(()=>Storage.setItem(MEDIA_KEY,value)).catch(()=>{});
  }
  function still() { pulse.set(1);lift.set(1);cue.set(undefined) }
  let activePilot="",pilotGeneration=0;
  const pilot=pilotSpeech();
  const voiceReceipt=signal<PlaybackReceipt|undefined>(undefined);
  const playback=voicePlayback(pilot,(ticket,callbacks)=>{
    const clip=new AudioPlayer(ticket.clip.audio,{volume:.78});
    // NSH exposes end/error and a play request promise here, not a verified
    // audible-start callback. Do not synthesize "playing" or subtitles.
    clip.on("end",callbacks.end);
    clip.on("error",callbacks.error);
    return {play:()=>clip.play(),dispose:()=>clip.dispose()};
  },()=>audible()&&voice(),value=>voiceReceipt.set(value));
  function stopPilot(){
    playback.stop();activePilot="";voiceReceipt.set(undefined);
  }
  function heroEvents(v:Perspective,after:number){
    if(!audible() || !voice()){stopPilot();return}
    if(!voiceMode(v.scenario)){stopPilot();return}
    if(activePilot!==v.scenario.id){
      stopPilot();
      pilot.reset(v.scenario.id+":"+(++pilotGeneration),after);
      activePilot=v.scenario.id;
    }
    pilot.observe(v,after);
    playback.pump();
  }
  function quiet(){fx.stop();speech.stop();stopPilot();still()}
  function audible(){return ready() && sound() && lifecycle()==="active" && !disposed}
  let player:AudioPlayer | undefined, source="";
  function close(){
    const old=player;player=undefined;source="";
    old?.dispose();
  }
  // The web may decline autoplay until the first gesture. Retry from
  // launch in that case, without using a timer or opening a second stream.
  function score(){
    if(!audible() || !music()){close();return}
    const track=battle()?march:river;
    if(player && source===track)return;
    close();
    try {
      const stream=new AudioPlayer(track,{loop:true,volume:battle()?.23:.34});
      player=stream;source=track;
      void stream.play().catch(()=>{if(player===stream)close()});
    } catch {close()}
  }
  effect(()=>{
    if(!audible() || !voice())stopPilot();
    if(!audible()){fx.release();speech.release()}
    else if(!voice())speech.release();
    score();
  });
  effect(()=>{if(lifecycle()!=="active")still()});
  cleanup(()=>{disposed=true;stopPilot();fx.release();speech.release();close()});
  function listen(id:Clip, speed=1, volume=.56){
    if(audible())fx.play(samples[id],speed,volume);
  }
  function select(raise:boolean){
    listen("flick",raise?1.13:.86,.30);
    if(!motion() || !raise)return;
    lift.set(0);
    void lift.timing(1,{duration:155,easing:Easing.out(Easing.cubic)});
  }
  function show(next:Cue | undefined, length=760) {
    if(!next || lifecycle()!=="active" || disposed)return;
    const call=next.call && Object.hasOwn(voices,next.call)?voices[next.call]:undefined;
    listen(next.sound,next.speed,next.sound==="flick"?.26:call && voice()?.37:.57);
    if(next.call && audible() && voice()){
      speech.stop();
      if(call)speech.play(call,1,.78);
    }
    if(!motion())return;
    cue.set(next);pulse.set(0);
    void pulse.timing(1,{duration:length,frameRate:60,easing:Easing.linear});
  }
  return {
    heroEvents,stopPilot,voiceReceipt,sound,motion,music,voice,pulse,lift,cue,show,select,listen,quiet,score,battle:battle.set,
    toggleSound(){
      sound.set(!sound());
      if(sound())listen("jade",1.03,.46);
      persist();
    },
    toggleMotion(){
      motion.set(!motion());
      if(!motion())still();
      persist();
    },
    toggleVoice(){voice.set(!voice());persist()},
    toggleMusic(){music.set(!music());persist()}
  };
}
