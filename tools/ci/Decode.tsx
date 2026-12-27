import { Text, View, Sound, signal, mount } from "nsh";
import { clips } from "../../art/clips.ts";
import { voices, foley } from "../../art/score.ts";

function Main() {
  const message=signal("START");
  async function decode(){
    if(!(await Sound.available())) throw Error("Audio device unavailable");
    const assets=[...Object.values(clips),...Object.values(voices),...Object.values(foley)];
    for(const file of assets) {
      const clip=await Sound.load(file);
      try {
        if(!(0<clip.duration && clip.duration<=2.15)) throw Error(file+" duration "+clip.duration);
      } finally {
        clip.dispose();
      }
    }
    message.set("OK "+assets.length);
  }
  return <View class="flex-1 items-center justify-center">
    <View role="button" onPress={()=>void decode().catch(e=>message.set(String(e)))}>
      <Text>{message()}</Text>
    </View>
  </View>;
}
mount(Main);
