import type {Game,Player} from "../engine/model.ts";
import {guoEnd} from "../engine/abilities/guo-pilot.ts";
import {offerQianShield} from "../engine/abilities/h2-qian.ts";
import {offerJun} from "../engine/abilities/sima-pilot.ts";
import {caiStep} from "../engine/abilities/cai-pilot.ts";
import {mouCaoOpening} from "../engine/abilities/h4b-mou-cao.ts";
import {xiaOffer,xiaRecover} from "../engine/abilities/h4b-xia.ts";
import {pilotPhase} from "../engine/abilities/pilot-windows.ts";

type Handler=(g:Game,p:Player)=>void;
export const phaseHooks:Record<"opening"|"closing",readonly Handler[]>={
  opening:[
    g=>{if(g.turn.number===1)mouCaoOpening(g)},
    xiaOffer
  ],
  closing:[
    guoEnd,
    xiaRecover,
    (g,p)=>pilotPhase(g,p,"end"),
    offerQianShield,
    offerJun,
    (g,p)=>{if(g.cai?.actor===p.seat)caiStep(g,{kind:"cai",stage:"recall"})}
  ]
};
