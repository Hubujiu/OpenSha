import {test,expect} from "nsh/test";
import {h1Trials,recordSkill,trialStamp} from "../engine/abilities/h1-07.ts";
import {run07,replay07,table07,type Decision,type Encounter} from "../standard/h1-07.ts";
import {perspective} from "../engine/view.ts";
import {barred} from "../engine/abilities/vows.ts";

function spec(i:number,seed=41,faction:"群"|"蜀"="群"):Encounter{
  return {...h1Trials[i],seed,matchId:"h1-07",faction};
}
function verify(c:Encounter,commands:Decision[]){
  const {game,checkpoints}=run07(c,commands)!;
  expect(JSON.stringify(replay07(c,commands,checkpoints))).toBe(JSON.stringify(game));
  expect(replay07({...c,matchId:"other"},commands,checkpoints)).toBe(undefined);
  expect(replay07(c,[{...commands[0],cursor:1}],checkpoints)).toBe(undefined);
  const tamper=JSON.parse(checkpoints[0]);
  tamper.state.rng++;
  expect(replay07(c,commands,[JSON.stringify(tamper),...checkpoints.slice(1)])).toBe(undefined);
  expect("h1Stage07" in perspective(game,2)).toBe(false);
  return game;
}
test("H1 07 Chi ends phase, flips a target or declines, then cleans all equipment on death",()=>{
  for(const seed of [0,41,4294967295])for(const choice of [1,2,null]){
    const g=verify(spec(0,seed),[{actor:0,skillId:"sk-16300",cursor:0,choice}]);
    expect(g.players[0].life).toBe("dead");
    for(const p of g.players.slice(1)){
      expect(p.faceDown).toBe(p.seat===choice);
      expect(Object.keys(p.equipment).length).toBe(0);
    }
    expect(g.events.some(e=>e.type==="skill" && e.name==="山崩")).toBe(true);
  }
});
test("H1 07 Hei from end to preparation, linked thunder then recovery, no stale or extra choices",()=>{
  const link={actor:0,skillId:"sk-16336",cursor:0,choice:[1,2]};
  const drain={actor:0,skillId:"sk-16341",cursor:1,choice:[1]};
  for(const seed of [0,41,4294967295]){
    const c=spec(1,seed);
    const g=verify(c,[link,drain]);
    expect(g.players.map(p=>p.hp)).toEqual([9,3,3]);
    expect(g.players[0].delays.length).toBe(1);
    const damage=g.events.filter(e=>e.type==="damage");
    expect(damage.length).toBe(2);
    expect(g.events.find(e=>e.type==="heal")!.seq>damage[1].seq).toBe(true);
    expect(verify(c,[link,{...drain,choice:null}]).players.map(p=>p.hp)).toEqual([8,4,4]);
    expect(verify(c,[{...link,choice:null}]).players[1].linked).toBe(false);
    expect(run07(c,[{...link,choice:null},drain])).toBe(undefined);
    expect(run07(c,[link,{...drain,choice:[0]}])).toBe(undefined);
    expect(run07(c,[link,{...drain,cursor:0}])).toBe(undefined);
  }
});
test("H1 07 both initial factions reject ordinary Yanyan and preserve the current paid Slash",()=>{
  for(const faction of ["群","蜀"] as const){
    const c=spec(2,41,faction),owner=faction==="群"?1:0;
    const {g,b}=table07(c)!;
    expect(g.players[owner].general?.faction).toBe(faction);
    expect(recordSkill(g,b,"sk-3052","yang")).toBe(false);
    expect(trialStamp(g,{...b,versionKey:"msgs-3051-classic"})).toBe(undefined);
    const d={actor:owner,cursor:0,skillId:"sk-16950",choice:0};
    const result=verify(c,[d]);
    expect(barred(result,0,1)).toBe(true);
    expect(barred(result,1,0)).toBe(false);
    expect(result.players[owner].yin).toBe(faction==="群");
    expect(result.resolving.length).toBe(1);
    const pass=verify(c,[{...d,choice:null}]);
    expect(barred(pass,0,1)).toBe(false);
    expect(pass.players[owner].yin).toBe(faction==="蜀");
    expect(run07(c,[{...d,actor:1-owner}])).toBe(undefined);
    expect(run07(c,[{...d,skillId:"sk-3052"}])).toBe(undefined);
    expect(table07({...c,mode:"驱鬼逐邪",stage:1})).toBe(undefined);
  }
  expect(table07(spec(1,41,"蜀"))).toBe(undefined);
});
