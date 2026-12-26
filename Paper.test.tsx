import { open, expect, test } from "nsh/test";
import { faceLayers, heroLayers, meter } from "./ui/paper/model.ts";
import { toSeat } from "./ui/paper/project.ts";
import { pack } from "./standard/pack.ts";
import { generals, identity } from "./standard/identity.ts";

test("identity mode does not derive a missing identity from the team",()=>{
  const table=identity(5), seat={team:0,hp:3,maxHp:4,shield:2,equipment:{},general:generals[2]};
  const view=toSeat(table,seat,()=>"",()=>{throw Error("hidden team accessed")})!;
  expect(view.status.role).toBe("未知");
  expect(view.status.team).toBe(undefined);
  const team=toSeat({cards:pack},{...seat,role:"内奸"},()=>"",()=>"龙")!;
  expect(team.status.role).toBe(undefined);
  expect(team.status.team).toBe("龙");
  expect(toSeat(table,{...seat,general:undefined},()=>"",()=>"虎")).toBe(undefined);
});

test("defensive equipment, weapon, shield and HP remain distinct",()=>{
  const weapon=pack.find(c=>c.name==="青釭剑")!,armor=pack.find(c=>c.name==="八卦阵")!;
  const cards=[weapon,armor];
  const seat={team:0,hp:3,maxHp:4,shield:0,equipment:{weapon:0,armor:1},general:generals[2]};
  const project=(s:typeof seat)=>toSeat({cards},s,c=>c.name,()=>"虎")!;
  const a=project(seat),b=project({...seat,shield:2});
  expect(a.items.weapon?.card.title).toBe("青釭剑");
  expect(a.items.armor?.card.title).toBe("八卦阵");
  expect(b.items).toEqual(a.items);
  expect(b.status.hp).toBe(3);
  expect(b.status.shield).toBe(2);
  expect(meter(3,4)).toEqual({mode:"pips",pips:[false,true,true,true]});
  expect(meter(-1,4)).toEqual({mode:"count",text:"-1/4"});
  expect(meter(9,12)).toEqual({mode:"count",text:"9/12"});
});

test("each layer can be removed without disabling its siblings",async()=>{
  const app=await open("./Paper.tsx",{width:1280,height:720,clock:{time:1}});
  const press=(id:string)=>app.press("id:"+id);
  const present=(id:string)=>app.shows("id:test-"+id);
  await press("page-2");
  for(const [kind,keys] of [["hero",Object.keys(heroLayers)],["card",Object.keys(faceLayers)]] as const){
    await press("inspect-"+kind);
    await press("reset");
    for(const key of keys){
      await press("layer-"+key);
      for(const other of keys)if(present(other)!==(other!==key)){
        throw Error(kind+" toggling "+key+" changed "+other);
      }
      await press("layer-"+key);
      expect(present(key)).toBe(true);
    }
    await press("solo");
    for(const key of keys)expect(present(key)).toBe(key===(kind==="hero"?"portrait":"art"));
  }
},45000);

test("depleting shield leaves armor equipped and health visible",async()=>{
  const app=await open("./Paper.tsx",{width:390,height:844,clock:{time:1}});
  await app.press("id:state-1");await app.press("id:state-1");
  expect(app.shows("id:seat-1-shield")).toBe(false);
  for(const id of ["armor","weapon","hp","portrait","role","name","faction"])
    expect(app.shows("id:seat-1-"+id)).toBe(true);
  await app.press("id:seat-1-armor");
  expect(app.shows("id:footer-effect")).toBe(true);
});
