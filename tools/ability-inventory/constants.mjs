import {ts, unwrap} from './ast.mjs';

export function dataResolver(checker) {
  const cache = new Map();
  function symbol(node) {
    let value = ts.isIdentifier(node) && ts.isShorthandPropertyAssignment(node.parent)
      ? checker.getShorthandAssignmentValueSymbol(node.parent) : checker.getSymbolAtLocation(node);
    if (value?.flags & ts.SymbolFlags.Alias) value = checker.getAliasedSymbol(value);
    return value;
  }
  function bind(pattern, value, environment) {
    if (ts.isIdentifier(pattern)) environment.set(symbol(pattern), value);
    else if (ts.isArrayBindingPattern(pattern)) pattern.elements.forEach((item, index) => {
      if (!ts.isOmittedExpression(item)) bind(item.name, item.dotDotDotToken ? value.slice(index) : value[index], environment);
    });
    else if (ts.isObjectBindingPattern(pattern)) pattern.elements.forEach(item => {
      if (item.dotDotDotToken) throw new Error('Object rest is not static data');
      bind(item.name, value[item.propertyName?.text ?? item.name.text], environment);
    });
  }
  function validation(statement) {
    if (ts.isThrowStatement(statement)) return true;
    if (ts.isBlock(statement)) return statement.statements.every(validation);
    if (ts.isExpressionStatement(statement) && ts.isCallExpression(statement.expression)) {
      const signature = checker.getResolvedSignature(statement.expression);
      return Boolean(signature && checker.getReturnTypeOfSignature(signature).flags & ts.TypeFlags.Never);
    }
    return false;
  }
  function invoke(fn, args, environment, stack) {
    if (!fn?.body || fn.parameters.length > args.length) throw new Error('Unresolved data factory');
    const local = new Map(environment);
    fn.parameters.forEach((parameter, index) => bind(parameter.name, args[index], local));
    if (!ts.isBlock(fn.body)) return evaluate(fn.body, local, stack);
    for (const statement of fn.body.statements) {
      if (ts.isVariableStatement(statement) && statement.declarationList.flags & ts.NodeFlags.Const) {
        for (const declaration of statement.declarationList.declarations) bind(declaration.name, evaluate(declaration.initializer, local, stack), local);
      } else if (ts.isReturnStatement(statement) && statement.expression) return evaluate(statement.expression, local, stack);
      else if (ts.isIfStatement(statement) && validation(statement.thenStatement) && (!statement.elseStatement || validation(statement.elseStatement))) {
        continue;
      } else throw new Error('Factory is not declarative data');
    }
    throw new Error('Factory has no data return');
  }
  function evaluate(input, environment = new Map(), stack = new Set()) {
    if (!input || stack.size > 80) throw new Error('Constant resolution depth');
    const node = unwrap(input);
    if (stack.has(node)) throw new Error('Cyclic data dependency');
    const next = new Set([...stack, node]);
    if (ts.isStringLiteralLike(node)) return node.text;
    if (ts.isNumericLiteral(node)) return Number(node.text);
    if (node.kind === ts.SyntaxKind.TrueKeyword) return true;
    if (node.kind === ts.SyntaxKind.FalseKeyword) return false;
    if (node.kind === ts.SyntaxKind.NullKeyword) return null;
    if (ts.isIdentifier(node)) {
      const sym = symbol(node);
      if (environment.has(sym)) return environment.get(sym);
      const declaration = sym?.valueDeclaration;
      if (!declaration) throw new Error('Unresolved data symbol');
      if (!environment.size && cache.has(declaration)) {
        const cached = cache.get(declaration);
        if (cached.error) throw new Error('Nonconstant declaration');
        return cached.value;
      }
      let value;
      try {
        if (ts.isVariableDeclaration(declaration) && declaration.initializer && declaration.parent.flags & ts.NodeFlags.Const) value = evaluate(declaration.initializer, environment, next);
        else if (ts.isBindingElement(declaration)) {
          const pattern = declaration.parent, parent = pattern.parent;
          if (!ts.isVariableDeclaration(parent) || !parent.initializer) throw new Error('Unresolved destructuring');
          const container = evaluate(parent.initializer, environment, next);
          const local = new Map(environment);
          bind(pattern, container, local);
          value = local.get(sym);
        } else throw new Error('Nondata declaration');
      } catch (error) {
        if (!environment.size) cache.set(declaration, {error: true});
        throw error;
      }
      if (!environment.size) cache.set(declaration, {value});
      return value;
    }
    if (ts.isArrayLiteralExpression(node)) return node.elements.flatMap(item => ts.isSpreadElement(item) ? evaluate(item.expression, environment, next) : [evaluate(item, environment, next)]);
    if (ts.isObjectLiteralExpression(node)) {
      const result = Object.create(null);
      for (const property of node.properties) {
        if (ts.isSpreadAssignment(property)) Object.assign(result, evaluate(property.expression, environment, next));
        else if (ts.isPropertyAssignment(property) || ts.isShorthandPropertyAssignment(property)) {
          const key = ts.isComputedPropertyName(property.name) ? evaluate(property.name.expression, environment, next) : property.name.text;
          result[key] = evaluate(ts.isPropertyAssignment(property) ? property.initializer : property.name, environment, next);
        } else throw new Error('Nondata member');
      }
      return result;
    }
    if (ts.isPropertyAccessExpression(node) || ts.isElementAccessExpression(node)) {
      const object = evaluate(node.expression, environment, next);
      const key = ts.isPropertyAccessExpression(node) ? node.name.text : evaluate(node.argumentExpression, environment, next);
      if (object == null || !Object.hasOwn(object, key)) throw new Error('Unknown data property');
      return object[key];
    }
    if (ts.isBinaryExpression(node) && node.operatorToken.kind === ts.SyntaxKind.PlusToken) {
      const left = evaluate(node.left, environment, next), right = evaluate(node.right, environment, next);
      if (!['string', 'number'].includes(typeof left) || !['string', 'number'].includes(typeof right)) throw new Error('Nonprimitive addition');
      return left + right;
    }
    if (ts.isBinaryExpression(node) && [ts.SyntaxKind.EqualsEqualsEqualsToken, ts.SyntaxKind.ExclamationEqualsEqualsToken].includes(node.operatorToken.kind)) {
      const left = evaluate(node.left, environment, next), right = evaluate(node.right, environment, next);
      return node.operatorToken.kind === ts.SyntaxKind.EqualsEqualsEqualsToken ? left === right : left !== right;
    }
    if (ts.isConditionalExpression(node)) {
      const condition = evaluate(node.condition, environment, next);
      if (typeof condition !== 'boolean') throw new Error('Nonboolean data conditional');
      return evaluate(condition ? node.whenTrue : node.whenFalse, environment, next);
    }
    if (ts.isTemplateExpression(node)) return node.head.text + node.templateSpans.map(span => {
      const value = evaluate(span.expression, environment, next);
      if (!['string', 'number', 'boolean'].includes(typeof value)) throw new Error('Nonprimitive template');
      return String(value) + span.literal.text;
    }).join('');
    if (ts.isCallExpression(node)) {
      if (node.expression.getText() === 'Object.freeze') return evaluate(node.arguments[0], environment, next);
      if (ts.isPropertyAccessExpression(node.expression) && ['map', 'flatMap'].includes(node.expression.name.text)) {
        const array = evaluate(node.expression.expression, environment, next);
        if (!Array.isArray(array) || array.length > 1024) throw new Error('Unbounded data mapping');
        const callback = node.arguments[0];
        if (!ts.isArrowFunction(callback) && !ts.isFunctionExpression(callback)) throw new Error('Unresolved data mapper');
        const values = array.map((item, index) => invoke(callback, [item, index], environment, next));
        return node.expression.name.text === 'flatMap' ? values.flat() : values;
      }
      const declaration = checker.getResolvedSignature(node)?.declaration;
      if (!declaration || declaration.getSourceFile().isDeclarationFile) throw new Error('External function is not evaluated');
      return invoke(declaration, node.arguments.map(arg => evaluate(arg, environment, next)), environment, next);
    }
    throw new Error('Unsupported constant expression');
  }
  return node => evaluate(node);
}
