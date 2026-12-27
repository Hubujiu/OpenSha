import { expect,test } from "nsh/test";
import { createGame } from "../engine/game.ts";
import { distance } from "../engine/rules.ts";
import { definePack } from "../engine/ruleset/pack.ts";
import { perspective } from "../engine/view.ts";
import { contest } from "../standard/contest.ts";
import { identity } from "../standard/identity.ts";
import { choose } from "./position.ts";

// A hidden owner can also change a visible player's stats. Filtering the
// owner's row alone does not keep those queries private.
function modifiers(name:string,skill:string) {
  const bindTo={general:{name}},own=[{isActor:{who:"owner" as const}}];
  return definePack([
    {id:901,title:"距离",point:"@distance",bindTo,requireAll:[{isTarget:{who:"owner"}}],replace:{add:{n:1}}},
    {id:902,title:"范围",point:"@reach",bindTo:{skill:{name:skill}},requireAll:own,replace:{add:{n:2}}},
    {id:903,title:"上限",point:"@handLimit",bindTo,replace:{add:{n:3}}},
    {id:904,title:"次序",point:"@aiOrder",bindTo,replace:{add:{n:1}}},
  ]);
}

test("private picks never change another seat's derived stats, advice or available choices",()=>{
  for(const key of ["factions","openFactions","mixedFactions","adaptive","chess","chessLeader","chessWing","melee"] as const){
    const initial=createGame(contest(key),42),owner=initial.first;
    const [hero]=perspective(initial,owner).candidates;
    const start=createGame(contest(key,modifiers(hero.name,hero.skills[0])),42);
    const left=choose(start),right=choose(start,1);
    expect(perspective(left,owner).players[owner]).toMatchObject({general:hero,range:3,limit:7});
    for(const {seat} of start.players)if(seat!==owner)expect(perspective(left,seat)).toEqual(perspective(right,seat));
    const viewer=(owner+1)%start.players.length;
    expect(distance(left,viewer,owner)).toBe(distance(right,viewer,owner)+1);
  }
});

test("private deputy picks and their merged skills stay private after the deal until reveal",()=>{
  let g=createGame(contest("factions",modifiers("张飞","咆哮")),42);
  for(let i=0;i<8;i++)g=choose(g);
  const owner=g.prompt!.actor,viewer=g.first;
  let left=choose(g),right=choose(g,1);
  expect(left.players[owner].partner!.name).toBe("张飞");
  expect(right.players[owner].partner!.name).toBe("刘备");
  expect(perspective(left,viewer)).toEqual(perspective(right,viewer));
  while(left.draft){
    left=choose(left);
    right=choose(right);
  }
  expect(perspective(left,viewer)).toEqual(perspective(right,viewer));
  expect(perspective(left,owner).players[owner].partner!.name).toBe("张飞");
});

test("the revealed pair activates its real general and skill modifiers, including the deputy",()=>{
  const start=createGame(contest("factions",modifiers("甘宁","奇袭")),42);
  const owner=start.first,viewer=(owner+1)%8;
  for(const [primary,deputy,enabled] of [[0,1,true],[1,0,true],[1,1,false]] as const){
    let g=choose(start,primary);
    while(g.draft!.order.length>1)g=choose(g);
    g=choose(g,deputy);
    const view=perspective(g,viewer),p=view.players[owner];
    expect(p.general).toEqual(g.players[owner].general);
    expect(p.partner).toEqual(g.players[owner].partner);
    expect(p).toMatchObject({distance:enabled?2:1,range:enabled?3:1,limit:p.hp+(enabled?3:0)});
    expect(view.players[viewer].limit).toBe(view.players[viewer].hp+(enabled?3:0));
  }
});

test("identity and court keep the public first pick visible while masking later private picks",()=>{
  for(const scenario of [identity(5),contest("court")]){
    const initial=createGame(scenario,42),first=initial.first,second=(first+1)%initial.players.length;
    const viewer=(second+1)%initial.players.length;
    const hero=perspective(choose(initial),second).candidates[0];
    const g=choose(createGame({...scenario,rulePack:modifiers(hero.name,hero.skills[0])},42));
    const left=perspective(choose(g),viewer),right=perspective(choose(g,1),viewer);
    expect(left.players[first].general).toEqual(g.players[first].general);
    expect(left.players[second].general).toBe(undefined);
    expect(left).toEqual(right);
  }
});
