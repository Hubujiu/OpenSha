export const cao="msgs-3833-classic";
export const caoSkills=[{id:"sk-3845",title:"伪溃"},{id:"sk-3848",title:"励战"}].map(s=>({...s,key:cao+"/"+s.id}));
export const [feint,inspire]=caoSkills;
export const closeTo=(actor:number,target:number,turn:number)=>"feint/"+actor+"/"+target+"/"+turn;
