import type {Game,Player,Option} from "../model.ts";
import {phases} from "../model.ts";
import {xiaHero,shensu,zhengzi,xiaOptions,xiaOverlap,xiaSkip,xiaFaces} from "./h4b-xia-binding.ts";
import {owner,publish,ballot} from "./pilot-contract.ts";
import {canDuel,publicName} from "../rules.ts";
import {targetOption} from "./jobs.ts";
import {emit} from "../zones.ts";
import {statusChange} from "../status.ts";
import {heal} from "../damage.ts";
export type XiaStep={kind:"xia";actor:number}&(
 {stage:"plan";mask:number}|{stage:"next"}|{stage:"slash";target:number;face:number}|{stage:"recover"});
const eligible=(g:Game,p:Player,previous:number|null=null)=>g.players.filter(t=>t!==p&&t.seat!==previous&&canDuel(t));
const labels=["判定+摸牌","摸牌+出牌","出牌+弃牌"];
export function xiaOffer(g:Game,p:Player){
 if(!owner(g,p,shensu)||p.faceDown)return;
 const ts=eligible(g,p);
 if(!ts.length)return;
 const masks=ts.length===1?[1,2,4]:[1,2,3,4,5,6,7];
 ballot(g,shensu,p.seat,"选择跳过的阶段",masks.map(mask=>({label:xiaOptions(mask).map(i=>labels[i-1]).join("、"),
    steps:[{kind:"xia",actor:p.seat,stage:"plan",mask}],priority:1})),true);
}
export function xiaRecover(g:Game,p:Player){
 if(owner(g,p,zhengzi)&&(g.turn.xiaHarm??0)>=p.hp)
   ballot(g,zhengzi,p.seat,"恢复体力并复原",[{label:"发动",steps:[{kind:"xia",actor:p.seat,stage:"recover"}],priority:1}],true);
}
export function xiaStep(g:Game,e:XiaStep){
 const p=g.players[e.actor],actor=p.seat;
 if(e.stage==="recover"){
   if(!owner(g,p,zhengzi)||g.turn.phase!=="end"||(g.turn.xiaHarm??0)<p.hp)throw Error("Invalid 整辎");
   publish(g,actor,zhengzi,"base");const down=p.faceDown,linked=p.linked;heal(g,p,1);statusChange(g,p,"xiaRestore",0);
   if(down)emit(g,{type:"flip",actor,active:false});if(linked)emit(g,{type:"link",actor,active:false});return;
 }
 if(e.stage==="next"&&!owner(g,p,shensu)){if(g.xia)g.xia={...g.xia,next:xiaOptions(g.xia.mask).length};return;}
 if(!owner(g,p,shensu)||g.turn.phase!=="prepare")throw Error("Expired 谋神速");
 if(e.stage==="plan"){
   const ts=eligible(g,p);
   if(g.xia||!ts.length||!Number.isInteger(e.mask)||e.mask<1||e.mask>7||ts.length===1&&xiaOptions(e.mask).length>1)
     throw Error("Invalid 神速 subset");
   g.xia={mask:e.mask,next:0,previous:null};
   for(const i of xiaSkip(e.mask))if(!g.turn.skipped.includes(phases[i]))g.turn.skipped.push(phases[i]);
   if(xiaOverlap(e.mask)){
     statusChange(g,p,"xiaFlip",0);emit(g,{type:"flip",actor,active:p.faceDown});
   }
   publish(g,actor,shensu,"base");g.stack.push({kind:"xia",actor,stage:"next"});return;
 }
 const s=g.xia,options=s?xiaOptions(s.mask):[];
 if(!s)throw Error("Missing 神速 plan");
 const option=options[s.next];
 if(option===undefined)return;
 const ts=eligible(g,p,s.previous);
 if(e.stage==="next"){
   if(!ts.length){g.xia={...s,next:options.length};return;}
   const opts:Option[]=ts.flatMap(t=>xiaFaces.map((face,i)=>targetOption(t,
     [{kind:"xia",actor,stage:"slash",target:t.seat,face:i}],1,"使用"+face+" → "+publicName(t))));
   ballot(g,shensu,actor,"选择杀及目标",opts);return;
 }
 if(!ts.some(t=>t.seat===e.target)||!xiaFaces[e.face])throw Error("Invalid 神速 slash");
 const name=xiaFaces[e.face],card=g.scenario.cards.findIndex(c=>c.name===name);
 if(card<0)throw Error("Missing virtual slash face");
 g.xia={...s,next:s.next+1,previous:e.target};
 publish(g,actor,shensu,["judge-draw","draw-play","play-discard"][option-1]);
 g.stack.push({kind:"xia",actor,stage:"next"},{kind:"launch",use:{actor,target:e.target,card,as:name,materials:[],unanswerable:option!==1}});
}
