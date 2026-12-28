import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync, writeFileSync, rmSync, mkdirSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join, dirname, win32} from 'node:path';
import {ts, makeProgram, sourceFile, sourceKey, relativeSourcePath, staticValue, variable} from './ast.mjs';
import {effectUniverse, scanRuntime} from './effects.mjs';
import {assertSnapshot} from './index.mjs';

function fixture(files, action) {
  const root = mkdtempSync(join(tmpdir(), 'opensha-inventory-'));
  try {
    const paths = Object.entries(files).map(([name, text]) => { const path = join(root, name); mkdirSync(dirname(path), {recursive:true}); writeFileSync(path, text); return path; });
    return action(root, paths);
  } finally { rmSync(root, {recursive: true, force: true}); }
}

// Real TypeScript nodes and import resolution on a case-insensitive virtual
// Windows filesystem. Node input names use '\\'; TS SourceFile names use '/'.
// This reproduces the CI boundary even when the test runner is on Linux.
function windowsFixture(root, files, action) {
  const paths = Object.keys(files).map(name => win32.join(root, name));
  const key = path => win32.normalize(path).replaceAll('\\', '/').toLowerCase();
  const content = new Map(paths.map((path, i) => [key(path), Object.values(files)[i]]));
  const options = {target:ts.ScriptTarget.ESNext, module:ts.ModuleKind.ESNext,
    moduleResolution:ts.ModuleResolutionKind.Bundler, noEmit:true, noLib:true, strict:true};
  const host = {
    getCurrentDirectory: () => root.replaceAll('\\', '/'),
    getCanonicalFileName: path => path.toLowerCase(),
    useCaseSensitiveFileNames: () => false,
    getNewLine: () => '\r\n',
    getDefaultLibFileName: () => win32.join(root, 'lib.d.ts'),
    getDirectories: () => [],
    directoryExists: path => [...content.keys()].some(file => file.startsWith(key(path).replace(/\/$/, '') + '/')),
    fileExists: path => content.has(key(path)),
    readFile: path => content.get(key(path)),
    getSourceFile: (path, version) => {
      const text = content.get(key(path));
      return text === undefined ? undefined : ts.createSourceFile(path.replaceAll('\\', '/'), text, version, true);
    },
    writeFile: () => { throw new Error('The inventory must not emit files'); },
  };
  const program = ts.createProgram(paths, options, host);
  return action(root, paths, program);
}

test('source identities normalize Windows separators, case, dot segments and UNC roots', () => {
  assert.equal(sourceKey('C:\\Work\\OpenSha\\engine\\..\\engine\\core.ts'), sourceKey('c:/work/opensha/engine/core.ts'));
  assert.equal(sourceKey('\\\\BuildHost\\Share\\OpenSha\\engine\\core.ts'), sourceKey('//buildhost/share/opensha/engine/core.ts'));
  assert.equal(relativeSourcePath('C:\\Work\\OpenSha', 'c:/work/opensha/engine/core.ts'), 'engine/core.ts');
  assert.equal(relativeSourcePath('\\\\BuildHost\\Share\\OpenSha', '//buildhost/share/opensha/engine/core.ts'), 'engine/core.ts');
});

for (const root of ['C:\\Build\\OpenSha', '\\\\BuildHost\\Share\\OpenSha']) {
  test(`Windows source identities retain helper effects, host boundaries and imported constants at ${root}`, () => {
    windowsFixture(root, {
      'model.ts': 'export type Effect = {kind:"draw"}|{kind:"heal"};',
      'engine/zones.ts': `import type {Effect} from '../model';
        export function draw():Effect{return {kind:'draw'};}
        export function dispatch():Effect{return {kind:'heal'};}`,
      'engine/abilities/binding.ts': `const prefix='qualified';
        function skill(id:string){return {key:prefix+'/'+id};}
        export const hostSkill=skill('a'), helperSkill=skill('b');`,
      'engine/abilities/run.ts': `import type {Effect} from '../../model';
        import {draw,dispatch} from '../zones'; import {hostSkill,helperSkill} from './binding';
        function helper():Effect{return {kind:'draw'};}
        export function hosts(g:{flags:string[],bonus:number}){const name=hostSkill.key;
          g.flags.push(name);g.bonus+=1;draw();dispatch();}
        export function local(){const name=helperSkill.key;return helper();}`,
    }, (root, paths, program) => {
      const source = sourceFile(program, win32.join(root, 'engine/abilities/run.ts'));
      assert.ok(!source.fileName.includes('\\'));
      assert.ok(!paths.includes(source.fileName), 'Fixture must preserve the original raw-path mismatch');
      assert.equal(sourceFile(program, win32.join(root, 'engine/abilities/run.ts').toUpperCase()), source);
      const universe = effectUniverse(program, root.toUpperCase(), 'MODEL.ts');
      const scanned = scanRuntime(program, root.toUpperCase(), paths.map(path => path.toUpperCase()), universe,
        new Set(['qualified/a', 'qualified/b']), new Set());
      const native = scanned.mappings.get('qualified/a'), helper = scanned.mappings.get('qualified/b');
      assert.deepEqual(native.effectKinds, []);
      assert.deepEqual(native.hostCalls.map(row => row.function).sort(), ['dispatch', 'draw']);
      assert.ok(native.hostCalls.every(row => row.target === 'engine/zones.ts'));
      assert.deepEqual(native.stateWriteCandidates.map(row => row.target).sort(), ['g.bonus', 'g.flags']);
      assert.deepEqual(helper.effectKinds, ['draw']);
      assert.ok(helper.sourceReferences.some(row => row.form === 'resolved-data-binding'));
      assert.deepEqual(native.unresolved, []);
      assert.deepEqual(helper.unresolved, []);
      assert.ok(universe.byKind.get('draw').declarations.every(row => row.file === 'model.ts'));
    });
  });
}

test('the checker enumerates imported aliases, intersections, and union-valued kinds', () => {
  fixture({
    'other.ts': 'type Shared = {actor:number}; export type Imported = Shared & ({kind:"remote";value:number}|{kind:"nested"|"twin";flag:boolean});',
    'model.ts': 'import type {Imported as Renamed} from "./other.ts"; export type Effect = Renamed | {kind:"local";actor:number};',
  }, (root, paths) => {
    const universe = effectUniverse(makeProgram(paths), root, 'model.ts');
    assert.deepEqual([...universe.byKind.keys()].sort(), ['local', 'nested', 'remote', 'twin']);
    assert.ok(universe.byKind.get('remote').declarations.some(row => row.file === 'other.ts'));
    assert.ok(universe.byKind.get('remote').shapes.some(row => row.required.includes('actor')));
  });
});

test('binding records passed as objects map only the selected conditional branch', () => {
  fixture({
    'model.ts': 'export type Effect = {kind:"draw"}|{kind:"heal"};',
    'binding.ts': 'export const skill={key:"qualified/a",id:"a",title:"A"} as const;',
    'runtime.ts': `import type {Effect} from './model.ts'; import {skill} from './binding.ts';
      const owner=(id:string, s:{key:string})=>id===s.key;
      const publish=(s:{key:string})=>s.key;
      export function run(id:string):Effect {
        if(owner(id,skill)){publish(skill); return {kind:'draw'};}
        return {kind:'heal'};
      }
      function dynamicKey(key:'qualified/a'|'qualified/b'):Effect {return {kind:'heal'};}`,
  }, (root, paths) => {
    const program = makeProgram(paths), universe = effectUniverse(program, root, 'model.ts');
    const scanned = scanRuntime(program, root, paths, universe, new Set(['qualified/a','qualified/b']), new Set());
    assert.deepEqual(scanned.mappings.get('qualified/a').effectKinds, ['draw']);
    assert.deepEqual(scanned.mappings.get('qualified/b').effectKinds, []);
  });
});

test('data factory, map, property aliases, and destructuring preserve skill keys', () => {
  fixture({
    'model.ts': 'export type Effect = {kind:"draw"}|{kind:"heal"};',
    'binding.ts': `const prefix='qualified';
      function fail():never {throw Error('invalid');}
      function key(version:string,id:string){const result=version+'/'+id; if(!id.length)fail(); return result;}
      function printed(id:string){return {id,key:key(prefix,id)};}
      const all=['a','b'].map((id,index)=>({...printed(id),title:index===0?'A':'B'})); export const [first,second]=all;`,
    'runtime.ts': `import type {Effect} from './model.ts'; import {first,second} from './binding.ts';
      export function run():Effect {const name=first.key; return {kind:'draw'};}
      export function other():Effect {const name=second; return {kind:'heal'};}`,
  }, (root, paths) => {
    const program = makeProgram(paths), universe = effectUniverse(program, root, 'model.ts');
    const scanned = scanRuntime(program, root, paths, universe, new Set(['qualified/a','qualified/b']), new Set());
    assert.deepEqual(scanned.mappings.get('qualified/a').effectKinds, ['draw']);
    assert.deepEqual(scanned.mappings.get('qualified/b').effectKinds, ['heal']);
  });
});

test('native host calls stop generic dispatch expansion and retain mutation evidence', () => {
  fixture({
    'model.ts': 'export type Effect = {kind:"draw"}|{kind:"heal"};',
    'engine/zones.ts': `import type {Effect} from '../model.ts'; export function draw():Effect{return {kind:'draw'};}
      export function dispatch():Effect{return {kind:'heal'};}`,
    'engine/abilities/binding.ts': `import {draw,dispatch} from '../zones.ts';
      export function run(g:{flags:string[],bonus:number}){const key='qualified/a';g.flags.push(key);g.bonus+=1;draw();dispatch();}`,
  }, (root, paths) => {
    const program = makeProgram(paths), universe = effectUniverse(program, root, 'model.ts');
    const mapping = scanRuntime(program, root, paths, universe, new Set(['qualified/a']), new Set()).mappings.get('qualified/a');
    assert.deepEqual(mapping.effectKinds, []);
    assert.deepEqual(mapping.hostCalls.map(row=>row.function).sort(), ['dispatch','draw']);
    assert.deepEqual(mapping.stateWriteCandidates.map(row=>row.target).sort(), ['g.bonus','g.flags']);
    assert.deepEqual(mapping.unresolved, []);
  });
});

test('unresolved imported Effect members fail rather than shrinking the inventory', () => {
  fixture({'model.ts': 'import type {Missing} from "./missing.ts"; export type Effect = Missing | {kind:"local"};'}, (root, paths) => {
    assert.throws(() => effectUniverse(makeProgram(paths), root, 'model.ts'), /could not be resolved/);
  });
});

test('an open string discriminator fails finite completeness', () => {
  fixture({'model.ts': 'export type Effect = {kind:string;actor:number};'}, (root, paths) => {
    assert.throws(() => effectUniverse(makeProgram(paths), root, 'model.ts'), /Nonliteral discriminator/);
  });
});

test('a kind added in an imported module is detected by the drift gate', () => {
  fixture({
    'other.ts': 'export type Imported = {kind:"first"};',
    'model.ts': 'export type Effect = import("./other.ts").Imported | {kind:"local"};',
  }, (root, paths) => {
    const old = {effects: [...effectUniverse(makeProgram(paths), root, 'model.ts').byKind.values()]};
    writeFileSync(join(root, 'other.ts'), 'export type Imported = {kind:"first"}|{kind:"newImported"};');
    const current = {effects: [...effectUniverse(makeProgram(paths), root, 'model.ts').byKind.values()]};
    assert.throws(() => assertSnapshot(current, old), /newImported/);
    const omitted = {effects: current.effects.filter(row => row.kind !== 'first')};
    assert.throws(() => assertSnapshot(current, omitted), /first/);
  });
});

test('typed producers, dispatch references, and resolved helper calls remain inspectable', () => {
  fixture({
    'model.ts': 'export type Effect = {kind:"draw";actor:number;count:number}|{kind:"heal";actor:number;amount:number};',
    'runtime.ts': `import type {Effect} from './model.ts';
      function helper():Effect { return {kind:'draw',actor:0,count:2}; }
      export function skill(){ const name='测试技能'; return helper(); }
      function unrelated():Effect { return {kind:'heal',actor:0,amount:1}; }
      export function dispatch(effect:Effect){ switch(effect.kind){case 'draw':return 1;case 'heal':return 2;} }
      const prompt={kind:'draw',actor:0,title:'prompt'};`,
  }, (root, paths) => {
    const program = makeProgram(paths);
    const universe = effectUniverse(program, root, 'model.ts');
    const scanned = scanRuntime(program, root, paths, universe, new Set(['测试技能']), new Set());
    assert.deepEqual(scanned.mappings.get('测试技能').effectKinds, ['draw']);
    assert.ok(universe.byKind.get('draw').producers.some(row => row.precision === 'typed-effect'));
    assert.ok(universe.byKind.get('draw').producers.some(row => row.precision === 'kind-literal-candidate'));
    assert.ok(universe.byKind.get('draw').handlerCandidates.some(row => row.form === 'switch-case'));
    assert.equal(universe.byKind.get('draw').classification, 'legacy/native');
  });
});

test('static catalog reading never executes code disguised as data', () => {
  fixture({'data.ts': 'const roster = (() => {throw new Error("must not run")})(); const safe = [{key:"a",count:2}] as const;'}, (root, paths) => {
    const program = makeProgram(paths);
    const file = program.getSourceFile(paths[0]);
    assert.deepEqual(staticValue(variable(file, 'safe').initializer, program.getTypeChecker()), [{key: 'a', count: 2}]);
    assert.throws(() => staticValue(variable(file, 'roster').initializer, program.getTypeChecker()), /Nonliteral data/);
  });
});

test('a qualified skill assembled from imported string constants still maps to its producer', () => {
  fixture({
    'model.ts': 'export type Effect = {kind:"draw";actor:number;count:number};',
    'binding.ts': 'const prefix="msgs-7-classic"; export const skill=prefix+"/sk-8";',
    'runtime.ts': `import type {Effect} from './model.ts'; import {skill} from './binding.ts';
      export function run():Effect { const name=skill; return {kind:'draw',actor:0,count:1}; }`,
  }, (root, paths) => {
    const program = makeProgram(paths);
    const universe = effectUniverse(program, root, 'model.ts');
    const scanned = scanRuntime(program, root, paths, universe, new Set(['msgs-7-classic/sk-8']), new Set());
    assert.deepEqual(scanned.mappings.get('msgs-7-classic/sk-8').effectKinds, ['draw']);
    assert.ok(scanned.mappings.get('msgs-7-classic/sk-8').sourceReferences.some(row => row.form === 'resolved-data-binding'));
  });
});
