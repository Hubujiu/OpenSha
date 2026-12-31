// The NSH headless speaker decodes only WAV. Exercise the real gallery,
// media policy and two bounded banks here with an instrumented loader.
// Native MP3 decoding is verified independently on Web and Windows.
import { mount,signal,Text,View } from "nsh";
import { voices } from "../art/released.ts";
import { media } from "../ui/media.ts";
import { gallery } from "../ui/gallery.tsx";

function Audit(){
  const voiceFiles=new Set(Object.values(voices));
  const called=new Set<string>();
  const calls=signal(0),unique=signal(0),live=signal(0),peak=signal(0),played=signal(0),voiced=signal(0);
  const fx=media(async source=>{
    let disposed=false;
    const voice=voiceFiles.has(source);
    live.set(live()+1);
    if(voice)voiced.set(voiced()+1);
    peak.set(Math.max(peak(),live()));
    return {
      play(){
        if(disposed)throw Error("Stale sound");
        played.set(played()+1);
        if(voice){
          calls.set(calls()+1);
          called.add(source);
          unique.set(called.size);
        }
      },
      stop(){if(disposed)throw Error("Stopped a disposed sound")},
      dispose(){
        if(disposed)throw Error("Repeated release");
        disposed=true;
        live.set(live()-1);
        if(voice)voiced.set(voiced()-1);
      },
    };
  });
  const book=gallery(fx);
  return <View class="flex-1">
    <Text testID="counters">{[calls(),unique(),live(),peak(),played(),voiced()].join(" / ")}</Text>
    {book.page(1140,735,()=>{})}
  </View>;
}
mount(Audit);
