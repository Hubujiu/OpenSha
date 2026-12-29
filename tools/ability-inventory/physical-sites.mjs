import {literalStrings,location,sourceFile,sourceKey,staticValue,ts,unwrap,variable} from './ast.mjs';

// Keep every physical call and direct container mutation visible. Only the
// named implementations below count as command internals or zone primitives.
// A new caller in an existing module is still reported as outstanding.
const materials = 'engine/atomic/materials.ts', apply = 'engine/atomic/apply.ts', board = 'engine/atomic/board.ts';
const pile = 'engine/atomic/pile.ts', attachments = 'engine/atomic/attachments.ts';
const movement = 'engine/movement.ts', zones = 'engine/zones.ts';
const primitive = new Map([
  [movement,new Set(['move','receive','discard','processCard'])],
  [zones,new Set(['draw','refill','takeTop','takeBottom','equip','detach','settle','clearZones'])],
]);
const command = new Map([
  [board,new Set(['openDelay','placeDelay','cargo','moveBoardCard','applyStore','consumeArmor'])],
  [materials,new Set(['reserveUse','payReservedUse','enterProcessing','deliverOwned','finishProcessing'])],
  [pile,new Set(['reservePile','placePile','extractStock','restoreSkipped'])],
  [attachments,new Set(['put','release'])],
  [apply,new Set(['transferToDiscard','acquire','applyTake','replaceProcessing','applyDraw'])],
]);
const physical = new Map([
  [movement,new Set(['move','receive','discard','processCard'])],
  [zones,new Set(['detach','draw','takeTop','takeBottom','equip','settle','clearZones'])],
]);
const appends = new Set(['push','pop','shift','unshift','splice','sort','reverse','fill','copyWithin']);
const fields = new Map([
  ['Game',new Set(['resolving','drawPile','discardPile'])],
  ['Player',new Set(['hand','equipment','delays','storage','fields','escrow'])],
]);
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
  readCommands(materials,[['enterProcessing','processingSizes',2],['deliverOwned','deliverySizes',3],
    ['finishProcessing','settlementSizes',1]]);
  readCommands(attachments,[['put','depositSizes',2],['release','releaseSizes',2],['selectField','sampleSizes',3]]);
  readCommands(pile,[['reservePile','reservationSizes',1],['placePile','placementSizes',1],['gainMatching','searchSizes',2]]);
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
      return [];
    }
    const field = ts.isPropertyAccessExpression(node) ? [node.name.text] : ts.isElementAccessExpression(node)
      ? literalStrings(checker.getTypeAtLocation(node.argumentExpression)) : [];
    if (!field.length && !ts.isElementAccessExpression(node)) return [];
    const keys = [];
    for (const name of field) {
      if (![...fields.values()].some(group=>group.has(name))) continue;
      const property = checker.getTypeAtLocation(node.expression).getProperty(name);
      for (const d of property?.declarations??[]) {
        const scope=d.parent.name?.getText();
        if (fields.get(scope)?.has(name) && location(root,d).file==='engine/model.ts') keys.push(scope+'.'+name);
      }
    }
    if (keys.length) return [...new Set(keys)];
    return ts.isElementAccessExpression(node) || ts.isPropertyAccessExpression(node)
      ? container(node.expression,seen) : [];
  }

  function mutation(node) {
    if (ts.isBinaryExpression(node) && node.operatorToken.kind>=ts.SyntaxKind.FirstAssignment &&
        node.operatorToken.kind<=ts.SyntaxKind.LastAssignment && !ts.isIdentifier(node.left))
      return {op:'assign',zones:container(node.left)};
    if (ts.isDeleteExpression(node)) return {op:'delete',zones:container(node.expression)};
    if (ts.isCallExpression(node) && ts.isPropertyAccessExpression(node.expression)) {
      const op = node.expression.name.text;
      if (appends.has(op)) return {op,zones:container(node.expression.expression)};
    }
  }

  return function inspect(node,file,fn,callee,nested,record) {
    const layer=where(file,fn);
    const change=mutation(node);
    if (change?.zones.length) record({layer,kind:'mutation',operation:change.op,zones:change.zones});
    if (!callee) return;
    const {file:path,function:name}=callee;
    if (((path===materials||path===board) && command.get(path).has(name) && name!=='cargo') ||
        ((path===pile || path===attachments) && tags.has(name))) {
      const binding=tags.get(name);
      const argument=binding && node.arguments[binding.index];
      const selected=argument ? literalStrings(checker.getTypeAtLocation(argument)) : [];
      const unknown=binding && (!selected.length || selected.some(tag=>!binding.names.has(tag)));
      record({layer:'entry',kind:'call',operation:name,commands:selected},unknown);
    } else if (path===apply && name==='replaceProcessing') {
      record({layer:'entry',kind:'call',operation:name});
    } else if (physical.get(path)?.has(name)) {
      const raw=layer==='remaining' && (['processCard','settle','takeTop','takeBottom','discard'].includes(name) ||
        name==='receive' && nested?.file===zones && nested.function==='detach');
      record({layer,kind:'call',operation:name,arguments:node.arguments.slice(1).map(arg=>arg.getText())},raw);
    } else if (path===zones && (name==='remove'||name==='shuffle')) {
      const zones=container(node.arguments[name==='remove'?0:1]);
      if (zones.length) record({layer,kind:'mutation',operation:name,zones});
    }
  };
}
