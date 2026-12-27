// Standard Web host, separate from NSH's App/UI. Its callbacks are evidence of
// HTML media playback on this host, not a physical-device listening claim.
export function webVoiceHost({subtitleNode,AudioClass=globalThis.Audio,url=globalThis.URL,clock=()=>performance.now()}){
  if(!subtitleNode||typeof AudioClass!=="function"||typeof url?.createObjectURL!=="function")throw Error("Web media host unavailable");
  return {kind:"web-media",now:clock,showSubtitle(s){subtitleNode.textContent=s;},readSubtitle(){return subtitleNode.textContent??"";},clearSubtitle(){subtitleNode.textContent="";},
    async prepare(asset,{started,ended,error}){
      const source=url.createObjectURL(new Blob([asset.bytes],{type:"audio/wav"}));
      let el;
      try{el=new AudioClass(source);}catch(e){url.revokeObjectURL(source);throw e;}
      let disposed=false,stopped=false;
      const play=()=>{if(!disposed&&!stopped)started();};
      const end=()=>{if(!disposed&&!stopped)ended({mediaMs:el.currentTime*1000});};
      const onError=()=>{if(!disposed&&!stopped)error();};
      // play() fulfilling is NOT a playing callback. A blocked autoplay or
      // load failure must never be marked played.
      el.addEventListener("playing",play);el.addEventListener("ended",end);el.addEventListener("error",onError);
      function stop(){
        if(stopped)return;stopped=true;
        el.removeEventListener("playing",play);el.removeEventListener("ended",end);el.removeEventListener("error",onError);
        el.pause();
      }
      function dispose(){if(disposed)return;disposed=true;try{stop();el.removeAttribute("src");el.load();}finally{url.revokeObjectURL(source);}}
      return {play(){if(stopped||disposed)throw Error("disposed audio");return el.play();},stop,dispose};
    }};
}
