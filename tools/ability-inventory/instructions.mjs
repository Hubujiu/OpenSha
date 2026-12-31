// Shared inspection of executable nodes. The caller checks identity and
// origin before using these sets. A candidate never implies installation.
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

export function challengeOperations(challenge) {
  const names = new Set(['selectTargets','announce','mark',...challenge.filters]);
  for (const price of challenge.prices) if (price[0] !== 'free') names.add(price[0] === 'hp' ? 'loseHp' : 'payCards');
  if (challenge.compare) for (const n of ['selectCards','revealCard','compareRanks','payCards']) names.add(n);
  for (const [,ops] of challenge.body) for (const op of ops) {
    names.add(op[0]);
    if (op[0] === 'chooseInRange') for (const hit of op[3]) names.add(hit[0]);
  }
  return names;
}

export function eventOperations(trigger) {
  const names = new Set();
  function collect(body) {
    for (const op of body) {
      names.add(op[0] === 'pay' ? 'payCards' : op[0]);
      if (op[0] === 'recordChoice') {
        names.add('selectTargets');
        for (const child of op[6]) {
          names.add(child[0]);
          if (child[0] === 'schedule') for (const k of [child[3][0],'selectCards','draw','payCards']) names.add(k);
        }
      }
      if (op[0] === 'choose') { collect(op[5]); collect(op[6]); }
      if (op[0] === 'judge') { collect(op[2]); collect(op[3]); }
      if (op[0] === 'drawTo') names.add('draw');
      if (op[0] === 'ifHandBelow') collect(op[3]);
    }
  }
  collect(trigger.body);
  if (trigger.repeat === 'point') names.add('nextPoint');
  if (names.has('giveUpTo')) { names.add('giftCards'); names.add('announce'); }
  return names;
}

export function packOperations(rule) {
  const names = new Set();
  if (rule.replace) names.add('modifier');
  else operations(rule.body, names);
  return names;
}
