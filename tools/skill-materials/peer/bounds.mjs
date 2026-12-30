// Small, executable P0 specifications only. No product state is changed.
import assert from 'node:assert/strict';
import {entity} from '../closure/entity.mjs';
function supply(state,request){
 const {template,suit,rank,owner}=request;
 if(!state.templates.has(template)||!state.players.includes(owner)||
   ![0,1,2,3].includes(suit)||!Number.isInteger(rank)||rank<1||rank>13)return null;
 const id=state.next;
 return {...state,next:id+1,issued:new Map(state.issued).set(id,{...request})};
}
function retire(state,id){
 if(!state.issued.has(id))return null;
 const issued=new Map(state.issued);
 issued.delete(id);
 return {...state,issued,retired:new Set([...state.retired,id])};
}
function life(state,op){
 const next=({alive:{die:'dead',leave:'away',defer:'protected'},protected:{release:'dying',die:'dead'},
  away:{return:'alive'}})[state.status]?.[op];
 if(!next||op==='defer'&&state.hp>0)return null;
 return {...state,status:next,event:op};
}
export function bounds(){
 const legacy=entity();
 const initial={templates:new Set(['attack','defend']),players:[0,1],issued:new Map(),retired:new Set(),next:legacy.scenarioSize};
 let valid=0,invalid=0;
 for(const template of ['attack','defend','unregistered'])for(const owner of [0,1,2])
 for(const suit of [-1,0,1,2,3,4])for(const rank of [0,1,7,13,14]){
  const req={template,owner,suit,rank},s=supply(initial,req);
  const permitted=template!=='unregistered'&&owner<2&&suit>=0&&suit<4&&rank>0&&rank<=13;
  assert.equal(!!s,permitted);
  if(!s){invalid++;continue}
  valid++;
  const id=initial.next,second=supply(s,req),end=retire(second,id);
  assert.deepEqual(second.issued.get(id),req);
  assert.deepEqual(end.issued.get(id+1),req);
  assert.deepEqual([...end.retired],[id]);
  assert.equal(end.issued.size+end.retired.size,end.next-initial.next);
  assert.equal(retire(end,id),null);
  assert.equal(retire(end,id-1),null);
  assert(!supply(end,req).issued.has(id));
 }
 assert.equal(initial.issued.size,0);
 let transitions=0;
 for(const hp of [-1,0,1,3]){
  const s={status:'alive',hp},dead=life(s,'die'),away=life(s,'leave'),held=life(s,'defer');
  assert.deepEqual(dead,{status:'dead',hp,event:'die'});
  assert.equal(life(dead,'return'),null);
  assert.equal(life(away,'die'),null);
  assert.deepEqual(life(away,'return'),{status:'alive',hp,event:'return'});
  assert.equal(!!held,hp<=0);
  if(held)assert.deepEqual(life(held,'release'),{status:'dying',hp,event:'release'});
  transitions++;
 }
 return {scenario:legacy.scenarioSize,accepted:valid,rejected:invalid,hpCases:transitions};
}
