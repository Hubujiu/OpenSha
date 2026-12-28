import type {VoiceTicket,pilotSpeech} from "./hero-voice.ts";

export type VoiceCallbacks = {playing:()=>void;end:()=>void;error:()=>void};
type Host = {play:()=>Promise<unknown>;dispose:()=>void};
type Queue=Pick<ReturnType<typeof pilotSpeech>,"take"|"finish"|"isCurrent"|"stop">;
export type PlaybackReceipt = Readonly<{
  ticket:VoiceTicket;
  stage:"request"|"accepted"|"playing"|"ended"|"error"|"cancelled";
  // Only a host's explicit playing callback may set this flag.
  started:boolean;
  subtitle?:string;
}>;

// One host per ticket. Non-playing acknowledgments never display a subtitle
// and do not establish actual playback. A stale callback cannot touch another ticket.
export function voicePlayback(queue:Queue,open:(ticket:VoiceTicket,callbacks:VoiceCallbacks)=>Host,
  enabled:()=>boolean,report:(receipt:PlaybackReceipt)=>void){
  type Session={ticket:VoiceTicket;host?:Host;started:boolean};
  let active:Session|undefined;
  const live=(s:Session)=>active===s && queue.isCurrent(s.ticket);
  function note(s:Session,stage:PlaybackReceipt["stage"]){
    report({ticket:s.ticket,stage,started:s.started,
      ...(stage==="playing"?{subtitle:s.ticket.clip.subtitle}:{})});
  }
  function finish(s:Session,stage:"ended"|"error"|"cancelled"){
    if(!live(s))return;
    active=undefined;queue.finish(s.ticket);
    note(s,stage);
    s.host?.dispose();
    pump();
  }
  function stop(){
    const old=active;
    queue.stop();
    active=undefined;
    if(old){note(old,"cancelled");old.host?.dispose()}
  }
  function pump(){
    if(active || !enabled())return;
    const ticket=queue.take();
    if(!ticket)return;
    const s:Session={ticket,started:false};
    active=s;
    try{
      const host=open(ticket,{
        playing(){
          if(!live(s)||!enabled()||s.started)return;
          s.started=true;note(s,"playing");
        },
        end:()=>finish(s,"ended"),error:()=>finish(s,"error"),
      });
      if(!live(s)){host.dispose();return}
      s.host=host;
      if(!enabled()){stop();return}
      note(s,"request");
      void host.play().then(()=>{if(live(s)&&!s.started)note(s,"accepted")},()=>finish(s,"error"));
    }catch{finish(s,"error")}
  }
  return {pump,stop};
}
