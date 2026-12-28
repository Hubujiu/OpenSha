import {parseArgs} from 'node:util';
import {readFileSync} from 'node:fs';
import {normalizeCorpus} from './corpus.mjs';
const {values:v}=parseArgs({options:{'source-root':{type:'string'},lock:{type:'string'},skill:{type:'string'},'emit-ir':{type:'boolean'},'include-nodes':{type:'boolean'}}});
try{
 if(!v['source-root'])throw Error('--source-root required (code-only upstream checkout)');
 const lock=JSON.parse(readFileSync(v.lock??new URL('./upstream-lock.json',import.meta.url)));
 const report=normalizeCorpus(v['source-root'],lock,{emitIR:!!v['emit-ir']||!!v.skill});
 if(report.loadErrors.length)throw Error('input parse failures: '+JSON.stringify(report.loadErrors));
 if(v.skill){const rows=report.nodes.filter(n=>n.qualified===v.skill);if(rows.length!==1)throw Error('missing/ambiguous qualified skill');console.log(JSON.stringify({source:report.source,skill:rows[0]},null,2));if(!rows[0].syntaxAccepted)process.exitCode=2}
 else {if(!v['include-nodes'])delete report.nodes;console.log(JSON.stringify(report,null,2))}
}catch(e){console.error(e.message);process.exitCode=1}
