import {resolve} from 'node:path';
import {ts, variable, unwrap, staticValue, location, visit, literalStrings} from './ast.mjs';

export function collectSkills(program, root, files) {
  const checker = program.getTypeChecker();
  const source = path => {
    const file = program.getSourceFile(resolve(root, path));
    if (!file) throw new Error(`Missing inventory source ${path}`);
    return file;
  };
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
  const grants = data('engine/abilities/loadout.ts', 'grants').map(([requiresSpent, key]) => ({
    key, requiresSpent, acquisition: 'awakening-grant-table', source: location(root, variable(source('engine/abilities/loadout.ts'), 'grants')),
  }));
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
  const dynamicQueries = [];
  for (const file of files) visit(program.getSourceFile(file), node => {
    if (!ts.isCallExpression(node) || node.arguments.length < 2) return;
    const declaration = checker.getResolvedSignature(node)?.declaration;
    if (!declaration || !ts.isFunctionDeclaration(declaration) || !['has', 'learned'].includes(declaration.name?.text)) return;
    if (location(root, declaration).file !== 'engine/abilities/loadout.ts') return;
    const names = literalStrings(checker.getTypeAtLocation(node.arguments[1]));
    if (!names.length) dynamicQueries.push({...location(root, node), expression: node.arguments[1].getText().slice(0, 120)});
    for (const key of names) if (!skills.has(key)) {
      const row = runtimeOnly.get(key) ?? {key, scope: 'unclassified-native-query-candidate', sources: []};
      row.sources.push(location(root, node));
      runtimeOnly.set(key, row);
    }
  });
  const lab = source('standard/lab.ts');
  const extra = unwrap(variable(lab, 'extra').initializer);
  if (!ts.isArrayLiteralExpression(extra)) throw new Error('Lab extra definitions are not statically enumerable');
  const labRules = extra.elements.map(node => {
    if (!ts.isObjectLiteralExpression(node)) throw new Error('Unresolved lab definition');
    const result = {source: location(root, node)};
    for (const key of ['id', 'title', 'point', 'bindTo', 'replace']) {
      const property = node.properties.find(item => ts.isPropertyAssignment(item) && item.name.getText() === key);
      if (property) result[key] = staticValue(property.initializer, checker);
    }
    return result;
  });
  return {
    products, training, probeBindings: bindings, grants, labRules,
    runtimeOnly: [...runtimeOnly.values()].sort((a, b) => a.key.localeCompare(b.key, 'en')),
    dynamicAcquisition, dynamicQueries, keys: skills,
  };
}
