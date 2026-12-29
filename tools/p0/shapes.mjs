import ts from "typescript";

const parts = t => t.isUnion() ? t.types : [t];
const unsafe = t => !!(t.flags & (ts.TypeFlags.Any | ts.TypeFlags.Unknown | ts.TypeFlags.Never));
const plain = node => {
  while (ts.isParenthesizedExpression(node) || ts.isSatisfiesExpression(node)) node = node.expression;
  return node;
};

// Keep the compiler's actual union members paired with the serialized shapes.
// A wide contextual Effect is useful for excluding Prompt, but does not show
// which member was produced. Only the inferred expression type does that.
export function shapeIndex(checker,ref,union) {
  const rows = new Map(), factories = [], calls = new Map();
  const fits = (actual,expected) => !unsafe(actual) && checker.isTypeAssignableTo(actual,expected);
  const knownFields = type => parts(type).every(t=>
    t.getProperties().every(p=>!unsafe(checker.getTypeOfSymbol(p))));
  const declaration = expr => ts.isIdentifier(expr) && checker.getSymbolAtLocation(expr)?.valueDeclaration;

  function define(row,types) {
    for (const shape of row.shapes)shape.sites=[];
    rows.set(row.kind,types.map((type,i)=>({type,sites:row.shapes[i].sites})));
  }
  function add({sites},node,role,detail={}) {
    const site={...ref(node),role,...detail};
    if (!sites.some(s=>s.file===site.file && s.line===site.line && s.end===site.end && s.role===role))
      sites.push(site);
  }
  function literal(node) {
    if (!node.properties.some(p=>ts.isSpreadAssignment(p) || p.name?.text==="kind"))return;
    const type=checker.getTypeAtLocation(node), kind=type.getProperty("kind");
    if (!kind || !fits(type,union) || !knownFields(type))return;
    const context=checker.getContextualType(node);
    if (context && !fits(checker.getNonNullableType(context),union))return;
    const kinds=parts(checker.getTypeOfSymbol(kind));
    if (kinds.length!==1 || !kinds[0].isStringLiteral())return;
    const members=rows.get(kinds[0].value);
    if (!members)return;
    const exact=members.filter(m=>fits(type,m.type));
    if (exact.length===1)return add(exact[0],node,"direct");

    // A builder may live inside an Option.steps array as well as directly
    // returning the Effect. The final spread must be its own typed parameter.
    const spread=node.properties.at(-1);
    if (!spread || !ts.isSpreadAssignment(spread))return;
    const param=declaration(plain(spread.expression));
    if (!param || !ts.isParameter(param) || param.dotDotDotToken)return;
    const candidates=members.filter(m=>parts(type).some(t=>fits(t,m.type)));
    if (candidates.length>1)factories.push({node,param,candidates});
  }
  function visit(node) {
    if (ts.isObjectLiteralExpression(node))return literal(node);
    if (!ts.isCallExpression(node) || !node.arguments.length || node.arguments.some(ts.isSpreadElement))return;
    const fn=checker.getResolvedSignature(node)?.declaration;
    if (!fn || fn.getSourceFile().isDeclarationFile)return;
    if (!calls.has(fn))calls.set(fn,[]);
    calls.get(fn).push(node);
  }

  // A call may pass the payload straight through one or more wrappers.
  // Resolve declarations, not function names, and stop at transformed values.
  function follow(builder,param,seen) {
    if (seen.has(param) || param.dotDotDotToken)return;
    const fn=param.parent, i=fn.parameters.indexOf(param);
    const input=checker.getTypeAtLocation(param);
    for (const call of calls.get(fn)??[]) {
      if (!call.arguments[i])continue;
      const arg=plain(call.arguments[i]), actual=checker.getTypeAtLocation(arg);
      if (!fits(actual,input))continue;
      const forwarded=declaration(arg);
      if (forwarded && ts.isParameter(forwarded)) {
        // A type guard in the wrapper may only forward some of its inputs.
        const candidates=builder.candidates.filter(m=>fits(m.type,actual));
        if (!candidates.length)continue;
        const next=new Map(seen);
        next.set(param,ref(call));
        follow({...builder,candidates},forwarded,next);
        continue;
      }
      if (!ts.isObjectLiteralExpression(arg) || actual.getProperty("kind") || !knownFields(actual))continue;
      const payloads=parts(checker.getTypeAtLocation(builder.param)).filter(t=>fits(actual,t));
      if (payloads.length!==1)continue;
      const matches=builder.candidates.filter(m=>fits(m.type,payloads[0]));
      if (matches.length!==1)continue;
      add(matches[0],call,"factory",{factory:ref(builder.node),
        ...(seen.size?{via:[...seen.values()].reverse()}:{})});
    }
  }
  function finish() {
    for (const builder of factories)follow(builder,builder.param,new Map());
    for (const shapes of rows.values())for (const {sites} of shapes)
      sites.sort((a,b)=>(a.file<b.file?-1:a.file>b.file?1:0) ||
        a.line-b.line || a.end-b.end || (a.role<b.role?-1:a.role>b.role?1:0));
  }
  return {define,visit,finish};
}
