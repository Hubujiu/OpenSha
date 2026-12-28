import {resolve} from 'node:path';
import {ts, location, finiteStrings, literalStrings} from './ast.mjs';

export function effectUniverse(program, root, modelFile = 'engine/model.ts') {
  const checker = program.getTypeChecker();
  const model = program.getSourceFile(resolve(root, modelFile));
  const declaration = model?.statements.find(node => ts.isTypeAliasDeclaration(node) && node.name.text === 'Effect');
  if (!declaration) throw new Error('Missing Effect type alias');
  const type = checker.getTypeFromTypeNode(declaration.type);
  if (type.flags & (ts.TypeFlags.Any | ts.TypeFlags.Unknown | ts.TypeFlags.Never)) throw new Error('Effect could not be resolved to a finite discriminated union');
  const byKind = new Map();
  for (const member of type.isUnion() ? type.types : [type]) {
    const discriminator = member.getProperty('kind');
    if (!discriminator) throw new Error('Effect member has no kind discriminator');
    const at = discriminator.valueDeclaration ?? discriminator.declarations?.[0] ?? declaration;
    const kinds = finiteStrings(checker.getTypeOfSymbolAtLocation(discriminator, at));
    if (!kinds.length) throw new Error('Effect member has an empty kind discriminator');
    const properties = member.getProperties();
    const shape = {
      required: properties.filter(symbol => !(symbol.flags & ts.SymbolFlags.Optional)).map(symbol => symbol.name).sort(),
      optional: properties.filter(symbol => symbol.flags & ts.SymbolFlags.Optional).map(symbol => symbol.name).sort(),
      literalFields: Object.fromEntries(properties.map(symbol => [symbol.name, literalStrings(checker.getTypeOfSymbolAtLocation(symbol, symbol.valueDeclaration ?? at)).sort()]).filter(([, values]) => values.length)),
    };
    for (const kind of kinds) {
      const row = byKind.get(kind) ?? {kind, classification: 'legacy/native', declarations: [], shapes: [], producers: [], handlerCandidates: [], atomicOperations: []};
      row.declarations.push(...(discriminator.declarations ?? [at]).map(node => location(root, node)));
      row.shapes.push(shape);
      byKind.set(kind, row);
    }
  }
  for (const row of byKind.values()) {
    row.declarations = deduplicate(row.declarations);
    row.shapes = deduplicate(row.shapes);
  }
  return {checker, type, byKind};
}

export function deduplicate(items) {
  return [...new Map(items.map(item => [JSON.stringify(item), item])).entries()].sort(([a], [b]) => a.localeCompare(b, 'en')).map(([, value]) => value);
}

export {scanRuntime} from "./mapping.mjs";
