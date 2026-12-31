import assert from 'node:assert/strict';
import {lstatSync,readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {newOutput,readKeys} from './bundle.mjs';

// The command fixes the build and verification scope. An input directory
// cannot choose a cheaper set of checks by omitting files or editing JSON.
export function bundleKind(mode){
  if(mode==='--trial'||mode==='--verify-trial')return 'evidence';
  if(mode==='--admit'||mode==='--verify')return 'playable-source';
  throw Error('Expected a bundle command');
}

export function options([mode='--check',...args]){
  assert(['--screen','--check','--trial','--admit','--verify','--verify-trial'].includes(mode),
    'Choose --screen, --check, --trial, --admit, --verify or --verify-trial');
  const records=[],versions=[];
  let installed=false,subsets=false,part;
  if(mode==='--verify'||mode==='--verify-trial'){
    assert(args.length===1&&args[0]&&!args[0].startsWith('--'),'Expected one bundle directory');
    const verify=resolve(args[0]);
    return {mode,verify,versions:readKeys(verify,bundleKind(mode))};
  }
  if(mode==='--screen')assert(!args.length,'Screening always covers the complete snapshot');
  let output;
  for(let i=0;i<args.length;i++){
    const option=args[i];
    if(option==='--subsets'){
      assert(mode==='--trial'&&!subsets,'Select --trial --subsets once');
      subsets=true;
      continue;
    }
    if(option==='--installed'){
      assert(!installed,'Duplicate --installed');
      installed=true;
      continue;
    }
    const value=args[++i];
    assert(value&&!value.startsWith('--'),'Expected a version, file or directory');
    if(option==='--part'){
      assert(!part&&/^[1-9][0-9]*\/[1-9][0-9]*$/.test(value),'Expected --part I/N');
      const [index,total]=value.split('/').map(Number);
      assert(index<=total&&Number.isSafeInteger(total),'Invalid trial partition');
      part={index,total};
    }else if(option==='--version')versions.push(value);
    else if(option==='--input'){
      const file=lstatSync(value);
      assert(file.isFile()&&file.size<=2000000,'Expected a regular candidate file');
      records.push(readFileSync(value,'utf8'));
    }else if(option==='--output'){
      assert(['--trial','--admit'].includes(mode)&&!output,'Select one new output directory');
      output=newOutput(value);
    }else throw Error('Unknown option '+option);
  }
  assert(Number(installed)+Number(versions.length>0)+Number(records.length>0)<=1,
    'Choose --installed, --version or --input');
  assert(!part||subsets,'Use --part with --trial --subsets');
  if(subsets){
    assert(!installed&&!records.length&&!output,'Subset trials accept new version keys only');
    return {mode,subsets,versions:versions.length?versions:undefined,part:part??{index:1,total:1}};
  }
  return {mode,output,installed,versions:versions.length?versions:undefined,records:records.length?records:undefined};
}
