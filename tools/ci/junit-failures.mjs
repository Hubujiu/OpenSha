// Diagnostic only: bounded NSH JUnit attribute summaries, never XML bodies.
import {openSync,fstatSync,readSync,closeSync} from "node:fs";
const MAX_BYTES=8*1024*1024,MAX_ROWS=12,MAX_NODES=100000,MAX_DEPTH=64,MAX_TEXT=350;
const fail=()=>{throw Error("unrecognized JUnit report");};
function decode(value){
  return value.replace(/&(?:#x[0-9a-fA-F]+|#[0-9]+|amp|lt|gt|apos|quot);|&/g,token=>{
    if(token==="&")return fail();
    if(token[1]==="#"){
      const hex=token[2]==="x",n=Number.parseInt(token.slice(hex?3:2,-1),hex?16:10);
      if(!Number.isInteger(n)||n<1||n>0x10ffff||n>=0xd800&&n<=0xdfff)return fail();
      return String.fromCodePoint(n);
    }
    return {amp:"&",lt:"<",gt:">",apos:"'",quot:'"'}[token.slice(1,-1)];
  });
}
function attrs(text){
  const fields=Object.create(null);
  const pattern=/\s+([A-Za-z_][\w.:-]*)\s*=\s*(?:"([^"]*)"|'([^']*)')/y;
  let i=0;
  while(i<text.length){
    if(/^\s*$/.test(text.slice(i)))break;
    pattern.lastIndex=i;
    const m=pattern.exec(text);
    if(!m||Object.hasOwn(fields,m[1]))return fail();
    const raw=m[2]??m[3];
    if(raw.includes("<"))return fail();
    fields[m[1]]=decode(raw);
    i=pattern.lastIndex;
  }
  return fields;
}
function clean(value,limit){
  if(typeof value!=="string"||!value.trim())return "[missing]";
  // Do not emit multiline stacks, arbitrary XML bodies, control sequences,
  // URLs, email addresses, obvious secrets, or host absolute paths.
  let s=value.replace(/\x1b\[[0-?]*[ -/]*[@-~]/g,"").split(/[\r\n\u2028\u2029]/,1)[0];
  s=s.replace(/[\x00-\x1f\x7f-\x9f]/g," ").replace(/https?:\/\/[^\s"'<>]+/gi,"[url]")
    .replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi,"[email]")
    .replace(/\b(?:Bearer\s+|(?:api[_-]?key|token|secret|password|authorization)\s*[:=]\s*)[^\s,;]+/gi,"[secret]")
    .replace(/\b(?:gh[pousr]_[A-Za-z0-9_]+|sk-[A-Za-z0-9_-]{12,}|[a-zA-Z0-9_-]{16,}\.[a-zA-Z0-9_-]{10,}\.[a-zA-Z0-9_-]{10,})\b/g,"[secret]")
    .replace(/(?:[A-Za-z]:[\\/]|(?:^|\s)\/(?:home|Users|workspace|tmp|var|private)\/)[^\s"'<>]*/g,"[path]")
    .replace(/::/g,": :").trim();
  const chars=Array.from(s);
  return chars.length>limit?chars.slice(0,limit).join("")+"…":s||"[missing]";
}
export function summarizeJUnit(xml){
  if(typeof xml!=="string"||Buffer.byteLength(xml)>MAX_BYTES)return fail();
  const stack=[],rows=[];
  let count=0,nodes=0,root=false,finished=false,index=0;
  while(index<xml.length){
    const next=xml.indexOf("<",index);
    if(next<0){if(!stack.length&&xml.slice(index).trim())return fail();break;}
    if(!stack.length&&xml.slice(index,next).trim()&&xml.slice(index,next).trim()!=="\ufeff")return fail();
    index=next;
    if(xml.startsWith("<!--",index)||xml.startsWith("<![CDATA[",index)||xml.startsWith("<?",index)){
      const comment=xml.startsWith("<!--",index),cdata=xml.startsWith("<![CDATA[",index),end=comment?"-->":cdata?"]]>":"?>";
      if(cdata&&!stack.length)return fail();
      if(!comment&&!cdata&&(root||!xml.startsWith("<?xml",index)))return fail();
      const close=xml.indexOf(end,index+2);if(close<0)return fail();index=close+end.length;continue;
    }
    if(xml.startsWith("<!",index))return fail(); // Never parse DTD/entities.
    let end=index+1,quote="";
    for(;end<xml.length;end++){
      const ch=xml[end];
      if(quote){if(ch===quote)quote="";}
      else if(ch==='"'||ch==="'")quote=ch;
      else if(ch===">")break;
      else if(ch==="<")return fail();
      if(end-index>262144)return fail();
    }
    if(end===xml.length||quote)return fail();
    const tag=xml.slice(index+1,end),m=/^(\/?)([A-Za-z_][\w.:-]*)([\s\S]*)$/.exec(tag);
    if(!m)return fail();
    index=end+1;
    const [,closing,name,rest]=m;
    if(closing){
      if(rest.trim()||stack.at(-1)?.name!==name)return fail();
      stack.pop();if(!stack.length)finished=true;continue;
    }
    if(++nodes>MAX_NODES||stack.length>=MAX_DEPTH||finished)return fail();
    const self=rest.endsWith("/"),fields=attrs(self?rest.slice(0,-1):rest);
    if(!stack.length){
      if(root||!["testsuites","testsuite"].includes(name))return fail();
      root=true;
    }
    const parent=stack.at(-1);
    if(name==="testcase"&&parent?.name!=="testsuite")return fail();
    if(name==="failure"||name==="error"){
      if(parent?.name!=="testcase")return fail();
      if(!parent.failed){
        parent.failed=true;count++;
        if(rows.length<MAX_ROWS)rows.push({class:clean(parent.fields.classname,150),name:clean(parent.fields.name,200),
          kind:name,message:clean(fields.message,MAX_TEXT)});
      }
    }
    if(!self)stack.push({name,fields,failed:false});
    else if(!stack.length)finished=true;
  }
  if(!root||!finished||stack.length)return fail();
  return {count,rows,omitted:count-rows.length};
}
export function readJUnitSummary(path){
  let fd;
  try{
    fd=openSync(path,"r");
    const stat=fstatSync(fd);
    if(!stat.isFile()||stat.size>MAX_BYTES)return null;
    const bytes=Buffer.alloc(stat.size);
    let n=0;
    while(n<bytes.length){const got=readSync(fd,bytes,n,bytes.length-n,null);if(!got)return null;n+=got;}
    // Detect a report changing/growing while read; do not print a partial one.
    if(fstatSync(fd).size!==stat.size)return null;
    return summarizeJUnit(new TextDecoder("utf-8",{fatal:true}).decode(bytes));
  }catch{return null;}finally{if(fd!==undefined)try{closeSync(fd);}catch{}}
}
export function reportJUnitFailures(path,write=console.error){
  try{
    const report=readJUnitSummary(path);
    if(!report){write("JUnit summary unavailable; see preserved headless.xml artifact.");return;}
    write("JUnit failed cases: "+report.count+" (showing "+report.rows.length+", omitted "+report.omitted+"); see preserved headless.xml.");
    for(const row of report.rows)write("JUnit failure "+JSON.stringify(row));
  }catch{/* Diagnostic errors must never displace the original runner failure. */}
}
