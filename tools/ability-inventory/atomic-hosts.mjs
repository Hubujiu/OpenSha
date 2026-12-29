import {auditEffectPort} from './effect-port.mjs';
import {effectContracts} from '../../engine/atomic/effect-contracts.ts';
import {fileURLToPath} from 'node:url';
import {ts, sourceFile, sourceKey, sourceFiles, makeProgram, staticValue, variable, location, visit, literalStrings} from './ast.mjs';
import {physicalInventory} from './physical-sites.mjs';
import {atomicMethods} from './atomic-methods.mjs';
import {queueFile,queuedMethods,dispatches} from './queued-methods.mjs';
import {installedBindings} from './bindings.mjs';
import {effectUniverse} from './effects.mjs';
import {collectSkills} from './skills.mjs';

const commands = 'engine/atomic/commands.ts', apply = 'engine/atomic/apply.ts';
const backend = new Map(Object.entries({
  draw:'applyDraw', heal:'applyHeal', lose:'applyLoss', 'emit.skill':'announceSkill',
  'emit.discard':'discardOwned', 'g.turn.flags.push':'applyFlag','g.extraTurns.push':'enqueueTurn',
  'g.ruleMarks.unshift':'writeRuleMark', discardOwned:'transferToDiscard', recoverDiscard:'acquire',
}));
const activation = new Set(['play','action','activate','alternate','grantedAction','finishPlay']);
const query = new Set(['querySkills','quota','modify','conversionForms','distanceCredit','rankFree']);
const operation = new Map(Object.entries({
  canOpenDuel:'duel', eventTurnOver:'turnOver',applyStore:'store', applyGift:'gift', applyTake:'take', applyDraw:'draw', applyHeal:'heal', applyLoss:'loseHp|loseMaxHp', openDamage:'damage',
  applyFlag:'flag', announceSkill:'announce', enqueueTurn:'extraTurn', writeRuleMark:'mark',
  discardOwned:'discard', debitOwned:'debit', claimProcessing:'claim', recoverDiscard:'recover',
}));
const count = (rows,key) => {
  const result = {};
  for (const row of rows) result[row[key]] = (result[row[key]] ?? 0) + 1;
  return result;
};
const id = row => row.file + ':' + row.line + '#' + row.function;
function entryMode(rule) {
  if (rule.point.startsWith('@') || query.has(rule.dispatcher.function)) return 'query';
  return activation.has(rule.point) ? 'active' : 'trigger';
}
function owner(node) {
  for (let p = node; p && !ts.isSourceFile(p); p = p.parent) {
    if (ts.isFunctionDeclaration(p) || ts.isMethodDeclaration(p)) return p;
    if ((ts.isFunctionExpression(p) || ts.isArrowFunction(p)) && ts.isVariableDeclaration(p.parent)) return p;
  }
}
function nameOf(fn) {
  return fn?.name?.getText() ?? (fn && ts.isVariableDeclaration(fn.parent) ? fn.parent.name.getText() : '<module>');
}
function types(checker, expression, field) {
  if (!expression) return [];
  const type = checker.getTypeAtLocation(expression);
  const property = type.getProperty(field);
  return property ? literalStrings(checker.getTypeOfSymbolAtLocation(property, expression)) : [];
}

const statusLedger = 'engine/status.ts', statusBoundary = 'engine/atomic/status-boundaries.ts';
const protectedStatus = new Set(['linked','faceDown','shield']);

function statusMetadata(program,root,files,checker,names) {
  const model = sourceFile(program,'engine/model.ts',root);
  const player = model.statements.find(s => ts.isInterfaceDeclaration(s) && s.name.text === 'Player');
  const playerType = player && checker.getTypeAtLocation(player);
  function isPlayer(expression) {
    if (!playerType || !expression) return false;
    const t = checker.getTypeAtLocation(expression);
    return !(t.flags & (ts.TypeFlags.Any | ts.TypeFlags.Unknown)) && checker.isTypeAssignableTo(t,playerType);
  }
  function writes(expression) {
    if (ts.isPropertyAccessExpression(expression))
      return protectedStatus.has(expression.name.text) && isPlayer(expression.expression) ? [expression.name.text] : [];
    if (ts.isElementAccessExpression(expression) && isPlayer(expression.expression))
      return literalStrings(checker.getTypeAtLocation(expression.argumentExpression)).filter(k => protectedStatus.has(k));
    return [];
  }
  const file = 'engine/atomic/status.ts';
  if (!files.some(path => sourceKey(path,root) === sourceKey(file,root))) return {isPlayer,writes,actions:{}};
  const table = variable(sourceFile(program,file,root),'statusCommands');
  const actions = staticValue(table.initializer,checker);
  const codes = new Set();
  for (const [name,entry] of Object.entries(actions)) {
    if (!Number.isSafeInteger(entry.kind) || entry.kind < 0 || codes.has(entry.kind))
      throw Error('Invalid status replay code '+name);
    codes.add(entry.kind);
    const registered = entry.operation === name && names.has(entry.operation);
    const host = Array.isArray(entry.host) && entry.host.length && entry.host.every(c => /^OpenSha[.]/.test(c));
    if (!(registered && entry.host === undefined || host && entry.operation === undefined))
      throw Error('Unregistered status command '+name);
  }
  return {isPlayer,writes,actions};
}

// An independent site audit. Command construction and execution are separate
// observations. The same synchronous operation can have one row in each list.
// A declared entry is a conservative origin, never a semantic proof for a key.
export function scanHosts(program, root, files, universe, atomicNames, installed = new Map()) {
  const {checker, type, byKind} = universe;
  const methods = atomicMethods(sourceFile(program, commands, root), universe, atomicNames);
  const queued = queuedMethods(program,root,files,universe);
  const switches = dispatches(program,root,files,universe);
  const status = statusMetadata(program,root,files,checker,atomicNames);
  const covered = new Set([...methods.values()].filter(x => x.effect).map(x => x.kind));
  const scheduled=new Set([...queued.values()].map(r=>r.kind));
  for (const kind of scheduled) if (covered.has(kind)) throw Error('Ambiguous scheduler owner '+kind);
  const effectSites=[];
  const producers = [], commits = [], hosts = [], bypasses = [], physicalSites = [], cardReferences = [], samplingSites = [];
  const inspectPhysical = physicalInventory(program,root,files,checker);
  const graph = new Map(), index = new Map(), entries = [];
  function point(fn, file) {
    if (!fn) return {file, line:0, function:'<module>'};
    if (!index.has(fn)) index.set(fn, {...location(root,fn),function:nameOf(fn)});
    return index.get(fn);
  }
  function region(fn,file) {
    const key = id(point(fn,file));
    if (!graph.has(key)) graph.set(key, {calls:new Set(), rows:[]});
    return graph.get(key);
  }
  const target = call => ts.isCallExpression(call) ? checker.getResolvedSignature(call)?.declaration : undefined;
  for (const path of files) {
    const source = sourceFile(program,path,root);
    const file = location(root,source).file;
    if (!file.startsWith('engine/')) continue;
    visit(source, node => {
      if (ts.isFunctionDeclaration(node) && node.body) region(node,file);
      const update = (ts.isPrefixUnaryExpression(node) || ts.isPostfixUnaryExpression(node)) &&
        [ts.SyntaxKind.PlusPlusToken,ts.SyntaxKind.MinusMinusToken].includes(node.operator);
      if (!(ts.isCallExpression(node) || ts.isObjectLiteralExpression(node) || ts.isBinaryExpression(node) ||
          ts.isDeleteExpression(node) || update)) return;
      const fn = owner(node);
      function record(dest, attributes) {
        const row = {...location(root,node), column:source.getLineAndCharacterOfPosition(node.getStart()).character + 1,
          function:nameOf(fn), ...attributes, origins:[]};
        dest.push(row);
        region(fn,file).rows.push(row);
      }
      function inspect(callee) {
        inspectPhysical(node,file,nameOf(fn),callee,(attributes,raw)=>{
          const sampling=attributes.kind==='sample';
          record(sampling?samplingSites:attributes.kind==='reference'?cardReferences:physicalSites,attributes);
          if (raw) record(bypasses,{category:sampling?'unrouted-sample':'unrouted-physical',operation:attributes.operation});
        });
      }
      function direct(name) {
        const authorized = file === apply && nameOf(fn) === backend.get(name);
        record(authorized ? hosts : bypasses, {category:'backend',operation:name});
      }
      function statusWrite(operation) {
        const authorized = (file === statusLedger && nameOf(fn) === 'statusChange') ||
          (file === statusBoundary && nameOf(fn) === 'hostStatus');
        record(authorized ? hosts : bypasses, {category:'status-write',operation});
      }
      if (update || ts.isBinaryExpression(node) || ts.isDeleteExpression(node))
        inspect();
      if (update || ts.isDeleteExpression(node)) {
        for (const key of status.writes(update ? node.operand : node.expression)) statusWrite(key);
        return;
      }
      if (ts.isObjectLiteralExpression(node)) {
        const tag = node.properties.find(p => (ts.isPropertyAssignment(p) || ts.isShorthandPropertyAssignment(p)) &&
          (ts.isComputedPropertyName(p.name) ? literalStrings(checker.getTypeAtLocation(p.name.expression)).includes('kind') :
            p.name.getText().replaceAll(/['"]/g,'') === 'kind'));
        const supplied=tag?literalStrings(checker.getTypeAtLocation(tag.initializer ?? tag.name)):
          node.properties.some(ts.isSpreadAssignment)?types(checker,node,'kind'):[];
        const kinds=supplied.filter(k=>byKind.has(k));
        if (!kinds.length) return;
        const typed = [checker.getTypeAtLocation(node),checker.getContextualType(node)]
          .some(t => t && !(t.flags & (ts.TypeFlags.Unknown | ts.TypeFlags.Any | ts.TypeFlags.Never)) && checker.isTypeAssignableTo(t,type));
        if (!typed) return;
        const method=methods.get(fn)??queued.get(fn);
        const attributes=tag?{}:{fields:node.properties.filter(p=>p.name).map(p=>p.name.getText())};
        for (const kind of kinds) {
          const declared=method?.kind===kind;
          const delivery=declared?'implementation':tag?'literal':'carry';
          record(effectSites,{kind,delivery,...attributes});
          if (tag&&!declared&&(covered.has(kind)||scheduled.has(kind)))
            record(bypasses,{category:'raw-effect',operation:kind});
        }
        return;
      }
      if (ts.isBinaryExpression(node)) {
        if (node.operatorToken.kind >= ts.SyntaxKind.FirstAssignment && node.operatorToken.kind <= ts.SyntaxKind.LastAssignment)
          for (const key of status.writes(node.left)) statusWrite(key);
        if (node.operatorToken.kind === ts.SyntaxKind.EqualsToken &&
            /[.](turn[.]flags|ruleMarks|extraTurns)$/.test(node.left.getText()))
          record(hosts,{category:'reset-or-replace',operation:node.left.getText()});
        return;
      }
      if (ts.isPropertyAccessExpression(node.expression)) {
        const path = node.expression.expression.getText(), name = node.expression.name.text;
        if (path === 'Object' && name === 'assign' && status.isPlayer(node.arguments[0]))
          for (const source of node.arguments.slice(1))
            for (const property of checker.getTypeAtLocation(source).getProperties())
              if (protectedStatus.has(property.name)) statusWrite(property.name);
        if (/[.]edits\[.*\]$/.test(path) && ['push','unshift','splice'].includes(name))
          statusWrite('edits.'+name);
        if (/[.](turn[.]flags|ruleMarks|extraTurns)$/.test(path)) {
          if (name === 'push' || name === 'unshift') direct(path+'.'+name);
          if (['pop','shift','splice'].includes(name)) record(hosts,{category:'consume-or-reset',operation:path+'.'+name});
        }
      }
      const declaration = target(node);
      inspect(declaration && ts.isFunctionDeclaration(declaration) ? point(declaration) : undefined);
      if (!declaration) return;
      const queuedMethod=queued.get(declaration);
      if (queuedMethod) {
        record(effectSites,{kind:queuedMethod.kind,delivery:'host',method:queuedMethod.name});
        if (file==='engine/atomic/lower.ts'||file===commands||file.startsWith('engine/skill-dsl/')||file.startsWith('engine/ruleset/'))
          record(bypasses,{category:'portable-host-schedule',operation:queuedMethod.name});
        return;
      }
      const factory = methods.get(declaration);
      if (factory) {
        if (factory.effect) record(effectSites,{kind:factory.kind,delivery:'registered',method:factory.name});
        const consumer = target(node.parent);
        const inline = consumer && point(consumer).file === apply && operation.has(nameOf(consumer));
        record(producers,{operation:factory.name,kind:factory.kind,contract:factory.operation,
          delivery:inline?'immediate':file === 'engine/atomic/lower.ts'?'lowering':'constructed'});
        return;
      }
      if (!ts.isFunctionDeclaration(declaration) && !ts.isFunctionExpression(declaration) && !ts.isArrowFunction(declaration)) return;
      const callee = point(declaration), name = callee.function;
      if (callee.file === apply && operation.has(name) || callee.file === 'engine/atomic/board.ts' && name==='applyStore' ||
          callee.file === 'engine/atomic/events.ts' && name==='eventTurnOver') {
        record(commits,{operation:operation.get(name),handler:name,
          delivery:['resolveEffect','advance','primitive'].includes(nameOf(fn))?'dispatcher':'immediate'});
        return;
      }
      if (callee.file === 'engine/zones.ts') {
        if (name === 'draw') direct('draw');
        if (name === 'remove' && /[.]discardPile$/.test(node.arguments[0]?.getText())) direct('recoverDiscard');
        if (name === 'emit') {
          const tags = types(checker,node.arguments[1],'type');
          if (tags.includes('skill') || tags.includes('discard')) direct('emit.'+tags.join('|'));
          else if (tags.includes('link') || tags.includes('flip')) statusWrite('emit.'+tags.join('|'));
          else if (tags.includes('shield') && ts.isObjectLiteralExpression(node.arguments[1])) statusWrite('emit.shield');
          else if (!tags.length) record(hosts,{category:'event-unresolved',operation:name});
        }
        if (['detach','settle','takeTop','takeBottom','equip','clearZones','shuffle'].includes(name))
          record(hosts,{category:'zone',operation:name});
      }
      if (callee.file === 'engine/damage.ts') {
        if (name === 'heal' || name === 'lose') direct(name);
        if (name === 'damage' || name === 'distress') record(hosts,{category:'hit-or-rescue',operation:name});
      }
      if (callee.file === 'engine/movement.ts' && ['discard','receive','move','processCard'].includes(name)) {
        const source = node.arguments[name === 'receive' ? 3 : 2];
        const nested = source && target(source);
        if (name === 'discard' && nested && point(nested).file === 'engine/zones.ts' && nameOf(nested) === 'detach')
          direct('discardOwned');
        else record(hosts,{category:'physical-transfer',operation:name,source:source?.getText()});
      }
      if (callee.file === 'engine/health.ts' && ['updateVitals','grow'].includes(name))
        record(hosts,{category:'health-ledger',operation:name});
      if (callee.file === statusLedger && name === 'statusChange' ||
          callee.file === statusBoundary && name === 'hostStatus') {
        const tags = node.arguments[2] ? literalStrings(checker.getTypeAtLocation(node.arguments[2])) : [];
        const tracked = name === 'statusChange';
        const known = tags.length > 0 && (!tracked || tags.every(tag => Object.hasOwn(status.actions,tag)));
        record(known ? hosts : bypasses,{category:tracked?'status-ledger':'status-boundary',
          operation:name, commands:tags, ...(known && tracked ? {contracts:tags.map(tag => status.actions[tag])} : {})});
        return;
      }
      // Follow local helpers and shared implementations, stopping at the
      // generic dispatch and engine services. Do not join all branches by
      // following the outer match loop back into all possible effects.
      if (callee.file === file || ['engine/atomic/active-skill.ts','engine/abilities/jobs.ts',
          'engine/abilities/payment.ts','engine/atomic/lower.ts'].includes(callee.file))
        region(fn,file).calls.add(id(callee));
    });
  }
  const effectRows=new Set(effectSites);
  for (const [key,rules] of installed) for (const rule of rules) {
    const mode = entryMode(rule), roots = [rule.dispatcher,...rule.continuations ?? []].map(id);
    const pending = new Set(roots), witnesses = new Set(), scheduler = new Set();
    for (const root of roots) if (!graph.has(root)) throw Error('Unknown dispatcher '+root);
    for (const key of pending) {
      const block = graph.get(key);
      if (!block) continue;
      for (const child of block.calls) pending.add(child);
      for (const row of block.rows) {
        if (!row.origins.includes(mode)) row.origins.push(mode);
        (effectRows.has(row)?scheduler:witnesses).add(row.file+':'+row.line+':'+row.column);
      }
    }
    entries.push({key, id:rule.id,point:rule.point,mode,roots,sites:[...witnesses].sort(),effectSites:[...scheduler].sort()});
  }
  const otherEffects = [...byKind.keys()].filter(kind => !covered.has(kind)).sort();
  // Keep the original complement intact. Internal continuations never
  // reduce otherEffects and are not writable instructions in a rule pack.
  const effectRoutes=[...byKind.keys()].sort().map(kind=>{
    const rows=effectSites.filter(site=>site.kind===kind);
    const route=covered.has(kind)?'registered':scheduled.has(kind)?'host':'remaining';
    const binding=route==='host'?[...queued.values()].find(x=>x.kind===kind):undefined;
    return {kind,route,sites:count(rows,'delivery'),dispatcher:switches.get(kind)??null,
      ...(binding?{handler:{file:queueFile,line:binding.location.line,method:binding.name}}:{})};
  });
  const routes={kinds:count(effectRoutes,'route'),sites:count(effectSites,'delivery'),
    dispatchers:switches.size,missingDispatch:effectRoutes.filter(r=>!r.dispatcher).map(r=>r.kind),
    missingProducer:effectRoutes.filter(r=>!r.sites.literal&&!r.sites.registered&&!r.sites.host).map(r=>r.kind)};
  const uncoupled = entries.filter(row => !row.sites.length).map(({key,id,point}) => ({key,id,point}));
  const statusSites = Object.fromEntries(Object.keys(status.actions).map(name =>
    [name,hosts.filter(row => row.category === 'status-ledger' && row.commands.includes(name)).length]));
  const remaining = physicalSites.filter(row => row.layer === 'remaining');
  const hostCards = physicalSites.filter(row=>row.hostOnly).flatMap(row=>row.commands.map(name=>({name})));
  const physical = {sites:count(physicalSites,'layer'),remaining:count(remaining,'kind'),remainingCount:remaining.length,
    references:count(cardReferences,'layer'),hostContracts:count(hostCards,'name'),
    remainingByFile:count(remaining,'file')};
  const sampling = {sites:count(samplingSites,'layer'),access:count(samplingSites,'access'),
    draws:count(samplingSites.filter(row=>row.access==='draw'),'layer'),
    unresolved:bypasses.filter(row=>row.category==='unrouted-sample').length,
    remainingCount:samplingSites.filter(row=>row.layer==='remaining').length};
  const summary = {physical,sampling,routes,statusSites,commands:methods.size, commonEffects:covered.size, otherEffects:otherEffects.length,
    producerSites:producers.length, producers:count(producers,'delivery'), commits:count(commits,'delivery'),
    hostBoundaries:count(hosts,'category'), entries:count(entries,'mode'),
    entriesWithoutSite:count(entries.filter(row=>!row.sites.length),'mode'),
    producersWithoutOrigin:producers.filter(row=>!row.origins.length).length,
    commitsWithoutOrigin:commits.filter(row=>!row.origins.length).length,
    bypasses:bypasses.length};
  return {summary, producers, commits, hosts, bypasses, physicalSites, cardReferences, samplingSites, effectSites, effectRoutes, otherEffects, entries, uncoupled};
}

export function auditHosts(root) {
  const files = sourceFiles(root), program = makeProgram(files);
  const universe = effectUniverse(program,root);
  const registry = sourceFile(program,'engine/atomic/registry.ts',root);
  const names = new Set(staticValue(variable(registry,'definitions').initializer,universe.checker).map(x=>x.operation));
  const installed = installedBindings(program,root,collectSkills(program,root,files),names);
  const report=scanHosts(program,root,files,universe,names,installed);
  // Constructor classification remains independent of scheduling authority.
  const audited=auditEffectPort(program,root,files);
  report.port=audited.entries;
  report.summary.port=audited.sites;
  if(audited.sites.popEffect!==2 || !audited.sites.enqueueEffects || !audited.sites.peekEffect)
    throw Error('Missing game dispatcher or terminal unwind');
  const contracts=new Map(effectContracts.map(c=>[c.kind,c]));
  if(contracts.size!==universe.byKind.size || contracts.size!==effectContracts.length)
    throw Error('Effect contract inventory differs from runtime union');
  for(const route of report.effectRoutes){
    const contract=contracts.get(route.kind);
    if(!contract || (route.route==='registered')!==Boolean(contract.command))
      throw Error('Missing or inconsistent authority for '+route.kind);
    route.contract=contract;
  }
  report.summary.routes.authority=count(effectContracts,'authority');
  const {missingDispatch,missingProducer}=report.summary.routes;
  if (missingDispatch.length||missingProducer.length)
    throw Error('Missing live scheduler evidence '+JSON.stringify({missingDispatch,missingProducer}));
  return report;
}

if (process.argv[1] && sourceKey(fileURLToPath(import.meta.url)) === sourceKey(process.argv[1])) {
  const report = auditHosts(fileURLToPath(new URL('../../',import.meta.url)));
  console.log(JSON.stringify(process.argv.includes('--json') ? report : report.summary));
  if (report.bypasses.length) {
    console.error('Unrouted common operations',report.bypasses);
    process.exitCode = 1;
  }
}
