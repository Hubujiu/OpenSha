import type {SequenceProgram} from "../engine/skill-dsl/sequences.ts";

// Current classic skill revisions 27440 and 27441. Continuations are bound to
// the rescue stack or the numbered play, never to a translated prompt.
export const skillSequences=[
  {id:1800001,versionKey:"msgs-3807-classic",key:"msgs-3807-classic/sk-3808",title:"陈情",
    sequence:"intervention",at:"dying",limit:"round",
    helper:["living","exceptOwnerPatient","选择协助者","放弃"],
    grant:["draw",4,"draw"],price:["discard","owned","takeable",4,"弃牌","discard"],
    rescue:["allSuitsDistinct","useVirtual","桃","peach"]},
  {id:1800002,versionKey:"msgs-3807-classic",key:"msgs-3807-classic/sk-3809",title:"默识",
    sequence:"repeat",at:"end",record:["ownPlay","firstNames",["基本","锦囊"]],
    declare:["hand","ordered","optional","preserveAttackQuota","使用牌"],
    cues:["first","second"]},
] as const satisfies readonly SequenceProgram[];
