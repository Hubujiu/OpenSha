// Reuse the inventory's pinned parser. The audit resolves symbols over the
// supplied sources only. It never evaluates snippets or imports a reviewed file.
import {readFileSync} from "node:fs";
import ts from "../ability-inventory/node_modules/typescript/lib/typescript.js";
const {typescript}=JSON.parse(readFileSync(new URL("../ability-inventory/package.json",import.meta.url))).dependencies;
if(ts.version!==typescript)throw Error("Install tools/ability-inventory's pinned TypeScript");
export {ts};
const K=ts.SyntaxKind;

export function syntax(files){
  const options={noLib:true,allowJs:true,allowImportingTsExtensions:true,
    module:ts.ModuleKind.ESNext,moduleResolution:ts.ModuleResolutionKind.Bundler,target:ts.ScriptTarget.Latest};
  const sources=new Map([...files].map(([file,text])=>[file,ts.createSourceFile(file,text,options.target,true)]));
  const host={...ts.createCompilerHost(options),getCurrentDirectory:()=>"/",
    directoryExists:()=>true,getDirectories:()=>[],realpath:p=>p,
    fileExists:p=>sources.has(p.replace(/^\//,"")),
    readFile:p=>files.get(p.replace(/^\//,"")),
    getSourceFile:p=>sources.get(p.replace(/^\//,""))};
  const checker=ts.createProgram([...files.keys()],options,host).getTypeChecker();
  function declaration(node){
    let symbol=checker.getSymbolAtLocation(node);
    if(symbol?.flags&ts.SymbolFlags.Alias){
      const target=checker.getAliasedSymbol(symbol);
      if(target?.declarations)symbol=target;
    }
    return symbol?.valueDeclaration??symbol?.declarations?.[0];
  }
  return {sources,declaration};
}

export function unwrap(n){
  while(ts.isParenthesizedExpression(n)||ts.isAsExpression(n)||ts.isSatisfiesExpression(n)||
      ts.isTypeAssertionExpression(n)||ts.isNonNullExpression(n))n=n.expression;
  return n;
}
export function name(n){
  if(!n)return;
  n=unwrap(n);
  if(ts.isPropertyAccessExpression(n))return n.name.text;
  if(ts.isElementAccessExpression(n)&&ts.isStringLiteralLike(n.argumentExpression))return n.argumentExpression.text;
  if(ts.isIdentifier(n)||ts.isStringLiteralLike(n)||ts.isNumericLiteral(n))return n.text;
}

// Generated data is exempt only at closed literal declarations. An expression
// with a computed key, reference, spread, function or getter is executable.
function literal(n){
  n=unwrap(n);
  if(ts.isArrayLiteralExpression(n))return n.elements.every(literal);
  if(ts.isObjectLiteralExpression(n)){
    const keys=new Set();
    return n.properties.every(p=>{
      if(!ts.isPropertyAssignment(p)||ts.isComputedPropertyName(p.name))return false;
      const key=name(p.name);
      if(key===undefined||key==="__proto__"||keys.has(key))return false;
      keys.add(key);
      return literal(p.initializer);
    });
  }
  if(ts.isPrefixUnaryExpression(n))return n.operator===K.MinusToken&&
    ts.isNumericLiteral(n.operand)&&Number.isFinite(+n.operand.text);
  return ts.isStringLiteralLike(n)||ts.isNumericLiteral(n)&&Number.isFinite(+n.text)||
    [K.TrueKeyword,K.FalseKeyword,K.NullKeyword].includes(n.kind);
}
const generated=new Set(("replayWire phases contests useTimings ruleTimings aliases ruleGates ruleQueries "+
  "basePack seizable trials progressions compulsory pilotRoster roster localDraftLimits "+
  "standardExtraExcluded catalog programs").split(" "));
export function dataStatements(sf,report){
  const skip=new Set(),file=sf.fileName.replace(/^\//,"");
  const schema=file==="engine/atomic/effect-schema.ts",lean=file==="engine/generated.ts";
  if(!schema&&!lean&&!/^content\/(?:training-[^/]+|bot-policies)\.[cm]?[jt]s$/.test(file))return skip;
  const required=new Set(schema?["schemas","routes"]:lean?generated:[]);
  for(const s of sf.statements){
    if(ts.isTypeAliasDeclaration(s)||ts.isInterfaceDeclaration(s)||
        ts.isImportDeclaration(s)&&s.importClause?.isTypeOnly||ts.isExportDeclaration(s)&&s.isTypeOnly)continue;
    const declarations=ts.isVariableStatement(s)&&s.declarationList;
    if(schema&&(!declarations||!declarations.declarations.some(d=>required.has(name(d.name)))))continue;
    if(!declarations||!(declarations.flags&ts.NodeFlags.Const)||
        declarations.declarations.some(d=>!ts.isIdentifier(d.name)||!d.initializer||!literal(d.initializer)||
          (schema||lean)&&!required.delete(d.name.text))){
      report(s,"executable-data","expected closed literal data");
      continue;
    }
    skip.add(s);
  }
  for(const id of required)report(sf,"missing-data",id);
  return skip;
}

// Finite constant folding for code such as prefix + (flag ? suffixA : suffixB).
// Unknown values stay unknown. Cap both the number and size of alternatives.
const operators=new Map([
  [K.PlusToken,(a,b)=>a+b],[K.MinusToken,(a,b)=>a-b],[K.AsteriskToken,(a,b)=>a*b],
  [K.SlashToken,(a,b)=>a/b],[K.PercentToken,(a,b)=>a%b],[K.LessThanLessThanToken,(a,b)=>a<<b],
  [K.BarToken,(a,b)=>a|b],[K.CaretToken,(a,b)=>a^b],
]);
const limit=64;
function combine(x,y,op){
  const out=new Set();
  for(const a of x)for(const b of y){
    const v=op(a,b);
    if(typeof v==="string"?v.length<=512:Number.isFinite(v))out.add(v);
    if(out.size===limit)return [...out];
  }
  return [...out];
}
export function constants(declaration){
  const cache=new WeakMap();
  function origin(node){
    const n=unwrap(node);
    if(!ts.isIdentifier(n)&&!ts.isPropertyAccessExpression(n))return;
    const d=declaration(n);
    if(!d||!ts.isVariableDeclaration(d)&&!ts.isPropertyAssignment(d))return;
    if(ts.isVariableDeclaration(d)&&ts.isForStatement(d.parent.parent))return;
    return d.initializer;
  }
  function resolve(node,depth=0){
    const n=unwrap(node);
    if(depth>20)return n;
    if(ts.isCallExpression(n)&&ts.isPropertyAccessExpression(n.expression)&&
        name(n.expression.expression)==="Object"&&["freeze","seal"].includes(name(n.expression))&&
        n.arguments.length===1)return resolve(n.arguments[0],depth+1);
    const ref=origin(n);
    return ref?resolve(ref,depth+1):n;
  }
  function values(n,depth=0){
    n=unwrap(n);
    if(ts.isStringLiteralLike(n))return [n.text];
    if(ts.isNumericLiteral(n))return [+n.text];
    if(depth>20)return [];
    if(cache.has(n))return cache.get(n);
    cache.set(n,[]);
    const read=x=>values(x,depth+1),xs=fold(n,read);
    cache.set(n,xs);
    return xs;
  }
  function fold(n,read){
    if(ts.isConditionalExpression(n))return [...read(n.whenTrue),...read(n.whenFalse)].slice(0,limit);
    if(ts.isPrefixUnaryExpression(n)&&n.operator===K.MinusToken)return read(n.operand).map(x=>-x);
    if(ts.isBinaryExpression(n)){
      const op=operators.get(n.operatorToken.kind);
      if(op)return combine(read(n.left),read(n.right),op);
      if([K.BarBarToken,K.QuestionQuestionToken,K.AmpersandAmpersandToken].includes(n.operatorToken.kind))
        return [...read(n.left),...read(n.right)].slice(0,limit);
    }
    if(ts.isTemplateExpression(n)){
      let xs=[n.head.text];
      for(const span of n.templateSpans)xs=combine(xs,read(span.expression),(a,b)=>a+b+span.literal.text);
      return xs;
    }
    if(ts.isCallExpression(n)){
      const target=n.expression,args=n.arguments;
      if(ts.isIdentifier(target)&&args.length===1){
        if(target.text==="String")return read(args[0]).map(String);
        if(target.text==="Number")return read(args[0]).map(Number);
      }
      if(!ts.isPropertyAccessExpression(target))return [];
      const method=name(target),base=target.expression;
      if(method==="concat")return args.reduce((xs,x)=>combine(xs,read(x),(a,b)=>String(a)+b),read(base));
      if(method==="join"&&args.length===1&&read(args[0]).includes("")){
        const array=resolve(base);
        if(ts.isArrayLiteralExpression(array))
          return array.elements.reduce((xs,x)=>combine(xs,read(x),(a,b)=>a+b),[""]);
      }
      if(name(base)==="String"&&["fromCharCode","fromCodePoint"].includes(method)){
        return args.reduce((xs,x)=>combine(xs,read(x),(a,b)=>
          Number.isInteger(b)&&b>=0&&b<=0x10ffff?a+String[method](b):NaN),[""]);
      }
    }
    if(ts.isElementAccessExpression(n)){
      const a=resolve(n.expression);
      if(ts.isArrayLiteralExpression(a))return read(n.argumentExpression).flatMap(i=>
        Number.isInteger(+i)&&+i>=0&&+i<a.elements.length?read(a.elements[+i]):[]);
      if(ts.isObjectLiteralExpression(a))return read(n.argumentExpression).flatMap(k=>{
        const p=a.properties.find(p=>ts.isPropertyAssignment(p)&&name(p.name)===String(k));
        return p?read(p.initializer):[];
      });
    }
    const ref=origin(n);
    return ref?read(ref):[];
  }
  // Keep literal runs next to unknown text, e.g. prefix + "曹" + "操".
  // The separator cannot join two fragments across a dynamic value.
  function fragments(node,depth=0){
    const n=unwrap(node),known=values(n);
    if(known.length)return known;
    const read=x=>fragments(x,depth+1);
    if(depth<20){
      if(ts.isBinaryExpression(n)&&n.operatorToken.kind===K.PlusToken)
        return combine(read(n.left),read(n.right),(a,b)=>a+b);
      if(ts.isTemplateExpression(n)){
        let xs=[n.head.text];
        for(const span of n.templateSpans)xs=combine(xs,read(span.expression),(a,b)=>a+b+span.literal.text);
        return xs;
      }
    }
    return ["\0"];
  }
  return {values,fragments,resolve,origin};
}
