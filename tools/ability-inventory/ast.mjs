import ts from 'typescript';
import {posix, win32} from 'node:path';
import {readdirSync} from 'node:fs';

export {ts};

const slashes = path => path.replaceAll('\\', '/');
const windowsRoot = path => /^[a-z]:\//i.test(path) || path.startsWith('//');

/** TypeScript normalizes its SourceFile names to forward slashes, while
 * Node returns native separators. Use one identity for both, preserving
 * case on case-sensitive POSIX filesystems and folding Windows paths. */
export function sourcePath(path, base = process.cwd()) {
  const name = slashes(path), parent = slashes(base);
  return slashes((windowsRoot(name) || windowsRoot(parent) ? win32 : posix).resolve(parent, name));
}

export function sourceKey(path, base = process.cwd()) {
  const normalized = sourcePath(path, base);
  return windowsRoot(normalized) || !ts.sys.useCaseSensitiveFileNames ? normalized.toLowerCase() : normalized;
}

export function relativeSourcePath(root, path) {
  const parent = sourcePath(root), name = sourcePath(path, parent);
  return slashes((windowsRoot(parent) || windowsRoot(name) ? win32 : posix).relative(parent, name));
}

const sourceIndexes = new WeakMap();
export function sourceFile(program, path, base = program.getCurrentDirectory()) {
  let index = sourceIndexes.get(program);
  if (!index) {
    index = new Map(program.getSourceFiles().map(file => [sourceKey(file.fileName, program.getCurrentDirectory()), file]));
    sourceIndexes.set(program, index);
  }
  const file = index.get(sourceKey(path, base));
  if (!file) throw new Error(`Missing TypeScript source: ${sourcePath(path, base)}`);
  return file;
}

export function sourceFiles(root, directories = ['engine', 'standard', 'content']) {
  const files = [];
  const walk = directory => {
    for (const entry of readdirSync(directory, {withFileTypes: true}).sort((a, b) => a.name.localeCompare(b.name, 'en'))) {
      const path = sourcePath(entry.name, directory);
      if (entry.isDirectory()) walk(path);
      else if (/\.tsx?$/.test(entry.name) && !/\.test\.tsx?$/.test(entry.name)) files.push(path);
    }
  };
  for (const directory of directories) walk(sourcePath(directory, root));
  return files.sort();
}

export function makeProgram(files) {
  return ts.createProgram(files.map(file => sourcePath(file)), {
    target: ts.ScriptTarget.ESNext, module: ts.ModuleKind.ESNext,
    moduleResolution: ts.ModuleResolutionKind.Bundler, allowImportingTsExtensions: true,
    noEmit: true, strict: true, skipLibCheck: true, resolveJsonModule: true,
  });
}

export function location(root, node) {
  const file = node.getSourceFile();
  return {file: relativeSourcePath(root, file.fileName), line: file.getLineAndCharacterOfPosition(node.getStart(file)).line + 1};
}

export function visit(node, action) {
  action(node);
  ts.forEachChild(node, child => visit(child, action));
}

export function variable(file, name) {
  let found;
  visit(file, node => { if (ts.isVariableDeclaration(node) && ts.isIdentifier(node.name) && node.name.text === name) found = node; });
  if (!found?.initializer) throw new Error(`Missing variable ${name} in ${file.fileName}`);
  return found;
}

export function unwrap(node) {
  while (ts.isAsExpression(node) || ts.isSatisfiesExpression(node) || ts.isParenthesizedExpression(node) || ts.isTypeAssertionExpression(node)) node = node.expression;
  return node;
}

export function literalStrings(type) {
  if (type.flags & ts.TypeFlags.StringLiteral) return [type.value];
  if (type.isUnion()) return [...new Set(type.types.flatMap(member => literalStrings(member)))];
  return [];
}

export function finiteStrings(type) {
  if (type.flags & ts.TypeFlags.StringLiteral) return [type.value];
  if (type.isUnion()) return [...new Set(type.types.flatMap(member => finiteStrings(member)))];
  if (type.flags & ts.TypeFlags.Never) return [];
  throw new Error(`Nonliteral discriminator type: ${type.flags}`);
}

export function staticValue(node, checker, seen = new Set()) {
  node = unwrap(node);
  if (ts.isStringLiteralLike(node)) return node.text;
  if (ts.isNumericLiteral(node)) return Number(node.text);
  if (node.kind === ts.SyntaxKind.TrueKeyword) return true;
  if (node.kind === ts.SyntaxKind.FalseKeyword) return false;
  if (node.kind === ts.SyntaxKind.NullKeyword) return null;
  if (ts.isPrefixUnaryExpression(node) && node.operator === ts.SyntaxKind.MinusToken) return -staticValue(node.operand, checker, seen);
  if (ts.isBinaryExpression(node) && node.operatorToken.kind === ts.SyntaxKind.PlusToken) {
    const left = staticValue(node.left, checker, seen), right = staticValue(node.right, checker, seen);
    if (!['string', 'number'].includes(typeof left) || !['string', 'number'].includes(typeof right)) throw new Error('Nonprimitive constant addition');
    return left + right;
  }
  if (ts.isTemplateExpression(node)) {
    return node.head.text + node.templateSpans.map(span => {
      const value = staticValue(span.expression, checker, seen);
      if (!['string', 'number', 'boolean'].includes(typeof value)) throw new Error('Nonprimitive constant template');
      return String(value) + span.literal.text;
    }).join('');
  }
  if (ts.isArrayLiteralExpression(node)) return node.elements.flatMap(item => ts.isSpreadElement(item) ? staticValue(item.expression, checker, seen) : [staticValue(item, checker, seen)]);
  if (ts.isObjectLiteralExpression(node)) {
    const result = {};
    for (const item of node.properties) {
      if (ts.isSpreadAssignment(item)) Object.assign(result, staticValue(item.expression, checker, seen));
      else if (ts.isPropertyAssignment(item) || ts.isShorthandPropertyAssignment(item)) {
        const key = ts.isComputedPropertyName(item.name) ? staticValue(item.name.expression, checker, seen) : item.name.text;
        result[key] = staticValue(ts.isPropertyAssignment(item) ? item.initializer : item.name, checker, seen);
      } else throw new Error(`Nondata object member at ${node.getSourceFile().fileName}`);
    }
    return result;
  }
  if (ts.isCallExpression(node) && node.expression.getText() === 'Object.freeze') return staticValue(node.arguments[0], checker, seen);
  if (ts.isNewExpression(node) && ['Map', 'Set'].includes(node.expression.getText())) return staticValue(node.arguments[0], checker, seen);
  if (ts.isPropertyAccessExpression(node)) {
    const value = staticValue(node.expression, checker, seen);
    if (!Object.hasOwn(value, node.name.text)) throw new Error(`Unknown data property ${node.name.text}`);
    return value[node.name.text];
  }
  if (ts.isIdentifier(node)) {
    let symbol = checker.getSymbolAtLocation(node);
    if (symbol?.flags & ts.SymbolFlags.Alias) symbol = checker.getAliasedSymbol(symbol);
    const declaration = symbol?.valueDeclaration ?? symbol?.declarations?.find(ts.isVariableDeclaration);
    if (declaration && ts.isVariableDeclaration(declaration) && declaration.initializer && !seen.has(declaration)) {
      return staticValue(declaration.initializer, checker, new Set([...seen, declaration]));
    }
  }
  throw new Error(`Nonliteral data: ${node.getText().slice(0, 100)}`);
}

export function enclosingFunction(node) {
  while (node && !ts.isSourceFile(node)) {
    if (ts.isFunctionDeclaration(node) || ts.isMethodDeclaration(node)) return node.name?.getText() ?? '<anonymous>';
    if (ts.isArrowFunction(node) || ts.isFunctionExpression(node)) {
      return ts.isVariableDeclaration(node.parent) ? node.parent.name.getText() : '<callback>';
    }
    node = node.parent;
  }
  return '<module>';
}
