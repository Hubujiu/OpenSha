// WebAudio adapter: decoded signal checks and actual graph lifecycle.
// Not speech recognition, subjective listening, a device-output check, or a rights grant.
function createWebAudioAdapter(context){
 if(!context||typeof context.decodeAudioData!=="function")throw Error("AudioContext required");
 return {async prepare(bytes){
   const copy=bytes instanceof ArrayBuffer?bytes.slice(0):bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength);
   let decoded=await context.decodeAudioData(copy);
   let sum=0,peak=0,clipped=0,total=0;
   for(let c=0;c<decoded.numberOfChannels;c++){const data=decoded.getChannelData(c);for(const v of data){const a=Math.abs(v);sum+=v*v;peak=Math.max(peak,a);clipped+=Number(a>=0.999);total++;}}
   const metrics={duration:decoded.duration,sampleRate:decoded.sampleRate,channels:decoded.numberOfChannels,frames:decoded.length,rms:Math.sqrt(sum/total),peak,clippedFraction:clipped/total};
   let used=false;
   function play(){
    if(used||!decoded)throw Error("Prepared audio handle already used");used=true;
    let resolveStart,resolveEnd,settledStart=false,settledEnd=false,cancelled=false,source=null,analyser=null,timer=null,scheduled=0;
    const started=new Promise(r=>resolveStart=r),ended=new Promise(r=>resolveEnd=r);
    const settleStart=(value)=>{if(!settledStart){settledStart=true;resolveStart(value);}};
    const finish=status=>{if(settledEnd)return;settledEnd=true;if(timer!==null)clearInterval(timer);try{source?.disconnect();analyser?.disconnect();}catch{}settleStart({status:"not-started"});resolveEnd({status,graphElapsed:scheduled?Math.max(0,context.currentTime-scheduled):0});};
    (async()=>{
      try{
        if(context.state!=="running")await context.resume();
        if(cancelled){finish("cancelled");return;}
        source=context.createBufferSource();analyser=context.createAnalyser();analyser.fftSize=256;source.buffer=decoded;
        source.connect(analyser);analyser.connect(context.destination);scheduled=context.currentTime;source.onended=()=>finish(cancelled?"cancelled":"ended");source.start();
        const signal=new Float32Array(analyser.fftSize);
        timer=setInterval(()=>{if(settledEnd)return;if(cancelled){finish("cancelled");return;}
         analyser.getFloatTimeDomainData(signal);
         if(context.currentTime>scheduled&&signal.some(v=>Math.abs(v)>0.0001))settleStart({status:"started",graphElapsed:context.currentTime-scheduled});
        },8);
      }catch{finish("failed");}
    })();
    return {started,ended,stop(){
     if(settledEnd||cancelled)return;
     cancelled=true;
     if(source)try{source.stop();}catch{finish("cancelled");}
     else finish("cancelled");
    }};
   }
   return {metrics,observationKind:"web-audio-graph",play,dispose(){decoded=null;}};
 }};
}
if(typeof module!=="undefined")module.exports={createWebAudioAdapter};
