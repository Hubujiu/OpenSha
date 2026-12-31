import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {resolve} from 'node:path';
import {sourceFor,reviewedGeneral,templates,plain,splitTopLevel,wikiText} from './parse.mjs';
import {fingerprint} from './evidence.mjs';

const hash=value=>fingerprint(JSON.stringify(value));
const read=name=>JSON.parse(readFileSync(new URL('../../content/skill-materials/'+name+'.json',import.meta.url)));
const pair=(question,answer)=>{
  const q=plain(question),a=plain(answer);
  assert(q&&a,'Empty rule question or answer');
  return hash([q,a]);
};

// Preserve each position independently, including equal answers to
// different questions. Keep comments from individual editors separate.
export function questions({pageId:id,revisionId:revision},text){
  if(id===1103&&revision===41592){
    assert.equal(text,'{{{规则集问答|}}}');
    return {kind:'placeholder',pairs:[]};
  }
  if(id===1909&&revision===40567){
    const match=/^Q：([^\n]+)\s+A：([^\n]+)$/u.exec(text);
    assert(match,'Revisit the plain-text question');
    return {kind:'plain',pairs:[pair(match[1],match[2])]};
  }
  const rows=text.split(/(?=\{\{faq\|)/u);
  const editor=id===15398&&revision===41729;
  if(editor)assert.equal(fingerprint(rows.shift().trim()),'fb5955c272c25620f3a1b3f802b0019f0f301887a2daeb21ebb09b32b7f31965');
  const pairs=rows.map(raw=>{
    const body=raw.trim();
    assert(body.startsWith('{{faq|')&&body.endsWith('}}'),'Unexpected question markup');
    const fields=splitTopLevel(body.slice(2,-2));
    assert.equal(fields.length,3,'Ambiguous rule question');
    return pair(fields[1],fields[2]);
  });
  assert(pairs.length&&templates(text).filter(t=>t.name==='faq').length===pairs.length);
  return {kind:editor?'editor':'template',pairs};
}

export function clarificationReceipt(pages){
  const rows=[],revisions=[],inputs=[];
  const ids=new Set();
  for(const page of [...pages].sort((a,b)=>a.pageid-b.pageid)){
    const source=sourceFor(page);
    const {pageId:id,revisionId:revision}=source;
    assert(!ids.has(id),'Duplicate general for rule questions');
    ids.add(id);
    const {text}=reviewedGeneral(page,source);
    const owner=templates(text).filter(t=>t.name==='武将');
    assert.equal(owner.length,1);
    const field=owner[0].args['规则集问答']?.trim()||'';
    const profileSha256=fingerprint(wikiText(page));
    revisions.push([id,revision]);
    inputs.push([id,revision,profileSha256,fingerprint(field)]);
    if(field)rows.push({id,revision,profileSha256,fieldSha256:fingerprint(field),...questions(source,field)});
  }
  return {schema:1,scope:'wiki-questions-only',total:ids.size,revisions:hash(revisions),inputs:hash(inputs),rows};
}

export function checkClarifications(generals,profiles,receipt=read('clarifications')){
  const revisions=generals.map(g=>[g.source.pageId,g.source.revisionId]).sort(([a],[b])=>a-b);
  assert.equal(receipt.total,revisions.length,'Changed question scope');
  assert.equal(receipt.revisions,hash(revisions),'Changed question revisions');
  assert.equal(hash(receipt),'01115010ee8135251e53bf45c798dac3bec50f78fa2f5afcb1f7bcc4b53bc858','Unreviewed rule questions');
  const {rows}=receipt;
  const seen=new Set();
  for(const row of rows){
    assert(!seen.has(row.id)&&revisions.some(([id,r])=>id===row.id&&r===row.revision));
    seen.add(row.id);
    for(const p of profiles.filter(p=>p.owner===row.id)){
      assert.equal(p.revision,row.revision,'Candidate question revision differs');
      assert.equal(p.profileSha256,row.profileSha256,'Candidate general differs from the question page');
    }
  }
  const count=kind=>rows.filter(r=>r.kind===kind).reduce((n,r)=>n+r.pairs.length,0);
  return {profiles:receipt.total,observed:rows.length,template:count('template'),editor:count('editor'),
    plain:count('plain'),placeholders:rows.filter(r=>r.kind==='placeholder').length};
}

if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  const [option='--check',directory,...rest]=process.argv.slice(2);
  if(rest.length||!(option==='--check'&&!directory||option==='--checkpoint'&&directory))
    throw Error('Usage: node clarifications.mjs [--check|--checkpoint private-checkpoint]');
  const receipt=read('clarifications');
  const counts=checkClarifications(read('generals'),read('program-reviews').reviewed,receipt);
  if(directory){
    const {readOriginals}=await import('./installed.mjs');
    const {generalPages}=await readOriginals(directory);
    assert.deepEqual(clarificationReceipt(generalPages),receipt);
  }
  console.log(JSON.stringify({...counts,verifiedOriginals:!!directory}));
}
