import {ts, sourceFile, variable, unwrap, staticValue, location, visit, literalStrings, finiteStrings, enclosingFunction} from './ast.mjs';

// Decode the closed laboratory builder syntax without loading any game
// module. A caption or a local function named "actOn" grants no evidence.
export function labProgram(checker, root, expression) {
  const node = unwrap(expression);
  if (!ts.isCallExpression(node)) return staticValue(node, checker);
  const fn = checker.getResolvedSignature(node)?.declaration;
  if (!fn || location(root, fn).file !== 'engine/ruleset/pack.ts' || node.arguments.some(ts.isSpreadElement))
    throw new Error('Unresolved lab builder '+node.expression.getText());
  const name = enclosingFunction(fn), args = node.arguments;
  const decode = arg => labProgram(checker, root, arg);
  if (name === 'actOn' && args.length === 1) return {act:{effect:staticValue(args[0], checker)}};
  if (name === 'askOwner' && (args.length === 1 || args.length === 2))
    return {ask:{yes:decode(args[0]), no:args.length === 2 ? decode(args[1]) : 'skip'}};
  if (name === 'sequence') return args.map(decode).reduceRight(
    (rest,first) => rest === 'skip' ? first : {seq:{first,rest}}, 'skip');
  throw new Error('Unsupported lab builder '+name);
}

// Keep the named lexical scope (including local arrows) even when an
// anonymous filter or map sits between the caller and the predicate.
function lexicalScope(node) {
  const names = [];
  for (let parent = node.parent; parent; parent = parent.parent) {
    if (ts.isFunctionDeclaration(parent) && parent.name) names.unshift(parent.name.text);
    if (ts.isArrowFunction(parent) && ts.isVariableDeclaration(parent.parent)) names.unshift(parent.parent.name.getText());
  }
  return names.join('.');
}

// TypeScript keeps the full union for a destructured alias when the switch
// uses the original property. Narrow only a const alias of that exact symbol
// in a case with no incoming fall-through.
function switchLabel(checker, arg) {
  if (!ts.isIdentifier(arg)) return;
  const binding = checker.getSymbolAtLocation(arg)?.valueDeclaration;
  if (!binding || !ts.isBindingElement(binding) || binding.initializer || binding.dotDotDotToken ||
      !ts.isObjectBindingPattern(binding.parent)) return;
  const variable = binding.parent.parent;
  if (!ts.isVariableDeclaration(variable) || !(variable.parent.flags & ts.NodeFlags.Const) ||
      !variable.initializer || !ts.isIdentifier(variable.initializer)) return;
  const label = ts.findAncestor(arg, ts.isCaseClause);
  if (!label || !ts.isStringLiteralLike(label.expression)) return;
  const input = label.parent.parent.expression, field = binding.propertyName ?? binding.name;
  if (!ts.isPropertyAccessExpression(input) || !ts.isIdentifier(field) || field.text !== input.name.text ||
      !ts.isIdentifier(input.expression) || checker.getSymbolAtLocation(input.expression) !==
        checker.getSymbolAtLocation(variable.initializer)) return;
  const cases = label.parent.clauses, previous = cases[cases.indexOf(label)-1];
  if (previous) {
    let last = previous.statements.at(-1);
    while (last && ts.isBlock(last)) last = last.statements.at(-1);
    if (!last || !(ts.isBreakStatement(last) || ts.isThrowStatement(last) || ts.isReturnStatement(last))) return;
  }
  return label.expression.text;
}

// A parameter such as each(g, skill, ...) is a string at its declaration,
// but all local call sites may supply finite literal unions. Match the
// resolved declaration, never other functions with the same spelling.
export function literalCallers(checker, arg, calls, root) {
  if (!ts.isIdentifier(arg)) return;
  const parameter = checker.getSymbolAtLocation(arg)?.valueDeclaration;
  if (!parameter || !ts.isParameter(parameter)) return;
  const fn = parameter.parent, index = fn.parameters.indexOf(parameter);
  const sites = calls.get(fn);
  if (!sites?.length) return;
  const evidence = [];
  for (const site of sites) {
    const value = site.arguments[index];
    if (!value || site.arguments.some(ts.isSpreadElement)) return;
    let keys;
    try { keys = finiteStrings(checker.getTypeAtLocation(value)); }
    catch { return; }
    if (!keys.length) return;
    const branch = switchLabel(checker, value);
    if (branch && !keys.includes(branch)) throw new Error('Invalid literal skill branch '+branch);
    evidence.push({...location(root, site), keys: branch ? [branch] : keys.sort()});
  }
  return evidence;
}

export function collectSkills(program, root, files) {
  const checker = program.getTypeChecker();
  const source = path => sourceFile(program, path, root);
  const data = (path, name) => staticValue(variable(source(path), name).initializer, checker);
  const catalog = data('content/hero-catalog.ts', 'heroCatalog');
  const declarative = new Map(data('content/hero-skill-bindings.ts', 'declarative'));
  const hybrid = new Map(data('content/hero-skill-bindings.ts', 'partial'));
  const products = catalog.map(row => ({
    versionKey: row.versionKey, name: row.general.name,
    skills: row.general.skills.map(key => {
      const qualified = key.includes('/sk-') ? key : `${row.versionKey}/${key}`;
      const full = declarative.get(qualified), part = hybrid.get(qualified);
      return {
        key, qualifiedKey: qualified, implementation: full ? 'dsl' : part ? 'hybrid' : 'legacy/native',
        ...(full?.formats ? {dslRuleSchemas:full.formats} : {}),
        dslSchema: full?.schema ?? (part ? 2 : null), dslRuleIds: full?.rules ?? part?.rules ?? [],
        declaredNativeModules: part?.modules ?? [], requirements: full ? [] : part?.requires ?? ['native skill lowering'],
      };
    }),
  }));
  const bindings = data('standard/probes.ts', 'bindings');
  const probesNode = unwrap(variable(source('standard/probes.ts'), 'probes').initializer);
  if (!ts.isArrayLiteralExpression(probesNode)) throw new Error('Probe roster is no longer a literal array');
  const probes = probesNode.elements.map(node => {
    if (!ts.isCallExpression(node) || node.expression.getText() !== 'profile') throw new Error('Unresolved probe constructor');
    const [name, faction, gender, hp, ...ids] = node.arguments.map(arg => staticValue(arg, checker));
    if (ids.some(id => !Object.hasOwn(bindings, id))) throw new Error(`Unresolved probe binding for ${name}`);
    return {name, faction, gender, hp, skills: ids.map(id => bindings[id]), bindingIds: ids, source: location(root, node)};
  });
  const training = [
    ...data('engine/generated.ts', 'roster').map(row => ({...row, group: 'generated-roster'})),
    ...data('engine/generated.ts', 'trials').map(row => ({...row, group: 'generated-trials'})),
    ...probes.map(row => ({...row, group: 'probes'})),
  ];
  const grants = data('engine/abilities/loadout.ts', 'grants').map(({source:requiresSpent, grant:key, revoke}) => ({
    key, requiresSpent, ...(revoke ? {revoke} : {}), acquisition: 'awakening-grant-table', source: location(root, variable(source('engine/abilities/loadout.ts'), 'grants')),
  }));
  const temporary = variable(source('engine/abilities/loadout.ts'), 'temporaryGrants');
  for (const row of staticValue(temporary.initializer,checker)) {
    if (!row.grant || !row.source || !row.when || grants.some(g=>g.key===row.grant))
      throw new Error('Unresolved or repeated temporary grant '+row.grant);
    grants.push({key:row.grant,requiresSpent:null,trigger:{source:row.source,when:row.when},acquisition:'conditional-public-skill',source:location(root,temporary)});
  }
  const dynamicAcquisition = [];
  visit(source('engine/abilities/loadout.ts'), node => {
    if (!ts.isCallExpression(node) || node.expression.getText() !== 'names.add') return;
    const values = literalStrings(checker.getTypeAtLocation(node.arguments[0]));
    if (values.length === 1) {
      grants.push({key: values[0], requiresSpent: null, acquisition: 'conditional-public-skill', source: location(root, node)});
    } else if (node.arguments[0].getText() !== 'key') {
      dynamicAcquisition.push({...location(root, node), expression: node.arguments[0].getText(), status: 'dynamic-transfer-domain-unresolved'});
    }
  });
  for (const path of ['engine/abilities/masks.ts', 'engine/contest/events.ts', 'engine/contest/opening.ts']) visit(source(path), node => {
    if (ts.isPropertyAssignment(node) && node.name.getText() === 'skills') dynamicAcquisition.push({
      ...location(root, node), expression: node.initializer.getText().slice(0, 200), status: 'dynamic-loadout-domain-unresolved',
    });
  });
  const skills = new Set([...products.flatMap(row => row.skills.map(skill => skill.key)), ...training.flatMap(row => row.skills), ...grants.map(row => row.key)]);
  const runtimeOnly = new Map();
  const dynamicQueries = [], calls = new Map(), pending = [];
  for (const file of files) visit(sourceFile(program, file, root), node => {
    if (!ts.isCallExpression(node)) return;
    const declaration = checker.getResolvedSignature(node)?.declaration;
    if (declaration && (ts.isFunctionDeclaration(declaration) || ts.isArrowFunction(declaration))) {
      if (!calls.has(declaration)) calls.set(declaration, []);
      calls.get(declaration).push(node);
    }
    if (node.arguments.length < 2) return;
    if (!declaration || !ts.isFunctionDeclaration(declaration) || !['has', 'learned'].includes(declaration.name?.text)) return;
    if (location(root, declaration).file !== 'engine/abilities/loadout.ts') return;
    const names = literalStrings(checker.getTypeAtLocation(node.arguments[1]));
    if (!names.length) pending.push({node, predicate:declaration.name.text});
    for (const key of names) if (!skills.has(key)) {
      const row = runtimeOnly.get(key) ?? {key, scope: 'unclassified-native-query-candidate', sources: []};
      row.sources.push(location(root, node));
      runtimeOnly.set(key, row);
    }
  });
  for (const {node, predicate} of pending) {
    const arg = node.arguments[1], callers = literalCallers(checker, arg, calls, root);
    dynamicQueries.push({...location(root, node), context:lexicalScope(node), predicate,
      expression:arg.getText().slice(0, 120), ...(callers ? {callers} : {})});
  }
  const lab = source('standard/lab.ts');
  const extra = unwrap(variable(lab, 'extra').initializer);
  if (!ts.isArrayLiteralExpression(extra)) throw new Error('Lab extra definitions are not statically enumerable');
  const labRules = extra.elements.map(node => {
    if (!ts.isObjectLiteralExpression(node)) throw new Error('Unresolved lab definition');
    const result = {source: location(root, node)};
    for (const key of ['id', 'title', 'point', 'bindTo', 'replace', 'body']) {
      const property = node.properties.find(item => ts.isPropertyAssignment(item) && item.name.getText() === key);
      if (property) result[key] = key === 'body' ? labProgram(checker, root, property.initializer) : staticValue(property.initializer, checker);
    }
    return result;
  });
  return {
    products, training, probeBindings: bindings, grants, labRules,
    runtimeOnly: [...runtimeOnly.values()].sort((a, b) => a.key.localeCompare(b.key, 'en')),
    dynamicAcquisition, dynamicQueries, keys: skills,
  };
}
