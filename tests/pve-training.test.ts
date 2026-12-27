import {test,expect} from "nsh/test";
import {checkState,encode,legalActions,newMatch,perspective,submit,trySubmit} from "../engine/index.ts";
import {guardians,trainingTable} from "../standard/pve.ts";
import {automatic,load} from "../ui/session.ts";
import {trainingSkills} from "../ui/pve-labels.ts";

for(const row of guardians){
  test(row.versionKey+" · seeded training through termination, private choices and exact replay",()=>{
    const table=trainingTable(row.versionKey);
    const seen=new Set<string>(),menus=new Set<string>();
    for(const seed of row.versionKey==="msgs-16315-classic"?[1,2,9]:row.versionKey==="msgs-16322-classic"?[0]:[1]){
      let m=newMatch(table,seed);
      while(m.state.prompt && m.state.revision<500){
        const g=m.state,q=g.prompt!;
        checkState(g);
        if(q.kind==="pick" && (q.pve || q.title==="魔炎 · 选择目标") && !menus.has(q.title)){
          menus.add(q.title);
          const visible=perspective(g,1);
          expect(visible.prompt).toEqual({kind:"pick",actor:0,title:"选择中",options:[]});
          expect(visible.actions).toEqual([]);
          const own=perspective(g,0);
          expect(JSON.stringify(own.prompt).includes("steps")).toBe(false);
          expect("guardian" in own || "transfers" in own || "stack" in own).toBe(false);
          const pending=load(encode(m));
          expect(pending.state).toEqual(g);
          const action={type:"choose" as const,at:g.revision,actor:0,index:q.options.length-1};
          expect(trySubmit(m,{...action,actor:1}).accepted).toBe(false);
          expect(trySubmit(m,{...action,index:q.options.length}).accepted).toBe(false);
          if(q.pve){
            const declined=submit(pending,action);
            expect(trySubmit(declined,action).accepted).toBe(false);
            expect(declined.state.events.some(e=>e.seq>g.sequence && e.type==="skill" &&
              e.actor===0 && e.name===q.title && e.turn===g.turn.number)).toBe(false);
          }
          expect(encode(pending)).toBe(encode(m));
        }
        m=automatic(m);
        for(const e of m.state.events)if(e.type==="skill" && e.origin){
          expect(e.origin.versionKey).toBe(row.versionKey);
          expect(e.origin.sourceId).toBe("printed");
          seen.add(e.origin.skillId+"/"+e.origin.branchId);
        }
      }
      expect(m.state.result).not.toBeNull();
      checkState(m.state);
      expect(load(encode(m)).state).toEqual(m.state);
    }
    for(const [id,title,branches] of row.skills){
      const key=row.versionKey+"/"+id;
      expect(trainingSkills[key][0]).toBe(title);
      expect(!!trainingSkills[key][1]).toBe(true);
      for(const branch of branches)expect(seen.has(id+"/"+branch)).toBe(true);
    }
  });
}
test("训练场景拒绝更换关卡、版本、阵容和爆料版",()=>{
  const table=trainingTable("msgs-16322-classic");
  const saved=JSON.parse(encode(newMatch(table,1)));
  expect(()=>load(JSON.stringify({...saved,scenario:table.id.replace("/2/","/3/")}))).toThrow();
  expect(()=>load(JSON.stringify({...saved,scenario:table.id+"0"}))).toThrow();
  expect(()=>newMatch({...table,seats:table.seats.slice().reverse()},1)).toThrow();
  expect(()=>trainingTable("msgs-16746-classic")).toThrow();
});

test("守将阵亡 · no continuation or revival on restore, seat zero can lose",()=>{
  for(const {versionKey} of guardians){
    let m=newMatch(trainingTable(versionKey),0);
    while(m.state.prompt && m.state.revision<250){
      const legal=legalActions(m.state);
      m=m.state.prompt.actor===0
        ?submit(m,legal.find(a=>a.type==="end" || a.type==="pass")??legal[legal.length-1])
        :automatic(m);
    }
    const final=load(encode(m)).state;
    expect(final.result).toBe(1);
    expect(final.winners).toEqual([1,2]);
    expect(final.players[0].life).toBe("dead");
    expect(final.prompt).toBeNull();
    expect(legalActions(final)).toEqual([]);
  }
});
