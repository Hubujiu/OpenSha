import {expect,test} from "nsh/test";
import {wang,kuai,guan,qizhi,jinqu,jianxiang,shenshi,zhengrong,hongju,qingce,chargeStart,fund,qizhiTargets,qizhiInspection,jinquUse,receiveCharge,endJinqu,recommendTargets,counselTargets,yinSource,keptGift,tallyHonor,honorTargets,honorCard,awaken,exchangeHonor,clearHonor} from "../engine/abilities/h4-batch2.ts";
import type {Window,Seat} from "../engine/abilities/h4-batch2.ts";
const w=(versionKey:string,skills:string[],phase="play"):Window=>({versionKey,skills,phase,mode:"identity",owner:0,actor:0,alive:true,revealed:true,revision:5});
const p=(seat:number,hand:number[],equipment:number[]=[],alive=true):Seat=>({seat,hand,equipment,alive});
const people=[p(0,[1,2]),p(1,[3],[4]),p(2,[5,6,7]),p(3,[],[],false)];
test("界王基 exact 1/2 charge, one funding per target and stale denial",()=>{
 const s=w(wang,[qizhi.key,jinqu.key]),start=chargeStart();
 expect(qizhiTargets(s,start,people)).toEqual([0,1,2]);expect(fund(s,start,people,1,4)).toBe(null);
 const paid=fund(s,start,people,1,5)!;expect(paid.point).toBe(0);expect(qizhiTargets(s,paid,people)).toEqual([]);
 const again=receiveCharge(paid,2)!;expect(qizhiTargets(s,again,people)).toEqual([0,2]);
 expect(fund({...s,versionKey:"王基"},again,people,2,5)).toBe(null);
 expect(qizhiTargets({...s,phase:"end"},again,people)).toEqual([]);
 expect(qizhiInspection(s,again,"ordinary-trick",people,[2])).toEqual([1]);
 expect(qizhiInspection(s,again,"delayed-trick",people,[2])).toEqual([]);
 expect(qizhiInspection(s,again,"basic",people,[])).toEqual([]);
});
test("界王基 qualifying use pairs and end phase high-water mark",()=>{
 const s=w(wang,[qizhi.key,jinqu.key]);let c=chargeStart();
 let h=jinquUse(s,c,"equipment");expect(h.grant).toBe(false);expect(h.state.uses).toBe(0);
 h=jinquUse(s,c,"basic");expect(h.grant).toBe(false);
 h=jinquUse(s,h.state,"ordinary-trick");expect(h.grant).toBe(true);c=receiveCharge(h.state,2)!;
 expect(receiveCharge(c,2)).toBe(null);c=fund(s,c,people,1,5)!;
 expect(endJinqu({...s,phase:"end"},c)).toBe(2);expect(endJinqu(s,c)).toBe(0);
 expect(jinquUse({...s,actor:1},c,"basic").state).toEqual(c);
});
test("蒯越蒯良 target minimum ties, not self-use; conversion max excludes owner without reranking",()=>{
 const s=w(kuai,[jianxiang.key,shenshi.key]);
 expect(recommendTargets(s,2,0,people)).toEqual([1]);expect(recommendTargets(s,0,0,people)).toEqual([]);
 expect(recommendTargets(s,2,1,people)).toEqual([]);
 expect(counselTargets(s,false,false,people)).toEqual([2]);
 expect(counselTargets(s,true,false,people)).toEqual([]);
 expect(counselTargets(s,false,true,[p(0,[1,2,3]),p(1,[4])])).toEqual([]);
 expect(counselTargets(s,false,false,[p(0,[1,2,3]),p(1,[4])])).toEqual([]);
 expect(counselTargets({...s,versionKey:"蒯良蒯越"},false,false,people)).toEqual([]);
});
test("蒯越蒯良 actual yin damage and physical retained gift; leaving then returning is not retained",()=>{
 const s=w(kuai,[shenshi.key]),receipt={id:4,receiver:1,turn:9,transfer:1};
 expect(yinSource(s,true,1,1,people)).toBe(true);expect(yinSource(s,true,0,2,people)).toBe(false);
 expect(yinSource(s,true,1,0,people)).toBe(false);expect(yinSource(s,false,1,2,people)).toBe(false);
 expect(keptGift(s,receipt,9,people[1],[{card:4,fromSeat:0,toSeat:1}],1)).toBe(3);
 expect(keptGift(s,receipt,10,people[1],[],1)).toBe(0);
 expect(keptGift(s,receipt,9,people[1],[{card:4,fromSeat:0,toSeat:1},{card:4,fromSeat:1,toSeat:null},{card:4,fromSeat:null,toSeat:1}],1)).toBe(0);
});
test("毌丘俭 cumulative physical use parity, one for multi-target, no self target",()=>{
 const s=w(guan,[zhengrong.key,hongju.key]);expect(tallyHonor(s,0,[0])).toEqual({count:0,grant:false});
 expect(tallyHonor(s,0,[1,2])).toEqual({count:1,grant:false});
 expect(tallyHonor(s,1,[2])).toEqual({count:2,grant:true});
 expect(tallyHonor({...s,phase:"end"},2,[1])).toEqual({count:2,grant:false});
 expect(honorTargets(s,people)).toEqual([1,2]);expect(honorCard(s,people[1],1)).toBe(4);
 expect(honorCard(s,people[1],2)).toBe(null);expect(honorCard(s,people[0],0)).toBe(null);
});
test("毌丘俭 awakening requires death plus >=3 deposits, exchange conserves physical cards, acquired clear only",()=>{
 const s=w(guan,[zhengrong.key,hongju.key],"prepare"),fields=[8,9,10],hand=[1,2,3];
 expect(awaken(s,fields,0,false)).toBe(0);expect(awaken(s,[8,9],1,false)).toBe(0);
 expect(awaken(s,fields,1,true)).toBe(0);expect(awaken(s,fields,1,false)).toBe(3);
 expect(exchangeHonor(fields,hand,[1,2],[8,9])).toEqual({hand:[3,8,9],fields:[10,1,2]});
 expect(exchangeHonor(fields,hand,[1,1],[8,9])).toBe(null);expect(exchangeHonor(fields,hand,[8],[9])).toBe(null);
 const a=w(guan,[qingce.key]);expect(clearHonor(a,fields,true,8,people[1],4,5)).toBe(true);
 expect(clearHonor(a,fields,false,8,people[1],4,5)).toBe(false);
 expect(clearHonor(a,fields,true,8,people[1],3,5)).toBe(false);
 expect(clearHonor(a,fields,true,8,people[1],4,4)).toBe(false);
});
