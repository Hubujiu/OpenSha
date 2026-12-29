import assert from 'node:assert/strict';
import {cpSync,existsSync,mkdirSync,readFileSync,rmSync,writeFileSync} from 'node:fs';
import {dirname,resolve} from 'node:path';
import {compileIntake} from './compile.mjs';
import {buildStage,newStage,runStage} from './stage.mjs';

const [mode='--check',...args]=process.argv.slice(2);
assert(mode==='--check'||mode==='--trial','Choose --check or --trial');
const records=[];
let output;
for(let i=0;i<args.length;i+=2){
  const option=args[i],value=args[i+1];
  assert(value&&!value.startsWith('--'),'Expected a file or directory');
  if(option==='--input')records.push(readFileSync(value,'utf8'));
  else if(option==='--output'){
    assert(mode==='--trial'&&!output&&!existsSync(value),'Select one new output directory for a trial');
    output=resolve(value);
  }else throw Error('Unknown option '+option);
}
const plan=await compileIntake(records.length?records:undefined);
const summary={scope:plan.scope,source:plan.source,baseline:plan.baseline.length,additions:plan.additions,
  reviewed:plan.checks.map(c=>c.versionKey)};
if(mode==='--trial'){
  const dir=newStage();
  try{
    buildStage(dir,plan);
    const result=runStage(dir,plan);
    if(output){
      mkdirSync(dirname(output),{recursive:true});
      mkdirSync(output);
      for(const key of Object.keys(plan.artifacts)){
        const file=resolve(output,key);
        mkdirSync(dirname(file),{recursive:true});
        cpSync(resolve(dir,key),file);
      }
      for(const key of ['plan.json','compiled','accepted.ndjson','rejected.ndjson',
        'formal/OpenSha/FieldBook.lean','formal/OpenSha/ProgressBook.lean',
        'formal/OpenSha/ChallengeBook.lean','formal/OpenSha/ActionBook.lean',
        'formal/OpenSha/SkillKinds.lean','formal/OpenSha/QueryBook.lean','formal/OpenSha/EventBook.lean',
        'engine/generated.ts']){
        const file=resolve(output,key);
        mkdirSync(dirname(file),{recursive:true});
        cpSync(resolve(dir,key),file,{recursive:true});
      }
      writeFileSync(resolve(output,'verification.json'),JSON.stringify(result,null,2)+'\n');
    }
    Object.assign(summary,{steps:result.steps,cold:result.cold,forged:result.forged,commands:result.commands,
      limits:result.limits,duels:result.duels,responses:result.responses,lean:result.lean});
  }finally{rmSync(dir,{recursive:true,force:true});}
}
console.log('IDENTITY_INTAKE '+JSON.stringify(summary));
