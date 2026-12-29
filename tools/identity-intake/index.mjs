import assert from 'node:assert/strict';
import {readFileSync,rmSync,writeFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {candidatePlan} from '../skill-materials/programs.mjs';
import {compilePlan} from './compile.mjs';
import {screen,selectBatch} from './screen.mjs';
import {buildStage,invoke,newStage,project,runStage} from './stage.mjs';
import {verifyAdmission} from './admission.mjs';
import {options} from './options.mjs';
import {inventory,publish,verifyFiles} from './bundle.mjs';

function bundle(dir,plan,report,verification,trial){
  const write=(name,value)=>writeFileSync(resolve(dir,name),JSON.stringify(value,null,2)+'\n');
  write('screen.json',report);
  write('verification.json',verification);
  const evidence=['plan.json','screen.json','compiled','accepted.ndjson','rejected.ndjson','verification.json'];
  const entries=trial?
    [...Object.keys(plan.artifacts),'engine/generated.ts',...['FieldBook','ProgressBook','ChallengeBook',
      'ActionBook','SkillKinds','QueryBook','EventBook'].map(s=>'formal/OpenSha/'+s+'.lean')]:
    [...project,'formal'];
  return inventory(dir,[...evidence,...entries],plan.checks.map(c=>c.versionKey));
}

function exercise(options,report,plan){
  const {mode,verify,output}=options,trial=mode==='--trial';
  const dir=newStage();
  try{
    buildStage(dir,plan);
    const verification=runStage(dir,plan);
    const programs=JSON.parse(readFileSync(resolve(dir,'compiled/programs.json'),'utf8'));
    const admission=verifyAdmission(plan,programs,verification,resolve(dir,'accepted.ndjson'));
    if(!trial){
      const nsh=process.platform==='win32'?'nsh.exe':'nsh';
      assert.match(invoke(dir,nsh,['--version']),/^nsh 0\.9\.0 \(24aaed6\)/);
      invoke(dir,nsh,['check']);
      invoke(dir,nsh,['build','App.tsx']);
      invoke(dir,nsh,['test','HeroSelection.test.tsx','--jobs','1','--filter','all cumulative heroes']);
    }
    const expected=bundle(dir,plan,report,{...verification,admission},trial);
    if(verify)verifyFiles(verify,expected);
    else if(output)publish(output,expected);
    else if(!trial){
      const copy=resolve(dir,'closed');
      publish(copy,expected);
      verifyFiles(copy,expected);
    }
    const {steps,cold,forged,commands,limits,duels,responses,lean,product,drafts,witnesses}=verification;
    return {steps,cold,forged,commands,limits,duels,responses,lean,product,drafts,witnesses,admission,
      bundle:{kind:trial?'evidence':'playable-source',files:expected.files,sha256:expected.sha256,
        verified:!!verify,written:!!output}};
  }finally{
    rmSync(dir,{recursive:true,force:true});
  }
}

const request=options(process.argv.slice(2));
const snapshot=await candidatePlan(),report=screen(snapshot);
if(request.mode==='--screen'){
  console.log(JSON.stringify(report));
}else{
  const versions=request.installed?
    report.installed.filter(h=>h.canRecompile).map(h=>h.versionKey):request.versions;
  const inputs=request.records??selectBatch(snapshot,versions);
  const plan=compilePlan(snapshot,inputs);
  if(request.installed)assert.deepEqual(plan.additions,[]);
  for(const key of plan.additions)assert(report.eligible.includes(key),'Version not eligible for admission');
  const reviewed=plan.checks.map(c=>c.versionKey);
  if(request.verify)assert.deepEqual(reviewed,request.versions,'Noncanonical bundle selection');
  const summary={scope:plan.scope,source:plan.source,baseline:plan.baseline.length,additions:plan.additions,
    reviewed,screen:report.summary};
  if(request.mode!=='--check')Object.assign(summary,exercise(request,report,plan));
  console.log('IDENTITY_INTAKE '+JSON.stringify(summary));
}
