import {test,expect} from "nsh/test";
import {encode,perspective,submit,trySubmit} from "../engine/index.ts";
import {load} from "../ui/session.ts";
import {fourthAt,decideFourth} from "./h3-fourth.ts";

const key="msgs-2731-classic";
for(const variant of [81,82]){
  const skip=variant===82;
  test("慎断 · "+(skip?"放弃首张并保留第二次选择":"逐张结算并刷新目标"),()=>{
    let m=fourthAt(key,false,0,40,variant);
    expect(m.state.prompt).toMatchObject({kind:"discard",count:2,actor:4});
    for(const id of [13,42]){
      const first=id===13;
      const pay=decideFourth(m.state,key,variant);
      expect(pay).toMatchObject({type:"discard",card:id});
      m=submit(m,pay);
      const g=m.state,q=g.prompt;
      expect(g.turn.phase).toBe("discard");
      expect(g.discardPile.includes(id)).toBe(true);
      expect(q).toMatchObject({kind:"pick",actor:4,title:"慎断 · 兵粮寸断"});
      if(q?.kind!=="pick")throw Error("Missing offer");
      expect(q.options.map(o=>o.target)).toEqual(first||skip?[0,1,2,3,undefined]:[1,2,3,undefined]);
      expect(perspective(g,0).actions).toEqual([]);
      const a=decideFourth(g,key,variant),before=encode(m);
      expect(trySubmit(m,pay).accepted).toBe(false);
      expect(trySubmit(m,{...a,actor:0}).accepted).toBe(false);
      expect(encode(m)).toBe(before);
      m=submit(m,a);
      expect(encode(submit(load(before),a))).toBe(encode(m));
      const t=m.state;
      const events=perspective(t,0).events.filter(e=>e.seq>g.sequence && e.type==="skill" && e.name==="慎断");
      if(first)expect(t.prompt).toMatchObject({kind:"discard",actor:4,count:1});
      if(skip && first){
        expect(events).toEqual([]);
        expect(t.discardPile.includes(id)).toBe(true);
        expect(t.players[0].delays).toEqual([]);
      }else{
        expect(events.length).toBe(1);
        expect(events[0]).toMatchObject({actor:4,origin:{versionKey:key,skillId:"sk-2746",branchId:"base"}});
        expect(t.players[first||skip?0:1].delays).toEqual([{card:id,source:4,as:"兵粮寸断"}]);
      }
    }
  });
}
