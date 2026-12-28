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
  address: VoiceAddress;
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
      if (clip) pending.push(Object.freeze({matchId,seq:event.seq,clip,address:Object.freeze({...event.address!})}));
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
export type ApprovedVoiceAsset = VoiceAsset & Readonly<{
  audioSha256:string;subtitleSha256:string;permissionReceipt:string;
}>;
export const approvedPilotVoices:readonly ApprovedVoiceAsset[]=Object.freeze([]);
function approvedRecordings(){
  return approvedPilotVoices.filter(a=>a.approved===true &&
    /^[a-f0-9]{64}$/.test(a.audioSha256) && /^[a-f0-9]{64}$/.test(a.subtitleSha256) &&
    a.permissionReceipt.trim().length>0);
}

// Only engine-produced exact source tuples are supported. A generic "granted"
 // claim or a name match cannot validate a new grant/derivation.
function committedAddress(v:Pick<import("../engine/view.ts").Perspective,"players"|"viewer"|"result"|"winners"|"prompt">,
  event:import("../engine/model.ts").GameEvent):VoiceAddress|undefined{
  if(event.type==="skill" && event.origin){
    const {versionKey,skillId,sourceId}=event.origin;
    const p=v.players[event.actor];
    if(!p || p.concealed || p.general?.versionKey!==versionKey)return;
    // Qingce can only be granted by this version's completed Hongju.
    if(versionKey==="msgs-3120-classic" && skillId==="sk-3123"){
      const grant=versionKey+"/sk-3122";
      if(sourceId!=="sk-3122" || event.origin.branchId!=="base" || "kind" in event.origin ||
        p.seat!==event.actor || p.partner || v.prompt?.kind==="draft" ||
        !p.general.skills.includes(grant) || !p.spent?.includes(grant))return;
      return {kind:"skill",versionKey,skillId,sourceId,branchId:"base"};
    }
    const printed=sourceId==="printed" && p.general.skills.includes(versionKey+"/"+skillId);
    const granted=sourceId==="sk-265" && versionKey==="msgs-263-classic" && skillId==="sk-273" &&
      p.general.skills.includes(versionKey+"/"+sourceId) && p.spent?.includes(versionKey+"/"+sourceId);
    // Latest I publishes the consumed Fanxiang marker as an additional guard.
    // Require both the exact origin and that public awakening marker.
    const derived=sourceId==="derived" && versionKey==="msgs-3004-classic" &&
      skillId==="sk-3007" && event.origin.branchId==="base" &&
      p.general.skills.includes(versionKey+"/sk-3642") && p.spent?.includes(versionKey+"/sk-3642");
    if(printed || granted || derived)return {kind:"skill",...event.origin};
    return;
  }
  if(event.type!=="selected" && event.type!=="death" && event.type!=="result")return;
  if(!event.voiceOrigins)return;
  const actor=event.type==="death"?event.actor:v.viewer;
  const entries=event.voiceOrigins.filter(o=>o.actor===actor);
  if(entries.length!==1)return;
  const {actor:_,...address}=entries[0];
  const p=v.players[actor];
  if(!p || p.concealed || p.partner || p.general?.versionKey!==address.versionKey ||
    address.sourceId!=="hero" || address.branchId!=="base")return;
  const expected=event.type==="death"?(p.life==="dead"?"death":undefined):
    event.type==="selected"?(v.prompt?.kind!=="draft"?"intro":undefined):
    event.type==="result" && v.result===event.winner?(v.result==="draw"?"draw":v.winners.includes(actor)?"win":"loss"):undefined;
  return address.kind===expected?address:undefined;
}
export function pilotSpeech(assets:readonly VoiceAsset[]=approvedRecordings()){
  const queue=heroVoiceQueue(assets);
  const catalog=voiceCatalog(assets);
  let match="",cursor=0;
  function reset(id:string,after:number){
    match=id;cursor=after;
    queue.reset(id,after);
  }
  function observe(v:Pick<import("../engine/view.ts").Perspective,"events"|"players"|"viewer"|"result"|"winners"|"prompt">,after:number){
    const accepted:VoiceEvent[]=[];
    if(!match)return [];
    const delta=v.events.filter(e=>e.seq>Math.max(after,cursor));
    for(const event of delta){
      cursor=event.seq;
      const address=committedAddress(v,event);
      if(address)accepted.push({matchId:match,seq:event.seq,committed:true,visibility:"public",address});
    }
    queue.observe(accepted);
    return accepted.map(e=>({seq:e.seq,address:e.address!,available:!!catalog(e)}));
  }
  function stop(){queue.exit();match="";cursor=0}
  return {reset,observe,stop,take:queue.take,finish:queue.finish,isCurrent:queue.isCurrent};
}
