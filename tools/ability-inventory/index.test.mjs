import {acquisitionDomains} from "./acquisitions.mjs";
import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync, writeFileSync, rmSync, mkdirSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join, dirname, win32} from 'node:path';
import {ts, makeProgram, sourceFile, sourceKey, relativeSourcePath, staticValue, variable, visit} from './ast.mjs';
import {labProgram, literalCallers} from './skills.mjs';
import {shapeLinks} from './shape-evidence.mjs';
import {effectUniverse, scanRuntime} from './effects.mjs';
import {scanHosts} from './atomic-hosts.mjs';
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
    const refs = scanned.mappings.get('测试技能').producerRefs;
    assert.equal(refs.draw.length, 1);
    assert.equal(universe.byKind.get('draw').producers[refs.draw[0]].function, 'helper');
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

test('split origins stay local to the exact version, even with a shared skill page', () => {
  fixture({
    'model.ts': 'export type Effect={kind:"draw"}|{kind:"heal"};',
    'profile.ts': 'export const card={versionKey:"msgs-1-classic"} as const;',
    'one.ts': `import {card} from './profile.ts';import type {Effect} from './model.ts';
      const labels={"label":"sk-5"} as const;
      const version=card.versionKey;
      export function run():Effect {const name="label";return {kind:"draw"}}`,
    'two.ts': `import type {Effect} from './model.ts';
      const a="msgs-2-classic",b="msgs-1-classic";
      const address={versionKey:a,skillId:"sk-5"} as const;
      export function install():Effect {const key=address;return {kind:"heal"}}
      export function ambiguous():Effect {const name="sk-5";return {kind:"draw"}}`,
    'detached.ts': `import type {Effect} from './model.ts';
      export function other():Effect {const name="sk-5";return {kind:"heal"}}`,
  }, (root, paths) => {
    const program=makeProgram(paths), universe=effectUniverse(program, root, 'model.ts');
    const one='msgs-1-classic/sk-5', two='msgs-2-classic/sk-5';
    const {mappings}=scanRuntime(program, root, paths, universe, new Set([one,two]), new Set());
    assert.deepEqual(mappings.get(one).effectKinds,['draw']);
    assert.deepEqual(mappings.get(two).effectKinds,['heal']);
    assert.deepEqual(mappings.get(two).entrypoints.map(e=>e.function),['install']);
  });
});

test('callbacks need concrete arguments at every call site and cannot borrow sibling effects', () => {
  for(const extra of ['', 'export function other(cb:()=>Effect){return select(cb)}']){
    fixture({
      'model.ts': 'export type Effect={kind:"draw"}|{kind:"heal"};',
      'runtime.ts': `import type {Effect} from './model.ts';
        function select(cb:()=>Effect){return cb()}
        export function first(){const name="A";return select(()=>({kind:"draw"}))}
        export function second(){const name="B";return select(()=>({kind:"heal"}))}
        ${extra}`,
    }, (root, paths) => {
      const program=makeProgram(paths), universe=effectUniverse(program, root, 'model.ts');
      const {mappings}=scanRuntime(program, root, paths, universe, new Set(['A','B']), new Set());
      assert.deepEqual(mappings.get('A').effectKinds,['draw']);
      assert.deepEqual(mappings.get('B').effectKinds,['heal']);
      assert.equal(mappings.get('A').indirectCalls.length,extra?1:0);
      assert.equal(mappings.get('A').callbacks.length>0,!extra);
    });
  }
});

test('a returned loadout query is behavioral evidence, an unused name is not', () => {
  fixture({
    'engine/model.ts':'export type Effect={kind:"draw"};',
    'engine/abilities/loadout.ts':'export function has(x:string,y:string){return x===y}',
    'engine/rules.ts':`import {has} from "./abilities/loadout.ts";
      export function read(x:string){if(has(x,"A"))return "armor";return ""}
      export function other(){const name="B";return "constant"}`,
  }, (root, paths) => {
    const program=makeProgram(paths), universe=effectUniverse(program, root);
    const {mappings}=scanRuntime(program,root,paths,universe,new Set(['A','B']),new Set());
    assert.deepEqual(mappings.get('A').queryReturns.map(x=>x.expression),['"armor"']);
    assert.deepEqual(mappings.get('A').unresolved,[]);
    assert.deepEqual(mappings.get('B').unresolved,['no-static-behavior-evidence']);
  });
});

test('runtime dispatch follows grouped cases and keeps comparison-only references separate', () => {
  fixture({
    'engine/model.ts':'export type Effect={kind:"draw"}|{kind:"heal"}|{kind:"gain"};',
    'engine/effects.ts':`import type {Effect} from "./model.ts";
      export function resolveEffect(g:{count:number},e:Effect){
        if(e.kind==="gain")return;
        switch(e.kind){case "draw":case "heal":g.count++;break;}
      }`,
  }, (root, paths) => {
    const program=makeProgram(paths), universe=effectUniverse(program, root);
    scanRuntime(program,root,paths,universe,new Set(),new Set());
    const [draw,heal,gain]=['draw','heal','gain'].map(k=>universe.byKind.get(k));
    assert.deepEqual(draw.runtimeBehavior,heal.runtimeBehavior);
    assert.deepEqual(draw.runtimeBehavior.writes,['g.count']);
    assert.equal(gain.runtimeDispatch.length,0);
    assert.equal(gain.handlerCandidates.length,1);
  });
});

test('registered atomic producers follow exact typed methods, aliases, and guarded bindings', () => {
  fixture({
    'model.ts': 'export type Effect = {kind:"gain";actor:number}|{kind:"flag";name:string}|{kind:"draw";actor:number};',
    'engine/atomic/commands.ts': `
      const operations={claim:"claim",flag:"usageFlag",draw:"draw",mark:"mark"} as const;
      export const atom=Object.freeze({
        claim(actor:number):{kind:"gain";actor:number}{return {kind:"gain",actor}},
        flag(name:string):{kind:"flag";name:string}{return {kind:"flag",name}},
        draw(actor:number):{kind:"draw";actor:number}{return {kind:"draw",actor}},
        mark():{kind:"mark"}{return {kind:"mark"}},
      });`,
    'engine/atomic/lower.ts': `
      export function bindOperation(op:object){
        if("takeJudgement" in op)return Math.random()?["claim",1]:null;
        return null;
      }`,
    'engine/atomic/events.ts': `
      import {atom} from "./commands.ts";
      export function lower(tag:string){
        switch(tag){case "turnBonus":return atom.flag("used");}
      }`,
    'engine/abilities/alias.ts': `
      import {atom as local} from "../atomic/commands.ts";
      const gain=local.claim;
      export function skill(){ const name="获得技能"; return gain(2); }
      export function draw(){ const name="摸牌技能"; return local.draw(0); }
      export function mark(){ const name="标记技能"; return local.mark(); }
      const other={draw(){return 3;}};
      export function unrelated(){ const name="同名方法"; return other.draw(); }`,
  }, (root, paths) => {
    const program = makeProgram(paths);
    const universe = effectUniverse(program, root, 'model.ts');
    const skills = new Set(['获得技能','摸牌技能','标记技能','同名方法']);
    const names = new Set(['draw','mark','claim','takeJudgement','usageFlag','turnBonus']);
    const scanned = scanRuntime(program, root, paths, universe, skills, names);
    assert.deepEqual(scanned.mappings.get('获得技能').effectKinds, ['gain']);
    assert.deepEqual(scanned.mappings.get('摸牌技能').effectKinds, ['draw']);
    assert.deepEqual(scanned.mappings.get('标记技能').effectKinds, []);
    assert.deepEqual(scanned.mappings.get('同名方法').effectKinds, []);
    assert.deepEqual(universe.byKind.get('gain').atomicOperations, ['claim','takeJudgement']);
    assert.deepEqual(universe.byKind.get('flag').atomicOperations, ['turnBonus','usageFlag']);
    const claims = universe.byKind.get('gain').producers.filter(row => row.viaAtomic);
    assert.equal(claims.length, 1);
    assert.equal(claims[0].viaAtomic, 'claim');
    assert.equal(claims[0].file, 'engine/abilities/alias.ts');
    assert.equal(claims[0].function, 'skill');
    assert.equal(claims[0].precision, 'typed-effect');
  });
});

test('unregistered or ambiguous atomic factories fail closed', () => {
  fixture({
    'model.ts': 'export type Effect = {kind:"draw"}|{kind:"heal"};',
    'engine/atomic/commands.ts': `
      import type {Effect} from "../../model.ts";
      const operations={draw:"draw"} as const;
      export const atom={ draw():Effect{return {kind:"draw"}} };`,
  }, (root, paths) => {
    const program = makeProgram(paths);
    const analyze = names => scanRuntime(program, root, paths, effectUniverse(program, root, 'model.ts'), new Set(), new Set(names));
    assert.throws(() => analyze([]), /Unregistered atomic method/);
    assert.throws(() => analyze(['draw']), /Ambiguous atomic result/);
  });
});

test('host audit separates activation, trigger, primitive backend and unresolved direct accesses', () => {
  fixture({
    'engine/model.ts': 'export type Effect = {kind:"draw";actor:number;count:number};',
    'engine/atomic/commands.ts': `
      import type {Effect} from "../model.ts";
      const operations={draw:"draw"} as const;
      export const atom=Object.freeze({
        draw(actor:number,count:number):Effect{return {kind:"draw",actor,count}}
      });`,
    'engine/zones.ts': `
      export function draw(actor:number,count:number){return actor+count;}
      export function remove(cards:number[],id:number){cards.splice(cards.indexOf(id),1);}`,
    'engine/atomic/apply.ts': `
      import {draw as physical} from "../zones.ts";
      import type {Effect} from "../model.ts";
      export function applyDraw(e:Effect){physical(e.actor,e.count);}`,
    'engine/atomic/actions.ts': `
      import {applyDraw as apply} from "./apply.ts";
      import {atom as local} from "./commands.ts";
      function helper(){apply(local.draw(0,2));}
      export function select(){helper();}
      export function react(){const op=["draw"] as const;return local[op[0]](1,2);}
      export function read(){return 2;}`,
    'engine/other.ts': `
      import type {Effect} from "./model.ts";
      import {draw as unchecked,remove} from "./zones.ts";
      const unrelated={draw(){return 1;}};
      export function tuple():Effect{const op=["draw"] as const;return {kind:op[0],actor:1,count:2};}
      export function shorthand():Effect{const kind="draw";return {kind,actor:1,count:2};}
      export function unsafe(g:{turn:{flags:string[]};discardPile:number[]}):Effect{
        unchecked(0,1);
        unrelated.draw();
        g.turn.flags.push("flag");
        remove(g.discardPile,3);
        return {kind:"draw",actor:1,count:2};
      }`,
  }, (root, paths) => {
    const program = makeProgram(paths), universe = effectUniverse(program, root);
    const file = 'engine/atomic/actions.ts', actions = sourceFile(program,file,root);
    const installed = new Map();
    for (const [i,[name,point]] of [['select','play'],['react','afterDamage'],['read','@distance']].entries()) {
      const fn = actions.statements.find(s => ts.isFunctionDeclaration(s) && s.name.text === name);
      const line = actions.getLineAndCharacterOfPosition(fn.getStart()).line+1;
      installed.set(name,[{id:i,point,dispatcher:{file,function:name,line}}]);
    }
    const report = scanHosts(program,root,paths,universe,new Set(['draw']),installed);
    assert.deepEqual(report.entries.map(e => e.mode), ['active','trigger','query']);
    assert.deepEqual(report.producers.map(p => [p.delivery,p.origins]),
      [['immediate',['active']],['constructed',['trigger']]]);
    assert.deepEqual(report.commits.map(c => c.origins), [['active']]);
    assert.equal(report.hosts.filter(h => h.operation === 'draw').length,1);
    assert.deepEqual(report.bypasses.map(row => row.operation), ['draw','draw','draw','draw','g.turn.flags.push','recoverDiscard','draw']);
    assert.deepEqual(report.bypasses.filter(r=>r.category==='unrouted-physical').map(r=>r.operation),['draw']);
    assert.deepEqual(report.bypasses.filter(r=>r.category==='backend').map(r=>r.operation),
      ['draw','g.turn.flags.push','recoverDiscard']);
    assert.deepEqual(report.bypasses.filter(row => row.category === 'raw-effect').map(row => row.function),
      ['tuple','shorthand','unsafe']);
    assert.equal(report.bypasses.at(-1).category, 'raw-effect');
    assert.deepEqual(report.uncoupled.map(entry => entry.key), ['read']);
    installed.get('read')[0].dispatcher.line = 200;
    assert.throws(() => scanHosts(program,root,paths,universe,new Set(['draw']),installed), /Unknown dispatcher/);
  });
});

test('a known skill needs a witness on the exact lender, roster and transfer path', () => {
  const a={name:'first',skills:['active','lord']}, b={name:'other',skills:['passive']};
  const training=[{...a,group:'generated-roster'},{...b,group:'probes'}];
  const sources={lenders:[['other',['passive']]],maskPool:[a],excluded:['lord'],talents:['active'],partners:[a]};
  const rows=acquisitionDomains(sources,training);
  assert.deepEqual(rows.map(({kind,keys})=>[kind,keys]),
    [['mask',['active']],['loan',['passive']],['partner',['active','lord']],['talent',['active']]]);
  for (const patch of [
    {maskPool:[b]}, {partners:[b]}, {lenders:[['other',['active']]]}, {talents:['outside']},
    {lenders:[['other',['passive']],['other',['passive']]]}, {talents:['active','active']},
    {partners:[{...a,skills:['passive']}]}, {excluded:['unknown']},
  ]) assert.throws(()=>acquisitionDomains({...sources,...patch},training),/domain|Unknown/);
});

test('mask, lender, partner and contest acquisitions use the enumerated domains at runtime',async()=>{
  const {maskPool,maskOptions,loanOptions,partners,fromDraft,talents}=await import('../../engine/abilities/acquisition.ts');
  const {seizure}=await import('../../engine/abilities/seizure.ts');
  const {contestEffect}=await import('../../engine/contest/events.ts');
  const {chooseContest}=await import('../../engine/contest/opening.ts');
  const {revealable}=await import('../../engine/abilities/masks.ts');
  const {readFileSync}=await import('node:fs');
  const {acquisitions,training}=JSON.parse(readFileSync(new URL('../../docs/unified/ability-inventory.json',import.meta.url)));
  const find=kind=>acquisitions.domains.find(row=>row.kind===kind);
  assert.deepEqual(find('talent').keys,[...talents].sort());
  assert.deepEqual(find('partner').sources,partners.map(({name,skills})=>({name,skills})));
  for (const h of partners) {
    assert(fromDraft(structuredClone(h)));
    for(const patch of [{hp:h.hp+1},{versionKey:'alien'},{skills:[...h.skills,'borrowed']}]){
      const other={...h,...patch};
      assert(!fromDraft(other));
      const g={players:[{}],scenario:{contest:'duel'},draft:{pool:[[other]]}};
      const before=structuredClone(g);
      assert.throws(()=>chooseContest(g,0,0),/Unbound contest choice/);
      assert.deepEqual(g,before);
    }
  }
  assert.deepEqual(maskPool.map(({name},id)=>({name,skills:maskOptions(id)})),find('mask').sources);
  for(const [i,h] of maskPool.entries()) for(const key of h.skills) {
    const allowed=!['激将','护驾','救援'].includes(key);
    assert.equal(revealable(i,key),allowed?h:undefined);
  }
  for(const id of [-1,maskPool.length]) assert.deepEqual(maskOptions(id),[]);
  for (const row of find('loan').sources) {
    const h=training.find(t=>t.name===row.name&&row.skills.every(k=>t.skills.includes(k)));
    assert.deepEqual(loanOptions(h),row.skills);
    assert.deepEqual(loanOptions({...h,versionKey:'alien'}),[]);
    assert.deepEqual(loanOptions({...h,skills:[]}),[]);
    const g={players:[{},{}],scenario:{seats:[{},{general:h}]}};
    const step={kind:'seizure',grant:{owner:0,target:1,skill:row.skills[0]}};
    for(const patch of [{owner:1},{skill:'foreign'}]){
      const before=structuredClone(g);
      assert.throws(()=>seizure(g,{...step,grant:{...step.grant,...patch}}),/Unbound skill loan/);
      assert.deepEqual(g,before);
    }
    seizure(g,step);
    assert.equal(g.players[1].withheld,row.skills[0]);
    const paid=structuredClone(g);
    assert.throws(()=>seizure(g,step),/Unbound skill loan/);
    assert.deepEqual(g,paid);
  }
  const g={players:[{life:'alive',general:{skills:[talents[0]]}}]};
  for (const name of [talents[0],'foreign']){
    const before=structuredClone(g);
    assert.throws(()=>contestEffect(g,{kind:'talent',actor:0,name}),/Unbound contest talent/);
    assert.deepEqual(g,before);
  }
});

test('status audit keeps replay entry points apart from untracked direct changes', () => {
  fixture({
    'engine/model.ts': `
      export interface Player {linked:boolean;faceDown:boolean;shield:number}
      export type Effect={kind:"draw";actor:number};`,
    'engine/atomic/commands.ts': `
      import type {Effect} from "../model.ts";
      const operations={draw:"draw"};
      export const atom={draw(actor:number):Effect{return {kind:"draw",actor}}};`,
    'engine/atomic/status.ts': `
      export const statusCommands=Object.freeze({
        chain:{kind:0,size:2,host:["OpenSha.Status.chain_iff"]},
        release:{kind:1,size:2,operation:"release"},
      });`,
    'engine/status.ts': `
      import type {Player} from "./model.ts";
      export function statusChange(p:Player,seat:number,op:string){p.linked=op==="chain";}`,
    'engine/atomic/status-boundaries.ts': `
      import type {Player} from "../model.ts";
      export function hostStatus(p:Player,seat:number,op:string){if(op==="death")p.shield=0;}`,
    'engine/other.ts': `
      import type {Player} from "./model.ts";
      import {statusChange as change} from "./status.ts";
      import {hostStatus} from "./atomic/status-boundaries.ts";
      export function close(p:Player,op:string){
        change(p,1,"release");
        change(p,1,"chain");
        hostStatus(p,1,"death");
        change(p,1,op);
        const q=p;
        q.linked=true;
        q["faceDown"]=false;
        q.shield++;
        p.shield-=1;
        Object.assign(q,{linked:true});
        const view={shield:0};
        view.shield++;
      }`,
  }, (root, paths) => {
    const program=makeProgram(paths), universe=effectUniverse(program,root);
    const audit=names=>scanHosts(program,root,paths,universe,new Set(names));
    assert.throws(()=>audit(['draw']),/Unregistered status command release/);
    const report=audit(['draw','release']);
    assert.deepEqual(report.summary.statusSites,{chain:1,release:1});
    assert.deepEqual(report.hosts.filter(row=>row.category==='status-boundary').map(row=>row.commands),[['death']]);
    assert.deepEqual(report.bypasses.map(row=>row.operation),['statusChange','linked','faceDown','shield','shield','linked']);
  });
});

test('physical audit preserves aliased mutations and separates primitive calls from pending migration', () => {
  fixture({
    'engine/model.ts': `
      export interface Player {hand:number[];storage:number[]}
      export interface Game {resolving:number[];drawPile:number[]}
      export type Effect={kind:"draw";actor:number};`,
    'engine/atomic/commands.ts': `
      import type {Effect} from "../model.ts";
      const operations={draw:"draw"};
      export const atom={draw(actor:number):Effect{return {kind:"draw",actor}}};`,
    'engine/zones.ts': `
      import type {Player,Game} from "./model.ts";
      export function detach(g:Game,p:Player,i:number){p.hand.splice(p.hand.indexOf(i),1);return 3;}`,
    'engine/movement.ts': `
      import type {Game} from "./model.ts";
      export function processCard(g:Game,i:number,from:number){g.resolving.push(i);}`,
    'engine/atomic/materials.ts': `
      import {processCard} from "../movement.ts";
      import {detach} from "../zones.ts";
      import type {Player,Game} from "../model.ts";
      const processingSizes={response:2};
      const deliverySizes={handCards:2};
      const settlementSizes={release:2};
      export function enterProcessing(g:Game,p:Player,kind:string,i:number){
        processCard(g,i,detach(g,p,i));
      }`,
    'engine/other.ts': `
      import type {Game,Player} from "./model.ts";
      import {enterProcessing as pay} from "./atomic/materials.ts";
      import {processCard as push} from "./movement.ts";
      import {detach as take} from "./zones.ts";
      export function effect(g:Game,p:Player,id:number,operation:string){
        pay(g,p,"response",id);
        pay(g,p,operation,id);
        push(g,id,take(g,p,id));
        const hand=p.hand;
        hand.pop();
        hand.slice().pop();
        p.storage=[];
        g.drawPile[0]=id;
      }`,
  }, (root, paths) => {
    const program=makeProgram(paths);
    const report=scanHosts(program,root,paths,effectUniverse(program,root),new Set(['draw']));
    assert.deepEqual(report.summary.physical.sites,{primitive:2,implementation:2,entry:2,remaining:5});
    assert.deepEqual(report.summary.physical.remaining,{call:2,mutation:3});
    assert.deepEqual(report.bypasses.map(row=>row.operation),['enterProcessing','processCard','detach','pop','assign','assign']);
    assert.deepEqual(report.physicalSites.filter(row=>row.layer==='remaining'&&row.kind==='mutation')
      .map(row=>row.zones),[['Player.hand'],['Player.storage'],['Game.drawPile']]);
  });
});

test('physical pile commands resolve tags through aliases and reject unbound searches and raw processing writes', () => {
  fixture({
    'engine/model.ts': `
      export interface Game {resolving:number[];drawPile:number[]}
      export type Effect={kind:"draw";actor:number};`,
    'engine/atomic/commands.ts': `
      import type {Effect} from "../model.ts";
      const operations={draw:"draw"};
      export const atom={draw(actor:number):Effect{return {kind:"draw",actor}}};`,
    'engine/zones.ts': `
      import type {Game} from "./model.ts";
      export function settle(g:Game,i:number){g.resolving.splice(g.resolving.indexOf(i),1);}
      export function takeBottom(g:Game){return g.drawPile.shift();}`,
    'engine/movement.ts': `
      import type {Game} from "./model.ts";
      export function processCard(g:Game,i:number,from:number){g.resolving.push(i);}`,
    'engine/atomic/pile.ts': `
      import {processCard} from "../movement.ts";
      import {takeBottom} from "../zones.ts";
      import type {Game} from "../model.ts";
      const reservationSizes={bottom:2},placementSizes={returnHand:3},searchSizes={rank:2};
      export function reservePile(g:Game,mode:string,n:number){
        processCard(g,takeBottom(g)!,0);
      }
      export function placePile(g:Game,mode:string,seat:number,i:number){g.drawPile.push(i);}
      export function gainMatching(g:Game,seat:number,mode:string,n:number){return g.drawPile[0];}`,
    'engine/other.ts': `
      import type {Game} from "./model.ts";
      import {reservePile as reserve,placePile as place,gainMatching as search} from "./atomic/pile.ts";
      import {processCard as raw} from "./movement.ts";
      import {settle as release,takeBottom as bottom} from "./zones.ts";
      export function effect(g:Game,kind:string,id:number){
        reserve(g,"bottom",1);
        place(g,"returnHand",3,id);
        search(g,3,"rank",4);
        search(g,3,kind,5);
        reserve(g,"top",1);
        raw(g,bottom(g)!,0);
        release(g,id);
      }`,
  }, (root, paths) => {
    const program=makeProgram(paths);
    const report=scanHosts(program,root,paths,effectUniverse(program,root),new Set(['draw']));
    assert.deepEqual(report.summary.physical.sites,{primitive:3,implementation:3,entry:5,remaining:3});
    assert.deepEqual(report.physicalSites.filter(r=>r.layer==='entry').map(r=>r.commands),
      [['bottom'],['returnHand'],['rank'],[],['top']]);
    assert.deepEqual(report.bypasses.map(row=>row.operation),['gainMatching','reservePile','processCard','takeBottom','settle']);
  });
});

test('attachment audit retains pending field writes and rejects unresolved grants and direct stock debits', () => {
  fixture({
    'engine/model.ts': `
      export interface Player {fields:number[];escrow:number[]}
      export interface Game {drawPile:number[];discardPile:number[]}
      export type Effect={kind:"draw";actor:number};`,
    'engine/atomic/commands.ts': `
      import type {Effect} from "../model.ts";
      const operations={draw:"draw"};
      export const atom={draw(actor:number):Effect{return {kind:"draw",actor}}};`,
    'engine/zones.ts': `
      import type {Game} from "./model.ts";
      export function takeTop(g:Game){return g.drawPile.pop();}`,
    'engine/movement.ts': `
      import type {Game} from "./model.ts";
      export function discard(g:Game,id:number){g.discardPile.push(id);}`,
    'engine/atomic/attachments.ts': `
      import type {Game,Player} from "../model.ts";
      import {takeTop} from "../zones.ts";
      import {discard} from "../movement.ts";
      const depositSizes={stock:4},releaseSizes={all:1},sampleSizes={boardChoice:2};
      export function put(g:Game,p:Player,kind:string,n:number,amount:string,notice:string){
        p.fields.push(takeTop(g)!);
      }
      export function release(g:Game,p:Player,kind:string){discard(g,p.fields.pop()!);}`,
    'engine/other.ts': `
      import type {Game,Player} from "./model.ts";
      import {put as attach,release} from "./atomic/attachments.ts";
      import {takeTop} from "./zones.ts";
      import {discard} from "./movement.ts";
      export function effect(g:Game,p:Player,mode:string){
        attach(g,p,"stock",3,"exact","silent");
        release(g,p,"all");
        release(g,p,mode);
        const held=p.escrow;
        held.splice(0,1);
        discard(g,takeTop(g)!);
      }`,
  }, (root, paths) => {
    const program=makeProgram(paths);
    const report=scanHosts(program,root,paths,effectUniverse(program,root),new Set(['draw']));
    assert.deepEqual(report.summary.physical.sites,{primitive:2,implementation:4,entry:3,remaining:3});
    assert.deepEqual(report.physicalSites.filter(r=>r.layer==='entry').map(r=>r.commands),[['stock'],['all'],[]]);
    assert.deepEqual(report.bypasses.map(row=>row.operation),['release','splice','discard','takeTop']);
    assert.deepEqual(report.physicalSites.filter(r=>r.layer==='remaining'&&r.kind==='mutation').map(r=>r.zones),
      [['Player.escrow']]);
  });
});

test('host card boundaries retain exact contracts and reject direct clearance, hidden array writes and reference changes', () => {
  fixture({
    'engine/model.ts': `
      export interface Player {hand:number[];storage:number[]}
      export interface Game {drawPile:number[];market:number[];initialOrder:number[]}
      export type Effect={kind:"draw";actor:number};`,
    'engine/atomic/commands.ts': `
      import type {Effect} from "../model.ts";
      const operations={draw:"draw"};
      export const atom={draw(actor:number):Effect{return {kind:"draw",actor}}};`,
    'engine/zones.ts': `
      import type {Game,Player} from "./model.ts";
      export function clearZones(g:Game,p:Player){p.hand=[]}
      export function shuffle(g:Game,pile:number[]){pile.reverse()}`,
    'engine/atomic/card-boundaries.ts': `
      import type {Game,Player} from "../model.ts";
      import {shuffle,clearZones} from "../zones.ts";
      const boundarySizes={deal:1,death:2};
      export function hostCards(g:Game,boundary:string,p:Player){
        shuffle(g,g.drawPile);
        g.initialOrder=g.drawPile.slice();
        clearZones(g,p);
      }`,
    'engine/other.ts': `
      import type {Game,Player} from "./model.ts";
      import {hostCards as host} from "./atomic/card-boundaries.ts";
      import {clearZones,shuffle} from "./zones.ts";
      export function effect(g:Game,p:Player,mode:string){
        host(g,"deal",p);
        host(g,mode,p);
        clearZones(g,p);
        const {hand:ids}=p,{drawPile:stock}=g;
        ids.push(1);
        shuffle(g,stock);
        stock.length--;
        Object.assign(p,{storage:[]});
        g.market.splice(0,1);
        g.initialOrder=[];
      }`,
  }, (root, paths) => {
    const program=makeProgram(paths);
    const report=scanHosts(program,root,paths,effectUniverse(program,root),new Set(['draw']));
    assert.deepEqual(report.summary.physical.sites,{primitive:1,implementation:2,entry:2,remaining:5});
    assert.equal(report.summary.physical.remainingCount,5);
    assert.deepEqual(report.summary.physical.references,{implementation:1,remaining:2});
    assert.deepEqual(report.summary.physical.hostContracts,{deal:1});
    assert.deepEqual(report.cardReferences.map(r=>r.zones),[['Game.initialOrder'],['Game.market'],['Game.initialOrder']]);
    assert.deepEqual(report.bypasses.map(row=>row.operation),
      ['hostCards','clearZones','push','shuffle','update','assign','splice','assign']);
  });
});

test('sampling audit resolves aliases and rejects unregistered draws, order tags and RNG writes', () => {
  fixture({
    'engine/model.ts': `
      export interface Game {rng:number}
      export type Effect={kind:"draw";actor:number};`,
    'engine/atomic/commands.ts': `
      import type {Effect} from "../model.ts";
      const operations={draw:"draw"};
      export const atom={draw(actor:number):Effect{return {kind:"draw",actor}}};`,
    'engine/zones.ts': `
      import type {Game} from "./model.ts";
      export function randomIndex(g:Game,n:number){g.rng+=1;return g.rng%n;}
      export function shuffle(g:Game){return randomIndex(g,3);}`,
    'engine/atomic/sampling.ts': `
      import type {Game} from "../model.ts";
      import {randomIndex as roll} from "../zones.ts";
      const sampleSizes={blindHand:1};
      function drawIndex(g:Game){return roll(g,1);}
      export function sampleCard(g:Game,i:number,kind:string){return drawIndex(g);}
      export function other(g:Game){return roll(g,1);}`,
    'engine/contest/opening.ts': `
      import type {Game} from "../model.ts";
      import {randomIndex as roll} from "../zones.ts";
      export function openContest(g:Game){return roll(g,5);}
      export function other(g:Game){return roll(g,5);}`,
    'engine/other.ts': `
      import type {Game} from "./model.ts";
      import {sampleCard as select} from "./atomic/sampling.ts";
      import {randomIndex as roll} from "./zones.ts";
      export function effect(g:Game,kind:string){
        select(g,2,"blindHand");select(g,2,kind);
        roll(g,3);
        g.rng++;
        Object.assign(g,{rng:2});
        const record={rng:1};record.rng++;
      }`,
  }, (root, paths) => {
    const program=makeProgram(paths);
    const report=scanHosts(program,root,paths,effectUniverse(program,root),new Set(['draw']));
    assert.deepEqual(report.summary.sampling.draws,{primitive:1,implementation:1,scenario:1,remaining:3});
    assert.deepEqual(report.summary.sampling.access,{write:3,draw:6,entry:2});
    assert.equal(report.summary.sampling.remainingCount,5);
    assert.equal(report.summary.sampling.unresolved,6);
    assert.deepEqual(report.samplingSites.filter(r=>r.layer==='entry').map(r=>r.commands),[['blindHand'],[]]);
    assert.deepEqual(report.bypasses.map(r=>r.operation),
      ['randomIndex','randomIndex','sampleCard','randomIndex','update','assign']);
    assert.ok(report.bypasses.every(row=>row.category==='unrouted-sample'));
    assert.equal(report.physicalSites.length,0);
  });
});

test('scheduled host commands preserve producers and successors without expanding the portable operation registry', () => {
  fixture({
    'engine/model.ts': `
      export type Effect={kind:"draw";actor:number}|{kind:"settle";card:number}|{kind:"react";value:number};`,
    'engine/atomic/commands.ts': `
      const operations={draw:"draw"};
      export const atom={draw(actor:number):{kind:"draw";actor:number}{return {kind:"draw",actor}}};`,
    'engine/atomic/continuations.ts': `
      export const suspend=Object.freeze({
        settle(card:number):{kind:"settle";card:number}{return {kind:"settle",card};}
      });`,
    'engine/effects.ts': `
      import type {Effect} from "./model.ts";
      import {suspend as queue} from "./atomic/continuations.ts";
      function consume(e:Effect){return e.kind;}
      export function resolveEffect(e:Effect){
        switch(e.kind){
          case "react":return queue.settle(e.value);
          case "draw":case "settle":return consume(e);
        }
      }`,
    'engine/other.ts': `
      import type {Effect} from "./model.ts";
      import {suspend as queue} from "./atomic/continuations.ts";
      import {atom} from "./atomic/commands.ts";
      const defer=queue.settle;
      export function issue(e:Extract<Effect,{kind:"react"}>):Effect[]{
        return [defer(1),{kind:"react",value:2},atom.draw(3),{...e,value:3},{kind:"settle",card:2}];
      }`,
    'engine/skill-dsl/foreign.ts': `
      import {suspend as queue} from "../atomic/continuations.ts";
      const bad=queue.settle(2);`,
  }, (root,paths)=>{
    const program=makeProgram(paths),u=effectUniverse(program,root),names=new Set(['draw']);
    const report=scanHosts(program,root,paths,u,names);
    assert.deepEqual(report.otherEffects,['react','settle']);
    assert.deepEqual(report.summary.routes.kinds,{registered:1,remaining:1,host:1});
    assert.equal(report.summary.routes.dispatchers,3);
    assert.deepEqual(report.summary.routes.missingProducer,[]);
    assert.deepEqual(report.summary.routes.missingDispatch,[]);
    assert.deepEqual(report.bypasses.map(row=>row.category),['raw-effect','portable-host-schedule']);
    const host=report.effectRoutes.find(r=>r.kind==='settle'),draw=report.effectRoutes.find(r=>r.kind==='draw');
    assert.equal(host.handler.file,'engine/atomic/continuations.ts');
    assert.equal(host.sites.host,3);
    assert.equal(host.dispatcher.implementation,draw.dispatcher.implementation);
    assert.equal(host.dispatcher.calls[0].function,'consume');
    assert.equal(report.effectRoutes.find(r=>r.kind==='react').sites.carry,1);
    scanRuntime(program,root,paths,u,new Set(),names);
    assert.deepEqual(u.byKind.get('settle').atomicOperations,[]);
    assert.deepEqual(u.byKind.get('react').runtimeBehavior.effects,['settle']);
    const refs=u.byKind.get('react').runtimeBehavior.producerRefs.settle;
    assert(refs.length && refs.every(i=>u.byKind.get('settle').producers[i].precision==='typed-effect'));
    const rows=u.byKind.get('settle').producers.filter(p=>p.viaHost==='settle');
    assert.equal(rows.length,3);
    assert.ok(rows.every(r=>r.precision==='typed-effect'&&!r.viaAtomic));
  });
});

test('an internal host factory cannot alias a distinct kind, an arbitrary Effect or a portable constructor',()=>{
  for (const [factory,expected] of [
    ['settle():{kind:"draw"}{return {kind:"draw"}}',/Unbound host schedule/],
    ['settle():Effect{return {kind:"settle"}}',/Unbound host schedule/],
    ['draw():{kind:"draw"}{return {kind:"draw"}}',/Ambiguous scheduler owner/],
  ])fixture({
    'engine/model.ts':'export type Effect={kind:"draw"}|{kind:"settle"};',
    'engine/atomic/commands.ts':`
      const operations={draw:"draw"};
      export const atom={draw():{kind:"draw"}{return {kind:"draw"}}};`,
    'engine/atomic/continuations.ts':`
      import type {Effect} from "../model.ts";
      export const suspend=Object.freeze({${factory}});`,
  },(root,paths)=>{
    const program=makeProgram(paths);
    assert.throws(()=>scanHosts(program,root,paths,effectUniverse(program,root),new Set(['draw'])),expected);
  });
});

test('stage payloads survive direct wrappers and spread steps but cannot cover an absent sibling', () => {
  fixture({
    'model.ts': `type Part = {stage:"ask";cue:string} | {stage:"pay";price:number} | {stage:"done"};
      export type Effect = {kind:"step";seat:number} & Part;
      const wrap = (part:Part):Effect => ({kind:"step",seat:0,...part});
      const option = (arg:Part) => [wrap(arg)];
      const begin = option({stage:"ask",cue:"ok"});
      function resumed(x:Effect):Effect {return {...x,stage:"pay",price:1}}
      const finish = wrap({stage:"done"});
      function other(x:{kind:"step";seat:string}) {return {...x,stage:"pay",price:1}} `,
  }, (root, paths) => {
    const program=makeProgram(paths), universe=effectUniverse(program,root,'model.ts');
    scanRuntime(program,root,paths,universe,new Set(),new Set());
    const row=universe.byKind.get('step'), links=shapeLinks(row);
    const id=stage=>row.shapes.findIndex(s=>s.literalFields.stage.includes(stage));
    assert.equal(row.shapes[id('pay')].fieldTypes.price,'number');
    assert.equal(links[id('pay')].direct.length,1);
    assert(row.producers[links[id('pay')].direct[0]].viaSpread);
    const [site,payload]=links[id('ask')].factory[0];
    assert.equal(row.producers[site].payloads[payload].forwarded[0].function,'option');
    const wrong=structuredClone(row);
    wrong.producers[site].payloads[payload].stage='done';
    assert.throws(()=>shapeLinks(wrong),/Unbound factory payload/);
    row.producers[site].payloads.splice(payload,1);
    assert.throws(()=>shapeLinks(row),/Missing shape-specific producer/);
  });
});

test('lab builders are checked by declaration and include the complete branch body', () => {
  fixture({
    'engine/ruleset/pack.ts': `export const actOn=(x:unknown)=>x,askOwner=(x:unknown)=>x;
      export function sequence(...steps:unknown[]){return steps}`,
    'lab.ts': `import {actOn as step,askOwner,sequence} from "./engine/ruleset/pack.ts";
      const body=askOwner(sequence(step("announce"),step({draw:{who:"actor",n:1}})));
      const actOn=(x:string)=>x, fake=actOn("announce");`,
  }, (root,paths)=>{
    const program=makeProgram(paths),checker=program.getTypeChecker(),file=sourceFile(program,'lab.ts',root);
    const read=name=>labProgram(checker,root,variable(file,name).initializer);
    assert.deepEqual(read('body'),{ask:{yes:{seq:{first:{act:{effect:'announce'}},
      rest:{act:{effect:{draw:{who:'actor',n:1}}}}}},no:'skip'}});
    assert.throws(()=>read('fake'),/Unresolved lab builder/);
  });
});

test('skill arguments follow the resolved helper and exclude same-spelling commands', () => {
  fixture({'helper.ts':`
    function has(x:string){return !!x}
    function eligible(name:string){return has(name)}
    function resolve(e:{name:"醒"|"内部分支"}){
      const {name}=e;
      switch(e.name){case "内部分支":return false;case "醒":return eligible(name)}
    }
    function unrelated(){const eligible=(n:string)=>!!n;return eligible("同名函数")}
    function open(x:string){return has(x)}
    function external(x:string){return open(x)}
  `},(root,paths)=>{
    const program=makeProgram(paths), checker=program.getTypeChecker();
    const file=sourceFile(program,'helper.ts',root),calls=new Map(),uses=[];
    visit(file,node=>{
      if(!ts.isCallExpression(node))return;
      const fn=checker.getResolvedSignature(node)?.declaration;
      if(!calls.has(fn))calls.set(fn,[]);
      calls.get(fn).push(node);
      if(node.expression.getText()==='has')uses.push(node.arguments[0]);
    });
    assert.deepEqual(literalCallers(checker,uses[0],calls,root).flatMap(s=>s.keys),['醒']);
    assert.equal(literalCallers(checker,uses[1],calls,root),undefined);
  });
});

test('site evidence separates same-line calls, shared callees and installed-only effects',()=>{
  fixture({
    'model.ts':'export type Effect={kind:"draw";n:number}|{kind:"heal";n:number};',
    'runtime.ts':`import type {Effect} from "./model.ts";
      function both():Effect[]{return [{kind:"draw",n:1},{kind:"draw",n:2}]}
      function next():Effect{return {kind:"draw",n:3}}
      function branch(){return [...both(),next()]}
      function use(){const skill="抽牌";return branch()}
      function other(){const skill="额外";return next()}
      function heal():Effect{return {kind:"heal",n:1}}`,
  },(root,paths)=>{
    const program=makeProgram(paths),u=effectUniverse(program,root,'model.ts');
    u.byKind.get('heal').atomicOperations=['heal'];
    const installed=new Map([['额外',[{operations:['heal'],dispatcher:{file:'runtime.ts',line:7,function:'heal'}}]]]);
    const {mappings}=scanRuntime(program,root,paths,u,new Set(['抽牌','额外']),new Set(['heal']),installed);
    const sites=u.byKind.get('draw').producers,all=mappings.get('抽牌').producerRefs.draw;
    assert.equal(all.length,3);
    assert.equal(new Set(all.map(i=>sites[i].line+':'+sites[i].column)).size,3);
    const one=mappings.get('额外');
    assert.deepEqual(one.effectKinds,['draw','heal']);
    assert.deepEqual(one.producerRefs,{draw:[sites.findIndex(p=>p.function==='next')]});
  });
});

import {auditEffectPort} from './effect-port.mjs';

test('effect port checks stack ownership, dispatch and production authority through import aliases',()=>{
  const files={
    'engine/atomic/stack.ts':'export function enqueueEffects(g:any, ...es:any[]) {g.stack.push(...es)}',
    'engine/effects.ts':'export function resolveEffect(g:any, e:any) {}',
    'engine/game.ts':`import {enqueueEffects as schedule} from './atomic/stack.ts';
      import {resolveEffect as run} from './effects.ts';
      function advance(g:any){schedule(g,{kind:"resume"});run(g,g.stack.at(-1))}`,
  };
  fixture(files,(root,paths)=>{
    const report=auditEffectPort(makeProgram(paths),root,paths);
    assert.deepEqual(report.sites,{enqueueEffects:1});
  });
  fixture({...files,'content/extra.ts':`
    import {enqueueEffects as issue} from '../engine/atomic/stack.ts';
    import {resolveEffect as run} from '../engine/effects.ts';
    function bad(g:{stack:any[]}) {
      const alias=g.stack;
      g.stack[0]={};g.stack.length=0;g.stack.splice(1,0,{});
      const {stack:copy}=g;
      const key="stack";g[key].pop();
      issue(g);run(g,{});
    }`},(root,paths)=>{
    assert.throws(()=>auditEffectPort(makeProgram(paths),root,paths),error=>{
      for(const phrase of ['stack binding','stack edit or alias','computed stack access',
        'rule content may not schedule host work','direct host dispatch'])
        assert.ok(error.message.includes(phrase),phrase);
      return true;
    });
  });
});
