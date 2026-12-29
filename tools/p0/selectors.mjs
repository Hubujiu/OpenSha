// Resolve selector *declarations*, not text. For example “应战” belongs to
// both trait and control, and frame.op lives in a different type than Effect.
import assert from "node:assert/strict";
import ts from "typescript";

const parts = type => type?.isUnion() ? type.types : type ? [type] : [];
const values = type => parts(type).filter(t=>t.isStringLiteral()).map(t=>t.value);
const keys = new Set(["stage","step","name","choice","reaction","skill","op","kind"]);
const equality = new Set([ts.SyntaxKind.EqualsEqualsEqualsToken,ts.SyntaxKind.ExclamationEqualsEqualsToken,
  ts.SyntaxKind.EqualsEqualsToken,ts.SyntaxKind.ExclamationEqualsToken]);

export function selectorIndex(checker,ref,union) {
  const declarations = new Map(), byKind = new Map(), factories = new Map(), calls = [];
  function add(row,value,node,role,end=node) {
    if (!row || !Object.hasOwn(row.selectorSites,value)) return;
    const sites = row.selectorSites[value], site = {...ref(node,end),role};
    if (!sites.some(s=>s.file===site.file && s.line===site.line && s.end===site.end && s.role===role)) sites.push(site);
  }

  function define(row,types) {
    if (!row.field) return;
    row.selectorSites = Object.fromEntries(row.cases.map(value=>[value,[]]));
    byKind.set(row.kind,row);
    let symbols;
    for (const key of row.field.split(".")) {
      symbols = types.flatMap(t=>t.getProperty(key)??[]);
      types = symbols.flatMap(s=>parts(checker.getTypeOfSymbol(s)));
    }
    for (const s of symbols) for (const decl of s.declarations??[]) {
      assert(!declarations.has(decl) || declarations.get(decl)===row,"Shared selector declaration "+row.kind);
      declarations.set(decl,row);
      for (const value of values(checker.getTypeOfSymbol(s)))add(row,value,decl,"type");
    }
  }

  function owner(symbol) {
    const decls=symbol?.declarations;
    if (!decls?.length) return;
    const row=declarations.get(decls[0]);
    if (row && decls.every(d=>declarations.get(d)===row))return row;
  }

  // Selector tests on an input parameter are handler evidence. Looking up
  // another pending job in the stack is not execution of that job.
  function input(expr) {
    while(ts.isPropertyAccessExpression(expr))expr=expr.expression;
    const decl=ts.isIdentifier(expr) && checker.getSymbolAtLocation(expr)?.valueDeclaration;
    return decl && ts.isParameter(decl);
  }

  function read(expr) {
    if (ts.isPropertyAccessExpression(expr) && keys.has(expr.name.text)) {
      if (input(expr.expression))return owner(checker.getSymbolAtLocation(expr.name));
      return;
    }
    if (!ts.isIdentifier(expr))return;
    const decl=checker.getSymbolAtLocation(expr)?.valueDeclaration;
    if (decl && ts.isVariableDeclaration(decl) && decl.initializer && ts.isPropertyAccessExpression(decl.initializer))
      return read(decl.initializer);
    if (decl && ts.isBindingElement(decl) && ts.isObjectBindingPattern(decl.parent)) {
      const binding=decl.parent.parent;
      if (!ts.isParameter(binding) && (!binding.initializer || !input(binding.initializer)))return;
      const key=(decl.propertyName??decl.name).getText();
      return owner(checker.getTypeAtLocation(decl.parent).getProperty(key));
    }
  }

  // A stage object may be supplied as an argument to a constructor that
  // supplies kind/actor by spreading that object. Context resolves the alias.
  function construct(node) {
    const props=node.properties.filter(p=>p.name && keys.has(p.name.getText()));
    if (!props.length) return;
    const context=checker.getContextualType(node);
    const type=checker.getTypeAtLocation(node);
    const kind=type.getProperty("kind");
    const names=kind?values(checker.getTypeOfSymbol(kind)):[];
    const candidate=names.length===1 ? byKind.get(names[0]) : undefined;
    const row=candidate && [type,context].some(t=>t && !(t.flags & ts.TypeFlags.Any) &&
      checker.isTypeAssignableTo(t,union)) ? candidate : undefined;
    for (const p of props) {
      const key=p.name.getText();
      let target=owner(context?.getProperty(key));
      if (!target && row?.field===key)target=row;
      if (row?.field.startsWith(key+".") && p.initializer && ts.isObjectLiteralExpression(p.initializer)) {
        const child=row.field.split(".")[1];
        const inner=p.initializer.properties.find(p=>p.name?.getText()===child)?.initializer;
        if(inner)for(const v of values(checker.getTypeAtLocation(inner)))add(row,v,node,"producer");
      }
      if (!target)continue;
      const value=ts.isShorthandPropertyAssignment(p)?p.name:p.initializer;
      if (!value)continue;
      const parameter=ts.isIdentifier(value) && (ts.isShorthandPropertyAssignment(p)?
        checker.getShorthandAssignmentValueSymbol(p):checker.getSymbolAtLocation(value))?.valueDeclaration;
      if (parameter && ts.isParameter(parameter)) {
        const fn=parameter.parent;
        if (!factories.has(fn)) factories.set(fn,new Map());
        factories.get(fn).set(fn.parameters.indexOf(parameter),target);
      }
      for (const v of values(checker.getTypeAtLocation(value)))add(target,v,node,"producer");
    }
  }

  function visit(node) {
    if (ts.isObjectLiteralExpression(node))return construct(node);
    if (ts.isCallExpression(node)) {
      if(node.arguments.some(ts.isStringLiteral))calls.push(node);
      return;
    }
    if (ts.isSwitchStatement(node)) {
      const row=read(node.expression);
      if (!row)return;
      const cases=node.caseBlock.clauses;
      for (const [i,c] of cases.entries())if (ts.isCaseClause(c)&&ts.isStringLiteral(c.expression)) {
        const body=cases.slice(i).find(c=>c.statements.length);
        add(row,c.expression.text,c,"handler",body??c);
      }
    }
    if (ts.isBinaryExpression(node) && equality.has(node.operatorToken.kind)) {
      const [test,value]=ts.isStringLiteral(node.left)?[node.right,node.left]:[node.left,node.right];
      if (ts.isStringLiteral(value))add(read(test),value.text,node,"handler");
    }
  }

  function finish() {
    // Only literal arguments passed to a known selector parameter count.
    for (const call of calls) {
      const formals=factories.get(checker.getResolvedSignature(call)?.declaration);
      if (!formals) continue;
      for (const [i,row] of formals) {
        const arg=call.arguments[i];
        if (arg && ts.isStringLiteral(arg))add(row,arg.text,call,"producer");
      }
    }
    const order={type:0,producer:1,handler:2};
    for(const row of byKind.values())for(const [value,sites] of Object.entries(row.selectorSites)) {
      assert(sites.some(s=>s.role==="type"),"No type declaration for "+row.kind+"."+value);
      sites.sort((a,b)=>order[a.role]-order[b.role] ||
        (a.file<b.file?-1:a.file>b.file?1:0) || a.line-b.line || a.end-b.end);
    }
  }
  return {define,visit,finish};
}
