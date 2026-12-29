// Portable fixture. It uses a real draft-free Ruleset table and the normal
// decision/restore path. Both owners deliberately share the same skill IDs.
import {admitSkillLibrary,instantiateSkillTable} from "../engine/skill-dsl/admission.ts";

export const own={isActor:{who:"owner"}};
const act=effect=>({act:{effect}});
const gate={point:"prepare",when:own};
const bonus={scale:{from:{hand:{who:"owner"}},who:"owner",cap:3,offset:1,op:"draw"}};
export const mission={
  order:"sequence",precedence:"success",steps:[31,32].map(id=>({...gate,id})),
  success:{...gate,id:33,body:{invoke:{body:bonus}}},
  failure:{...gate,when:{all:{items:[own,{turnIs:{n:3}}]}},id:34,body:act("announce")},
};
export const markOnce=(id,point="play")=>({
  id,point,bindTo:{skill:{name:"quest/visit"}},order:{layer:0,priority:0,later:false},
  requireAll:[own,{unmarked:{n:id}}],replace:null,body:act({mark:{n:id}}),
});
export function missionLibrary(plan=mission,extra=[]){
  return {version:2,heroes:[{versionKey:"quest",runtimeName:"使者",skills:[{
    key:"quest/visit",title:"出使",source:{url:"https://github.com/Hubujiu/OpenSha",revision:null},
    rules:extra,mission:plan,
  }]}]};
}

const table={version:1,id:"mission-demo",initialHand:1,drawCount:1,
  seats:[0,1].map(team=>({team,hp:8,versionKey:"quest"})),
  cards:[{name:"演练",aim:"self",copies:Array.from({length:25},(_,i)=>({suit:"♠",rank:i%13+1}))}],
  cardPack:{version:1,labels:[],rules:[{id:100,point:"卡牌效果",bindTo:{card:{name:"演练"}},
    order:{layer:2,priority:0,later:false},requireAll:[],replace:null,body:act({draw:{who:"owner",n:1}})}]}};

export function missionTable(plan=mission,extra=[]){
  const admission=admitSkillLibrary(JSON.stringify(missionLibrary(plan,extra)));
  return instantiateSkillTable(admission,JSON.stringify(table));
}
