import {ts, location, sourceFile, visit, literalStrings} from './ast.mjs';

const port = 'engine/atomic/stack.ts';
const dispatch = 'engine/effects.ts';
const model = 'engine/model.ts';
const readers = new Set(['at','filter','find','findIndex','findLastIndex','some','flatMap']);
const identifier = n => ts.isIdentifier(n) || ts.isStringLiteralLike(n) ? n.text : null;
function changed(node) {
  const p = node.parent;
  return ts.isBinaryExpression(p) && p.left === node && ts.isAssignmentOperator(p.operatorToken.kind) ||
    ts.isDeleteExpression(p) || ts.isPostfixUnaryExpression(p) ||
    ts.isPrefixUnaryExpression(p) && [ts.SyntaxKind.PlusPlusToken,ts.SyntaxKind.MinusMinusToken].includes(p.operator);
}

// The game stack stays an ordinary array for forks and independent test
// fixtures. Check its actual uses in production. Taking a mutable alias or
// passing the list to an arbitrary helper would make this audit ambiguous.
function observation(node) {
  const p = node.parent;
  if (ts.isForOfStatement(p) && p.expression === node || ts.isSpreadElement(p) && ts.isArrayLiteralExpression(p.parent)) return true;
  if (ts.isElementAccessExpression(p) && p.expression === node) return !changed(p);
  if (!ts.isPropertyAccessExpression(p) || p.expression !== node) return false;
  if (p.name.text === 'length') return !changed(p);
  const call = p.parent;
  return readers.has(p.name.text) && ts.isCallExpression(call) && call.expression === p &&
    call.arguments.every(arg => !ts.isArrowFunction(arg) && !ts.isFunctionExpression(arg) || arg.parameters.length <= 2);
}

export function auditEffectPort(program, root, files) {
  const checker = program.getTypeChecker(), entries = [], problems = [];
  for (const path of files) {
    const source = sourceFile(program,path,root), file = location(root,source).file;
    if (file === port || file === model) continue;
    const fail = (node, reason) => problems.push({...location(root,node), reason, expression:node.getText().slice(0,100)});
    visit(source,node => {
      if (ts.isBindingElement(node) && identifier(node.propertyName ?? node.name) === 'stack') fail(node,'stack binding');
      if (ts.isPropertyAccessExpression(node) && node.name.text === 'stack' && !observation(node)) fail(node,'stack edit or alias');
      if (ts.isElementAccessExpression(node)) {
        const field = node.argumentExpression;
        if (field && (ts.isStringLiteralLike(field) ? field.text === 'stack' :
          checker.getTypeAtLocation(node.expression).getProperty('stack') &&
          literalStrings(checker.getTypeAtLocation(field)).includes('stack'))) fail(node,'computed stack access');
      }
      if (!ts.isCallExpression(node)) return;
      const declaration = checker.getResolvedSignature(node)?.declaration;
      if (!declaration || !ts.isFunctionDeclaration(declaration)) return;
      const target = location(root,declaration).file, name = declaration.name?.text;
      if (target === dispatch && name === 'resolveEffect' && file !== 'engine/game.ts') fail(node,'direct host dispatch');
      if (target !== port) return;
      entries.push({...location(root,node), name});
      if (!file.startsWith('engine/') || /^engine\/(ruleset|skill-dsl)\//.test(file)) fail(node,'rule content may not schedule host work');
      if (name === 'popEffect' && file !== 'engine/game.ts' && file !== 'engine/triggers.ts') fail(node,'unexpected consumer');
    });
  }
  if (problems.length) throw Error('Schedule jobs through the effect port: '+JSON.stringify(problems));
  const sites = {};
  for (const {name} of entries) sites[name] = (sites[name] ?? 0) + 1;
  return {sites, entries};
}
