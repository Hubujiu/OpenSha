import {ts, location, sourceFile, variable, visit, staticValue} from './ast.mjs';

// Enumerate the source rows, preserving the lender/identity instead of
// treating a skill transferable from one roster as transferable from any.
export function acquisitionDomains({maskPool, excluded, lenders, partners, talents}, training) {
  const unique = (xs, label) => {
    if (!xs.length || new Set(xs).size !== xs.length || xs.some(x => typeof x !== 'string' || !x))
      throw new Error('Empty or ambiguous acquisition domain ' + label);
  };
  const known = new Set(training.flatMap(x => x.skills));
  function check(name, skills, allowed) {
    unique(skills, name);
    if (!training.some(t => allowed.includes(t.group) && t.name === name && skills.every(s => t.skills.includes(s))))
      throw new Error('Unknown acquisition source or foreign skill at ' + name);
    return {name, skills};
  }
  unique(excluded,'mask exclusions');
  unique(talents,'contest talents');
  if ([...talents, ...excluded].some(k => !known.has(k))) throw new Error('Unknown training skill');
  const generated = ['generated-roster','generated-trials'];
  const all = [...generated,'probes'];
  const rows = {
    mask:maskPool.map(({name,skills}) => check(name,skills,generated))
      .map(row => ({...row,skills:row.skills.filter(key=>!excluded.includes(key))})),
    loan:lenders.map(([name,skills]) => check(name,skills,all)),
    partner:partners.map(({name,skills}) => check(name,skills,['generated-roster'])),
    talent:[{name:'talents', skills:talents}],
  };
  return Object.entries(rows).map(([kind,sources])=>{
    unique(sources.map(t=>t.name),kind);
    const keys = [...new Set(sources.flatMap(t=>t.skills))].sort();
    return {kind, sources, keys};
  });
}

export function auditAcquisitions(program, root, skills) {
  const checker = program.getTypeChecker();
  const path = 'engine/abilities/acquisition.ts', file = sourceFile(program,path,root);
  const declarations = ['maskPool','excluded','lenders','partners','talents'].map(k=>variable(file,k));
  const data = Object.fromEntries(declarations.map(d=>[d.name.text,staticValue(d.initializer,checker)]));
  const domains = acquisitionDomains(data,skills.training);
  const uses = new Map();
  // Check the imported authority by symbol. Alias spelling and unrelated
  // functions with the same name cannot serve as evidence.
  for (const f of ['engine/abilities/masks.ts','engine/abilities/seizure.ts',
    'engine/contest/events.ts','engine/contest/opening.ts']) {
    visit(sourceFile(program,f,root), node=>{
      if (!ts.isCallExpression(node)) return;
      let ref = node.expression;
      if (ts.isPropertyAccessExpression(ref) && ref.name.text === 'includes') ref = ref.expression;
      if (!ts.isIdentifier(ref)) return;
      let symbol = checker.getSymbolAtLocation(ref);
      if (symbol?.flags & ts.SymbolFlags.Alias) symbol=checker.getAliasedSymbol(symbol);
      if (symbol?.valueDeclaration?.getSourceFile() !== file) return;
      const id = f+'/'+symbol.name;
      const sites = uses.get(id)??[];
      sites.push(location(root,node));
      uses.set(id,sites);
    });
  }
  const routes = [
    ['mask','engine/abilities/masks.ts','maskOptions',2],
    ['loan','engine/abilities/seizure.ts','loanOptions',2],
    ['partner','engine/contest/opening.ts','fromDraft',1],
    ['talent','engine/contest/events.ts','talents',1],
  ];
  for (const [kind,source,callee,count] of routes) {
    const domain = domains.find(x=>x.kind===kind);
    const sites=uses.get(source+'/'+callee)??[];
    if (sites.length<count) throw new Error('Missing acquisition checks for '+kind);
    domain.checks=sites;
    domain.sites=skills.dynamicAcquisition.filter(row=>row.file===(kind==='loan'?'engine/abilities/loadout.ts':source))
      .map(({file,line,expression})=>({file,line,expression}));
    if (domain.sites.length!==(kind==='mask'?2:1)) throw new Error('Review changed acquisition sites for '+kind);
  }
  if (domains.flatMap(d=>d.sites).length!==skills.dynamicAcquisition.length) throw new Error('Unclassified acquisition site');
  return {sources:declarations.map(d=>({...location(root,d),name:d.name.text})),domains};
}
