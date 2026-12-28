import type {Game,Player} from "../engine/model.ts";
import {returnGifts} from "../engine/atomic/gifts.ts";
import {endChoices} from "../engine/atomic/records.ts";
import {offerExchange} from "../engine/atomic/sets.ts";
import {atEnd} from "../engine/atomic/sequences.ts";
import {openMeters} from "../engine/atomic/claims.ts";
import {offerPhasePlan,offerSettlement} from "../engine/atomic/phase-costs.ts";
import {stagedPhase} from "../engine/atomic/staged.ts";

type Handler=(g:Game,p:Player)=>void;
export const phaseHooks:Record<"opening"|"closing",readonly Handler[]>={
  opening:[
    openMeters,
    offerPhasePlan
  ],
  closing:[
    returnGifts,
    offerSettlement,
    (g,p)=>stagedPhase(g,p,"end"),
    endChoices,
    offerExchange,
    atEnd
  ]
};
