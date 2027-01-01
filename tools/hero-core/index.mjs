// A syntactic boundary for the interpreter. Roster facts come from the same
// inputs as admission, never a copied list of heroes, approved lines or IDs.
import {readdirSync,readFileSync} from "node:fs";
import {constants,dataStatements,name,syntax,ts,unwrap} from "./ast.mjs";

const K=ts.SyntaxKind;
const eq=new Set([K.EqualsEqualsEqualsToken,K.ExclamationEqualsEqualsToken,K.EqualsEqualsToken,K.ExclamationEqualsToken]);
const rawId=/(?:^|[^a-zA-Z0-9_])(?:msgs|sk)-[0-9]+/;
const programField=/^(?:id|program|programId|ruleId|generalPageId|skillPageId|heroId)$/i;
const tables=/^(?:roster|trials|pilotRoster|actors|probes|seizable|progressions|compulsory|heroCatalog|heroSkillBindings|heroCompositions|skillReferences|linkedSkills|installedCatalog|compiledQueries|programs|\w+Programs|schemas|routes)$/;
const indexMethods=new Set(["at","slice","splice","pop","shift","get","has","next"]);
const transforms=new Set(["slice","map","flatMap","filter","toReversed","reverse","sort","toSorted","values","entries"]);
const escape=s=>s.replace(/[.*+?^$()|[\]\\]/g,"\\$&");

export function vocabulary(bindings,actors,grants){
  const heroes=new Set(actors.map(a=>a.name)),keys=new Set(),programs=new Set(),versions=new Set();
  let initial=0;
  for(const {versionKey,general,skills} of bindings){
    versions.add(versionKey);heroes.add(general.name);
    for(const s of skills){
      initial++;
      keys.add(s.key);
      for(const id of s.dslRuleIds)programs.add(id);
    }
  }
  for(const key of grants)keys.add(key);
  const words=[...versions,...heroes,...keys];
  if(!words.length||words.some(s=>typeof s!=="string"||!s))throw Error("Empty identity vocabulary");
  const match=new RegExp(words.sort((a,b)=>b.length-a.length).map(escape).join("|"));
  const counts={versions:versions.size,initial,grants:grants.length,programs:programs.size,
    actors:actors.length,names:heroes.size};
  return {match,programs,counts};
}

async function installed(){
  const {heroSkillBindings}=await import("../../content/hero-skill-bindings.ts");
  const {actors}=await import("../../standard/lab.ts");
  const {skillFields}=await import("../../content/skill-fields.ts");
  const {skillProgress}=await import("../../content/skill-progress.ts");
  const grants=[...skillFields,...skillProgress].flatMap(a=>a.grant?[a.grant.key]:[]);
  if(!heroSkillBindings.length||!actors.length||heroSkillBindings.some(h=>!h.executableDslComplete))
    throw Error("Product admission must provide complete DSL bindings");
  return vocabulary(heroSkillBindings,actors,grants);
}

const fileOf=node=>node.getSourceFile().fileName.replace(/^\//,"");
function rangeEndpoint(n,declaration){
  // The DSL reserves disjoint hundred-thousand-wide bands. Their lower
  // endpoints sometimes coincide with the first installed program.
  const call=n.parent;
  if(!ts.isCallExpression(call)||call.arguments.length!==3||!fileOf(n).startsWith("engine/skill-dsl/"))return false;
  const [field,lo,hi]=call.arguments;
  if(lo!==n&&hi!==n||name(field)!=="id"||!ts.isNumericLiteral(lo)||!ts.isNumericLiteral(hi)||+lo.text%100000>1||
      +hi.text!==Math.floor(+lo.text/100000)*100000+99999)return false;
  const fn=declaration(call.expression);
  return !!fn&&ts.isFunctionDeclaration(fn)&&name(fn.name)==="integer"&&fileOf(fn)==="engine/skill-dsl/data.ts";
}

export function audit(files,vocab){
  const {sources,declaration}=syntax(files),{values,fragments,resolve,origin}=constants(declaration);
  const findings=[],seen=new Set(),data=[];
  const output=(node,kind,text)=>{
    const sf=node.getSourceFile(),file=fileOf(node);
    const {line,character}=sf.getLineAndCharacterOfPosition(node.getStart(sf));
    const key=[file,line,character,kind,text].join("/");
    if(!seen.has(key))findings.push({file,line:line+1,column:character+1,kind,text});
    seen.add(key);
  };
  function selector(node,depth=0){
    if(depth>10)return;
    const n=unwrap(node),key=name(n);
    if(key==="versionKey")return "version";
    if(key==="skillId")return "identity";
    if(key==="name"&&n.expression&&/^(?:general|hero)$/.test(name(n.expression)))return "identity";
    if(programField.test(key))return "program";
    if(ts.isElementAccessExpression(n)&&values(n.argumentExpression).some(k=>programField.test(k)))return "program";
    if(ts.isElementAccessExpression(n)&&ts.isCallExpression(n.expression)&&name(n.expression.expression)==="split")
      return selector(n.expression,depth+1);
    if(ts.isIdentifier(n)){
      const d=declaration(n);
      if(d&&ts.isBindingElement(d)&&d.propertyName)return selector(d.propertyName,depth+1);
      const bound=origin(n);
      if(bound)return selector(bound,depth+1);
    }
    if(ts.isCallExpression(n)){
      const fn=resolve(n.expression);
      if(ts.isArrowFunction(fn))return selector(fn.body,depth+1);
      if(ts.isPropertyAccessExpression(fn)&&["split","slice","substring"].includes(name(fn)))
        return selector(fn.expression,depth+1);
      if(n.arguments.length&&["String","Number","parseInt"].includes(name(n.expression)))
        return selector(n.arguments[0],depth+1);
    }
  }
  // A draft deals a prefix from a shuffled copy. It does not select a
  // roster position. Only trust the actual shuffle in the same block.
  function shuffled(d,n){
    if(!d||!ts.isVariableDeclaration(d))return false;
    const block=d.parent.parent.parent;
    if(!ts.isBlock(block))return false;
    return block.statements.some(s=>{
      if(s.pos<d.end||s.end>n.pos||!ts.isExpressionStatement(s)||!ts.isCallExpression(s.expression))return false;
      const call=s.expression;
      if(call.arguments.length!==2||declaration(call.arguments[1])!==d)return false;
      const fn=declaration(call.expression);
      return fn&&ts.isFunctionDeclaration(fn)&&name(fn.name)==="shuffle"&&fileOf(fn)==="engine/zones.ts";
    });
  }
  function table(node,depth=0){
    if(depth>12)return false;
    const n=unwrap(node),key=name(n);
    if(tables.test(key))return true;
    if(ts.isIdentifier(n)){
      const d=declaration(n);
      if(d&&tables.test(name(d.name)))return true;
      if(d&&ts.isImportSpecifier(d)){
        const source=d.parent.parent.parent.moduleSpecifier.text;
        if(tables.test(name(d.propertyName??d.name))||/\/content\/(?:compiled\/)?skill-/.test(source))return true;
      }
      const ref=origin(n);
      return !!ref&&table(ref,depth+1)&&!shuffled(d,n);
    }
    if(ts.isPropertyAccessExpression(n)){
      if(["rules","skills","heroes","bindings","generals"].includes(key)&&
          (name(n.expression)==="basePack"||table(n.expression,depth+1)))return true;
      const ref=origin(n);
      return !!ref&&table(ref,depth+1);
    }
    if(ts.isConditionalExpression(n))return table(n.whenTrue,depth+1)||table(n.whenFalse,depth+1);
    if(ts.isCallExpression(n)&&ts.isPropertyAccessExpression(n.expression)&&transforms.has(name(n.expression)))
      return table(n.expression.expression,depth+1);
    if(ts.isArrayLiteralExpression(n))return n.elements.some(e=>ts.isSpreadElement(e)&&table(e.expression,depth+1));
    if(ts.isNewExpression(n)&&n.arguments?.length)return table(n.arguments[0],depth+1);
    return false;
  }
  function literalTable(node,key){
    const n=resolve(node);
    if(ts.isObjectLiteralExpression(n))return n.properties.some(p=>/^[0-9]+$/.test(name(p.name)));
    if(ts.isArrayLiteralExpression(n))return n.elements.some(e=>ts.isFunctionExpression(e)||
      ts.isArrowFunction(e)||ts.isNumericLiteral(e)||ts.isIdentifier(e)||ts.isStringLiteralLike(e)&&
        (/^\d+$/.test(e.text)||!ts.isIdentifier(resolve(key))||name(resolve(key))!=="id"));
    return ts.isNewExpression(n)&&n.arguments?.length&&ts.isArrayLiteralExpression(resolve(n.arguments[0]));
  }
  function staticIndex(node,key){
    if(values(key).some(v=>v!=="")&&table(node))output(key,"catalog-index",name(node)??"roster");
    if(selector(key)==="program"&&literalTable(node,key))output(key,"program-table","constant table keyed by id");
  }
  function compare(selectorNode,other){
    const kind=selector(selectorNode);
    if(!kind)return;
    for(const value of values(other)){
      if(kind==="program"&&Number.isSafeInteger(+value)&&+value>0)output(other,"program-id",String(value));
      if(kind!=="program"&&value!==""&&!(kind==="version"&&value==="equipment"))
        output(other,"identity-match",String(value));
    }
  }
  function fixedPredicate(fn){
    if(!ts.isArrowFunction(fn)&&!ts.isFunctionExpression(fn))return false;
    if(!fn.parameters.length||fn.body.kind===K.TrueKeyword)return true;
    const index=fn.parameters[1];
    if(!index)return false;
    const fixed=(a,b)=>declaration(a)===index&&values(b).length>0;
    function visit(n){
      return ts.isBinaryExpression(n)&&eq.has(n.operatorToken.kind)&&
          (fixed(n.left,n.right)||fixed(n.right,n.left))||ts.forEachChild(n,visit);
    }
    return visit(fn.body);
  }
  function inspect(n){
    if(ts.isBinaryExpression(n)&&eq.has(n.operatorToken.kind)){
      compare(n.left,n.right);compare(n.right,n.left);
    }
    if(ts.isCaseClause(n))compare(n.parent.parent.expression,n.expression);
    if(ts.isElementAccessExpression(n))staticIndex(n.expression,n.argumentExpression);
    if(ts.isVariableDeclaration(n)&&n.initializer&&(ts.isArrayBindingPattern(n.name)||
        ts.isObjectBindingPattern(n.name)&&n.name.elements.some(e=>/^\d+$/.test(name(e.propertyName))))&&table(n.initializer))
      output(n,"catalog-index","destructured roster");
    if(ts.isCallExpression(n)){
      const callee=n.expression,arg=n.arguments[0],method=name(callee);
      if(arg&&/(?:ById|^byId|^programByKey|^lookupProgram|^programFor)$/.test(method)){
        for(const id of values(arg))if(+id>0)output(arg,"program-id",String(id));
      }
      if(ts.isPropertyAccessExpression(callee)){
        const receiver=callee.expression;
        if(indexMethods.has(method)){
          if(arg)staticIndex(receiver,arg);
          else if(method!=="slice"&&table(receiver))output(n,"catalog-index",method);
        }
        if(arg&&["includes","indexOf","has"].includes(method)&&selector(arg)==="program"&&literalTable(receiver,arg))
          output(arg,"program-table",method);
        if(arg&&["startsWith","endsWith","includes","indexOf"].includes(method)&&
            values(arg).some(v=>/^\d+$/.test(v))&&["version","identity"].includes(selector(receiver)))
          output(arg,"identity-match","fixed page number");
        if(arg&&["find","findLast","filter","findIndex"].includes(method)&&fixedPredicate(resolve(arg))&&table(receiver))
          output(n,"catalog-index",method);
      }
    }
    if(ts.isPropertyAssignment(n)&&programField.test(name(n.name)))compare(n.name,n.initializer);
    if(ts.isIdentifier(n)&&/[\u3400-\u9fff]/.test(n.text)){
      const hit=n.text.match(vocab.match);
      if(hit)output(n,"identity-property",hit[0]);
    }
    if(ts.isRegularExpressionLiteral(n)||ts.isTemplateHead(n)||ts.isTemplateMiddle(n)||ts.isTemplateTail(n)){
      const plain=n.text.replace(/\\u([a-fA-F\d]{4})/g,(_,code)=>String.fromCharCode(parseInt(code,16)));
      const hit=plain.match(rawId)??plain.match(vocab.match);
      if(hit)output(n,"identity-pattern",hit[0]);
    }
    if(ts.isStringLiteralLike(n)||ts.isTemplateExpression(n)||ts.isNumericLiteral(n)||
        ts.isBinaryExpression(n)&&!eq.has(n.operatorToken.kind)||ts.isCallExpression(n)){
      const joined=ts.isTemplateExpression(n)||ts.isBinaryExpression(n)&&n.operatorToken.kind===K.PlusToken;
      for(const value of joined?fragments(n):values(n)){
        if(typeof value==="string"){
          const hit=value.match(rawId)??value.match(vocab.match);
          if(hit)output(n,"identity",hit[0]);
        }
        // Short IDs overlap seats, costs and opcodes. Check those in
        // program positions only, while longer assigned IDs are distinctive.
        if(+value>=10000&&vocab.programs.has(+value)&&!rangeEndpoint(n,declaration))
          output(n,"program-id",String(value));
      }
    }
  }
  for(const [file,sf] of sources){
    for(const d of sf.parseDiagnostics)output(sf,"syntax",ts.flattenDiagnosticMessageText(d.messageText," "));
    const skip=dataStatements(sf,output);
    if(skip.size)data.push({file,declarations:skip.size});
    function walk(n){
      if(skip.has(n)||ts.isTypeNode(n)||ts.isInterfaceDeclaration(n)||ts.isTypeAliasDeclaration(n)||
         ts.isImportDeclaration(n)||ts.isExportDeclaration(n))return;
      inspect(n);
      ts.forEachChild(n,walk);
    }
    walk(sf);
  }
  return {files:files.size,...vocab.counts,data,findings};
}

function tree(){
  const files=new Map();
  for(const dir of ["engine","content"]){
    const root=new URL("../../"+dir+"/",import.meta.url);
    for(const entry of readdirSync(root,{recursive:dir==="engine"}).sort()){
      const file=entry.replaceAll("\\","/");
      if(dir==="content"&&file!=="bot-policies.ts"&&!file.startsWith("training-"))continue;
      if(/\.(?:[cm]?[jt]sx?|json)$/.test(file))files.set(dir+"/"+file,readFileSync(new URL(file,root),"utf8"));
    }
  }
  // The lobby and test layout constructors are part of the dispatch boundary.
  // A special case moved out of the reducer must still fail the audit.
  for(const file of ["content/identity-pool.ts","content/identity-profiles.ts","standard/identity.ts",
      "standard/unified-identity.ts","standard/hero-pilot.ts","standard/product-heroes.ts",
      "standard/product-table.ts","standard/five-seat-table.ts","tests/fixture-session.ts",
      "content/installed-pool.ts","standard/hero-registry.ts","ui/session.ts"]){
    files.set(file,readFileSync(new URL("../../"+file,import.meta.url),"utf8"));
  }
  return files;
}

if(import.meta.main){
  const files=tree();
  // lab.ts imports generated.ts. Validate that module before loading the
  // actor roster, even when the source under review fails the data check.
  const generated="engine/generated.ts",sf=ts.createSourceFile(generated,files.get(generated),ts.ScriptTarget.Latest,true);
  if(sf.parseDiagnostics.length)throw Error("Invalid generated TypeScript");
  dataStatements(sf,(_,kind,text)=>{throw Error(generated+" "+kind+" "+text);});
  const {findings,...report}=audit(files,await installed());
  for(const f of findings)console.error(f.file+":"+f.line+":"+f.column+" "+f.kind+" "+f.text);
  console.log("HERO_CORE "+JSON.stringify({...report,violations:findings.length}));
  if(findings.length)process.exitCode=1;
}
