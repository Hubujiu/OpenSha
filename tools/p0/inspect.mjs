// Read the *expanded* runtime union. In particular, imported aliases, intersections,
// multiple kind literals on one member and fall-through cases are all in use.
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readdirSync } from "node:fs";
import { basename, join, relative, resolve } from "node:path";
import ts from "typescript";
import { selectorIndex } from "./selectors.mjs";
import { shapeIndex } from "./shapes.mjs";

const parts = type => type.isUnion() ? type.types : [type];
const literals = type => parts(type).filter(t => t.isStringLiteral()).map(t => t.value);
const slash = path => path.replaceAll("\\", "/");
const digest = text => createHash("sha256").update(text.replaceAll("\r\n", "\n")).digest("hex");
const sort = items => [...new Set(items)].sort();
const prop = (checker, type, key) => checker.getTypeOfSymbol(type.getProperty(key));
const tags = { matching: "skill", afterDamage: "reaction", bus: "frame.op", loyalty: "choice.kind" };

function sourceRef(root, node, end = node) {
  const sf = node.getSourceFile();
  const line = n => sf.getLineAndCharacterOfPosition(n).line + 1;
  return { file: slash(relative(root, sf.fileName)), line: line(node.getStart()), end: line(end.end) };
}

function findTags(checker, kind, types) {
  const field = tags[kind] ?? ["stage", "step", "name", "choice"].find(key =>
    types.every(t => t.getProperty(key) && literals(prop(checker,t,key)).length));
  if (!field) return {};
  return {field,cases:sort(selectorValues(checker,field,types))};
}

// Read literal types from each union member before presentation. A printed
// alias (e.g. SimpleName) or a nested selector cannot be split as text.
function selectorValues(checker,field,types) {
  let values = types;
  for (const key of field.split(".")) {
    values = values.flatMap(t => parts(prop(checker,t,key))).filter(t => !(t.flags & ts.TypeFlags.Undefined));
  }
  return values.flatMap(literals);
}

function readEffect(checker, union, root, selectors, constructors) {
  const groups = new Map();
  for (const type of parts(union)) {
    const symbol = type.getProperty("kind");
    assert(symbol, "Effect member without kind");
    const kinds = parts(checker.getTypeOfSymbol(symbol));
    assert(kinds.every(t => t.isStringLiteral()), "Effect.kind must be a closed string union");
    for (const {value} of kinds) {
      if (!groups.has(value)) groups.set(value, []);
      groups.get(value).push(type);
    }
  }
  return Object.fromEntries([...groups].map(([kind, types]) => {
    const axes = {};
    const shapes = types.map(t => {
      const fields = {};
      for (const symbol of t.getProperties()) {
        if (symbol.name === "kind") continue;
        const optional = symbol.flags & ts.SymbolFlags.Optional;
        const type = checker.getTypeOfSymbol(symbol);
        const name = symbol.name + (optional ? "?" : "");
        const choices = literals(type);
        if (choices.length) axes[symbol.name] = sort([...(axes[symbol.name] ?? []),...choices]);
        fields[name] = checker.typeToString(type, symbol.valueDeclaration, ts.TypeFormatFlags.NoTruncation);
      }
      return { at: sourceRef(root,t.getProperty("kind").declarations[0]), fields };
    });
    const selector = findTags(checker,kind,types);
    if(selector.field)shapes.forEach((s,i)=>{
      s.selectors=sort(selectorValues(checker,selector.field,[types[i]]));
      assert(s.selectors.length,"Shape without a selector for "+kind);
    });
    delete axes[selector.field];
    const row = {kind, ...selector, axes, shapes, producers: []};
    selectors.define(row,types);
    constructors.define(row,types);
    return [kind,row];
  }));
}

function walk(node, visit) {
  visit(node);
  ts.forEachChild(node, child => walk(child,visit));
}

// Exactly the two dispatch switches, never unrelated nested switches on cards,
// prompt kinds or events with the same spelling.
function readDispatch(checker, root, fn, effects) {
  const matches = [];
  walk(fn, node => {
    if (ts.isSwitchStatement(node) && node.expression.getText() === "e.kind") matches.push(node);
  });
  assert.equal(matches.length,1,fn.name.text);
  const branches = [...matches[0].caseBlock.clauses];
  for (const [i, clause] of branches.entries()) {
    if (!ts.isCaseClause(clause)) continue;
    assert(ts.isStringLiteral(clause.expression));
    const key = clause.expression.text;
    assert(Object.hasOwn(effects,key), "Dispatcher without Effect: " + key);
    const row = effects[key];
    assert(!row.dispatch,"Duplicate Effect dispatcher: " + key);
    const body = branches.slice(i).find(c => c.statements.length);
    assert(body && ts.isCaseClause(body),"Empty Effect dispatcher: " + key);
    const calls = [];
    walk(body,node => {
      if (!ts.isCallExpression(node)) return;
      const decl = checker.getResolvedSignature(node)?.declaration;
      if (decl && !decl.getSourceFile().isDeclarationFile) {
        const site=sourceRef(root,decl);
        if (site.file.startsWith("engine/")) calls.push({call:node.expression.getText(),...site});
      }
    });
    row.dispatch = {fn:fn.name.text, ...sourceRef(root,clause,body), calls};
  }
}

// Only closed literal lists. Do not evaluate source or treat free text as a grant.
function strings(node) {
  if (ts.isAsExpression(node) || ts.isParenthesizedExpression(node)) return strings(node.expression);
  if (ts.isArrayLiteralExpression(node)) return node.elements.map(strings);
  assert(ts.isStringLiteral(node),"Expected a string literal in " + node.getText());
  return node.text;
}

export function inspect(root) {
  const roots = ["engine","standard"].flatMap(dir =>
    readdirSync(join(root,dir), {recursive:true}).filter(f => f.endsWith(".ts")).map(f => resolve(root,dir,f)));
  roots.sort((a,b)=>slash(a)<slash(b)?-1:slash(a)>slash(b)?1:0);
  const program = ts.createProgram(roots, {
    moduleResolution: ts.ModuleResolutionKind.Bundler, module: ts.ModuleKind.ESNext,
    target: ts.ScriptTarget.ES2023, strict:true, skipLibCheck:true, noEmit:true,
    allowImportingTsExtensions:true, types:[],
  });
  const checker = program.getTypeChecker();
  const problems = [...program.getSyntacticDiagnostics(),...program.getSemanticDiagnostics()];
  if (problems.length) throw Error(ts.formatDiagnostics(problems.slice(0,5), {
    getCurrentDirectory:()=>root, getCanonicalFileName:f=>f, getNewLine:()=>"\n",
  }));

  const file = name => program.getSourceFile(resolve(root, "engine", name + ".ts"));
  function named(name, module="model") {
    const decl = file(module).statements.find(n => n.name?.text === name);
    assert(decl,"Missing declaration " + module + "." + name);
    return checker.getTypeAtLocation(decl);
  }
  const union = named("Effect");
  const selectors = selectorIndex(checker,(node,end)=>sourceRef(root,node,end),union);
  const constructors = shapeIndex(checker,node=>sourceRef(root,node),union);
  const effects = readEffect(checker,union,root,selectors,constructors);
  const symbols = {};
  const source = {}, lines = new Map();
  const lists = {};
  const checks = [];
  const vocabulary = new Set(["loadout.grants","loadout.locked","masks.forbidden","events.talents","h108b.names"]);
  const fields = {};
  for (const [prefix,type] of Object.entries({g:"Game",p:"Player",t:"Turn",u:"Use",a:"Attack",d:"DamageEffect"})) {
    fields[prefix] = named(type).getProperties().map(p=>p.name);
  }
  // Two transient fields are declared on local intersections, outside Game.
  for (const [name,module] of [["Table","abilities/msgs-3998"],["Authority","abilities/msgs-263"]]) {
    fields.g = sort([...fields.g, ...named(name,module).getProperties().map(p=>p.name)]);
  }
  const variantKeys = type => sort(parts(type).flatMap(t => t.isStringLiteral() ? [t.value] : t.getProperties().map(p=>p.name)));
  const language = Object.fromEntries(["Operation","Program","Guard","Edit","Who","Binding"].map(k=>[k,variantKeys(named(k,"ruleset/language"))]));
  language.ContestEffect = sort(parts(named("ContestEffect","contest/types")).flatMap(t=>literals(prop(checker,t,"kind"))));
  language.Behaviour = sort(parts(named("Behaviour","cards")).flatMap(t => literals(prop(checker,t,"kind"))));
  language.Judge = sort(literals(prop(checker,named("Judge"),"reason")));
  language.Prompt = sort(parts(named("Prompt")).flatMap(t=>literals(prop(checker,t,"kind"))));
  language.Action = sort(parts(named("Action")).flatMap(t=>literals(prop(checker,t,"type"))));

  for (const path of roots) {
    const sf = program.getSourceFile(path);
    const module = basename(path, ".ts");
    const filePath = slash(relative(root,path));
    source[filePath] = digest(sf.text);
    lines.set(filePath,sf.text.split(/\r?\n/));
    function register(node) {
      if (!node.name || !ts.isIdentifier(node.name)) return;
      const key = module + "." + node.name.text;
      assert(!Object.hasOwn(symbols,key),"Ambiguous source key " + key);
      symbols[key] = sourceRef(root,node);
      if (vocabulary.has(key)) {
        const init=node.initializer;
        if (key === "h108b.names") {
          assert(ts.isObjectLiteralExpression(init));
          lists[key] = Object.fromEntries(init.properties.map(p=>[strings(p.name),strings(p.initializer)]));
        } else lists[key] = strings(ts.isNewExpression(init) ? init.arguments[0] : init);
      }
      if (["game.advance","effects.resolveEffect"].includes(key)) readDispatch(checker,root,node,effects);
    }
    for (const statement of sf.statements) {
      if (ts.isFunctionDeclaration(statement) && statement.body) register(statement);
      if (ts.isVariableStatement(statement)) for (const decl of statement.declarationList.declarations) register(decl);
    }
    if (!filePath.startsWith("engine/") || module==="generated") continue;
    // Snapshot validators also compare selector strings. These are checks on
    // already recorded events, not branches of Effect execution.
    const live = module!=="kernel" && !module.endsWith("-check");
    // Conservative extra evidence. Only literal constructors with an Effect
    // context count. Factories, forwarded data and direct calls are mapped
    // separately. A Prompt or a Card.behaviour is not a producer.
    walk(sf,node=>{
      if (live) {
        selectors.visit(node);
        constructors.visit(node);
      }
      // Resolve the actual callee to omit Map.has(), Set.has() and other
      // unrelated methods. A computed key is recorded as a dynamic site.
      if (ts.isCallExpression(node) && ["has","learned"].includes(node.expression.getText())) {
        const decl=checker.getResolvedSignature(node)?.declaration;
        if (decl && sourceRef(root,decl).file==="engine/abilities/loadout.ts") {
          const arg=node.arguments[1];
          checks.push({ ...sourceRef(root,node), fn:decl.name.text, expression:arg.getText(), keys:ts.isStringLiteral(arg) ? [arg.text] : [] });
        }
      }
      if (!ts.isObjectLiteralExpression(node)) return;
      const key = node.properties.find(p=>p.name?.getText()==="kind")?.initializer;
      if (!key) return;
      const type = checker.getContextualType(node) ?? checker.getTypeAtLocation(node);
      if (!type || !checker.isTypeAssignableTo(type,union) || type.flags & ts.TypeFlags.Any) return;
      const kinds = literals(checker.getTypeAtLocation(key));
      for (const kind of kinds) if (Object.hasOwn(effects,kind)) effects[kind].producers.push(sourceRef(root,node));
    });
  }
  selectors.finish();
  constructors.finish();
  for (const row of Object.values(effects)) assert(row.dispatch,"Undispatched Effect: " + row.kind);
  assert.equal(Object.keys(lists).length,vocabulary.size,"Missing loadout or talent list");
  return { effects, fields, symbols, source, language, lists, checks, lines };
}
