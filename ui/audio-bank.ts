/** Decoding is supplied by the platform. Requests keep only one
 * not-yet-started successor when all the loader slots are occupied. */
export interface Sample {
  play(options:{rate:number;volume:number}):void;
  stop():void;
  dispose():void;
}
export type Load=(source:string)=>Promise<Sample>;
// Each channel has its own cancellation token. A slow decode never speaks
// over a newer card or resurrects sound after mute / exit / background.
export function channel(capacity:number, load:Load) {
  let queued:(()=>void)|undefined;
  const bank = new Map<string, Sample>();
  const pending = new Map<string, Promise<Sample|null>>();
  let epoch=0, request=0, failed=false;
  function stop(){
    request++;queued=undefined;
    for(const clip of bank.values()) clip.stop();
  }
  function release(){
    stop();epoch++;
    for(const clip of bank.values())clip.dispose();
    bank.clear();pending.clear();
  }
  function play(src:string, rate:number, volume:number){
    queued=undefined;
    const ticket=++request, generation=epoch;
    function start(clip:Sample|null){
      if(!clip || ticket!==request || generation!==epoch || bank.get(src)!==clip)return;
      bank.delete(src);bank.set(src,clip);
      clip.stop();clip.play({rate,volume});
    }
    const ready=bank.get(src);
    if(ready){start(ready);return}
    let wait=pending.get(src);
    if(!wait){
      if(pending.size>=capacity){queued=()=>play(src,rate,volume);return}
      wait=load(src).then(clip=>{
        if(epoch!==generation){clip.dispose();return null}
        if(bank.size>=capacity){
          const oldest=bank.keys().next().value!;
          bank.get(oldest)!.dispose();bank.delete(oldest);
        }
        bank.set(src,clip);
        return clip;
      }).catch(()=>{
        if(!failed){console.warn("OpenSha: 本机暂不能播放短音效");failed=true}
        return null;
      }).finally(()=>{
        if(epoch===generation){
          pending.delete(src);
          queued?.();
        }
      });
      pending.set(src,wait);
    }
    void wait.then(start);
  }
  return {play,stop,release};
}
