import {literalStrings,location,sourceFile,sourceKey,staticValue,ts,unwrap,variable} from './ast.mjs';

// Keep every physical call and direct container mutation visible. Only the
// named implementations below count as command internals or zone primitives.
// A new caller in an existing module is still reported as outstanding.
const materials = 'engine/atomic/materials.ts', apply = 'engine/atomic/apply.ts', board = 'engine/atomic/board.ts';
const pile = 'engine/atomic/pile.ts', attachments = 'engine/atomic/attachments.ts';
const boundaries = 'engine/atomic/card-boundaries.ts', sampling = 'engine/atomic/sampling.ts';
const draws = new Map([
  [sampling+'#drawIndex','implementation'],[pile+'#sampleStock','implementation'],
  ['engine/zones.ts#shuffle','primitive'],['engine/abilities/masks.ts#add','scenario'],
  ['engine/contest/opening.ts#openContest','scenario'],['engine/contest/verdict.ts#distribute','scenario'],
]);
const sampleCalls = new Set(['sampleCard','blindHand','sampleArea','obtainable','hasArea']);
const movement = 'engine/movement.ts', zones = 'engine/zones.ts';
const primitive = new Map([
  [movement,new Set(['move','receive','discard','processCard'])],
  [zones,new Set(['draw','refill','takeTop','takeBottom','equip','detach','settle','clearZones'])],
]);
const command = new Map([
  [board,new Set(['openDelay','placeDelay','cargo','moveBoardCard','applyStore','consumeArmor','installEquipment'])],
  [materials,new Set(['reserveUse','payReservedUse','enterProcessing','deliverOwned','finishProcessing'])],
  [pile,new Set(['reservePile','placePile','extractStock','restoreSkipped'])],
  [attachments,new Set(['put','release'])],
  [apply,new Set(['transferToDiscard','acquire','applyTake','replaceProcessing','applyDraw','claimProcessing'])],
  [boundaries,new Set(['hostCards'])],
]);
const physical = new Map([
  [movement,new Set(['move','receive','discard','processCard'])],
  [zones,new Set(['detach','draw','takeTop','takeBottom','equip','settle','clearZones'])],
]);
const appends = new Set(['push','pop','shift','unshift','splice','sort','reverse','fill','copyWithin']);
const fields = new Map([
  ['Game',new Set(['resolving','drawPile','discardPile','market','initialOrder','rng'])],
  ['Player',new Set(['hand','equipment','delays','storage','fields','escrow'])],
]);
const aliases = new Set(['Game.market','Game.initialOrder']);
const where = (file,name) => primitive.get(file)?.has(name) ? 'primitive'
  : command.get(file)?.has(name) ? 'implementation' : 'remaining';

export function physicalInventory(program,root,files,checker) {
  const tags = new Map();
  function readCommands(path,bindings) {
    if (!files.some(file=>sourceKey(file,root)===sourceKey(path,root))) return;
    const source = sourceFile(program,path,root);
    for (const [name,table,index] of bindings) {
      const sizes = staticValue(variable(source,table).initializer,checker);
      tags.set(name,{index,names:new Set(Object.keys(sizes))});
    }
  }
  tags.set('installEquipment',{index:4,names:new Set(['use','grant'])});
  readCommands(sampling,[['sampleCard','sampleSizes',2]]);
  readCommands(boundaries,[['hostCards','boundarySizes',1]]);
  readCommands(materials,[['enterProcessing','processingSizes',2],['deliverOwned','deliverySizes',3],
    ['finishProcessing','settlementSizes',1]]);
  readCommands(attachments,[['put','depositSizes',2],['release','releaseSizes',2],['selectField','sampleSizes',3]]);
  readCommands(pile,[['reservePile','reservationSizes',1],['placePile','placementSizes',1],['gainMatching','searchSizes',2]]);
  function zoneKeys(expression,field) {
    const keys = [];
    for (const name of field) {
      if (![...fields.values()].some(group=>group.has(name))) continue;
      const property = checker.getTypeAtLocation(expression).getProperty(name);
      for (const d of property?.declarations??[]) {
        const scope=d.parent.name?.getText();
        if (fields.get(scope)?.has(name) && location(root,d).file==='engine/model.ts') keys.push(scope+'.'+name);
      }
    }
    return [...new Set(keys)];
  }

  // A local alias can still point at the backing pile. A copy produced by
  // map, slice, filter or a spread is a new array and is deliberately not
  // treated as an in-place edit to the original cards.
  function container(expression,seen=new Set()) {
    if (!expression || seen.has(expression)) return [];
    const node = unwrap(expression);
    if (ts.isNonNullExpression(node)) return container(node.expression,seen);
    if (ts.isConditionalExpression(node))
      return [...new Set([...container(node.whenTrue,seen),...container(node.whenFalse,seen)])];
    if (ts.isIdentifier(node)) {
      const declaration = checker.getSymbolAtLocation(node)?.valueDeclaration;
      if (declaration && ts.isVariableDeclaration(declaration) && declaration.initializer)
        return container(declaration.initializer,new Set([...seen,expression]));
      if (declaration && ts.isBindingElement(declaration) && ts.isObjectBindingPattern(declaration.parent)) {
        const binding=declaration.parent.parent, key=declaration.propertyName??declaration.name;
        if (ts.isVariableDeclaration(binding) && binding.initializer && ts.isIdentifier(key))
          return zoneKeys(binding.initializer,[key.text]);
      }
      return [];
    }
    const field = ts.isPropertyAccessExpression(node) ? [node.name.text] : ts.isElementAccessExpression(node)
      ? literalStrings(checker.getTypeAtLocation(node.argumentExpression)) : [];
    if (!field.length && !ts.isElementAccessExpression(node)) return [];
    const keys=zoneKeys(node.expression,field);
    if (keys.length) return keys;
    return ts.isElementAccessExpression(node) || ts.isPropertyAccessExpression(node)
      ? container(node.expression,seen) : [];
  }

  function mutation(node) {
    if (ts.isBinaryExpression(node) && node.operatorToken.kind>=ts.SyntaxKind.FirstAssignment &&
        node.operatorToken.kind<=ts.SyntaxKind.LastAssignment && !ts.isIdentifier(node.left))
      return {op:'assign',zones:container(node.left)};
    if ((ts.isPrefixUnaryExpression(node)||ts.isPostfixUnaryExpression(node)) &&
        [ts.SyntaxKind.PlusPlusToken,ts.SyntaxKind.MinusMinusToken].includes(node.operator))
      return {op:'update',zones:ts.isIdentifier(node.operand)?[]:container(node.operand)};
    if (ts.isDeleteExpression(node)) return {op:'delete',zones:container(node.expression)};
    if (ts.isCallExpression(node) && ts.isPropertyAccessExpression(node.expression)) {
      const op = node.expression.name.text;
      if (op==='assign' && node.expression.expression.getText()==='Object' && node.arguments.length>=2) {
        const [target,...sources]=node.arguments;
        const keys=sources.flatMap(src=>checker.getTypeAtLocation(src).getProperties().map(p=>p.name));
        return {op:'assign',zones:zoneKeys(target,keys)};
      }
      if (appends.has(op)) return {op,zones:container(node.expression.expression)};
    }
  }

  return function inspect(node,file,fn,callee,record) {
    const layer=where(file,fn);
    function write(operation,keys) {
      // References alias visible cards or record a historical deck. Keep
      // them in their own ledger so physical ownership counts remain exact.
      if (keys.includes('Game.rng')) {
        const raw=file!==zones||fn!=='randomIndex';
        record({layer:raw?'remaining':'primitive',kind:'sample',access:'write',operation},raw);
      }
      const physicalKeys=keys.filter(key=>key!=='Game.rng');
      const owned=physicalKeys.filter(key=>!aliases.has(key)),references=physicalKeys.filter(key=>aliases.has(key));
      if (owned.length) record({layer,kind:'mutation',operation,zones:owned},layer==='remaining');
      if (references.length) record({layer,kind:'reference',operation,zones:references},layer==='remaining');
    }
    const change=mutation(node);
    if (change?.zones.length) write(change.op,change.zones);
    if (!callee) return;
    const {file:path,function:name}=callee;
    if (path===zones && name==='randomIndex') {
      const source=draws.get(file+'#'+fn)??'remaining';
      record({layer:source,kind:'sample',access:'draw',operation:name},source==='remaining');
    } else if (path===sampling && sampleCalls.has(name)) {
      const binding=tags.get(name);
      const argument=binding && node.arguments[binding.index];
      const commands=argument ? literalStrings(checker.getTypeAtLocation(argument)) : binding?[]:[name];
      const unknown=binding && (!commands.length || commands.some(tag=>!binding.names.has(tag)));
      const access=['obtainable','hasArea'].includes(name)?'preview':'entry';
      record({layer:file===sampling?'implementation':'entry',kind:'sample',access,operation:name,commands},unknown);
    } else if (((path===materials||path===board) && command.get(path).has(name) && name!=='cargo') ||
        ((path===pile || path===attachments || path===boundaries) && tags.has(name))) {
      const binding=tags.get(name);
      const argument=binding && node.arguments[binding.index];
      const selected=argument ? literalStrings(checker.getTypeAtLocation(argument)) : [];
      const unknown=binding && (!selected.length || selected.some(tag=>!binding.names.has(tag)));
      record({layer:'entry',kind:'call',operation:name,commands:selected,...(path===boundaries?{hostOnly:true}:{})},unknown);
    } else if (path===apply && name==='replaceProcessing') {
      record({layer:'entry',kind:'call',operation:name});
    } else if (physical.get(path)?.has(name)) {
      const raw=layer==='remaining';
      record({layer,kind:'call',operation:name,arguments:node.arguments.slice(1).map(arg=>arg.getText())},raw);
    } else if (path===zones && (name==='remove'||name==='shuffle')) {
      const zones=container(node.arguments[name==='remove'?0:1]);
      if (zones.length) write(name,zones);
    }
  };
}
