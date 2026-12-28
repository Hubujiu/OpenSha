import {ts, visit, location, sourceFile, sourceKey, literalStrings, enclosingFunction} from './ast.mjs';
import {dataResolver} from './constants.mjs';

const unique = rows => [...new Map(rows.map(row => [JSON.stringify(row), row])).entries()].sort(([a], [b]) => a.localeCompare(b, 'en')).map(([, row]) => row);
const fnLike = node => ts.isFunctionDeclaration(node) || ts.isFunctionExpression(node) || ts.isArrowFunction(node) || ts.isMethodDeclaration(node);
const coreBoundaries = new Set(['engine/game.ts', 'engine/triggers.ts', 'engine/zones.ts', 'engine/movement.ts', 'engine/health.ts', 'engine/rules.ts', 'engine/intent.ts', 'engine/kernel.ts', 'engine/ledger.ts', 'engine/vm.ts']);

function functionOf(node) {
  while (node && !ts.isSourceFile(node)) {
    if (fnLike(node)) {
      if ((ts.isArrowFunction(node) || ts.isFunctionExpression(node)) && !ts.isVariableDeclaration(node.parent)) return functionOf(node.parent);
      return node;
    }
    node = node.parent;
  }
  return null;
}

function receiver(node) {
  if (ts.isPropertyAccessExpression(node) && node.name.text === 'kind') return node.expression;
  if (ts.isElementAccessExpression(node) && ts.isStringLiteralLike(node.argumentExpression) && node.argumentExpression.text === 'kind') return node.expression;
  return null;
}

function negativeRef(node, condition) {
  for (let current = node; current && current !== condition.parent; current = current.parent) {
    if (ts.isPrefixUnaryExpression(current) && current.operator === ts.SyntaxKind.ExclamationToken) return true;
    if (ts.isBinaryExpression(current) && [ts.SyntaxKind.ExclamationEqualsEqualsToken, ts.SyntaxKind.ExclamationEqualsToken].includes(current.operatorToken.kind)) return true;
  }
  return false;
}

function regionOf(node) {
  const fn = functionOf(node);
  if (!fn) return null;
  for (let current = node; current && current !== fn; current = current.parent) {
    if (ts.isTypeNode(current)) return null;
    if (ts.isCaseClause(current) || ts.isDefaultClause(current)) return current;
    if (ts.isIfStatement(current)) {
      if (node.pos >= current.expression.pos && node.end <= current.expression.end && !negativeRef(node, current.expression)) return current.thenStatement;
      if (node.pos >= current.thenStatement.pos && node.end <= current.thenStatement.end) return current.thenStatement;
      if (current.elseStatement && node.pos >= current.elseStatement.pos && node.end <= current.elseStatement.end) return current.elseStatement;
    }
  }
  return fn.body;
}

export function scanRuntime(program, root, files, universe, skillKeys, atomicNames) {
  const {checker, type: effectType, byKind} = universe;
  const fileSet = new Set(files.map(file => sourceKey(file, root))), readData = dataResolver(checker);
  const references = new Map([...skillKeys].map(key => [key, []]));
  const producerNodes = new Map(), regions = new Map(), functionNodes = new Set();
  const assignmentCache = new Map(), valueCache = new Map(), unresolved = [];
  function assignable(type) {
    if (type.flags & (ts.TypeFlags.Any | ts.TypeFlags.Unknown)) return false;
    if (!assignmentCache.has(type.id)) assignmentCache.set(type.id, checker.isTypeAssignableTo(type, effectType));
    return assignmentCache.get(type.id);
  }
  function values(node) {
    if (valueCache.has(node)) return valueCache.get(node);
    const literals = literalStrings(checker.getTypeAtLocation(node));
    let result = ts.isStringLiteralLike(node) ? [node.text] : literals.length === 1 ? literals : [];
    if (!result.length) {
      const type = checker.getTypeAtLocation(node), key = type.getProperty('key');
      if (key) {
        const keys = literalStrings(checker.getTypeOfSymbolAtLocation(key, key.valueDeclaration ?? node));
        if (keys.length === 1) result = keys;
      }
    }
    if (!result.length) {
      try {
        const data = readData(node);
        if (typeof data === 'string') result = [data];
        else if (data && typeof data.key === 'string') result = [data.key];
        else if (Array.isArray(data) && data.length <= 16) result = data.flatMap(item => item && typeof item.key === 'string' ? [item.key] : []);
      } catch {}
    }
    valueCache.set(node, result);
    return result;
  }
  function region(node) {
    if (!node) return null;
    const at = location(root, node), id = `${at.file}:${node.pos}:${node.end}`;
    if (!regions.has(id)) regions.set(id, {id, node, ...at, function: enclosingFunction(node), effects: new Set(), calls: new Set(), hosts: new Map(), writes: new Map(), unresolvedCalls: new Map(), analyzed: false});
    return id;
  }
  function handler(node, target, kinds, form) {
    if (!target || !assignable(checker.getTypeAtLocation(target))) return;
    for (const kind of kinds.filter(kind => byKind.has(kind))) byKind.get(kind).handlerCandidates.push({
      ...location(root, node), function: enclosingFunction(node), precision: 'typed-kind-dispatch-reference', form,
    });
  }
  for (const file of files) visit(sourceFile(program, file, root), node => {
    if (fnLike(node)) functionNodes.add(node);
    if (ts.isStringLiteralLike(node) || ts.isIdentifier(node) || ts.isPropertyAccessExpression(node) || ts.isElementAccessExpression(node)) {
      const found = values(node).filter(key => skillKeys.has(key));
      if (found.length) {
        const at = location(root, node);
        const selected = !at.file.startsWith('content/') && !at.file.startsWith('standard/') && at.file !== 'engine/generated.ts' ? regionOf(node) : null;
        for (const key of found) references.get(key).push({...at, function: enclosingFunction(node), regionId: region(selected),
          form: ts.isStringLiteralLike(node) ? 'literal' : 'resolved-data-binding'});
      }
    }
    if (ts.isObjectLiteralExpression(node)) {
      const key = node.properties.find(property => ts.isPropertyAssignment(property) && property.name.getText().replaceAll('"', '').replaceAll("'", '') === 'kind');
      if (key) {
        const kinds = literalStrings(checker.getTypeAtLocation(key.initializer)).filter(kind => byKind.has(kind));
        const context = checker.getContextualType(node);
        const typed = assignable(checker.getTypeAtLocation(node)) || Boolean(context && assignable(context));
        producerNodes.set(node, {kinds, typed});
        if (typed && !kinds.length) unresolved.push({...location(root, key), kind: 'dynamic-effect-discriminator', function: enclosingFunction(node)});
        for (const kind of kinds) {
          const at = location(root, node);
          byKind.get(kind).producers.push({...at, function: enclosingFunction(node), precision: typed ? 'typed-effect' : 'kind-literal-candidate'});
          if (at.file === 'engine/atomic/lower.ts') {
            for (let parent = node.parent; parent && !fnLike(parent); parent = parent.parent) {
              if (!ts.isIfStatement(parent) || node.pos < parent.thenStatement.pos || node.end > parent.thenStatement.end) continue;
              const operations = [];
              visit(parent.expression, child => { if (ts.isStringLiteralLike(child) && atomicNames.has(child.text)) operations.push(child.text); });
              if (operations.length) { byKind.get(kind).atomicOperations.push(...operations); break; }
            }
          }
        }
      }
    }
    if (ts.isCaseClause(node) && ts.isSwitchStatement(node.parent.parent)) handler(node, receiver(node.parent.parent.expression), literalStrings(checker.getTypeAtLocation(node.expression)), 'switch-case');
    if (ts.isBinaryExpression(node) && [ts.SyntaxKind.EqualsEqualsEqualsToken, ts.SyntaxKind.EqualsEqualsToken, ts.SyntaxKind.ExclamationEqualsEqualsToken, ts.SyntaxKind.ExclamationEqualsToken].includes(node.operatorToken.kind)) {
      const target = receiver(node.left) ?? receiver(node.right);
      if (target) handler(node, target, literalStrings(checker.getTypeAtLocation(receiver(node.left) ? node.right : node.left)), 'kind-comparison');
    }
  });
  const insert = (map, value) => map.set(JSON.stringify(value), value);
  for (const row of regions.values()) {
    row.analyzed = true;
    visit(row.node, node => {
      const produced = producerNodes.get(node);
      if (produced?.typed) for (const kind of produced.kinds) row.effects.add(kind);
      let changed;
      if (ts.isBinaryExpression(node) && node.operatorToken.kind >= ts.SyntaxKind.FirstAssignment && node.operatorToken.kind <= ts.SyntaxKind.LastAssignment) changed = node.left;
      if ((ts.isPrefixUnaryExpression(node) || ts.isPostfixUnaryExpression(node)) && [ts.SyntaxKind.PlusPlusToken, ts.SyntaxKind.MinusMinusToken].includes(node.operator)) changed = node.operand;
      if (ts.isDeleteExpression(node)) changed = node.expression;
      if (changed && (ts.isPropertyAccessExpression(changed) || ts.isElementAccessExpression(changed))) insert(row.writes, {...location(root, node), target: changed.getText(), operation: 'member-write', precision: 'syntactic-mutation-candidate'});
      if (!ts.isCallExpression(node)) return;
      if (ts.isPropertyAccessExpression(node.expression) && ['push', 'pop', 'shift', 'unshift', 'splice', 'add', 'set', 'delete', 'clear'].includes(node.expression.name.text)) insert(row.writes, {
        ...location(root, node), target: node.expression.expression.getText(), operation: node.expression.name.text, precision: 'syntactic-mutation-candidate',
      });
      const target = checker.getResolvedSignature(node)?.declaration;
      if (!target || !fileSet.has(sourceKey(target.getSourceFile().fileName, root))) return;
      const at = location(root, target);
      if (!fnLike(target) || !target.body) {
        insert(row.unresolvedCalls, {...location(root, node), expression: node.expression.getText(), reason: 'indirect-call-target'});
        return;
      }
      const boundary = coreBoundaries.has(at.file) || (at.file.startsWith('engine/') && !at.file.startsWith('engine/abilities/') && at.file !== row.file);
      if (boundary) insert(row.hosts, {...location(root, node), target: at.file, function: enclosingFunction(target), precision: 'resolved-native-host-call'});
      else row.calls.add(region(target.body));
    });
  }
  const callers = new Map();
  for (const row of regions.values()) for (const callee of row.calls) {
    if (!callers.has(callee)) callers.set(callee, new Set());
    callers.get(callee).add(row.id);
  }
  const queue = [...regions.keys()], queued = new Set(queue);
  while (queue.length) {
    const id = queue.shift(); queued.delete(id);
    const from = regions.get(id);
    for (const caller of callers.get(id) ?? []) {
      const into = regions.get(caller), before = into.effects.size + into.hosts.size + into.writes.size + into.unresolvedCalls.size;
      for (const kind of from.effects) into.effects.add(kind);
      for (const field of ['hosts', 'writes', 'unresolvedCalls']) for (const [key, value] of from[field]) into[field].set(key, value);
      const after = into.effects.size + into.hosts.size + into.writes.size + into.unresolvedCalls.size;
      if (before !== after && !queued.has(caller)) { queue.push(caller); queued.add(caller); }
    }
  }
  const mappings = new Map();
  for (const [key, occurrences] of references) {
    const rows = unique(occurrences), ids = new Set(rows.map(row => row.regionId).filter(Boolean));
    const chosen = [...ids].map(id => regions.get(id));
    const effectKinds = [...new Set(chosen.flatMap(row => [...row.effects]))].sort();
    const hostCalls = unique(chosen.flatMap(row => [...row.hosts.values()]));
    const stateWriteCandidates = unique(chosen.flatMap(row => [...row.writes.values()]));
    const indirectCalls = unique(chosen.flatMap(row => [...row.unresolvedCalls.values()]));
    mappings.set(key, {
      sourceReferences: rows.map(({regionId, ...row}) => row),
      entrypoints: unique(chosen.map(({file, line, function: name}) => ({file, line, function: name}))),
      effectKinds, hostCalls, stateWriteCandidates, indirectCalls,
      precision: 'branch-region-and-resolved-call-overapproximation-with-host-boundaries',
      unresolved: [
        ...(!rows.length ? ['no-static-skill-reference'] : []),
        ...(!chosen.length ? ['no-resolved-executable-entrypoint'] : []),
        ...(!effectKinds.length && !hostCalls.length && !stateWriteCandidates.length ? ['no-static-behavior-evidence'] : []),
        ...(indirectCalls.length ? ['indirect-call-targets-remain'] : []),
      ],
    });
  }
  for (const row of byKind.values()) {
    row.producers = unique(row.producers);
    row.handlerCandidates = unique(row.handlerCandidates);
    row.atomicOperations = [...new Set(row.atomicOperations)].sort();
    row.handlerStatus = row.handlerCandidates.length ? 'dispatch-reference-found' : 'unresolved';
  }
  return {mappings, unresolved: unique(unresolved), functionCount: functionNodes.size, regionCount: regions.size};
}
