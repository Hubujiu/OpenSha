import assert from "node:assert/strict";
import {parse} from "acorn";
const key=p=>p?.computed?null:p?.key?.name??p?.key?.value??null;
const UNKNOWN=Symbol("unknown");
function value(n){if(!n)return UNKNOWN;if(n.type==="Literal")return n.value===null||["boolean","number","string"].includes(typeof n.value)?n.value:UNKNOWN;if(n.type==="TemplateLiteral"&&!n.expressions.length)return n.quasis.map(q=>q.value.cooked).join("");if(n.type==="ArrayExpression"){const a=n.elements.map(value);return a.includes(UNKNOWN)?UNKNOWN:a;}if(n.type==="ObjectExpression"){const a=Object.create(null);for(const p of n.properties){const k=key(p),v=value(p.value);if(k===null||v===UNKNOWN)return UNKNOWN;a[k]=v;}return a;}return UNKNOWN;}
const props=n=>new Map((n?.properties??[]).map(p=>[key(p),p.value]));
function objectFile(text,f,name){const tree=parse(text,{sourceType:"module",ecmaVersion:"latest",locations:true});const candidates=tree.body.flatMap(x=>x.declarations??[]).filter(x=>x.id.name===name);assert.equal(candidates.length,1,f+" declaration");const obj=candidates[0].init;assert.equal(obj.type,"ObjectExpression",f+" literal object");if(name!=="translates")assert.ok(obj.properties.every(p=>key(p)!==null),f+" computed property");return {obj,text,tree};}
function csv(s){const rows=[];let row=[],field="",quoted=false;for(let i=0;i<s.length;i++){const c=s[i];if(c==='"'){if(quoted&&s[i+1]==='"'){field+='"';i++;}else quoted=!quoted;}else if(c===","&&!quoted){row.push(field);field="";}else if((c==="\n"||c==="\r"&&s[i+1]!=="\n")&&!quoted){row.push(field);rows.push(row);row=[];field="";}else if(c!=="\r"||quoted)field+=c;}assert.ok(!quoted);if(field||row.length){row.push(field);rows.push(row);}const keys=rows.shift();return rows.filter(x=>x.some(Boolean)).map(x=>{assert.equal(x.length,keys.length);return Object.fromEntries(keys.map((k,i)=>[k,x[i]]));});}
const distinct=a=>[...new Set(a)],norm=s=>typeof s==="string"?s.normalize("NFC").trim():null;
function walk(n,fn){if(!n||typeof n!=="object")return;if(typeof n.type==="string")fn(n);for(const [k,v] of Object.entries(n)){if(["loc","start","end","raw"].includes(k))continue;if(Array.isArray(v))for(const x of v)walk(x,fn);else if(v&&typeof v==="object")walk(v,fn);}}
function staticExpr(n,env){
 if(!n)return UNKNOWN;if(n.type==="Literal")return n.value===null||["boolean","number","string"].includes(typeof n.value)?n.value:UNKNOWN;if(n.type==="Identifier")return env[n.name]??UNKNOWN;
 if(n.type==="MemberExpression"&&!n.computed&&n.object.type==="Identifier"&&n.object.name==="_status"&&n.property.name==="mode")return UNKNOWN;
 if(n.type==="UnaryExpression"&&n.operator==="!"){const a=staticExpr(n.argument,env);return a===UNKNOWN?UNKNOWN:!a;}
 if(n.type==="ArrayExpression"){const a=n.elements.map(x=>staticExpr(x,env));return a.includes(UNKNOWN)?UNKNOWN:a;}
 if(n.type==="CallExpression"&&n.callee.type==="MemberExpression"&&!n.callee.computed&&n.callee.property.name==="includes"&&n.arguments.length===1){const a=staticExpr(n.callee.object,env),b=staticExpr(n.arguments[0],env);return Array.isArray(a)&&b!==UNKNOWN?a.includes(b):UNKNOWN;}
 if(n.type==="BinaryExpression"&&["==","===","!=","!=="].includes(n.operator)){const a=staticExpr(n.left,env),b=staticExpr(n.right,env);return a===UNKNOWN||b===UNKNOWN?UNKNOWN:(n.operator==="=="||n.operator==="===")?a===b:a!==b;}
 if(n.type==="LogicalExpression"){const a=staticExpr(n.left,env),b=staticExpr(n.right,env);if(n.operator==="&&")return a===false||b===false?false:a===true&&b===true?true:UNKNOWN;if(n.operator==="||")return a===true||b===true?true:a===false&&b===false?false:UNKNOWN;}
 return UNKNOWN;
}
const UNKNOWN_RETURN=Symbol("fallthrough");
function flow(stmts,env){let possible=[UNKNOWN_RETURN];for(const s of stmts){if(!possible.includes(UNKNOWN_RETURN))break;let step;if(s.type==="ReturnStatement")step=[staticExpr(s.argument,env)];else if(s.type==="BlockStatement")step=flow(s.body,env);else if(s.type==="IfStatement"){const v=staticExpr(s.test,env),ev=x=>!x?[UNKNOWN_RETURN]:flow(x.type==="BlockStatement"?x.body:[x],env);step=v===true?ev(s.consequent):v===false?ev(s.alternate):distinct([...ev(s.consequent),...ev(s.alternate)]);}else step=[UNKNOWN];possible=distinct([...possible.filter(x=>x!==UNKNOWN_RETURN),...step]);}return possible;}
export function filterDecision(f){if(!f)return "pass";if(!["FunctionExpression","ArrowFunctionExpression"].includes(f.type))return "unknown";const env=Object.create(null);if(f.params[0]?.type==="Identifier")env[f.params[0].name]="identity";else if(f.params.length)return "unknown";const v=f.body.type==="BlockStatement"?flow(f.body.body,env):[staticExpr(f.body,env)];return v.length===1&&v[0]===true?"pass":v.length===1&&v[0]===false?"reject":"unknown";}
export {key,value,props,objectFile,csv,walk,distinct,norm,UNKNOWN};
