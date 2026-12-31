import {ts,location,enclosingFunction,literalStrings} from './ast.mjs';

// Never use the entire contextual Effect union as evidence for one shape.
// Declared union factories can point to several shapes. These are type
// candidates, not a claim that a particular branch has run in a game.
export function producerShapes(universe, kind, node) {
  const {checker, byKind, members} = universe;
  const shapes = byKind.get(kind).shapes, type = checker.getTypeAtLocation(node);
  const parts = (type.isUnion() ? type.types : [type]).filter(t =>
    !(t.flags & (ts.TypeFlags.Any | ts.TypeFlags.Unknown | ts.TypeFlags.Never)) && t.getProperty('kind'));
  const ids = [];
  for (const {member,shape} of members.get(kind)) {
    if (!parts.some(t => checker.isTypeAssignableTo(t,member))) continue;
    const id = shapes.indexOf(shape);
    if (id >= 0) ids.push(id);
  }
  return [...new Set(ids)].sort((a,b)=>a-b);
}

function plainExpression(node) {
  while (ts.isParenthesizedExpression(node) || ts.isSatisfiesExpression(node)) node = node.expression;
  return node;
}

// Match a transparent builder (..., payload) => ({kind, ..., ...payload}).
// Only follow direct arguments into that same parameter. A wrapper such as
// option(..., payload) may forward it. Retain every intermediate call.
export function factoryUses(universe, root, sites, node, kind, indices) {
  if (indices.length < 2 || !ts.isObjectLiteralExpression(node)) return;
  const {checker,byKind} = universe, shapes = byKind.get(kind).shapes;
  const spread = node.properties.at(-1);
  if (!spread || !ts.isSpreadAssignment(spread) || !ts.isIdentifier(spread.expression)) return;
  const parameter = checker.getSymbolAtLocation(spread.expression)?.valueDeclaration;
  if (!parameter || !ts.isParameter(parameter) || !ts.isArrowFunction(parameter.parent) ||
      plainExpression(parameter.parent.body) !== node) return;
  const uses = [];
  function follow(param, path, seen) {
    if (seen.has(param) || param.dotDotDotToken) return;
    const fn = param.parent, position = fn.parameters.indexOf(param);
    for (const site of sites.get(fn) ?? []) {
      if (site.arguments.some(ts.isSpreadElement) || !site.arguments[position]) continue;
      const arg = plainExpression(site.arguments[position]);
      const source = {...location(root,site), function:enclosingFunction(site)};
      if (ts.isIdentifier(arg)) {
        const forwarded = checker.getSymbolAtLocation(arg)?.valueDeclaration;
        if (forwarded && ts.isParameter(forwarded)) follow(forwarded, [...path,source], new Set([...seen,param]));
        continue;
      }
      if (!ts.isObjectLiteralExpression(arg)) continue;
      const t = checker.getTypeAtLocation(arg), disc = t.getProperty('stage');
      if (!disc || t.getProperty('kind') || !checker.isTypeAssignableTo(t,checker.getTypeAtLocation(param))) continue;
      const stages = literalStrings(checker.getTypeOfSymbolAtLocation(disc,arg));
      if (stages.length !== 1) continue;
      const choices = indices.filter(i => shapes[i].literalFields.stage?.includes(stages[0]));
      if (choices.length === 1) uses.push({...source, stage:stages[0], shapeIndex:choices[0],
        ...(path.length ? {forwarded:path} : {})});
    }
  }
  follow(parameter, [], new Set());
  if (uses.length) return uses;
}

// A compatible type alone is insufficient when the same factory returns
// a union. Require a call that supplies a discriminator for that structure.
export function shapeLinks({kind,shapes,producers}) {
  const result = shapes.map(() => ({direct:[], factory:[]}));
  for (const [i,p] of producers.entries()) {
    if (p.precision !== 'typed-effect') continue;
    if (!p.shapeIndices?.length || p.shapeIndices.some(n=>!Number.isSafeInteger(n) || !shapes[n]))
      throw Error('Unresolved typed producer '+kind+' at '+p.file+':'+p.line);
    if (p.shapeIndices.length === 1) result[p.shapeIndices[0]].direct.push(i);
    for (const [j,use] of (p.payloads ?? []).entries()) {
      const n = use.shapeIndex;
      if (!p.shapeIndices.includes(n) || !shapes[n].literalFields.stage?.includes(use.stage))
        throw Error('Unbound factory payload '+kind+'.'+use.stage);
      result[n].factory.push([i,j]);
    }
  }
  for (const [i,link] of result.entries()) if (!link.direct.length && !link.factory.length)
    throw Error('Missing shape-specific producer '+kind+'['+i+'] '+JSON.stringify(shapes[i].literalFields));
  return result;
}
