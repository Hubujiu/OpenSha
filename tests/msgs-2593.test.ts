import {expect,test} from "nsh/test";
import {forms2593,paid2593,zhongYao,zuoding,assist2593} from "../engine/abilities/msgs-2593.ts";
import {setup,take} from "./position.ts";
import {processCard} from "../engine/movement.ts";
import {detach} from "../engine/zones.ts";
import type {Action,Game,Use} from "../engine/model.ts";
function board(){
  const g=setup([[],[],[],[],[]]),p=g.players[0];
  p.general=zhongYao;g.prompt=null;g.stack=[];
  p.hand=[take(g,"过河拆桥","♠"),take(g,"杀","♠"),take(g,"桃园结义","♥")];
  return g;
}
test("[sk-2658] 活墨黑色非基本成本、使用和打出分离",()=>{
  const g=board(),p=g.players[0],[a,b,c]=p.hand,q={kind:"play",actor:0} as const;
  expect(forms2593(g,p,a,q)).toEqual(["杀","火杀","雷杀","桃","酒"]);
  for(const id of [b,c,999])expect(forms2593(g,p,id,q)).toEqual([]);
  expect(forms2593(g,p,a,{kind:"duel",actor:0,source:1,needed:1})).toEqual([]);
  expect(forms2593(g,p,a,{kind:"rescue",actor:0,target:1,source:3,rest:[]})).toEqual(["桃"]);
  p.concealed=true;expect(forms2593(g,p,a,q)).toEqual([]);
});
test("[sk-2658] 活墨各基本牌名称分支顶置，三种杀共享限次，拒绝伪造且可恢复",()=>{
  for(const as of ["杀","火杀","雷杀","闪","桃","酒"]){
    const g=board(),p=g.players[0],card=p.hand[0];
    const a:Action=as==="闪"?{type:"respond",actor:0,at:g.revision,card,as}:
      {type:"play",actor:0,at:g.revision,card,as,target:1};
    const before=JSON.stringify(g);
    expect(paid2593(g,a)).toBe(false);expect(JSON.stringify(g)).toBe(before);
    processCard(g,card,detach(g,p,card));
    const restored:Game=JSON.parse(JSON.stringify(g));
    for(const x of [g,restored]){
      expect(paid2593(x,a)).toBe(true);
      expect(x.drawPile.at(-1)).toBe(card);expect(x.resolving.includes(card)).toBe(false);
      expect(paid2593(x,a)).toBe(false);
      const other=take(x,"过河拆桥","♠");x.players[0].hand.push(other);
      if(as.endsWith("杀"))expect(forms2593(x,x.players[0],other,{kind:"play",actor:0})).toEqual(["桃","酒"]);
    }
    expect(JSON.stringify(g)).toBe(JSON.stringify(restored));
  }
});
test("[sk-2659] 佐定须别人出牌阶段使用黑桃，自己与目标均受伤则不可选",()=>{
  const g=board();g.turn.seat=1;
  const u:Use={actor:1,target:2,card:take(g,"杀","♠")};
  g.turn.flags.push("zuoding/hurt/0","zuoding/hurt/2");
  expect(assist2593(g,0,u,[2,3])).toEqual([3]);
  const before=JSON.stringify(g);
  for(const t of [null,2,4])expect(zuoding(g,0,u,[2,3],g.sequence,t)).toBe(false);
  expect(zuoding(g,0,u,[2,3],g.sequence+1,3)).toBe(false);
  expect(JSON.stringify(g)).toBe(before);
  expect(zuoding(g,0,u,[2,3],g.sequence,3)).toBe(true);
  expect(g.players[3].hand.length).toBe(1);
  g.turn.phase="draw";expect(assist2593(g,0,u,[3])).toEqual([]);
});
