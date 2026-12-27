// Pure CSV patch preparation for the external coordinator's exact Git content CAS.
// Parser is injected from #41's pinned parseRoster / handoffRows. No file writes.
import {createHash} from 'node:crypto';
const check=(ok,msg)=>{if(!ok)throw Error(msg)};
const stable=x=>JSON.stringify(Object.fromEntries(Object.entries(x).sort(([a],[b])=>a<b?-1:a>b?1:0)));
const equal=(a,b)=>stable(a)===stable(b);
const same=(a,b)=>a.length===b.length&&new Set(a).size===a.length&&a.every(x=>b.includes(x));
const sorted=a=>a.slice().sort((a,b)=>a.version_key<b.version_key?-1:a.version_key>b.version_key?1:0);
export const gitBlob=bytes=>createHash('sha1').update('blob '+bytes.length+'\0').update(bytes).digest('hex');
const cell=v=>{check(typeof v==='string','CSV values must be strings');return /[",\r\n]/.test(v)?'"'+v.replaceAll('"','""')+'"':v};
function asRows(value){const rows=value instanceof Map?[...value.values()]:value;check(Array.isArray(rows)&&rows.length>0,'invalid parser result');return rows;}
export function prepareCsvPatch(bytes,action,parse){
  check(Buffer.isBuffer(bytes)&&typeof parse==='function'&&['cas-roster','cas-handoff'].includes(action?.kind)&&action.sideEffect===true&&action.proposalOnly===true,'invalid CAS patch action');
  const side=action.kind==='cas-roster'?'roster':'handoff';check(action.side===side,'CAS side mismatch');
  const beforeBlob=gitBlob(bytes);check(beforeBlob===action.expectedBlob,'CSV blob changed; do not overwrite');
  const raw=bytes.toString('utf8');check(Buffer.from(raw).equals(bytes),'CSV is not roundtrip UTF-8');
  const rows=asRows(parse(raw)),expected=action.expectedRows,next=action.nextRows;
  check(Array.isArray(expected)&&expected.length>0&&Array.isArray(next)&&same(expected.map(r=>r.version_key),next.map(r=>r.version_key))&&same(expected.map(r=>r.version_key),action.atomicVersionKeys),'incomplete patch group');
  const page=expected[0].unit_key;check(expected.every(r=>r.unit_key===page)&&same(rows.filter(r=>r.unit_key===page).map(r=>r.version_key),expected.map(r=>r.version_key)),'current page has different full scope');
  const actual=sorted(rows.filter(r=>r.unit_key===page)),old=sorted(expected),proposed=sorted(next);check(actual.every((r,i)=>equal(r,old[i])),'expected row changed');
  const allowed=side==='roster'?['claim_state','proposed_lane']:['claim_state','proposed_lane','release'];
  for(let i=0;i<old.length;i++){check(same(Object.keys(old[i]),Object.keys(proposed[i])),'unexpected CSV column');for(const field of Object.keys(old[i]))if(old[i][field]!==proposed[i][field])check(allowed.includes(field),'unexpected CSV field mutation: '+field);}
  const lines=raw.split(/(\r?\n)/),physical=lines.filter((_,i)=>i%2===0);if(physical.at(-1)==='')physical.pop();check(physical.length===rows.length+1,'unsupported multiline or blank CSV rows');
  const fields=Object.keys(rows[0]);const map=new Map(next.map(r=>[r.version_key,r]));
  for(let i=0;i<rows.length;i++)if(map.has(rows[i].version_key))lines[(i+1)*2]=fields.map(k=>cell(map.get(rows[i].version_key)[k])).join(',');
  const content=lines.join(''),after=asRows(parse(content));check(after.length===rows.length&&after.every((r,i)=>equal(r,map.get(rows[i].version_key)??rows[i])),'patched row roundtrip mismatch');
  const output=Buffer.from(content,'utf8');return {content,beforeBlob,afterBlob:gitBlob(output),changedVersionKeys:action.atomicVersionKeys.slice(),remoteWritePerformed:false};
}
