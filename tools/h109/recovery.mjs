// Evaluate against the waste immediately before this group of transfers,
// not the discard pile at the last decision boundary.
export function recovery(before,next,catalog,requireRule){
  const rows=next.transfers.filter(m=>m.src===1 && m.dst!==0);
  const receipt=next.jieyu;
  if(!receipt.length){
    requireRule(!rows.length,"missing recovery");
    return ()=>false;
  }
  const [seat,start,count,tick]=receipt;
  requireRule(receipt.length===4 && receipt.every(x=>Number.isSafeInteger(x) && x>=0) &&
    before.people.length===4 && before.prompt!==1 && before.people[seat]?.general==="msgs-13582-classic" &&
    tick>0 && tick<=next.ticks.length && start<=next.transfers.length,"recovery seat");
  let owner=before.owner;
  const alive=before.people.map(p=>p.life!==2);
  for(const {kind,value} of next.ticks.slice(0,tick)){
    if(kind===4)alive[value]=false;
    if(kind===0 || kind===1 && alive[value])owner=value;
  }
  const end=next.ticks[tick-1];
  requireRule(owner===seat && alive[seat] && end.kind===2 && end.value===5 &&
    rows.every((m,j)=>m.dst===3+4*seat && next.transfers[start+j]===m),"recovery timing");
  function basic(id){
    const name=catalog[id]?.[0];
    return ["火杀","雷杀"].includes(name)?"杀":["杀","闪","桃","酒"].includes(name)?name:null;
  }
  return (index,waste,sweeping)=>{
    if(index===start){
      const available=new Set(waste.map(basic).filter(Boolean));
      const names=rows.map(m=>basic(m.id));
      requireRule(!sweeping && names.length===Math.min(available.size,Math.max(1,3-count)) &&
        new Set(names).size===names.length && names.every(k=>available.has(k)),"recovery names");
    }
    return index>=start && index<start+rows.length;
  };
}
