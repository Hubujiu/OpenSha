import {literalStrings,location,sourceFile,sourceKey,ts,unwrap,variable,visit} from './ast.mjs';

export const queueFile='engine/atomic/continuations.ts';

// These factories have no registry operation. Each identifies one internal
// scheduler protocol through an exact typed step, never a portable grant.
export function queuedMethods(program,root,files,{checker,type,byKind}) {
  const methods=new Map();
  if (!files.some(path=>sourceKey(path,root)===sourceKey(queueFile,root))) return methods;
  const source=sourceFile(program,queueFile,root);
  const frozen=unwrap(variable(source,'suspend').initializer);
  if (!ts.isCallExpression(frozen)||frozen.expression.getText()!=='Object.freeze'||
      !ts.isObjectLiteralExpression(unwrap(frozen.arguments[0]))) throw Error('Missing frozen host schedule');
  const kinds=new Set();
  for (const declaration of unwrap(frozen.arguments[0]).properties) {
    const name=declaration.name?.getText();
    if (!ts.isMethodDeclaration(declaration)||!declaration.body?.statements.length||!name||kinds.has(name))
      throw Error('Invalid host schedule method '+name);
    const output=checker.getReturnTypeOfSignature(checker.getSignatureFromDeclaration(declaration));
    const tag=output.getProperty('kind');
    const labels=tag && literalStrings(checker.getTypeOfSymbolAtLocation(tag,declaration));
    if (!byKind.has(name)||labels?.length!==1||labels[0]!==name||
        output.flags & (ts.TypeFlags.Any|ts.TypeFlags.Unknown|ts.TypeFlags.Never)||
        !checker.isTypeAssignableTo(output,type)) throw Error('Unbound host schedule method '+name);
    kinds.add(name);
    methods.set(declaration,{name,kind:name,location:location(root,declaration)});
  }
  return methods;
}

// Require an actual typed engine dispatcher, not a check in a menu, observer
// or validator. Distinct cases sharing a body retain separate labels.
export function dispatches(program,root,files,{checker,type,byKind}) {
  const sites=new Map();
  for (const [path,fn] of [['engine/game.ts','advance'],['engine/effects.ts','resolveEffect']]) {
    if (!files.some(file=>sourceKey(file,root)===sourceKey(path,root))) continue;
    const source=sourceFile(program,path,root);
    const resolve=source.statements.find(s=>ts.isFunctionDeclaration(s)&&s.name?.text===fn);
    if (!resolve?.body) continue;
    visit(resolve.body,node=>{
      if (!ts.isSwitchStatement(node)||!ts.isPropertyAccessExpression(node.expression)||node.expression.name.text!=='kind') return;
      const receiver=checker.getTypeAtLocation(node.expression.expression);
      if (receiver.flags & (ts.TypeFlags.Any|ts.TypeFlags.Unknown|ts.TypeFlags.Never)||!checker.isTypeAssignableTo(receiver,type)) return;
      const clauses=node.caseBlock.clauses;
      for (const [i,clause] of clauses.entries()) {
        if (!ts.isCaseClause(clause)||!ts.isStringLiteralLike(clause.expression)||!byKind.has(clause.expression.text)) continue;
        const kind=clause.expression.text;
        const body=clauses.slice(i).find(c=>c.statements.length);
        if (!body||ts.isDefaultClause(body)||sites.has(kind)) throw Error('Missing or ambiguous scheduler case '+kind);
        const calls=[];
        visit(body,n=>{
          if (!ts.isCallExpression(n)) return;
          const declaration=checker.getResolvedSignature(n)?.declaration;
          if (!declaration||!ts.isFunctionDeclaration(declaration)||!declaration.name) return;
          const at=location(root,declaration);
          if (at.file.startsWith('engine/')) calls.push({...at,function:declaration.name.text,at:location(root,n).line});
        });
        sites.set(kind,{...location(root,clause),function:fn,implementation:location(root,body.statements[0]).line,calls});
      }
    });
  }
  return sites;
}
