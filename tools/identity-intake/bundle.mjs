// Bundle verification consumes a closed, locally rebuilt file set. The
// caller-supplied tree is only ever treated as bytes. Its manifest does not
// choose filenames, specify a tool command, or authorize an extra version.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {lstatSync,mkdirSync,mkdtempSync,readdirSync,readFileSync,realpathSync,renameSync,rmSync,writeFileSync} from 'node:fs';
import {basename,dirname,isAbsolute,relative,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';

const root=fileURLToPath(new URL('../../',import.meta.url));
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
const json=data=>JSON.stringify(data,null,2)+'\n';
const maxSelection=65536;
const available=path=>!lstatSync(path,{throwIfNoEntry:false});
const regular=path=>assert(lstatSync(path).isFile(),'Expected a regular file '+path);
const directory=path=>assert(lstatSync(path).isDirectory(),'Expected a directory '+path);

export function newOutput(path){
  const dest=resolve(path);
  assert(available(dest),'Select a new output directory');
  let ancestor=dirname(dest);
  while(available(ancestor))ancestor=dirname(ancestor);
  const local=relative(root,resolve(realpathSync(ancestor),relative(ancestor,dest)));
  if(!isAbsolute(local)){
    const top=local.split(/[\\/]/)[0].toLowerCase();
    assert(!['.git','art','content','docs','engine','formal','licenses','standard','style-review','tools','ui'].includes(top),
      'Choose an output outside the installed source directories');
  }
  return dest;
}

export function readKeys(path,kind){
  directory(path);
  // Reject an obvious mode mismatch before the isolated build. The exact
  // file set and contents are always checked again by verifyFiles.
  if(kind!==undefined){
    const app=lstatSync(resolve(path,'App.tsx'),{throwIfNoEntry:false});
    const matches=kind==='evidence' ? app===undefined : kind==='playable-source'&&app?.isFile();
    assert(matches,'Expected '+kind+' bundle');
  }
  const file=resolve(path,'selection.json');
  regular(file);
  assert(lstatSync(file).size<=maxSelection,'Oversized selection');
  const bytes=readFileSync(file,'utf8');
  const data=JSON.parse(bytes);
  assert(Array.isArray(data?.reviewed)&&bytes===json({schema:1,reviewed:data.reviewed}),
    'Expected an exact selection');
  return data.reviewed;
}

// No symlinks, device files or case aliases in the source archive. Use the
// same relative paths on Windows and POSIX. Never archive transient caches.
function walk(dir,name,add){
  const file=resolve(dir,name);
  const info=lstatSync(file);
  if(info.isDirectory()){
    for(const item of readdirSync(file).sort()){
      if(name==='formal'&&['.lake','states','.nsh'].includes(item))continue;
      assert(!item.includes('\\')&&!item.includes(':'),'Nonportable file name');
      walk(dir,name+'/'+item,add);
    }
  }else{
    regular(file);
    add(name,readFileSync(file));
  }
}

const archives=new WeakMap();
function contents(expected){
  const bytes=archives.get(expected);
  assert(bytes,'Expected a locally generated inventory');
  return bytes;
}

export function inventory(dir,entries,selection){
  assert(selection.length>0&&new Set(selection).size===selection.length);
  const bytes=new Map(),folded=new Set();
  const add=(name,body)=>{
    assert(name.split('/').every(part=>part&&part!=='.'&&part!=='..'&&!part.includes('\\')&&!part.includes(':')),
      'Invalid archive path');
    assert(!folded.has(name.toLowerCase()),'Repeated archive path '+name);
    folded.add(name.toLowerCase());
    bytes.set(name,Buffer.from(body));
  };
  for(const entry of entries){
    assert(/^[a-zA-Z0-9_.-]+(?:\/[a-zA-Z0-9_.-]+)*$/.test(entry)
      &&!entry.split('/').some(part=>part==='.'||part==='..'),'Invalid archive entry');
    walk(dir,entry,add);
  }
  add('selection.json',json({schema:1,reviewed:selection}));
  assert(bytes.get('selection.json').length<=maxSelection);
  const files=[...bytes.keys()].sort().map(path=>{
    const body=bytes.get(path);
    return {path,bytes:body.length,sha256:sha(body)};
  });
  add('manifest.json',json({schema:1,files}));
  const receipt=Object.freeze({files:files.length,sha256:sha(bytes.get('manifest.json'))});
  archives.set(receipt,bytes);
  return receipt;
}

export function verifyFiles(directoryPath,expected){
  const known=new Map([['',new Set()]]);
  for(const name of contents(expected).keys()){
    const parts=name.split('/');
    let parent='';
    for(const [index,part] of parts.entries()){
      known.get(parent).add(part);
      parent=parent?parent+'/'+part:part;
      if(index<parts.length-1&&!known.has(parent))known.set(parent,new Set());
    }
  }
  for(const [parent,children] of known){
    const dir=resolve(directoryPath,parent);
    directory(dir);
    const entries=readdirSync(dir);
    assert(entries.length===children.size&&entries.every(n=>children.has(n)),
      'Missing or unexpected entry in '+(parent||'bundle'));
  }
  for(const [name,body] of contents(expected)){
    const path=resolve(directoryPath,name);
    regular(path);
    assert(lstatSync(path).size===body.length&&readFileSync(path).equals(body),'Different content at '+name);
  }
}

export function publish(output,expected){
  const dest=newOutput(output),parent=dirname(dest);
  mkdirSync(parent,{recursive:true});
  const tmp=mkdtempSync(resolve(parent,'.'+basename(dest)+'-'));
  try{
    for(const [name,body] of contents(expected)){
      const file=resolve(tmp,name);
      mkdirSync(dirname(file),{recursive:true});
      writeFileSync(file,body,{flag:'wx'});
    }
    verifyFiles(tmp,expected);
    assert(available(dest),'Output already exists');
    renameSync(tmp,dest);
  }finally{
    rmSync(tmp,{recursive:true,force:true});
  }
}
