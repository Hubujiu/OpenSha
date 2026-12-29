import {producerShapes, factoryUses} from './shape-evidence.mjs';
import {atomicMethods} from './atomic-methods.mjs';
import {queuedMethods} from './queued-methods.mjs';
import {ts, visit, location, sourceFile, sourceKey, literalStrings, enclosingFunction} from './ast.mjs';
import {splitKeys} from './bindings.mjs';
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

export function scanRuntime(program, root, files, universe, skillKeys, atomicNames, installed = new Map()) {
  const {checker, type: effectType, byKind} = universe;
  const fileSet = new Set(files.map(file => sourceKey(file, root))), readData = dataResolver(checker);
  const references = new Map([...skillKeys].map(key => [key, []]));
  const producerNodes = new Map(), regions = new Map(), functionNodes = new Set();
  const assignmentCache = new Map(), valueCache = new Map(), unresolved = [];
  const split = splitKeys(skillKeys), fragments = new Map(), callSites = new Map();
  // Collect all statically resolved callers before following callback parameters.
  for (const file of files) {
    const source = sourceFile(program, file, root), literals = new Set();
    visit(source, node => {
      if (ts.isStringLiteralLike(node)) literals.add(node.text);
      if (ts.isPropertyAccessExpression(node) && node.name.text === 'versionKey') {
        const ids = literalStrings(checker.getTypeAtLocation(node));
        if (ids.length === 1) literals.add(ids[0]);
      }
      if (!ts.isCallExpression(node)) return;
      const declaration = checker.getResolvedSignature(node)?.declaration;
      if (!declaration || !fnLike(declaration)) return;
      if (!callSites.has(declaration)) callSites.set(declaration, []);
      callSites.get(declaration).push(node);
    });
    const qualified = split(literals);
    // A module-local name -> short id lookup (e.g. awakening tables).
    const names = new Map();
    visit(source, node => {
      if (!ts.isPropertyAssignment(node) || !ts.isStringLiteralLike(node.initializer)) return;
      const key = qualified.get(node.initializer.text);
      if (key && ts.isStringLiteralLike(node.name) && !skillKeys.has(node.name.text))
        names.set(node.name.text, names.has(node.name.text) && names.get(node.name.text) !== key ? null : key);
    });
    fragments.set(source, new Map([...qualified, ...[...names].filter(([,key]) => key)]));
  }
  function callbackTargets(target) {
    if (!ts.isFunctionTypeNode(target) || !ts.isParameter(target.parent)) return;
    const parameter = target.parent, fn = parameter.parent;
    if (!fnLike(fn) || !callSites.has(fn)) return;
    const index = fn.parameters.indexOf(parameter), result = [];
    for (const call of callSites.get(fn)) {
      const arg = call.arguments[index];
      if (!arg) return;
      let symbol = checker.getSymbolAtLocation(arg);
      if (symbol?.flags & ts.SymbolFlags.Alias) symbol = checker.getAliasedSymbol(symbol);
      let body = fnLike(arg) ? arg : symbol?.valueDeclaration;
      if (body && ts.isVariableDeclaration(body)) body = body.initializer;
      if (!body || !fnLike(body) || !body.body || !fileSet.has(sourceKey(body.getSourceFile().fileName, root))) return;
      result.push({call, arg, body});
    }
    return result;
  }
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
      // Typed origin records are used in production as separate fields.
      // Refuse ambiguous unions instead of constructing a Cartesian product.
      const version = type.getProperty('versionKey'), id = type.getProperty('skillId');
      if (!type.isUnion() && version && id) {
        const versions = literalStrings(checker.getTypeOfSymbolAtLocation(version, node));
        const ids = literalStrings(checker.getTypeOfSymbolAtLocation(id, node));
        if (versions.length === 1 && ids.length === 1) result = [versions[0] + '/' + ids[0]];
      }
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
  // Read-only effects such as a virtual armor face and doubled dodge
  // requirements return a value without allocating an Effect or mutating
  // state. Require the actual loadout predicate in the return or its guard.
  function queryReturn(node) {
    const call = node.parent;
    if (!ts.isCallExpression(call) || call.arguments[1] !== node) return;
    const target = checker.getResolvedSignature(call)?.declaration;
    if (!target || !ts.isFunctionDeclaration(target) || !['has','learned'].includes(target.name?.text) ||
        location(root,target).file !== 'engine/abilities/loadout.ts') return;
    for (let p=call.parent; p && !fnLike(p); p=p.parent) {
      const result = ts.isReturnStatement(p) ? p :
        ts.isIfStatement(p) && p.expression.pos <= node.pos && node.end <= p.expression.end &&
        ts.isReturnStatement(p.thenStatement) ? p.thenStatement : null;
      if (result?.expression) return {...location(root, result), function:enclosingFunction(result),
        expression:result.expression.getText(), predicate:target.name.text};
    }
  }
  function region(node) {
    if (!node) return null;
    const at = location(root, node), id = `${at.file}:${node.pos}:${node.end}`;
    if (!regions.has(id)) regions.set(id, {id, node, ...at, function: enclosingFunction(node), effects: new Set(), calls: new Set(), hosts: new Map(), writes: new Map(), unresolvedCalls: new Map(), callbacks: new Map(), analyzed: false});
    return id;
  }
  const dispatched = new Map();
  function handler(node, target, kinds, form) {
    if (!target || !assignable(checker.getTypeAtLocation(target))) return;
    const site = {...location(root, node), function: enclosingFunction(node), precision: 'typed-kind-dispatch-reference', form};
    for (const kind of kinds.filter(kind => byKind.has(kind))) {
      byKind.get(kind).handlerCandidates.push(site);
      if (form !== 'switch-case' || !(site.file === 'engine/game.ts' && site.function === 'advance' ||
          site.file === 'engine/effects.ts' && site.function === 'resolveEffect')) continue;
      // Grouped switch labels share the first non-empty implementation.
      const clauses = node.parent.clauses;
      const body = clauses.slice(clauses.indexOf(node)).find(c => c.statements.length);
      if (!body || ts.isDefaultClause(body)) throw new Error('No explicit implementation for ' + kind);
      if (dispatched.has(kind)) throw new Error('Duplicate runtime dispatch for ' + kind);
      dispatched.set(kind, region(body));
    }
  }
  const factories = new Map(), boundKinds = new Map();
  if (fileSet.has(sourceKey('engine/atomic/commands.ts', root))) {
    const file = sourceFile(program, 'engine/atomic/commands.ts', root);
    for (const [declaration, row] of atomicMethods(file, universe, atomicNames)) {
      if (!row.effect) continue;
      factories.set(declaration, row);
      boundKinds.set(row.name, row.kind);
      byKind.get(row.kind).atomicOperations.push(row.operation);
    }
  }
  const scheduled = queuedMethods(program,root,files,universe);
  function producer(node, kinds, typed, viaAtomic, viaHost, viaSpread = false) {
    const sites = [];
    if (typed && kinds.length) producerNodes.set(node, sites);
    for (const kind of kinds) {
      const at = location(root, node);
      const ids = typed ? producerShapes(universe,kind,node) : [];
      const payloads = factoryUses(universe,root,callSites,node,kind,ids);
      const column = node.getSourceFile().getLineAndCharacterOfPosition(node.getStart()).character + 1;
      const site = {...at, column, function: enclosingFunction(node), precision: typed ? 'typed-effect' : 'kind-literal-candidate',
        ...(typed ? {shapeIndices:ids} : {}), ...(payloads ? {payloads} : {}), ...(viaSpread ? {viaSpread} : {}),
        ...(viaAtomic ? {viaAtomic} : {}), ...(viaHost ? {viaHost} : {})};
      byKind.get(kind).producers.push(site);
      sites.push({kind,site});
      if (['engine/atomic/actions.ts','engine/atomic/events.ts'].includes(at.file)) {
        for (let parent = node.parent; parent && !fnLike(parent); parent = parent.parent) {
          if (!ts.isCaseClause(parent) || !ts.isStringLiteralLike(parent.expression)) continue;
          const instruction = parent.expression.text;
          const operation = instruction === 'give' ? 'giftCards' : instruction === 'pay' ? 'payCards' : instruction;
          if (atomicNames.has(operation)) byKind.get(kind).atomicOperations.push(operation);
          break;
        }
      }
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
  for (const file of files) visit(sourceFile(program, file, root), node => {
    if (fnLike(node)) functionNodes.add(node);
    if (ts.isStringLiteralLike(node) || ts.isIdentifier(node) || ts.isPropertyAccessExpression(node) || ts.isElementAccessExpression(node) ||
        ts.isBinaryExpression(node) && node.operatorToken.kind === ts.SyntaxKind.PlusToken) {
      const pieces = fragments.get(node.getSourceFile());
      const found = values(node).map(key => pieces.get(key) ?? key).filter(key => skillKeys.has(key));
      if (found.length) {
        const at = location(root, node);
        const selected = !at.file.startsWith('content/') && !at.file.startsWith('standard/') && at.file !== 'engine/generated.ts' ? regionOf(node) : null;
        const query = selected && queryReturn(node);
        for (const key of found) references.get(key).push({...at, ...(query ? {query} : {}), function: enclosingFunction(node), regionId: region(selected),
          form: values(node).includes(key) ? (ts.isStringLiteralLike(node) ? 'literal' : 'resolved-data-binding') : 'module-qualified-skill-id'});
      }
    }
    if (ts.isObjectLiteralExpression(node)) {
      const key = node.properties.find(property => ts.isPropertyAssignment(property) && property.name.getText().replaceAll('"', '').replaceAll("'", '') === 'kind');
      if (key) {
        const kinds = literalStrings(checker.getTypeAtLocation(key.initializer)).filter(kind => byKind.has(kind));
        const context = checker.getContextualType(node);
        const typed = assignable(checker.getTypeAtLocation(node)) || Boolean(context && assignable(context));
        if (typed && !kinds.length) unresolved.push({...location(root, key), kind: 'dynamic-effect-discriminator', function: enclosingFunction(node)});
        producer(node, kinds, typed);
      } else if (node.properties.some(ts.isSpreadAssignment)) {
        // A resumed step frequently retains kind via {...step, stage:...}.
        // Inspect the resulting object, not the spread operand or its
        // contextual union, to avoid promoting unrelated partial payloads.
        const value = checker.getTypeAtLocation(node), tag = value.getProperty('kind');
        if (tag && assignable(value)) {
          const kinds = literalStrings(checker.getTypeOfSymbolAtLocation(tag,node)).filter(k => byKind.has(k));
          if (!kinds.length) unresolved.push({...location(root,node), kind:'dynamic-effect-discriminator', function:enclosingFunction(node)});
          else producer(node,kinds,true,undefined,undefined,true);
        }
      }
    }
    if (ts.isCallExpression(node)) {
      const target = checker.getResolvedSignature(node)?.declaration;
      const method = factories.get(target), host = scheduled.get(target);
      if (method) producer(node, [method.kind], true, method.name);
      if (host) producer(node, [host.kind], true, undefined, host.name);
    }
    // A portable operation can bind a different command, e.g. a judgement
    // guarded by the event and processing checks binds the claim command.
    if (ts.isArrayLiteralExpression(node) && node.elements.length && ts.isStringLiteralLike(node.elements[0]) &&
        location(root, node).file === 'engine/atomic/lower.ts' && enclosingFunction(node) === 'bindOperation') {
      const kind = boundKinds.get(node.elements[0].text);
      if (kind) for (let parent = node.parent; parent && !fnLike(parent); parent = parent.parent) {
        if (!ts.isIfStatement(parent) || node.pos < parent.thenStatement.pos || node.end > parent.thenStatement.end) continue;
        const test = parent.expression;
        if (ts.isBinaryExpression(test) && test.operatorToken.kind === ts.SyntaxKind.InKeyword &&
            ts.isStringLiteralLike(test.left) && atomicNames.has(test.left.text))
          byKind.get(kind).atomicOperations.push(test.left.text);
        break;
      }
    }
    if (ts.isCallExpression(node) && node.expression.getText() === 'cost' &&
        ['engine/atomic/actions.ts','engine/atomic/events.ts'].includes(location(root,node).file) && atomicNames.has('payCards')) {
      const kind = checker.getReturnTypeOfSignature(checker.getResolvedSignature(node)).getProperty('kind');
      if (!kind || !literalStrings(checker.getTypeOfSymbolAtLocation(kind, node)).includes('payment'))
        throw new Error('Invalid typed payment backend');
      byKind.get('payment').atomicOperations.push('payCards');
    }
    if (ts.isCaseClause(node) && ts.isSwitchStatement(node.parent.parent)) handler(node, receiver(node.parent.parent.expression), literalStrings(checker.getTypeAtLocation(node.expression)), 'switch-case');
    if (ts.isBinaryExpression(node) && [ts.SyntaxKind.EqualsEqualsEqualsToken, ts.SyntaxKind.EqualsEqualsToken, ts.SyntaxKind.ExclamationEqualsEqualsToken, ts.SyntaxKind.ExclamationEqualsToken].includes(node.operatorToken.kind)) {
      const target = receiver(node.left) ?? receiver(node.right);
      if (target) handler(node, target, literalStrings(checker.getTypeAtLocation(receiver(node.left) ? node.right : node.left)), 'kind-comparison');
    }
  });
  // Carry producer identities through the fixed point. Recording only the
  // kind loses a second site reached through a different helper or callback.
  const siteIds = new Map();
  for (const row of byKind.values()) {
    row.producers = unique(row.producers);
    siteIds.set(row.kind,new Map(row.producers.map((s,i)=>[JSON.stringify(s),i])));
  }
  function producerRefs(chosen) {
    const byEffect = new Map();
    for (const region of chosen) for (const {kind,site} of region.effects) {
      const i = siteIds.get(kind).get(JSON.stringify(site));
      if (i === undefined) throw Error('Unknown producer for '+kind);
      if (!byEffect.has(kind)) byEffect.set(kind,new Set());
      byEffect.get(kind).add(i);
    }
    return Object.fromEntries([...byEffect.keys()].sort().map(k=>[k,[...byEffect.get(k)].sort((a,b)=>a-b)]));
  }
  const insert = (map, value) => map.set(JSON.stringify(value), value);
  for (const row of regions.values()) {
    row.analyzed = true;
    visit(row.node, node => {
      for (const site of producerNodes.get(node) ?? []) row.effects.add(site);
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
      const targets = target && callbackTargets(target);
      if (targets?.length) {
        for (const {call, arg, body} of targets) {
          insert(row.callbacks, {...location(root, node), parameter:node.expression.getText(),
            caller:location(root, call), target:location(root, body), function:enclosingFunction(body)});
          // Inline closures are already traversed in their precise caller region.
          // Do not merge unrelated skill branches through a shared iterator.
          if (arg === body) continue;
          const dest = location(root, body);
          if (coreBoundaries.has(dest.file) || !dest.file.startsWith('engine/abilities/')) {
            insert(row.hosts, {...location(root, node), target:dest.file, function:enclosingFunction(body), precision:'resolved-callback-host-call'});
          } else row.calls.add(region(body.body));
        }
        return;
      }
      if (!target || !fileSet.has(sourceKey(target.getSourceFile().fileName, root))) return;
      const at = location(root, target);
      if (!fnLike(target) || !target.body) {
        insert(row.unresolvedCalls, {...location(root, node), expression: node.expression.getText(), reason: 'indirect-call-target'});
        return;
      }
      const boundary = coreBoundaries.has(at.file) || (at.file.startsWith('engine/') && !at.file.startsWith('engine/abilities/') && at.file !== row.file && at.file !== 'engine/atomic/apply.ts');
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
      const into = regions.get(caller), before = into.effects.size + into.hosts.size + into.writes.size + into.unresolvedCalls.size + into.callbacks.size;
      for (const site of from.effects) into.effects.add(site);
      for (const field of ['hosts', 'writes', 'unresolvedCalls', 'callbacks']) for (const [key, value] of from[field]) into[field].set(key, value);
      const after = into.effects.size + into.hosts.size + into.writes.size + into.unresolvedCalls.size + into.callbacks.size;
      if (before !== after && !queued.has(caller)) { queue.push(caller); queued.add(caller); }
    }
  }
  const mappings = new Map();
  for (const [key, occurrences] of references) {
    const rows = unique(occurrences), ids = new Set(rows.map(row => row.regionId).filter(Boolean));
    const chosen = [...ids].map(id => regions.get(id));
    const executableRules = installed.get(key) ?? [];
    const lowered = executableRules.flatMap(rule => [...byKind.values()]
      .filter(effect => effect.atomicOperations.some(name => rule.operations.includes(name))).map(effect => effect.kind));
    const sites = producerRefs(chosen);
    const effectKinds = [...new Set([...Object.keys(sites), ...lowered])].sort();
    const queryReturns = unique(rows.flatMap(row => row.query ? [row.query] : []));
    const callbacks = unique(chosen.flatMap(row => [...row.callbacks.values()]));
    const entrypoints = unique([...chosen.map(({file, line, function: name}) => ({file, line, function: name})),
      ...executableRules.flatMap(rule => [rule.dispatcher,...rule.continuations ?? []])]);
    const hostCalls = unique(chosen.flatMap(row => [...row.hosts.values()]));
    const stateWriteCandidates = unique(chosen.flatMap(row => [...row.writes.values()]));
    const indirectCalls = unique(chosen.flatMap(row => [...row.unresolvedCalls.values()]));
    mappings.set(key, {
      sourceReferences: rows.map(({regionId, query, ...row}) => row),
      entrypoints, executableRules, callbacks, queryReturns,
      effectKinds, producerRefs:sites, hostCalls, stateWriteCandidates, indirectCalls,
      precision: 'branch-region-and-resolved-call-overapproximation-with-host-boundaries',
      unresolved: [
        ...(!rows.length ? ['no-static-skill-reference'] : []),
        ...(!entrypoints.length ? ['no-resolved-executable-entrypoint'] : []),
        ...(!effectKinds.length && !hostCalls.length && !stateWriteCandidates.length && !executableRules.length && !queryReturns.length ? ['no-static-behavior-evidence'] : []),
        ...(indirectCalls.length ? ['indirect-call-targets-remain'] : []),
      ],
    });
  }
  for (const row of byKind.values()) {
    row.handlerCandidates = unique(row.handlerCandidates);
    row.runtimeDispatch = row.handlerCandidates.filter(item => item.form === 'switch-case' &&
      (item.file === 'engine/game.ts' && item.function === 'advance' ||
       item.file === 'engine/effects.ts' && item.function === 'resolveEffect'));
    const body = regions.get(dispatched.get(row.kind));
    if (body) {
      const names = field => [...new Set([...body[field].values()].map(r => r.function))].sort();
      const sites = producerRefs([body]);
      row.runtimeBehavior = {
        implementation:{file:body.file, line:body.line}, effects:Object.keys(sites), producerRefs:sites, hostCalls:names('hosts'),
        helpers:unique([...body.calls].map(id => {
          const {file,line,function:name} = regions.get(id);
          return {file,line,function:name};
        })),
        writes:[...new Set([...body.writes.values()].map(r => r.target))].sort(),
        indirectCalls:unique([...body.unresolvedCalls.values()]),
      };
    }
    row.atomicOperations = [...new Set(row.atomicOperations)].sort();
    row.handlerStatus = row.handlerCandidates.length ? 'dispatch-reference-found' : 'unresolved';
  }
  return {mappings, unresolved: unique(unresolved), functionCount: functionNodes.size, regionCount: regions.size};
}
