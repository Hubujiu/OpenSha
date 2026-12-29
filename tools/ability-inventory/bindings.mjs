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
  const queries = value('content/skill-queries.ts', 'skillQueries');
  const actions = value('content/skill-actions.ts', 'skillActions');
  const refundPrograms = value('content/skill-refunds.ts', 'skillRefunds');
  const counterPrograms = value('content/skill-counters.ts', 'skillCounters');
  const stockPrograms = value('content/skill-stocks.ts', 'skillStocks');
  const delayPrograms = value('content/skill-delays.ts', 'skillDelays');
  const judgmentPrograms = value('content/skill-judgments.ts', 'skillJudgments');
  const suitPrograms = value('content/skill-suits.ts', 'skillSuits');
  const claimPrograms = value('content/skill-claims.ts', 'skillClaims');
  const phasePrograms = value('content/skill-phase-costs.ts', 'skillPhaseCosts');
  const collections = value('content/skill-collections.ts', 'skillCollections');
  const sequences = value('content/skill-sequences.ts', 'skillSequences');
  const decisions = value('content/skill-decisions.ts', 'skillDecisions');
  const strikes = value('content/skill-strikes.ts', 'skillStrikes');
  const stages = value('content/skill-staged.ts', 'skillStaged');
  const progressions = value('content/skill-progress.ts', 'skillProgress');
  const reserves = value('content/skill-reserves.ts', 'skillReserves');
  const reactions = value('content/skill-reactions.ts', 'skillReactions');
  const gifts = value('content/skill-gifts.ts', 'skillGifts');
  const fields = value('content/skill-fields.ts', 'skillFields');
  const offers = value('content/skill-offers.ts', 'skillOffers');
  const sets = value('content/skill-sets.ts', 'skillSets');
  const transfers = value('content/skill-transfers.ts', 'skillTransfers');
  const intercepts = value('content/skill-intercepts.ts', 'skillIntercepts');
  const challenges = value('content/skill-challenges.ts', 'skillChallenges');
  const histories = value('content/skill-history.ts', 'skillHistory');
  const events = value('content/skill-events.ts', 'skillEvents');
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
    for (const skill of hero.skills) for (const [index, id] of skill.dslRuleIds.entries()) {
      if ((skill.dslRuleSchemas?.[index] ?? skill.dslSchema) === 3) {
        const refund = refundPrograms.find(a => a.id === id);
        if (refund) {
          const {key,versionKey,refundRule:at} = refund;
          if (key !== skill.key || versionKey !== hero.versionKey) throw new Error('Foreign discard grant ' + id);
          const names = ['announce','ask','completeBatch','oneDiscard','recipientCredit','discardRefund','reopenDebt'];
          if (at !== 'afterDiscard') throw new Error('Unsupported discard grant ' + id);
          if (refund.settle[1]?.[0] === 'draw') names.push('rewardAfterReturn','draw');
          const handlers = ['completeBatch','oneDiscard','reply','discardRefund','refundView'];
          if (names.some(n => !atomicNames.has(n))) throw new Error('Unknown discard grant ' + id);
          const module = source('engine/atomic/refunds.ts');
          const dispatchers = handlers.map(name => {
            const fn = module.statements.find(n => ts.isFunctionDeclaration(n) && n.name?.text === name && n.body?.statements.length);
            if (!fn) throw new Error('Missing discard grant handler ' + name);
            return {...location(root,fn),function:name};
          });
          if (!evidence.has(key)) evidence.set(key, []);
          evidence.get(key).push({id,point:at,operations:names.sort(),origin:'content/skill-refunds.ts',
            dispatcher:dispatchers[0],continuations:dispatchers.slice(1)});
          continue;
        }
        const counter = counterPrograms.find(a => a.id === id);
        if (counter) {
          const {key,versionKey,counterRule:at} = counter;
          if (key !== skill.key || versionKey !== hero.versionKey) throw new Error('Foreign damage response ' + id);
          const names = ['announce','ask','bindDamage','resumeReaction','chooseReaction','blindHand','discardReaction','sourceDamage'];
          if (at !== 'afterDamage') throw new Error('Unsupported counter ' + id);
          if (counter.follow.length) names.push('followOnce');
          for (const [first] of counter.follow) names.push(first === 'damage' ? 'guardHands' : 'paidColour');
          const handlers = ['bindDamage','queueReaction','resumeReaction','chooseReaction','discardOptions',
            'blindHand','discardReaction','sourceDamage','afterHit'];
          if (names.some(n => !atomicNames.has(n))) throw new Error('Unknown damage operation ' + id);
          const dispatchers = handlers.map(name => {
            const module = source(name === 'blindHand' ? 'engine/atomic/sampling.ts' : 'engine/atomic/counters.ts');
            const fn = module.statements.find(n => ts.isFunctionDeclaration(n) && n.name?.text === name && n.body?.statements.length);
            if (!fn) throw new Error('Missing damage response handler ' + name);
            return {...location(root,fn),function:name};
          });
          if (!evidence.has(key)) evidence.set(key, []);
          evidence.get(key).push({id,point:at,operations:names.sort(),origin:'content/skill-counters.ts',
            dispatcher:dispatchers[0],continuations:dispatchers.slice(1)});
          continue;
        }
        const stock = stockPrograms.find(a => a.id === id);
        if (stock) {
          const {key,versionKey,at} = stock;
          if (key !== skill.key || versionKey !== hero.versionKey) throw new Error('Foreign pile search ' + id);
          const names = ['announce','sampleStock','extractStock','restoreSkipped'];
          const handlers = ['stockActions','search','sampleStock','extractStock','restoreSkipped'];
          if (stock.stockRule === 'exchange') {
            names.push('finishPlay','exchangePrice','stockSupply','spendLimit','turnLimit');
            handlers.push('exchangePrice','finishExchange','applyLimit');
          } else if (stock.stockRule === 'gather') {
            names.push('selectCards','payCards','otherGroups','trackMaterials','repeatOnUse','ask');
            handlers.push('gatherCosts','askGather','runStock','payGather','trackMaterials','reopen');
          } else throw new Error('Unsupported pile search ' + id);
          if (names.some(n => !atomicNames.has(n))) throw new Error('Unknown pile operation ' + id);
          const stockModule = source('engine/atomic/stocks.ts'), pileModule = source('engine/atomic/pile.ts');
          const dispatchers = handlers.map(name => {
            const module = ['sampleStock','extractStock','restoreSkipped'].includes(name) ? pileModule : stockModule;
            const fn = module.statements.find(n => ts.isFunctionDeclaration(n) && n.name?.text === name && n.body?.statements.length);
            if (!fn) throw new Error('Missing pile search handler ' + name);
            return {...location(root,fn),function:name};
          });
          if (!evidence.has(key)) evidence.set(key, []);
          evidence.get(key).push({id,point:at,operations:names.sort(),origin:'content/skill-stocks.ts',
            dispatcher:dispatchers[0],continuations:dispatchers.slice(1)});
          continue;
        }
        const delay = delayPrograms.find(a => a.id === id);
        if (delay) {
          const {key,versionKey,at} = delay;
          if (key !== skill.key || versionKey !== hero.versionKey) throw new Error('Foreign delayed trick program ' + id);
          const names = ['ask','announce'];
          let handlers,ledger;
          if (delay.delayRule === 'reuse') {
            names.push('discardOrigin','reserveDiscard','deferDiscards','availableDelay','selectTargets',
              'reclaimMaterial','delayConversion','trackPlacement');
            handlers = ['observeDelay','reuseTargets','eligibleTargets','deferDiscards','reclaimMaterial','delayConversion'];
            ledger = ['reserveDiscard','removeOffer','trackPlacement'];
          } else if (delay.delayRule === 'clear') {
            names.push('judgeOpening','reachableDelays','clearDelay','selectCards','virtualUse','trackDamage','rewardMiss','draw');
            handlers = ['openClearing','reachableDelays','clearDelay','launchAfterClear','finishClear'];
            ledger = ['trackDamage','settleMiss'];
          } else throw new Error('Unsupported delayed trick program ' + id);
          if (names.some(n => !atomicNames.has(n))) throw new Error('Unknown delayed trick operation ' + id);
          const dispatchers = [...handlers,'runDelay',...ledger].map(name => {
            const module = source(ledger.includes(name)?'engine/atomic/delay-ledger.ts':'engine/atomic/delays.ts');
            const fn = module.statements.find(n => ts.isFunctionDeclaration(n) && n.name?.text === name && n.body?.statements.length);
            if (!fn) throw new Error('Missing delayed trick handler ' + name);
            return {...location(root,fn),function:name};
          });
          if (!evidence.has(key)) evidence.set(key, []);
          evidence.get(key).push({id,point:at,operations:[...new Set(names)].sort(),origin:'content/skill-delays.ts',
            dispatcher:dispatchers[0],continuations:dispatchers.slice(1)});
          continue;
        }
        const judgment = judgmentPrograms.find(a => a.id === id);
        if (judgment) {
          const {key,versionKey,at} = judgment;
          if (key !== skill.key || versionKey !== hero.versionKey) throw new Error('Foreign judgment program ' + id);
          const names = ['ask','draw','announce'];
          let handlers,ledger;
          if (judgment.judgmentRule === 'paid') {
            names.push('recordFamily','unusedFamily','selectCards','payCards','selectTargets','woundedSeat','openJudgment',
              'replaceJudgment','finalColor','drawJudgment','excludeSeat','turnOnFailure');
            handlers = ['activateTrial','recordFamily','trialCosts','trialTargets','payForTrial','resolveTrial','turnOnFailure'];
            ledger = ['openJudgment','revealJudgment','replaceJudgment','finishJudgment','settleJudgmentDraw'];
          } else if (judgment.judgmentRule === 'orientation') {
            names.push('orientationEvent','reserveStatus','consumeStatus','grantStatusDraw');
            handlers = ['observeJudgment','validTicket','answerStatus'];
            ledger = ['reserveStatus','consumeStatus','grantStatusDraw'];
          } else throw new Error('Unsupported judgment program ' + id);
          if (names.some(n => !atomicNames.has(n))) throw new Error('Unknown judgment operation ' + id);
          const dispatchers = [...handlers,'runJudgment',...ledger].map(name => {
            const module = source(ledger.includes(name)?'engine/atomic/judgment-ledger.ts':'engine/atomic/judgments.ts');
            const fn = module.statements.find(n => ts.isFunctionDeclaration(n) && n.name?.text === name && n.body?.statements.length);
            if (!fn) throw new Error('Missing judgment handler ' + name);
            return {...location(root,fn),function:name};
          });
          if (!evidence.has(key)) evidence.set(key, []);
          evidence.get(key).push({id,point:at,operations:[...new Set(names)].sort(),origin:'content/skill-judgments.ts',
            dispatcher:dispatchers[0],continuations:dispatchers.slice(1)});
          continue;
        }
        const suit = suitPrograms.find(a => a.id === id);
        if (suit) {
          const {key,versionKey,at} = suit;
          if (key !== skill.key || versionKey !== hero.versionKey) throw new Error('Foreign suit program ' + id);
          const names = ['ask','announce'];
          const handlers = ['runSuit'];
          if (suit.suitRule === 'distinct') {
            names.push('phaseScraps','distinctSuits',...suit.options.map(o=>o[0]));
            handlers.unshift('phaseScraps','rewardReady','finishScraps','chooseBenefit');
          } else if (suit.suitRule === 'payment') {
            names.push('selectTargets','unusedTarget','discardFromHand','blockSuit','penalizeSuit','loseHp','playableHand');
            handlers.unshift('startPayment','paymentTargets','paySuit','discardFromHand','blockSuit','suitForbidden');
          } else throw new Error('Unsupported suit program ' + id);
          if (names.some(n => !atomicNames.has(n))) throw new Error('Unknown suit operation ' + id);
          const module = source('engine/atomic/suits.ts');
          const dispatchers = handlers.map(name => {
            const fn = module.statements.find(n => ts.isFunctionDeclaration(n) && n.name?.text === name && n.body?.statements.length);
            if (!fn) throw new Error('Missing suit handler ' + name);
            return {...location(root,fn),function:name};
          });
          if (!evidence.has(key)) evidence.set(key, []);
          evidence.get(key).push({id,point:at,operations:[...new Set(names)].sort(),origin:'content/skill-suits.ts',
            dispatcher:dispatchers[0],continuations:dispatchers.slice(1)});
          continue;
        }
        const claim = claimPrograms.find(a => a.id === id);
        if (claim) {
          const {key,versionKey,at} = claim;
          if (key !== skill.key || versionKey !== hero.versionKey) throw new Error('Foreign claim program ' + id);
          const names = ['ask','announce'];
          const handlers = ['runClaim'];
          if (claim.claimKind === 'reclaim') {
            names.push('openMeter','issueTicket','consumeTicket','recoverMaterial','drawInterval','draw','debitMeter');
            handlers.unshift('openMeters','issueTicket','queueReclaim','claimMaterials','consumeTicket');
          } else if (claim.claimKind === 'contrast') {
            names.push('priceSuits','payCards','selectTargets','inspectSuit','comparePaid','damage','creditMeter');
            handlers.unshift('offerComparison','compareSuits','discardGroup');
          } else if (claim.claimKind === 'redirect') {
            names.push('selectTargets','factionDelegate','redirectHit','roundLock');
            handlers.unshift('offerDelegate','delegateHit');
          } else throw new Error('Unsupported claim ' + id);
          if (names.some(n => !atomicNames.has(n))) throw new Error('Unknown claim operation ' + id);
          const module = source('engine/atomic/claims.ts');
          const dispatchers = handlers.map(name => {
            const fn = module.statements.find(n => ts.isFunctionDeclaration(n) && n.name?.text === name && n.body?.statements.length);
            if (!fn) throw new Error('Missing claim handler ' + name);
            return {...location(root,fn),function:name};
          });
          if (!evidence.has(key)) evidence.set(key, []);
          evidence.get(key).push({id,point:at,operations:[...new Set(names)].sort(),origin:'content/skill-claims.ts',
            dispatcher:dispatchers[0],continuations:dispatchers.slice(1)});
          continue;
        }
        const phase = phasePrograms.find(a => a.id === id);
        if (phase) {
          const {key,versionKey,at} = phase;
          if (key !== skill.key || versionKey !== hero.versionKey) throw new Error('Foreign phase program ' + id);
          const names = ['ask','announce'];
          const handlers = ['runPhaseCost'];
          if (phase.phaseCost === 'exchange') {
            names.push('phaseSubset','skipUnion','overlapCost','selectTargets','nextOpponent','orderedAttack');
            handlers.unshift('offerPhasePlan','buyPhases','nextAttack','commitAttack');
          } else if (phase.phaseCost === 'settle') {
            names.push('turnDamage','healthThreshold','heal','restoreStatus');
            handlers.unshift('countDealt','offerSettlement','settleTurn');
          } else throw new Error('Unsupported phase program ' + id);
          if (names.some(n => !atomicNames.has(n))) throw new Error('Unknown phase operation ' + id);
          const module = source('engine/atomic/phase-costs.ts');
          const dispatchers = handlers.map(name => {
            const fn = module.statements.find(n => ts.isFunctionDeclaration(n) && n.name?.text === name && n.body?.statements.length);
            if (!fn) throw new Error('Missing phase handler ' + name);
            return {...location(root,fn),function:name};
          });
          if (!evidence.has(key)) evidence.set(key, []);
          evidence.get(key).push({id,point:at,operations:[...new Set(names)].sort(),origin:'content/skill-phase-costs.ts',
            dispatcher:dispatchers[0],continuations:dispatchers.slice(1)});
          continue;
        }
        const collection = collections.find(a => a.id === id);
        if (collection) {
          const {key,versionKey,at} = collection;
          if (key !== skill.key || versionKey !== hero.versionKey) throw new Error('Foreign collection program ' + id);
          const names = ['announce'];
          const handlers = ['runCollection'];
          if (collection.collection === 'visit') {
            names.push('ask','selectTargets','visitSeats','selectCards','revealOne','routeBySuit','exemptHeld');
            handlers.unshift('openVisit','nextVisit','revealCard');
          } else if (collection.collection === 'discount') {
            names.push('draw','countExits','discountPrice','selectCards','payCards','absentFamily','distanceScope','offerAttack');
            handlers.unshift('startDiscount','collectPrice','offerAttack');
          } else throw new Error('Unsupported collection ' + id);
          if (names.some(n => !atomicNames.has(n))) throw new Error('Unknown collection operation ' + id);
          const module = source('engine/atomic/collections.ts');
          const dispatchers = handlers.map(name => {
            const fn = module.statements.find(n => ts.isFunctionDeclaration(n) && n.name?.text === name && n.body?.statements.length);
            if (!fn) throw new Error('Missing collection handler ' + name);
            return {...location(root,fn),function:name};
          });
          if (!evidence.has(key)) evidence.set(key, []);
          evidence.get(key).push({id,point:at,operations:[...new Set(names)].sort(),origin:'content/skill-collections.ts',
            dispatcher:dispatchers[0],continuations:dispatchers.slice(1)});
          continue;
        }
        const sequence = sequences.find(a => a.id === id);
        if (sequence) {
          const {key,versionKey,at} = sequence;
          if (key !== skill.key || versionKey !== hero.versionKey) throw new Error('Foreign sequence program ' + id);
          const names = ['announce'];
          const handlers = ['announce'];
          if (sequence.sequence === 'intervention') {
            names.push('ask','selectTargets','reserveRound','excludeParticipants','draw','selectCards','payCards','completeSuits','rescueUse');
            handlers.unshift('offerIntervention','runSequence','startPayment','continuePayment');
          } else if (sequence.sequence === 'repeat') {
            names.push('rememberFaces','ask','declareHand','replayPosition','restoreDepth');
            handlers.unshift('recordName','atEnd','runSequence','repeatChoices','useName');
          } else throw new Error('Unsupported sequence ' + id);
          if (names.some(n => !atomicNames.has(n))) throw new Error('Unknown sequence operation ' + id);
          const module = source('engine/atomic/sequences.ts');
          const dispatchers = handlers.map(name => {
            const fn = module.statements.find(n => ts.isFunctionDeclaration(n) && n.name?.text === name && n.body?.statements.length);
            if (!fn) throw new Error('Missing sequence handler ' + name);
            return {...location(root,fn),function:name};
          });
          if (!evidence.has(key)) evidence.set(key, []);
          evidence.get(key).push({id,point:at,operations:[...new Set(names)].sort(),origin:'content/skill-sequences.ts',
            dispatcher:dispatchers[0],continuations:dispatchers.slice(1)});
          continue;
        }
        const decision = decisions.find(a => a.id === id);
        if (decision) {
          const {key,versionKey,at} = decision;
          if (key !== skill.key || versionKey !== hero.versionKey) throw new Error('Foreign decision program ' + id);
          const names = ['announce'];
          const handlers = ['announce'];
          if (decision.decision === 'matrix') {
            names.push('ask','sealedMatrix','selectTargets','usageFlag');
            const kinds = new Set(decision.cells.flatMap(row => row.map(cell => cell[0])));
            if (kinds.has('damage')) names.push('assignDamage','damage','draw');
            if (kinds.has('obtain')) names.push('blindSource','take','returnLimit','giftCards');
            if (kinds.has('give')) names.push('deferDraw','giftCards');
            handlers.unshift('matrixMenu','resolveDecision','settleCell');
          } else if (decision.decision === 'face') {
            names.push('conditionalFace','singlePrinted');
            handlers.unshift('convertFace','recordFace');
          } else throw new Error('Unsupported decision ' + id);
          if (names.some(n => !atomicNames.has(n))) throw new Error('Unknown decision operation ' + id);
          const module = source('engine/atomic/decisions.ts');
          const dispatchers = handlers.map(name => {
            const fn = module.statements.find(n => ts.isFunctionDeclaration(n) && n.name?.text === name && n.body?.statements.length);
            if (!fn) throw new Error('Missing decision handler ' + name);
            return {...location(root,fn),function:name};
          });
          if (!evidence.has(key)) evidence.set(key, []);
          evidence.get(key).push({id,point:at,operations:[...new Set(names)].sort(),origin:'content/skill-decisions.ts',
            dispatcher:dispatchers[0],continuations:dispatchers.slice(1)});
          continue;
        }
        const strike = strikes.find(a => a.id === id);
        if (strike) {
          const {key,versionKey,at} = strike;
          if (key !== skill.key || versionKey !== hero.versionKey) throw new Error('Foreign strike program ' + id);
          const names = ['announce','ask','bindTarget'];
          const handlers = ['strikeTiming','bindTarget','publish','resolveStrikeChoice'];
          if (strike.strike === 'eachTarget') {
            names.push('sealPlan','counterPlan','silenceSeat','denyEvade');
            if (strike.plans.some(p => p.reward[0] === 'draw')) names.push('draw');
            if (strike.plans.some(p => p.reward[0] === 'obtain')) names.push('opaqueTake','take');
            handlers.push('planMenu','counterPlan','opaqueMenu');
          } else if (strike.strike === 'onlyTarget') {
            names.push('recordSuit','normalizeStrike','reserveReveal','matchBonus','denySuit','expireSuits');
            handlers.push('recordSuit','reserveReveal','denySuit','expireUse');
          } else throw new Error('Unsupported strike ' + id);
          if (names.some(n => !atomicNames.has(n))) throw new Error('Unknown strike operation ' + id);
          const module = source('engine/atomic/strikes.ts');
          const dispatchers = handlers.map(name => {
            const fn = module.statements.find(n => ts.isFunctionDeclaration(n) && n.name?.text === name && n.body?.statements.length);
            if (!fn) throw new Error('Missing strike handler ' + name);
            return {...location(root,fn),function:name};
          });
          if (!evidence.has(key)) evidence.set(key, []);
          evidence.get(key).push({id,point:at,operations:names.sort(),origin:'content/skill-strikes.ts',
            dispatcher:dispatchers[0],continuations:dispatchers.slice(1)});
          continue;
        }
        const staged = stages.find(a => a.id === id);
        if (staged) {
          const {key,versionKey,flow,at} = staged;
          if (key !== skill.key || versionKey !== hero.versionKey) throw new Error('Foreign staged program ' + id);
          const clauses = {
            deferred: ['revealCard bookmarkCard carryToPlay selectCards compareRanks payCards take searchRank adjustRank printedOffset scopeTarget',
              'stagedPhase bookmarkPhase revealOwned watchBookmark openDuel resolveDuel awardRank'],
            equip: ['slotQueue installNext resumeQueue','installMenu activeInstall reserveSlots installNext'],
            extend: ['selectCards payCards paidRadius captureFirst primaryVictim spendAim settleHit draw',
              'stagedPhase offerPrice payRadius expandUse captureUse aims settleUse']
          };
          const [ops,fns] = clauses[flow];
          const names = ['announce','ask',...ops.split(' ')];
          if (names.some(n => !atomicNames.has(n))) throw new Error('Unknown staged operation ' + id);
          const module = source('engine/atomic/staged.ts');
          const dispatchers = [...fns.split(' '),'menu','publish','runStaged'].map(name => {
            const fn = module.statements.find(n => ts.isFunctionDeclaration(n) && n.name?.text === name && n.body?.statements.length);
            if (!fn) throw new Error('Missing stage handler ' + name);
            return {...location(root,fn),function:name};
          });
          if (!evidence.has(key)) evidence.set(key, []);
          evidence.get(key).push({id,point:at,operations:names.sort(),origin:'content/skill-staged.ts',
            dispatcher:dispatchers[0],continuations:dispatchers.slice(1)});
          continue;
        }
        const progress = progressions.find(a => a.id === id);
        if (progress) {
          const {key,versionKey,watch,grant,revoke} = progress;
          if (key !== skill.key || versionKey !== hero.versionKey) throw new Error('Foreign progression ' + id);
          const clauses = {
            healed: ['ask draw trackRecipient actualRecovery','recordRecovery rewardWindow runProgress'],
            conversion: ['selectCards materialSets conversionTag maskSecondary countPayment','conversionForms countPayment'],
            prepare: grant ? ['livingRecipient raiseCap heal grantAndRevoke eachGearExit ask draw','prepareProgress countExits ownsGrant rewardWindow runProgress'] :
              ['testProgress overridePrice','prepareProgress conversionForms']
          };
          const [ops,fns] = clauses[watch];
          const names = ['announce',...ops.split(' ')];
          if (names.some(n => !atomicNames.has(n))) throw new Error('Unknown progression operation ' + id);
          const module = source('engine/atomic/progress.ts');
          const dispatcher = name => {
            const fn = module.statements.find(n => ts.isFunctionDeclaration(n) && n.name?.text === name && n.body?.statements.length);
            if (!fn) throw new Error('Missing progression dispatcher ' + name);
            return {...location(root,fn),function:name};
          };
          const dispatchers = [...fns.split(' '),'startProgress','publish'].map(dispatcher);
          if (grant) {
            const edges = skills.grants.filter(r => r.key === grant.key && r.requiresSpent === key && r.revoke === revoke);
            if (edges.length !== 1 || evidence.has(grant.key) || progress.require[2] !== revoke)
              throw new Error('Unlicensed progression ' + grant.key);
            evidence.set(grant.key,[{id,point:grant.watch,requiresSpent:key,operations:['announce','ask','draw','eachGearExit'],
              origin:'content/skill-progress.ts',dispatcher:dispatcher('countExits'),
              continuations:['ownsGrant','rewardWindow','runProgress','publish'].map(dispatcher)}]);
          }
          if (!evidence.has(key)) evidence.set(key, []);
          evidence.get(key).push({id,point:watch,operations:names.sort(),origin:'content/skill-progress.ts',
            dispatcher:dispatchers[0],continuations:dispatchers.slice(1)});
          continue;
        }
        const reserve = reserves.find(a => a.id === id);
        if (reserve) {
          const {key,versionKey,trigger} = reserve;
          if (key !== skill.key || versionKey !== hero.versionKey) throw new Error('Foreign reserve ' + id);
          const clauses = {
            closing: ['selectCards deposit recordName cancelTargets draw','offerRecord onCommit matchRecord recordChoice cancelTargets'],
            afterDamage: ['compareHands draw selectCards payCards damage','offerBalance paymentPlan selectPrice'],
            beforeHit: ['inspectOptIn take suitException preventFrom','offerPrevention preview'],
            playStart: ['selectTargets deposit postAll claimOne returnOnDeath','postAtPlay postAll onSlashDamage claimable claimOne returnOnDeath release'],
            targeted: ['rankHands selectTargets draw','onTargeted ranking'],
            alternate: ['rankHands selectTargets selectCards giftCards alternate damage killCredit inspectOptIn watchPossession draw',
              'alternateActive alternateMenu creditHit alternateDamage preview watchPossession atTurnClose ranking']
          };
          const [ops,fns] = clauses[trigger];
          const names = ['ask','announce',...ops.split(' ')];
          if (names.some(n => !atomicNames.has(n))) throw new Error('Unknown reserve operation ' + id);
          const reserveModule = source('engine/atomic/reserves.ts');
          const dispatchers = [...fns.split(' '),'runReserve','announce'].map(name => {
            const module = name === 'release' ? source('engine/atomic/attachments.ts') : reserveModule;
            const fn = module.statements.find(n => ts.isFunctionDeclaration(n) && n.name?.text === name && n.body?.statements.length);
            if (!fn) throw new Error('Missing reserve dispatcher ' + name);
            return {...location(root,fn),function:name};
          });
          if (!evidence.has(key)) evidence.set(key, []);
          evidence.get(key).push({id,point:trigger,operations:names.sort(),origin:'content/skill-reserves.ts',
            dispatcher:dispatchers[0],continuations:dispatchers.slice(1)});
          continue;
        }
        const reaction = reactions.find(a => a.id === id);
        if (reaction) {
          const {key,versionKey,on} = reaction;
          if (key !== skill.key || versionKey !== hero.versionKey) throw new Error('Foreign reaction ' + id);
          const names = new Set(['ask','announce']);
          const functions = [];
          const outcome = op => {
            names.add('selectTargets');
            names.add(op[0] === 'discard' ? 'discardZone' : op[0]);
            if (op[0] === 'draw' && op[3]) names.add('linkedCount');
          };
          if (on === 'freshSuit') {
            names.add('firstSuit'); names.add('afterUse');
            for (const row of reaction.cases) outcome(row[3]);
            functions.push('recordSuit','offer','rows','resolve');
          } else if (on === 'opening') {
            names.add('linkSeat'); names.add('mirrorActual'); names.add('selectTargets');
            functions.push('linkAtOpening','healthReactions','reflect');
          } else if (on === 'injuredPoint') {
            names.add('nextPoint'); names.add('judge'); names.add('effectiveColor');
            outcome(reaction.red[2]); outcome(reaction.black[2]);
            functions.push('healthReactions','checkPoint','finishTest','offer','rows','resolve');
          } else if (on === 'targeted') {
            names.add('originalTargets'); names.add('cancelSelf'); names.add('draw');
            functions.push('watchTarget','pending');
          } else if (on === 'injured') {
            names.add('familyChoice'); names.add('restrictHand');
            functions.push('healthReactions','restrictSource','blockedMaterial');
          } else throw new Error('Unknown reaction ' + id);
          if ([...names].some(n => !atomicNames.has(n))) throw new Error('Unknown reaction operation ' + id);
          const module = source('engine/atomic/reactions.ts');
          const dispatchers = [...functions,'runReaction','announce'].map(name => {
            const fn = module.statements.find(n => ts.isFunctionDeclaration(n) && n.name?.text === name && n.body?.statements.length);
            if (!fn) throw new Error('Missing reaction dispatcher ' + name);
            return {...location(root,fn),function:name};
          });
          if (!evidence.has(key)) evidence.set(key, []);
          evidence.get(key).push({id,point:on,operations:[...names].sort(),origin:'content/skill-reactions.ts',
            dispatcher:dispatchers[0],continuations:dispatchers.slice(1)});
          continue;
        }
        const gift = gifts.find(a => a.id === id);
        if (gift) {
          const {key,versionKey,trigger,body,before,payment,reward,target} = gift;
          if (key !== skill.key || versionKey !== hero.versionKey) throw new Error('Foreign gift program ' + id);
          const names = new Set(['announce']);
          const functions = [];
          if (trigger === 'deal') {
            for (const [op] of body) names.add(op === 'draw' ? 'dealByCap' : 'limitByCap');
            functions.push('startingGifts');
          } else {
            names.add('ask'); names.add('selectCards');
            if (trigger === 'close') {
              for (const op of ['discardHistory','returnDiscard','mayUsePhysical']) names.add(op);
              functions.push('recordDiscard','returnGifts','returning','resume','uses');
            } else {
              names.add('selectTargets'); names.add('giftCards');
              if (trigger === 'phase') {
                names.add(before[0] === 'reveal' ? 'revealHand' : 'blindOrGear'); names.add('giveExact');
                functions.push('requestGift','respond','exchange');
              } else if (trigger === 'activate') {
                names.add('usageFlag');
                functions.push('activeGift','activateGift','action');
                if (target === 'inspectOther') {
                  for (const op of ['inspectHand','absentNames','distinctRefill']) names.add(op);
                  functions.push('inspection','offered');
                } else {
                  names.add(payment[0] === 'single' ? 'singleAttack' : 'rankSum');
                  functions.push('cardsMenu','commitGift');
                  if (reward[0] === 'trackUse') {
                    names.add('trackUse'); functions.push('followGifts','expireGifts');
                  } else names.add('heal');
                }
              } else throw new Error('Unknown gift trigger ' + id);
              functions.push('deliver');
            }
            functions.push('runGift');
          }
          if ([...names].some(n => !atomicNames.has(n))) throw new Error('Unknown gift operation ' + id);
          const module = source('engine/atomic/gifts.ts');
          const dispatchers = [...functions,'announce'].map(name => {
            const fn = module.statements.find(n => ts.isFunctionDeclaration(n) && n.name?.text === name && n.body?.statements.length);
            if (!fn) throw new Error('Missing gift dispatcher ' + name);
            return {...location(root,fn),function:name};
          });
          if (!evidence.has(key)) evidence.set(key, []);
          evidence.get(key).push({id,point:trigger,operations:[...names].sort(),origin:'content/skill-gifts.ts',
            dispatcher:dispatchers[0],continuations:dispatchers.slice(1)});
          continue;
        }
        const field = fields.find(a => a.id === id);
        if (field) {
          const {key,versionKey,form,listen,handBonus,release,reward,grant} = field;
          if (key !== skill.key || versionKey !== hero.versionKey) throw new Error('Foreign field ' + id);
          const names = new Set(['announce','ask']);
          const functions = [];
          if (form === 'collect') {
            names.add('deposit');
            if (handBonus) names.add('fieldLimit');
            if (listen[0] === 'evade') {
              names.add('afterEvade'); functions.push('observeCard','virtualEvade','collectAfterEvade');
            } else if (listen[0] === 'damagePoint') {
              for (const op of ['nextPoint','draw','selectCards']) names.add(op);
              functions.push('queuePoints','point');
            } else if (listen[0] === 'afterDamage') {
              names.add('upToPoints'); names.add('selectCards'); functions.push('damageField','select');
            } else if (listen[0] === 'playUse') {
              for (const op of ['targetsOther','selectTargets','sampleOwned']) names.add(op);
              functions.push('fieldAfterUse','tally','sample','selectField');
            } else throw new Error('Unknown field listener ' + id);
            functions.push('put');
            if (release) {
              names.add('releaseField'); names.add(release[4][0]);
              if (release[0] === 'prepare') { names.add('drawPer'); functions.push('releaseAll'); }
              else { names.add('selectCards'); functions.push('fieldWindow','releaseAllowance'); }
            }
          } else if (form === 'threshold') {
            for (const name of ['fieldThreshold','loseMaxHp','grantAction','selectCards','selectTargets','releaseField']) names.add(name);
            functions.push('scheduleThreshold','prepare','complete','activeField','activateField','useGrant');
            if (reward[0] === 'choose') { names.add('draw'); names.add('heal'); functions.push('reward'); }
            else { names.add('drawPer'); names.add('swapEqual'); functions.push('exchange'); }
            if (grant.limit === 'phase') names.add('usageFlag');
            if (grant.effect[0] === 'draw') { names.add('draw'); names.add('ifMoreHand'); names.add('damage'); }
            else names.add('discardBoard');
          } else throw new Error('Unknown field rule ' + id);
          if ([...names].some(n => !atomicNames.has(n))) throw new Error('Unknown field operation ' + id);
          const module = source('engine/atomic/fields.ts');
          // The derived key has no printed slot. Resolve it through an exact
          // source edge and its own executable menu and effect dispatchers.
          if (form === 'threshold') {
            const edges = skills.grants.filter(r => r.key === grant.key && r.requiresSpent === key && !r.revoke);
            if (edges.length !== 1 || evidence.has(grant.key)) throw new Error('Unlicensed field grant ' + grant.key);
            const operations = ['announce','ask','grantAction','selectCards','selectTargets','releaseField',
              ...grant.limit === 'phase' ? ['usageFlag'] : [],
              ...grant.effect[0] === 'draw' ? ['draw','ifMoreHand','damage'] : ['discardBoard']];
            if (operations.some(n => !names.has(n))) throw new Error('Unknown grant operation ' + grant.key);
            const paths = ['activeField','activateField','useGrant','runField','cue'].map(name => {
              const fn = module.statements.find(n => ts.isFunctionDeclaration(n) && n.name?.text === name && n.body?.statements.length);
              if (!fn) throw new Error('Missing grant dispatcher ' + name);
              return {...location(root,fn),function:name};
            });
            evidence.set(grant.key,[{id,point:'grantedAction',requiresSpent:key,operations:operations.sort(),
              origin:'content/skill-fields.ts',dispatcher:paths[0],continuations:paths.slice(1)}]);
          }
          const dispatchers = [...functions,'runField','cue'].map(name => {
            const file = ['put','selectField'].includes(name) ? source('engine/atomic/attachments.ts') : module;
            const fn = file.statements.find(n => ts.isFunctionDeclaration(n) && n.name?.text === name && n.body?.statements.length);
            if (!fn) throw new Error('Missing field dispatcher ' + name);
            return {...location(root,fn),function:name};
          });
          if (!evidence.has(key)) evidence.set(key, []);
          evidence.get(key).push({id,point:listen?.[0] ?? field.require[0],operations:[...names].sort(),origin:'content/skill-fields.ts',
            dispatcher:dispatchers[0],continuations:dispatchers.slice(1)});
          continue;
        }
        const offer = offers.find(a => a.id === id);
        if (offer) {
          const {key,versionKey,when,response,spend,limit,target,cases} = offer;
          if (key !== skill.key || versionKey !== hero.versionKey) throw new Error('Foreign offer ' + id);
          const names = new Set(['announce','ask','selectTargets','confirmAction']);
          if (limit === 'phase') names.add('usageFlag');
          if (spend === 'hp') names.add('loseHp');
          else if (spend !== 'none') { names.add('selectCards'); names.add(spend === 'show' ? 'revealCard' : 'payCards'); }
          if (target === 'woundedSet') names.add('seatOrder');
          if (response !== 'none') names.add(response === 'inspect' ? 'inspectHand' : response === 'equipment' ? 'equipmentReply' : response);
          for (const [guard,...ops] of cases) {
            if (guard !== 'always') names.add(guard === 'higherHp' ? 'postPriceHigher' : guard);
            for (const [op] of ops) names.add(op === 'virtual' ? 'virtualUse' : op === 'turnOver' ? 'turnTarget' : op);
          }
          if (!cases.length || [...names].some(n => !atomicNames.has(n))) throw new Error('Unknown offer operation ' + id);
          const module = source('engine/atomic/offers.ts');
          const functions = when === 'action' ? ['activeOffers','activateOffer','choose','pay'] :
            when === 'afterDamage' ? ['damageOffer','showPrice'] :
            when === 'ownerEnd' ? ['resumeOffer','group'] : ['queueEndOffers','openEnd','pay'];
          if (response === 'inspect') functions.push('resumeOffer');
          if (response === 'otherFamily') functions.push('requestFamily','familyMenu','answerFamily');
          if (response === 'equipment' || response === 'forceOwned') functions.push('ask','replyCards');
          const dispatchers = [...functions,'runOffer','settle'].map(name => {
            const fn = module.statements.find(n => ts.isFunctionDeclaration(n) && n.name?.text === name && n.body?.statements.length);
            if (!fn) throw new Error('Missing offer dispatcher ' + name);
            return {...location(root,fn),function:name};
          });
          if (!evidence.has(key)) evidence.set(key, []);
          evidence.get(key).push({id,point:when,operations:[...names].sort(),origin:'content/skill-offers.ts',
            dispatcher:dispatchers[0],continuations:dispatchers.slice(1)});
          continue;
        }
        const group = sets.find(a => a.id === id);
        if (group) {
          const {key, versionKey, form, body} = group;
          if (key !== skill.key || versionKey !== hero.versionKey) throw new Error('Foreign selection ' + id);
          const names = new Set(['announce']);
          if (form === 'activate') {
            names.add('confirmAction'); names.add('ask');
            if (group.price) { names.add('selectCards'); names.add('payCards'); }
            if (group.seats) { names.add('selectTargets'); names.add('seatOrder'); }
            if (typeof group.cue !== 'string') names.add('priceColor');
            for (const [op, arg, arg2] of body) {
              if (op === 'each') names.add(arg);
              else if (op === 'resetEach') arg.forEach(f => names.add(f));
              else { names.add(op); if (op === 'priceColor') names.add(arg2); }
            }
          } else if (form === 'rankUse') {
            names.add('rememberRank');
            for (const [op, edit] of body) { names.add(op); if (op === 'divisor') names.add(edit); }
          } else if (form === 'close') {
            for (const op of ['ask','ifHandBelow','draw','giftCards','returnEqual','selectCards']) names.add(op);
          } else throw new Error('Unknown set subscription ' + form);
          if (!body.length || [...names].some(n => !atomicNames.has(n))) throw new Error('Unknown selection operation ' + id);
          const module = source('engine/atomic/sets.ts');
          const functions = form === 'activate' ? ['activeSets','selectSet','runSet','commitSet'] :
            form === 'rankUse' ? ['rankFree','recordRank','accountRank'] : ['offerExchange','runSet'];
          const dispatchers = functions.map(name => {
            const fn = module.statements.find(n => ts.isFunctionDeclaration(n) && n.name?.text === name && n.body?.statements.length);
            if (!fn) throw new Error('Missing set dispatcher ' + name);
            return {...location(root,fn),function:name};
          });
          if (!evidence.has(key)) evidence.set(key, []);
          evidence.get(key).push({id,point:form,operations:[...names].sort(),origin:'content/skill-sets.ts',
            dispatcher:dispatchers[0],continuations:dispatchers.slice(1)});
          continue;
        }
        const transfer = transfers.find(a => a.id === id);
        if (transfer) {
          const {key, versionKey, trigger, branches} = transfer;
          if (key !== skill.key || versionKey !== hero.versionKey) throw new Error('Foreign transfer ' + id);
          const names = new Set(['ask',trigger === 'targeted' ? 'targetRadius' : 'captureUse']);
          for (const branch of branches) for (const [op] of branch.body) {
            names.add(op);
            if (op === 'giveOther' || op === 'followAttack') names.add('selectCards');
            if (op === 'giveOther') names.add('giftCards');
          }
          if (!branches.length || [...names].some(n => !atomicNames.has(n))) throw new Error('Unknown transfer operation ' + id);
          const module = source('engine/atomic/transfers.ts');
          const functions = trigger === 'targeted' ? ['targetedGifts','offersGift','runTransfer','runGift'] :
            trigger === 'useEnd' ? ['startCaptures','openCapture','recordTarget','recordDefense','runTransfer','assign'] :
            ['lastPhysicalReply','runTransfer','assign','followups'];
          const dispatchers = functions.map(name => {
            const fn = module.statements.find(n => ts.isFunctionDeclaration(n) && n.name?.text === name && n.body?.statements.length);
            if (!fn) throw new Error('Missing transfer dispatcher ' + name);
            return {...location(root,fn),function:name};
          });
          if (!evidence.has(key)) evidence.set(key, []);
          evidence.get(key).push({id,point:trigger,operations:[...names].sort(),origin:'content/skill-transfers.ts',
            dispatcher:dispatchers[0],continuations:dispatchers.slice(1)});
          continue;
        }
        const intercept = intercepts.find(a => a.id === id);
        if (intercept) {
          const {key, versionKey, timing, body} = intercept;
          if (key !== skill.key || versionKey !== hero.versionKey) throw new Error('Foreign intercept ' + id);
          const names = new Set(timing === 'distance' ? [] : ['ask']);
          let functions;
          if (timing === 'distance' || timing === 'prepare') {
            for (const [op] of body) names.add(op);
            functions = timing === 'distance' ? ['distanceCredit','distanceCue'] : ['offerGate','runGate','materialsAllowed'];
          } else {
            names.add('hitGuard'); names.add(body[0]);
            functions = ['offerImpact','runImpact','hitGuard'];
            if (body[0] === 'payOr') {
              names.add('selectCards');
              for (const [op] of [...body[6],...body[7]]) names.add(op);
              functions.push('quoteHit','settleBill');
            } else if (body[0] === 'judge') {
              names.add('announce'); names.add(body[3][0]); functions.push('finishImpact');
            } else throw new Error('Unknown intercept branch ' + id);
          }
          if (!body.length || [...names].some(n => !atomicNames.has(n))) throw new Error('Unknown intercept operation ' + id);
          const module = source('engine/atomic/intercepts.ts');
          const dispatchers = functions.map(name => {
            const fn = module.statements.find(n => ts.isFunctionDeclaration(n) && n.name?.text === name && n.body?.statements.length);
            if (!fn) throw new Error('Missing intercept dispatcher ' + name);
            return {...location(root,fn),function:name};
          });
          if (!evidence.has(key)) evidence.set(key, []);
          evidence.get(key).push({id,point:timing,operations:[...names].sort(),origin:'content/skill-intercepts.ts',
            dispatcher:dispatchers[0],continuations:dispatchers.slice(1)});
          continue;
        }
        const challenge = challenges.find(a => a.id === id);
        if (challenge) {
          if (challenge.key !== skill.key || challenge.versionKey !== hero.versionKey) throw new Error('Foreign challenge ' + id);
          const names = new Set(['selectTargets','announce','mark',...challenge.filters]);
          for (const price of challenge.prices) if (price[0] !== 'free') names.add(price[0] === 'hp' ? 'loseHp' : 'payCards');
          if (challenge.compare) for (const n of ['selectCards','revealCard','compareRanks','payCards']) names.add(n);
          for (const [,ops] of challenge.body) for (const op of ops) {
            names.add(op[0]);
            if (op[0] === 'chooseInRange') for (const hit of op[3]) names.add(hit[0]);
          }
          if (!challenge.body.length || [...names].some(n => !atomicNames.has(n))) throw new Error('Unknown challenge operation ' + id);
          const module = source('engine/atomic/challenges.ts');
          const functions = ['challengeActions','challengeMenu','runChallenge','resolve'];
          if (names.has('preventFrom')) functions.push('preventFrom','closeWards');
          const dispatchers = functions.map(name => {
            const fn = module.statements.find(n => ts.isFunctionDeclaration(n) && n.name?.text === name && n.body?.statements.length);
            if (!fn) throw new Error('Missing challenge dispatcher ' + name);
            return {...location(root,fn),function:name};
          });
          if (!evidence.has(skill.key)) evidence.set(skill.key, []);
          evidence.get(skill.key).push({id,point:challenge.timing,operations:[...names].sort(),origin:'content/skill-challenges.ts',
            dispatcher:dispatchers[0],continuations:dispatchers.slice(1)});
          continue;
        }
        const history = histories.find(a => a.id === id);
        if (history) {
          if (history.key !== skill.key || history.versionKey !== hero.versionKey) throw new Error('Foreign history ' + id);
          const names = new Set(['countUse','announce']);
          for (const op of history.body) {
            names.add(op[0]);
            if (op[0] === 'onCount' || op[0] === 'atClose') names.add(op[2][0]);
            if (op[0] === 'allNear') names.add(op[1][0]);
          }
          if (!history.body.length || [...names].some(n => !atomicNames.has(n))) throw new Error('Unknown history operation ' + id);
          const module = source('engine/atomic/history.ts');
          const functions = {commit:['editCommitted','publishCommitted'],published:['observePublished','closeHistory'],
            use:['observeUse','distanceReduction','nearEffects']}[history.listen];
          const dispatchers = functions.map(name => {
            const fn = module.statements.find(n => ts.isFunctionDeclaration(n) && n.name?.text === name && n.body?.statements.length);
            if (!fn) throw new Error('Missing history dispatcher ' + name);
            return {...location(root, fn), function:name};
          });
          if (!evidence.has(skill.key)) evidence.set(skill.key, []);
          evidence.get(skill.key).push({id,point:history.listen,operations:[...names].sort(),origin:'content/skill-history.ts',
            dispatcher:dispatchers[0],continuations:dispatchers.slice(1)});
          continue;
        }
        const trigger = events.find(a => a.id === id);
        if (trigger) {
          if (trigger.key !== skill.key || trigger.versionKey !== hero.versionKey)
            throw new Error('Missing or foreign event ' + id);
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
          if (!names.size || [...names].some(name => !atomicNames.has(name))) throw new Error('Unknown event operation ' + id);
          const tracked = names.has('recordChoice');
          const module = source(tracked ? 'engine/atomic/records.ts' : 'engine/atomic/events.ts');
          const functions = tracked ? {
            actualDamage:['recordDamage','damageChoice','recordedReply'],
            discardLoss:['recordLoss','endChoices','recordedReply'],
            closing:['endChoices','recordedReply','orderBoundary','settleOrder'],
          }[trigger.body[0][1]] : ['startEvent'];
          const dispatchers = functions.map(name => {
            const fn = module.statements.find(n => ts.isFunctionDeclaration(n) && n.name?.text === name && n.body?.statements.length);
            if (!fn) throw new Error('Missing event dispatcher ' + name);
            return {...location(root,fn),function:name};
          });
          if (!evidence.has(skill.key)) evidence.set(skill.key, []);
          evidence.get(skill.key).push({id, point:trigger.point, operations:[...names].sort(),
            origin:'content/skill-events.ts', dispatcher:dispatchers[0],...(tracked ? {continuations:dispatchers.slice(1)} : {})});
          continue;
        }
        const action = actions.find(a => a.id === id);
        if (action) {
          if (action.key !== skill.key || action.versionKey !== hero.versionKey || action.order === 'equipment')
            throw new Error('Missing or foreign action ' + id);
          const names = new Set(['confirmAction']);
          if (action.cards.max) names.add('selectCards');
          if (action.targets.count) names.add('selectTargets');
          if (action.cards.pay !== 'none') names.add(({give:'giftCards', discard:'payCards', store:'store'})[action.cards.pay]);
          function collect(body) {
            for (const op of body) {
              names.add(op[0]);
              if (op[0] === 'progress' || op[0] === 'differentSuit') collect(op[2]);
            }
          }
          collect(action.body);
          if ([...names].some(name => !atomicNames.has(name))) throw new Error('Unknown action operation ' + id);
          const module = source('engine/atomic/actions.ts');
          const dispatcher = module.statements.find(n => ts.isFunctionDeclaration(n) &&
            n.name?.text === 'selectAction' && n.body?.statements.length);
          if (!dispatcher) throw new Error('Missing action dispatcher');
          if (!evidence.has(skill.key)) evidence.set(skill.key, []);
          evidence.get(skill.key).push({id, point:action.timing, operations:[...names].sort(),
            origin:'content/skill-actions.ts', dispatcher:{...location(root,dispatcher),function:'selectAction'}});
          continue;
        }
        const hit = queries.filter(row => row.id === id);
        const row = hit[0];
        if (hit.length !== 1 || row.key !== skill.key || row.versionKey !== hero.versionKey || !atomicNames.has(row.point))
          throw new Error('Missing or foreign query ' + id);
        const module = source('engine/atomic/queries.ts');
        const dispatch = module.statements.find(n => ts.isFunctionDeclaration(n) &&
          n.name?.text === 'querySkills' && n.body?.statements.length);
        if (!dispatch) throw new Error('Missing query dispatcher');
        if (!evidence.has(skill.key)) evidence.set(skill.key, []);
        evidence.get(skill.key).push({id, point:row.point, operations:[row.point], origin:'content/skill-queries.ts',
          dispatcher:{...location(root,dispatch),function:'querySkills'}});
        continue;
      }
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
    if (!!rule.replace === !!rule.body) throw new Error('Expected one laboratory program or modifier '+rule.id);
    const key = rule.bindTo.skill?.name ?? rule.title;
    if (rule.bindTo.general && !skills.training.some(row =>
      row.name === rule.bindTo.general.name && row.skills.includes(key))) throw new Error('Invalid lab rule ' + rule.id);
    if (!skills.keys.has(key)) throw new Error('Unknown laboratory skill ' + key);
    const names = new Set();
    if (rule.replace) names.add('modifier');
    else operations(rule.body, names);
    installed(key, rule.id, rule.point, names, 'standard/lab.ts');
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
