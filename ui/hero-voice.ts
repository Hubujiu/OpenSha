// Presentation-only contract. Adapt *committed public* engine events here;
// never derive a version, skill ID or source from a display name or hidden state.
export type VoiceAddress = Readonly<{
  versionKey: string;
  sourceId: string;
  branchId: string;
} & ({ kind: "skill"; skillId: string } |
  { kind: "intro" | "death" | "win" | "loss" | "draw" })>;

export type VoiceAsset = Readonly<{
  address: VoiceAddress;
  take: number;
  audio: string;
  subtitle: string;
  approved: boolean;
}>;

export type VoiceEvent = Readonly<{
  matchId: string;
  seq: number;
  committed: boolean;
  visibility: "public" | "private";
  // Absent unless the identity and event source are publicly confirmed.
  address?: VoiceAddress;
}>;

const token = (s: unknown): s is string =>
  typeof s === "string" && /^[a-zA-Z0-9][a-zA-Z0-9_.:-]*$/.test(s);
const version = (s: unknown): s is string =>
  typeof s === "string" && /^msgs-[1-9][0-9]*-[a-z0-9][a-z0-9-]*$/.test(s);
function key(a: VoiceAddress | undefined): string | undefined {
  if (!a || !version(a.versionKey) || !token(a.sourceId) || !token(a.branchId)) return;
  if (a.kind === "skill") {
    if (!token(a.skillId)) return;
    return JSON.stringify([a.versionKey,a.sourceId,a.kind,a.skillId,a.branchId]);
  }
  if (["intro","death","win","loss","draw"].includes(a.kind))
    return JSON.stringify([a.versionKey,a.sourceId,a.kind,a.branchId]);
}
export type VoiceClip = Readonly<{ audio: string; subtitle: string; take: number }>;
export function voiceCatalog(assets: readonly VoiceAsset[]) {
  const clips = new Map<string, VoiceClip>();
  const seen = new Set<string>();
  for (const asset of assets) {
    if (asset.approved !== true) continue;
    const id = key(asset.address);
    if (!id || !Number.isSafeInteger(asset.take) || asset.take < 1 ||
        !asset.audio.trim() || !asset.subtitle.trim())
      throw new Error("Invalid approved hero voice asset");
    const takeKey = JSON.stringify([id,asset.take]);
    if (seen.has(takeKey)) throw new Error("Duplicate hero voice take");
    seen.add(takeKey);
    const existing = clips.get(id);
    // Deterministic smallest take; selection policy can be extended later.
    if (!existing || asset.take < existing.take)
      clips.set(id,Object.freeze({audio:asset.audio,subtitle:asset.subtitle,take:asset.take}));
  }
  return (event: VoiceEvent): VoiceClip | undefined => {
    if (event.committed !== true || event.visibility !== "public" || !event.matchId ||
        !Number.isSafeInteger(event.seq) || event.seq < 1) return;
    const id = key(event.address);
    return id === undefined ? undefined : clips.get(id);
  };
}

export type VoiceTicket = Readonly<{
  matchId: string;
  seq: number;
  clip: VoiceClip;
}>;

// Pull one ticket at a time. Platform code calls isCurrent *after* async
// loading and before playing/showing subtitles, and finish on end/failure.
// On mute/exit/restore it must also stop already-playing device audio.
export function heroVoiceQueue(assets: readonly VoiceAsset[], capacity = 160) {
  if (!Number.isSafeInteger(capacity) || capacity < 1) throw new Error("Invalid voice capacity");
  const resolve = voiceCatalog(assets);
  let matchId: string | undefined;
  let cursor = 0, muted = false;
  let current: VoiceTicket | undefined;
  const pending: VoiceTicket[] = [];
  function clear() { pending.length = 0; current = undefined }
  function reset(id: string, afterSeq = 0) {
    if (!id || !Number.isSafeInteger(afterSeq) || afterSeq < 0) throw new Error("Invalid voice match");
    clear();matchId = id;cursor = afterSeq;
  }
  function exit() { clear();matchId = undefined;cursor = 0 }
  function setMuted(value: boolean) {
    muted = value;
    if (muted) clear();
  }
  function observe(events: readonly VoiceEvent[]) {
    // Callers supply an ascending committed event stream or sliding window.
    // Reordering past the watermark is deliberately not replayed.
    for (const event of events) {
      if (matchId === undefined || event.matchId !== matchId || event.committed !== true ||
          !Number.isSafeInteger(event.seq) || event.seq <= cursor) continue;
      cursor = event.seq;
      if (muted || pending.length >= capacity) continue;
      const clip = resolve(event);
      if (clip) pending.push(Object.freeze({matchId,seq:event.seq,clip}));
    }
  }
  function take(): VoiceTicket | undefined {
    if (muted || current) return;
    current = pending.shift();
    return current;
  }
  function isCurrent(ticket: VoiceTicket) { return current === ticket }
  function finish(ticket: VoiceTicket) { if (isCurrent(ticket)) current = undefined }
  return { reset,exit,setMuted,observe,take,isCurrent,finish };
}

// Consume committed Perspective events only. No player, hand, scenario or
// draft lookup. Reset the queue to the restored event watermark before observe.
export function publicVoiceEvents(matchId:string,events:readonly import("../engine/model.ts").GameEvent[]):VoiceEvent[]{
  return events.map(event=>({
    matchId,seq:event.seq,committed:true,visibility:"public",
    ...(event.type==="skill" && event.origin ? {address:{kind:"skill" as const,...event.origin}}:{}),
  }));
}

// The build contains no reviewed pilot recordings. Do not register audition
// paths, generic card calls, or captions as proof of a playable recording.
export const approvedPilotVoices:readonly VoiceAsset[]=Object.freeze([]);

export function pilotSpeech(){
  const queue=heroVoiceQueue(approvedPilotVoices);
  const catalog=voiceCatalog(approvedPilotVoices);
  let match="",cursor=0;
  function reset(id:string,after:number){
    match=id;cursor=after;
    queue.reset(id,after);
  }
  function observe(v:Pick<import("../engine/view.ts").Perspective,"events"|"players">,after:number){
    const accepted:VoiceEvent[]=[];
    if(!match)return [];
    const delta=v.events.filter(e=>e.seq>Math.max(after,cursor));
    for(const event of delta){
      cursor=event.seq;
      if(event.type!=="skill" || !event.origin)continue;
      const {versionKey,skillId,sourceId}=event.origin;
      const p=v.players[event.actor];
      if(!p || p.concealed || p.general?.versionKey!==versionKey)continue;
      const printed=sourceId==="printed" && p.general.skills.includes(versionKey+"/"+skillId);
      const awakened=versionKey==="msgs-263-classic" && skillId==="sk-273" && sourceId==="sk-265" &&
        p.general.skills.includes(versionKey+"/"+sourceId) && p.spent?.includes(versionKey+"/"+sourceId);
      const returned=versionKey==="msgs-3004-classic" && skillId==="sk-3007" && sourceId==="derived" &&
        p.general.skills.includes(versionKey+"/sk-3642") && p.spent?.includes(versionKey+"/sk-3642");
      if(!printed && !awakened && !returned)continue;
      accepted.push(...publicVoiceEvents(match,[event]));
    }
    queue.observe(accepted);
    return accepted.map(e=>({seq:e.seq,address:e.address!,available:!!catalog(e)}));
  }
  function stop(){queue.exit();match="";cursor=0}
  return {reset,observe,stop,take:queue.take,finish:queue.finish,isCurrent:queue.isCurrent};
}
