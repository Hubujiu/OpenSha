import {ts, sourceFile, staticValue, variable, location} from './ast.mjs';

// Follow only actual installed programs. A label or a claimed rule id by
// itself is not an execution edge. No game module is evaluated here.
function operations(body, names) {
  if (body === 'skip') return;
  if (body.act) {
    const effect = body.act.effect;
    names.add(typeof effect === 'string' ? effect : Object.keys(effect)[0]);
  } else if (body.seq) {
    operations(body.seq.first, names);
    operations(body.seq.rest, names);
  } else if (body.ask || body.branch) {
    const branches = body.ask ?? body.branch;
    if (body.ask) names.add('ask');
    operations(branches.yes, names);
    operations(branches.no, names);
  } else throw new Error('Unknown executable rule node');
}

export function installedBindings(program, root, skills, atomicNames) {
  const source = path => sourceFile(program, path, root);
  const value = (file, name) => staticValue(variable(source(file), name).initializer, program.getTypeChecker());
  const stock = value('engine/generated.ts', 'basePack');
  const catalog = value('content/hero-catalog.ts', 'heroCatalog');
  const evidence = new Map();
  function installed(key, id, point, names, origin) {
    if (!names.size || [...names].some(name => !atomicNames.has(name))) throw new Error('Missing operation for ' + key);
    const modifier = names.has('modifier');
    const name = modifier ? (point === '@cardUsable' ? 'quota' : 'modify') : 'runFrame';
    const module = source(modifier ? 'engine/ruleset/core.ts' : 'engine/triggers.ts');
    const dispatch = module.statements.find(n => ts.isFunctionDeclaration(n) && n.name?.text === name && n.body?.statements.length);
    if (!dispatch) throw new Error('Missing rule dispatcher: ' + name);
    const row = {id, point, operations:[...names].sort(), origin, dispatcher:{...location(root, dispatch), function:name}};
    if (!evidence.has(key)) evidence.set(key, []);
    evidence.get(key).push(row);
  }
  for (const hero of skills.products) {
    const profile = catalog.find(row => row.versionKey === hero.versionKey);
    const custom = profile.identity.rulePack ? JSON.parse(profile.identity.rulePack).rules : [];
    for (const skill of hero.skills) for (const id of skill.dslRuleIds) {
      const rows = [...stock.rules, ...custom].filter(rule => rule.id === id);
      const rule = rows[0], b = rule?.bindTo;
      if (rows.length !== 1 || !(b?.skill?.name === skill.key ||
          b?.general?.name === (profile.general.versionKey ?? profile.general.name))) {
        throw new Error('Missing or foreign installed rule ' + id + ' for ' + skill.key);
      }
      const names = new Set();
      if (rule.replace) names.add('modifier');
      else operations(rule.body, names);
      installed(skill.key, id, rule.point, names, custom.includes(rule) ? 'content/hero-catalog.ts' : 'engine/generated.ts');
    }
  }
  for (const rule of skills.labRules) {
    if (!rule.replace) continue;
    const key = rule.bindTo.skill?.name ?? rule.title;
    if (rule.bindTo.general && !skills.training.some(row =>
      row.name === rule.bindTo.general.name && row.skills.includes(key))) throw new Error('Invalid lab rule ' + rule.id);
    if (!skills.keys.has(key)) throw new Error('Unknown laboratory skill ' + key);
    installed(key, rule.id, rule.point, new Set(['modifier']), 'standard/lab.ts');
  }
  return evidence;
}

// Some original modules split {versionKey, skillId} or index a table by
// display name. Resolve an unqualified fragment only in the module declaring
// its own version and only if there is one possible qualified identity.
// Modules with no such witness do not acquire a skill by name coincidence.
export function splitKeys(keys) {
  const possible = new Map();
  for (const key of keys) {
    const match = /^(msgs-[0-9]+-[a-z0-9-]+)\/(sk-[0-9]+)$/.exec(key);
    if (!match) continue;
    const [, version, id] = match;
    if (!possible.has(id)) possible.set(id, []);
    possible.get(id).push({key, version});
  }
  return literals => {
    const result = new Map();
    for (const id of literals) {
      const rows = possible.get(id)?.filter(({version}) => literals.has(version));
      if (rows?.length === 1) result.set(id, rows[0].key);
    }
    return result;
  };
}
