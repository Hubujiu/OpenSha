import {ts, location, sourceFile, finiteStrings, literalStrings} from './ast.mjs';

export function effectUniverse(program, root, modelFile = 'engine/model.ts') {
  const checker = program.getTypeChecker();
  const model = sourceFile(program, modelFile, root);
  const declaration = model?.statements.find(node => ts.isTypeAliasDeclaration(node) && node.name.text === 'Effect');
  if (!declaration) throw new Error('Missing Effect type alias');
  const type = checker.getTypeFromTypeNode(declaration.type);
  if (type.flags & (ts.TypeFlags.Any | ts.TypeFlags.Unknown | ts.TypeFlags.Never)) throw new Error('Effect could not be resolved to a finite discriminated union');
  const byKind = new Map(), members = new Map();
  for (const member of type.isUnion() ? type.types : [type]) {
    const discriminator = member.getProperty('kind');
    if (!discriminator) throw new Error('Effect member has no kind discriminator');
    const at = discriminator.valueDeclaration ?? discriminator.declarations?.[0] ?? declaration;
    const kinds = finiteStrings(checker.getTypeOfSymbolAtLocation(discriminator, at));
    if (!kinds.length) throw new Error('Effect member has an empty kind discriminator');
    const properties = member.getProperties();
    const fields = properties.map(s => [s.name, checker.getTypeOfSymbolAtLocation(s, s.valueDeclaration ?? at)]);
    const shape = {
      required: properties.filter(symbol => !(symbol.flags & ts.SymbolFlags.Optional)).map(symbol => symbol.name).sort(),
      optional: properties.filter(symbol => symbol.flags & ts.SymbolFlags.Optional).map(symbol => symbol.name).sort(),
      literalFields: Object.fromEntries(fields.map(([key,t]) => [key, literalStrings(t).sort()]).filter(([, values]) => values.length)),
      fieldTypes: Object.fromEntries(fields.map(([key,t]) => [key, checker.typeToString(t, undefined, ts.TypeFormatFlags.NoTruncation)])),
    };
    for (const kind of kinds) {
      const row = byKind.get(kind) ?? {kind, classification: 'legacy/native', declarations: [], shapes: [], producers: [], handlerCandidates: [], atomicOperations: []};
      row.declarations.push(...(discriminator.declarations ?? [at]).map(node => location(root, node)));
      row.shapes.push(shape);
      if (!members.has(kind)) members.set(kind, []);
      members.get(kind).push({member, shape});
      byKind.set(kind, row);
    }
  }
  for (const row of byKind.values()) {
    row.declarations = deduplicate(row.declarations);
    row.shapes = deduplicate(row.shapes);
  }
  return {checker, type, byKind, members};
}

export function deduplicate(items) {
  return [...new Map(items.map(item => [JSON.stringify(item), item])).entries()].sort(([a], [b]) => a.localeCompare(b, 'en')).map(([, value]) => value);
}

export {scanRuntime} from "./mapping.mjs";
