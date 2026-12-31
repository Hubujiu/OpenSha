import {ts, variable, staticValue, unwrap, literalStrings} from './ast.mjs';

// Resolve the actual factory declaration. Name matches would attribute
// unrelated methods and miss calls through aliased or re-exported imports.
export function atomicMethods(file, {checker, type, byKind}, atomicNames) {
  const initializer = unwrap(variable(file, 'atom').initializer);
  const methods = ts.isCallExpression(initializer) && initializer.expression.getText() === 'Object.freeze'
    ? unwrap(initializer.arguments[0]) : initializer;
  if (!ts.isObjectLiteralExpression(methods)) throw new Error('Unknown atomic method table');
  const operations = staticValue(variable(file, 'operations').initializer, checker);
  const result = new Map();
  for (const declaration of methods.properties) {
    const name = declaration.name?.getText();
    if (!ts.isMethodDeclaration(declaration) || !atomicNames.has(operations[name]))
      throw new Error('Unregistered atomic method ' + name);
    const output = checker.getReturnTypeOfSignature(checker.getSignatureFromDeclaration(declaration));
    const tag = output.getProperty('kind');
    const kinds = tag && literalStrings(checker.getTypeOfSymbolAtLocation(tag, declaration));
    if (kinds?.length !== 1) throw new Error('Ambiguous atomic result ' + name);
    const kind = kinds[0], effect = byKind.has(kind);
    const assignable = !(output.flags & (ts.TypeFlags.Any | ts.TypeFlags.Unknown)) &&
      checker.isTypeAssignableTo(output, type);
    if (!effect && (!['mark','signal'].includes(kind) || assignable)) throw new Error('Unknown atomic result ' + name);
    if (effect && !assignable) throw new Error('Non-Effect atomic result ' + name);
    result.set(declaration, {name, operation:operations[name], kind, effect});
  }
  return result;
}
