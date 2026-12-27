import {restore,encode} from "../../engine/match.ts";
export function requireSupportedReplay(scenario,save){
 const m=restore(scenario,save);
 if(encode(m)!==save)throw Error("Noncanonical unified save");
 if(m.state.wangHolds?.length)throw Error("Unified scope HOLD: "+m.state.wangHolds[0].reason);
 if(!m.state.result)throw Error("Unified scope pending");
 return m; // supported-only replay; not formal hero or production acceptance
}
