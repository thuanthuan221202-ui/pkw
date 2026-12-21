// Phase 3: Complete 47-Pet Data-Driven Skill Engine
// Audited against pet_configs.json (all 47 skill pets), global-metadata.dat (46 activeSkill* methods + 12 dataSkill*),
// and real captured online SFS2X responses (online_battle_full_capture.log).

const ELEMENT_COUNTER = {
  f: 'm', // Hỏa > Kim
  m: 'e', // Kim > Mộc (e = Mộc / Emerald/Leaf in pet_configs.json)
  e: 'g', // Mộc > Thổ (g = Thổ / Ground/Rock in pet_configs.json)
  g: 'w', // Thổ > Thủy
  w: 'f', // Thủy > Hỏa
};

// Batch 1-4 exact skill mode classification across all 47 skill pets:
// 1. Direct / Sub-card / Swap-trigger skills (NO board clear on ActiveCard: active_diamond=false, no l_dd!)
// Note: 3025 GL Four & 3033 GL Hagi send t_card=0 and do NOT clear board on click (avoids board desync!)
const DIRECT_SKILL_PETS = new Set([
  84, 146, 193, 196, 248, 320, 355, 383, 403, 801, 1125, 1128,
  2005, 2301, 3010, 3011, 3013, 3025, 3033,
]); // NOTE: 3031 GL Akuma is a diagonal/row/col SLASH board-clearing pet!

// 2. Large region / area clear pets (3004 MG Icarus: 4x4 region + x2/x3 gem multipliers!)
const AREA_CLEAR_PETS = new Set([3004]);

// 3. Multi-bomb 3x3 clear pets (200021 MG Issylt: 3 selected 3x3 bombs, x2 Sword!)
const BOMB_CLEAR_PETS = new Set([200021]);

// 4. Row-clear pets (uses card.row & client plain.selected row array: 3001=3, 3008=2, 3081=3, 200024=3)
const ROW_CLEAR_PETS = new Set([3001, 3008, 3081, 200024]);

// 5. Cross-clear (entire row r + entire col c for each selected tile) pets
const CROSS_CLEAR_PETS = new Set([3005, 3007, 3012, 3014, 3016, 3018, 3027, 3029, 200025]);

// 6. Type-clear pets verified against official Vietnamese descriptions in sharedassets0.assets!
// (1=Heart/Máu, 2=Fire/Mana, 3=Lightning/Nộ, 4=YinYang/Hút, 5=Shield/Giáp, 6=Sword/Kiếm)
const TYPE_CLEAR_MAP = {
  2001: [6],    // HT Yingbei: 1 chosen type (overridden by plain.t/selected if sent)
  2002: [6, 2], // HT Xerneas: Kiếm + Mana
  2007: [6, 3], // HT Aliclipse: Kiếm + Nộ
  2008: [6, 1], // HT Bianying: Kiếm + Máu
  3017: [2, 4], // GL Aqua: Mana + Hút (+2000 dmg/gem)
  3019: [2, 3], // GL Chess Master: Mana + Nộ (+1500 dmg/gem)
  3021: [6, 3], // GL God: Kiếm + Nộ (+1500 dmg/gem)
  3023: [6, 1], // GL Fairy: Kiếm + Máu (+1500 dmg/gem)
  200022: [6, 5], // HT Spellhowler: Kiếm + Giáp (-20% dmg taken 1t)
  200023: [6, 4], // HT Orithyia: Kiếm + Hút
};

// Per-pet Step-0 initial gem multiplier map (only applies to the initial cleared tiles, NOT falling cascades!)
const HT_BOARD_PETS = new Set([2001, 2002, 2007, 2008, 200022, 200023]);

function getInitialGemMultipliers(cardId, star, chosenType = 0) {
  if (cardId === 3004) {
    // 3004 MG Icarus: 0-2★ Sword x2; 3★ Sword x2 & AP x2; 4★ ALL x2, Sword x3!
    if (star >= 4) return { 1: 2, 2: 2, 3: 2, 4: 2, 5: 2, 6: 3 };
    if (star >= 3) return { 3: 2, 6: 2 };
    return { 6: 2 };
  }
  if (cardId === 2001) {
    // 2001 HT Yingbei: 0-2★ 1x; 3★+ x2 chosen gem type!
    const t = chosenType >= 1 && chosenType <= 6 ? chosenType : 6;
    if (star >= 3) return { [t]: 2 };
    return {};
  }
  if (HT_BOARD_PETS.has(cardId)) {
    // 2002, 2007, 2008, 200022, 200023: verbatim 1x (count scales by pet level)
    return {};
  }
  if (cardId === 3005) return { 6: 3 }; // 3005 MG Prysma: Sword x3
  if (cardId === 3007 || cardId === 3012 || cardId === 200025) {
    // 3007 MG TwinFrost, 3012 Mega FirePunch, 200025 MG TwinFlame: 0-2★ Sword x2; 3★+ x2 ALL gems on cross!
    return star >= 3 ? { 1: 2, 2: 2, 3: 2, 4: 2, 5: 2, 6: 2 } : { 6: 2 };
  }
  if (cardId === 3014 || cardId === 3016 || cardId === 3081 || cardId === 200021 || cardId === 200024) {
    // 3014 Nhusago, 3016 Hyon, 3081 Reaper, 200021 Issylt, 200024 Elpidios: 0-3★ Sword x2; 4★ x2 ALL gems!
    return star >= 4 ? { 1: 2, 2: 2, 3: 2, 4: 2, 5: 2, 6: 2 } : { 6: 2 };
  }
  if (cardId === 3018) {
    // 3018 MG Ahrina: 0-3★ 1x; 4★ x2 ALL gems!
    return star >= 4 ? { 1: 2, 2: 2, 3: 2, 4: 2, 5: 2, 6: 2 } : {};
  }
  if (cardId === 3001 || cardId === 3008) {
    // 3001 MG Zidarose, 3008 MG Zero: 1x rows
    return {};
  }
  return {};
}

function computeElementMultiplier(attackerEle, defenderEle, defenderResist) {
  let mult = 1.0;
  if (attackerEle && defenderEle) {
    if (ELEMENT_COUNTER[attackerEle] === defenderEle) mult *= 1.2;
    else if (ELEMENT_COUNTER[defenderEle] === attackerEle) mult *= 0.85;
  }
  if (attackerEle && defenderResist && defenderResist[attackerEle] !== undefined) {
    const res = Math.max(0, Math.min(80, Number(defenderResist[attackerEle]) || 0));
    mult *= (1 - res / 200);
  }
  return mult;
}

function getStatus(fighter, id) {
  if (!fighter || !Array.isArray(fighter.a_stt)) return null;
  return fighter.a_stt.find((s) => Number(s.id) === Number(id)) || null;
}

function hasStatus(fighter, id) {
  return !!getStatus(fighter, id);
}

function tickStatuses(fighter) {
  if (!fighter || !Array.isArray(fighter.a_stt)) return;
  fighter.a_stt = fighter.a_stt.filter((s) => {
    if (!s) return false;
    // Note: id:47 (3018 MG Ahrina Miêu Thuật) blocks Sword & POW only — no DoT!
    if (Number(s.turn) >= 9000) return true; // permanent passive/stack
    s.turn = (Number(s.turn) || 1) - 1;
    if (s.id===55 && s.turn<=0) fighter._expiredBurn=s.count||1;
    return s.turn > 0;
  });
  // 3029 GL Perona Bất Tử recovery: if Bất Tử was triggered to save fighter at 1 HP, next turn cleanse debuffs & heal 35% maxHP!
  if (fighter._peronaBattuTriggered) {
    fighter._peronaBattuTriggered = false;
    fighter.a_stt = fighter.a_stt.filter((s) => s.target !== 'op' && Number(s.id) !== 52);
    fighter.hp = Math.min(fighter.mhp, fighter.hp + Math.round(fighter.mhp * 0.35));
  }
}

function checkBossTransform(boss) {
  if (!boss || !boss.is_boss || boss._transformed) return false;
  const st15 = getStatus(boss, 15);
  if (!st15 || boss.hp > 1) return false;
  boss._transformed = true;
  const newPid = Number(st15.pid || (boss.pet && boss.pet.pid) || 85);
  const healPct = Math.max(20, Math.min(100, Number(st15.v || 50)));
  boss.pet = { ...(boss.pet || {}), pid: newPid, lv: Number(st15.lv || (boss.pet && boss.pet.lv) || 1) };
  if (!boss._isFairy) boss._bid = newPid;
  else if (boss._evolveEle) boss._ele = boss._evolveEle;
  boss.hp = Math.max(1, Math.round(boss.mhp * (healPct / 100)));
  const factor = boss._isFairy ? 1 + Number(st15.evolveV ?? 0)/100 : 1.25;
  boss._dmg = Math.round((boss._dmg ?? 500) * factor);
  if (boss._isFairy) boss._fairyDmg100=Math.round(boss._fairyDmg100*factor);
  // Remove id:15 after transforming once
  boss.a_stt = (boss.a_stt || []).filter((s) => Number(s.id) !== 15);
  return true;
}

function applyDamageToTarget(target, dmg) {
  if (!target || dmg <= 0) return;
  const preHp = Math.max(0, Number(target.hp || 0));
  const hasImmortal = hasStatus(target, 52);
  const canTransform = target.is_boss && !target._transformed && hasStatus(target, 15);
  // 3029 GL Perona Bất Tử (id:52): stays active permanently until an actual lethal hit (hp - dmg <= 0)!
  // On lethal hit: survive at 1 HP, IMMEDIATELY remove id:52 so it doesn't linger or reappear, and queue next-turn cleanse + 35% heal!
  if (hasImmortal && target.hp - dmg <= 0) {
    target.hp = 1;
    target.a_stt = (target.a_stt || []).filter((s) => Number(s.id) !== 52);
    target._peronaBattuConsumed = true;
    target._peronaBattuTriggered = true;
    if (target.is_boss && !target.is_bot) {
      target._totalDmgTaken = (Number(target._totalDmgTaken) || 0) + Math.max(0, preHp - target.hp);
    }
    return;
  }
  const minHp = (hasImmortal || canTransform) ? 1 : 0;
  target.hp = Math.max(minHp, target.hp - dmg);
  if (target.is_boss && !target.is_bot) {
    const applied = target._isWorldBoss ? Math.min(preHp, dmg) : Math.max(0, preHp - target.hp);
    target._totalDmgTaken = (Number(target._totalDmgTaken) || 0) + applied;
  }
  if (canTransform && target.hp <= 1) {
    checkBossTransform(target);
  }
}
function initBossPassives(boss, bossCfg) {
  if (!boss || !bossCfg || !bossCfg.passive || !Array.isArray(bossCfg.passive.effect)) return;
  if (!Array.isArray(boss.a_stt)) boss.a_stt = [];
  for (const eff of bossCfg.passive.effect) {
    if (!eff || eff.id === undefined) continue;
    if (boss._isFairy && hasStatus(boss,eff.id)) continue;
    boss.a_stt.push({ ...eff, cd: eff.cd || 0, count: eff.stack ? 1 : 0 });
  }
}

// Server tests the per-color count within one collapse, once per swap.
// Two separated triples of the same color in one wave qualify (Aureon).
function fairySpecial(waves) {
  return (waves || []).some(wave => {
    if (Array.isArray(wave.acdis)) return wave.acdis.slice(1,7).some(n=>n>=4);
    const cells=new Map();
    for (const {r,c,t} of wave.l_drit||[]) {
      if (!cells.has(t)) cells.set(t,new Set());
      cells.get(t).add(r+','+c);
    }
    return [...cells.values()].some(group=>group.size>=4);
  });
}

function drainAllowed(holder,id) {
  const resist = getStatus(holder,id);
  if (!resist) return true;
  // Values are provisionally interpreted as resistance chances.
  return !!holder._isFairy && Math.random()*100 >= Number(resist.v ?? 100);
}

function fairyThird(boss) {
  const cfg = boss._fairyAttack?.find(e=>e.id===66);
  return cfg && (getStatus(boss,66)?.count || 0)+1 >= cfg.max ? cfg : null;
}

// Keep match and attack triggers independent. Will gains two burns on a
// special match plus a hit, whereas Chrono only has a sword match bonus.
function fairyImpact(boss,player,hit,special=false,kinds=1) {
  if (!boss._isFairy) return;
  if (hit) {
    applyStatusList(boss,player,boss._hitMarks || []);
    const third = boss._fairyAttack?.find(e=>e.id===66);
    if (third) {
      if (boss._parriedThird) delete boss._parriedThird;
      else if (fairyThird(boss)) boss.a_stt=boss.a_stt.filter(s=>s.id!==66);
      else applyStatusList(boss,player,[third]);
    }
    const drain = getStatus(boss,58);
    if (drain) player.ap=Math.max(0,(player.ap||0)-drain.v);
    for (const id of [37,61]) {
      const cc=getStatus(boss,id);
      if (cc?.effect && Math.random()*100 < Math.min(100,cc.v*Math.max(1,kinds)))
        applyStatusList(boss,player,cc.effect.map(e=>({...e,target:'op'})));
    }
  }
  for (const effects of [special && boss._fairyMatch,hit && boss._fairyAttack]) {
    for (const effect of effects||[]) {
      if (effect.id!==49 && effect.id!==55) continue;
      applyStatusList(boss,player,[{...effect,cd:0,count:0}]);
    }
  }
}

// Snapshot before decrement. The final DoT still lands but expired
// vulnerability no longer boosts it. Gear reduction applies after truncation.
function fairyTickDamage(player,previous) {
  const reduction=Math.min(85,Math.max(0,Number(player._reduce_dmg||0)+Number(getStatus(player,1)?.v||0)));
  const burn=getStatus(player,55);
  const mult=100+Number(burn?.more_st||0);
  let total=0;
  for(const e of previous) {
    let base;
    if(e.id===49) {
      base=Math.floor(player.mhp*e.v/100);
      if ((player._skillStar ?? player.pet?.star)>=4 && getStatus(player,44)?.count>=5) base=Math.floor(base/2);
    } else if(e.id===55) {
      base=e.v*(e.count||1);
      if(getStatus(player,56)?.count>=10) base=Math.floor(base/2);
    } else continue;
    total+=Math.floor(base*mult*(100-reduction)/10000);
  }
  return total;
}

function fairyRegen(boss,out) {
  if (!boss._isFairy || boss.hp<=0) return;
  for (const [id,stat,cap,key] of [[2,'hp','mhp','heal'],[3,'mp','mmp','mp']]) {
    const status=getStatus(boss,id);
    if (!status || (id===3 && hasStatus(boss,23))) continue;
    const gain=Math.min(status.v,boss[cap]-boss[stat]);
    if (gain>0) {
      boss[stat]+=gain;
      out[key]=gain;
    }
  }
}

const CC_STATUS_IDS = new Set([6, 13, 23, 27, 30]); // Stun, LockSword, LockMana, Freeze, Silence

// Fairy only. 3 swords anchor the comparison; each extra sword adds
// about 20% of the three-sword hit, before elemental marks and crit.
// The two AP multipliers are estimates, not raw status-24 values.
function swordGemScale(attacker, defender, count, spend) {
  if (!attacker._isFairy && !defender?._isFairy) {
    const mult = attacker.is_boss && !attacker.is_bot
      ? Number(getStatus(attacker,24)?.v || 2) : 2;
    return count * 0.85 * (spend ? mult : 1);
  }
  const units = attacker._isFairy && count<3 ? [0,1.5,2.25][count]
    : count <= 3 ? count : 3 * (count + 2) / 5;
  const angry = attacker._isFairy ? 1.50 : 1.65;
  return units * 0.85 * (spend ? angry : 1);
}

// Heart gems only. Keep direct skill healing and lifesteal separate.
function fairyHeartAmount(actor, opponent, hearts, starMult = 1) {
  const boost = Number(getStatus(actor,14)?.v ?? 0);
  const penalty = Number(getStatus(actor,17)?.v ?? 0);
  const pct = Math.max(0,100 + boost - penalty);
  if (actor._isFairy) {
    // DMG x 13/80. Defer truncation until the last step, including easy mode.
    if (actor._heartUnit) return Math.floor(actor._heartUnit * hearts * pct / 100);
    return Math.floor(actor._fairyDmg100 * 13 * hearts * pct / 800000);
  }
  // Estimated per-HP rate from TwinFlame: 34,388 for 11 hearts at 139,963 HP.
  const hp = actor._baseMhp || actor.mhp;
  const base = hp * 34388 / (139963 * 11);
  return Math.floor(base * hearts * starMult * pct * (1 + (actor._lt?.heal || 0)) / 100);
}

function computeDamage(attacker, defender, baseScale = 1.0, swordCount = 3) {
  // 46: Shield immunity (3021 GL God 4-star) blocks incoming hit
  if (hasStatus(defender, 46)) {
    return { finalDmg: 0, isCrit: false };
  }

  let critRate = Number(attacker._isFairy ? (attacker._crit ?? 15) : (attacker._crit || 15));
  const st19 = getStatus(attacker, 19);
  if (st19) critRate += Number(st19.v || 10);
  const st22 = getStatus(attacker, 22);
  // Sunqan has permanent 22=150 but neither recorded hit was a crit.
  // Use configured boss crit rather than forcing all hits to crit.
  if (st22 && !attacker._isFairy) critRate += Number(st22.v || 20);
  const st34 = getStatus(attacker, 34);
  if (st34) critRate += Number(st34.v || 10) * Math.max(1, Number(st34.count || 1));
  const st28 = getStatus(attacker, 28);
  if (st28) critRate = Math.max(0, critRate - Number(st28.v || 10));

  const third = fairyThird(attacker);
  const isCrit = !!third || Math.random() * 100 < Math.min(100, critRate);

  let atkMult = 1.0;
  const st2 = getStatus(attacker, 2); // Boss +v% DMG passive
  if (st2 && !attacker._isFairy) atkMult *= 1 + Math.min(300, Number(st2.v || 0)) / 100;
  const st20 = getStatus(attacker, 20); // 248 HolyKnight: +v% DMG team buff
  if (st20) atkMult *= 1 + Number(st20.v || 5) / 100;
  const st21 = getStatus(attacker, 21); // 3013 GL DKnight: +6% ST per stack
  if (st21) atkMult *= 1 + (Number(st21.v || 6) * Math.max(1, Number(st21.count || 1))) / 100;
  const st75 = getStatus(attacker, 75); // 3033 GL Hagi Mana gem 2★: +10% ATK
  if (st75) atkMult *= 1 + Number(st75.v || 10) / 100;
  const st36Att = getStatus(attacker, 36); // 3023 GL Fairy Tinh Linh: -20% ATK
  if (st36Att) atkMult *= Math.max(0.3, 1 - Number(st36Att.reduce || 20) / 100);
  const st62Att = getStatus(attacker, 62); // 3031 GL Akuma Trực Kiếm: -30/50% ATK
  if (st62Att) atkMult *= Math.max(0.3, 1 - Number(st62Att.v || 30) / 100);
  const st69Att = getStatus(attacker, 69); // 3081 MGs Reaper Lưỡi Hái: -10/20% ATK
  if (st69Att) atkMult *= Math.max(0.3, 1 - Number(st69Att.reduce || 10) / 100);

  const raw = attacker._isFairy && attacker._dmg===0 ? 0 : Math.max(100, Math.round((attacker._dmg || 1000) * baseScale * atkMult));

  let defAr = Math.max(0, Number(defender._ar || 0));
  const st5 = getStatus(defender, 5); // 146 Raileo: -20% AR
  if (st5) defAr = Math.round(defAr * Math.max(0.1, 1 - Number(st5.v || 20) / 100));
  const st8 = getStatus(defender, 8); // Boss +v% AR passive
  if (st8 && !defender._isFairy) defAr = Math.round(defAr * (1 + Number(st8.v || 30) / 100));

  const arpFlat = Number(attacker._arp || 0) + (!attacker._isFairy && getStatus(attacker, 29) ? Number(getStatus(attacker, 29).v || 0) : 0);
  const st71Att = !attacker._isFairy && getStatus(attacker, 71);
  const arpPct = Math.min(85, Number(attacker._arp_p || 0) + (st71Att ? Number(st71Att.v || 30) : 0));
  const effAr = Math.max(0, (defAr - arpFlat) * (1 - arpPct / 100));
  const arMitigation = Math.max(0.35, 1 - effAr / (effAr + 4000));
  const eleMult = computeElementMultiplier(attacker._ele, defender._ele, defender._resist)
    * (attacker._elementAdjust?.[defender._ele] ?? 1);

  let dmgRedPct = Number(defender._reduce_dmg || 0);
  const st1 = getStatus(defender, 1); // -v% dmg taken (8%, 15%, 20%, 25%, 30%, 70%, 80%)
  if (st1) dmgRedPct += Number(st1.v || 20);
  const dmgRed = 1 - Math.min(85, dmgRedPct) / 100;

  const burn = getStatus(defender,55);
  const burnMult = 1 + (burn?.more_st || 0)/100;
  let vulnMult = burnMult;
  // A matching elemental vulnerability applies once, then a successful hit refreshes its duration.
  const mark = defender.a_stt?.find(s => [7,9,10,11,12].includes(Number(s.id)) &&
    s.ele && s.ele===attacker._ele && s.turn>0);
  if (mark) vulnMult *= 1 + Number(mark.v)/100;
  else {
    const legacy = getStatus(defender,10);
    if (legacy && !legacy.ele) vulnMult *= 1 + Number(legacy.v || 30)/100;
  }
  const st36Def = getStatus(defender, 36); // 3023 GL Fairy Tinh Linh: +40% dmg taken
  if (st36Def) vulnMult *= 1 + Number(st36Def.more_st || 40) / 100;
  const st63Def = getStatus(defender, 63); // 3031 GL Akuma Hoành Kiếm: +20/40% dmg taken
  if (st63Def) vulnMult *= 1 + Number(st63Def.more_st || 20) / 100;
  const st69Def = getStatus(defender, 69); // 3081 MGs Reaper Lưỡi Hái: +10/20% dmg taken
  if (st69Def) vulnMult *= 1 + Number(st69Def.more_st || 10) / 100;

  // Crit multiplier is 2.0x; id:43 (TwinFlame +20/35%) & id:74 (Hagi +10%) increase crit dmg;
  // id:58 (boss) & id:59/64 (>=5 stacks: -20% crit dmg taken) reduce incoming crit dmg!
  let critMult = 1.0;
  if (isCrit) {
    let extraCrit = 1 + (attacker._lt?.crit || 0);
    const st43 = getStatus(attacker, 43);
    if (st43) extraCrit += Number(st43.v || 20) / 100;
    const st74 = getStatus(attacker, 74);
    if (st74) extraCrit += Number(st74.v || 10) / 100;
    let critRedPct = 0;
    const critGuard = getStatus(defender, defender._isFairy ? 22 : 58);
    if (critGuard) critRedPct += Number(critGuard.v || 50);
    const st59 = getStatus(defender, 59);
    if (st59 && Number(st59.count || 0) >= 5) critRedPct += Number(st59.reduce_dmg_crit || 20);
    const st64 = getStatus(defender, 64);
    if (st64 && Number(st64.count || 0) >= 5) critRedPct += Number(st64.reduce_dmg_crit || 20);
    critMult = 1.0 + extraCrit * (1 - Math.min(100, critRedPct) / 100);
  }
  // The factor on 66 is extra damage on top of a crit (Barrel).
  if (third?.factor) critMult *= Number(third.factor);
  let finalDmg = Math.max(raw===0 ? 0 : 1, Math.round(raw * arMitigation * eleMult * dmgRed * vulnMult * critMult));

  // Boss passive id:68: "Đòn đánh gây thêm Sát thương theo máu tối đa của mục tiêu dựa trên số viên Kiếm"
  const hpHit = attacker._isFairy && getStatus(attacker,39);
  if (hpHit && !defender.is_boss) finalDmg += Math.floor(defender.mhp*hpHit.v*dmgRed*burnMult/100);
  const st68 = getStatus(attacker, 68);
  if (st68 && !defender.is_boss) {
    if (attacker._isFairy) {
      // Garnet: 2/3/5 swords cost 24/36/60% of max HP before mitigation.
      const hpPart = defender.mhp * st68.v * swordCount / 100;
      finalDmg += Math.floor(hpPart*dmgRed*burnMult);
    } else {
      const swFactor = Math.max(1,Math.min(3,(Number(swordCount)||3)/3));
      finalDmg += Math.round((defender.mhp||50000)*(Number(st68.v||10)/100)*swFactor);
    }
  }
  return { finalDmg, isCrit };
}

// Helper: check pet passive immunities & debuff resistance from verbatim skill descriptions
// GLX Xich Long shares Hagi's passive and the Unity dataSkill3033 payload.
// Keep the owned pet ID for inventory, fusion and AVC accounting.
function skillForPet(pid) {
  return Number(pid) === 2003 ? 3033 : Number(pid);
}

function getSkillIdentity(fighter) {
  const pid = Number((fighter && fighter._skillPid) || (fighter && fighter.pet && fighter.pet.pid) || 0);
  const star = Number((fighter && fighter._skillStar !== undefined) ? fighter._skillStar : ((fighter && fighter.pet && fighter.pet.star) || 0));
  const d_p = Number((fighter && fighter._skillDp !== undefined) ? fighter._skillDp : ((fighter && fighter.pet && fighter.pet.d_p) || 0));
  return { pid: skillForPet(pid), star, d_p };
}

function isHolderImmuneToDebuff(holder, effId, ele) {
  if (!holder) return false;
  const { pid, star } = getSkillIdentity(holder);
  const isSilence = effId === 30;
  const isPoison = (effId === 12 && !ele) || effId === 49;
  const isBurn = effId === 16 || effId === 55;

  // Stack-based immunities:
  const vm = getStatus(holder, 76); // 2301 GL Lucky Đột Phá Vận Mệnh
  if (vm) {
    if (isSilence && Number(vm.count || 0) >= 5) return true;
    if ((isPoison || isBurn) && Number(vm.count || 0) >= 10) return true;
  }
  const kc = getStatus(holder, 44); // 3021 GL God Kim Cang
  if (kc && star >= 1 && Number(kc.count || 0) >= 5 && Math.random() * 100 < 10) return true;
  const cn = getStatus(holder, 59); // 3025 GL Four Công Nghệ
  if (cn && star >= 3) {
    if (isSilence && Number(cn.count || 0) >= 5) return true;
    if ((isPoison || isBurn) && Number(cn.count || 0) >= 15) return true;
  }
  const ln = getStatus(holder, 56); // 3027 Galaxy X Long Nhãn
  if (ln) {
    if (isPoison && Number(ln.count || 0) >= 10) return true;
    if (isSilence && star >= 3 && Number(ln.count || 0) >= 30) return true;
  }
  if (pid === 3027 && star >= 2 && Math.random() * 100 < 10) return true;
  const dm = getStatus(holder, 50); // 3029 GL Perona Đoạt Mệnh
  if (dm) {
    if (isPoison && Number(dm.count || 0) >= 5) return true;
    if (isSilence && star >= 3 && Number(dm.count || 0) >= 15) return true;
  }
  if (pid === 3029 && star >= 2 && Math.random() * 100 < 10) return true;
  const ty = getStatus(holder, 64); // 3031 GL Akuma Tình Yêu
  if (ty) {
    if (isSilence && star >= 3 && Number(ty.count || 0) >= 5) return true;
    if ((isPoison || isBurn) && Number(ty.count || 0) >= 15) return true;
    if (star >= 4 && Number(ty.count || 0) >= 30 && Math.random() * 100 < 20) return true;
  }
  const th = getStatus(holder, 72) || getStatus(holder, 78); // 3033 GL Hagi Thiên Huyết
  if (th) {
    if (isSilence && star >= 1 && Number(th.count || 0) >= 5) return true;
    if ((isPoison || isBurn) && star >= 3 && Number(th.count || 0) >= 10) return true;
  }
  const lh = getStatus(holder, 70); // 3081 MGs Reaper Linh Hồn
  if (lh && isPoison && star >= 3 && Number(lh.count || 0) >= 4) return true;
  return false;
}

// Helper: add/increment status effect(s) AND trigger 3-stack mark evolutions (Freeze, Kết Ấn, Shield, Bất tử)!
function applyStatusList(caster, target, effects) {
  if (!Array.isArray(effects)) return 0;
  let highestStack = 0;
  const { pid: casterPid, star } = getSkillIdentity(caster);
  for (const eff of effects) {
    if (!eff || eff.id === undefined) continue;
    const effId = Number(eff.id);
    const isOp = eff.target === 'op' || eff.target === 'target';
    const holder = isOp ? target : caster;
    if (!Array.isArray(holder.a_stt)) holder.a_stt = [];

    // Fairy resistance uses 71. Legacy campaign bosses retain their original rules.
    if (isOp && !holder._isFairy && CC_STATUS_IDS.has(effId) && hasStatus(holder, 38)) {
      continue;
    }
    const resist = isOp ? getStatus(holder, holder._isFairy ? 71 : 39) : null;
    if (resist && Math.random() * 100 < Number(resist.v || 20)) {
      continue;
    }
    if (isOp && isHolderImmuneToDebuff(holder, effId, eff.ele)) {
      continue;
    }

    if (eff.stack) {
      let existing = holder.a_stt.find((s) => Number(s.id) === effId);
      // 3-stack mark triggers: 26 (Mảnh Băng -> 27 Đóng Băng), 31 (Kết Ấn), 33 (Giáp phản), 45 (Khiên), 51 (Bất tử)
      const isTriggerMark = effId === 26 || effId === 31 || effId === 33 || effId === 45 || effId === 51;
      const triggerAt = Number(eff.max || 3);
      let maxStack = isTriggerMark ? triggerAt : Number(
        (star >= 4 && eff.max_4star) ||
        (star >= 3 && eff.max_buff_3star) ||
        eff.max_buff || eff.max || 10
      );
      if (effId === 21 && star >= 4) maxStack = 10; // 3013 GL DKnight 4★: max stack 10
      if (effId === 42) maxStack = 30; // 3019 GL Chess Master: up to 30 Nước cờ (4★ HP cap at 20)
      if (effId === 44) maxStack = 30; // 3021 GL God: up to 30 Tầng Kim Cang (HP cap at 20)

      let gainedStack = false;
      if (!existing) {
        // Natural expiry removes the icon, but Will keeps its burn count.
        // Cleansing a visible burn does not enter the expiry path.
        const carried = effId===55 && caster._isFairy ? holder._expiredBurn || 0 : 0;
        existing = { ...eff, cd: eff.cd || 0, count: Math.min(maxStack,carried+1) };
        if (effId===55) delete holder._expiredBurn;
        holder.a_stt.push(existing);
        gainedStack = true;
      } else if (effId === 34 && casterPid === 3007) {
        // 3007 MG TwinFrost verbatim: "tối đa 5 Stack (4★: 10), tích lũy thêm sẽ về 1"
        existing.count = (existing.count || 0) >= maxStack ? 1 : (existing.count || 0) + 1;
        if (eff.turn) existing.turn = Math.max(existing.turn || 0, eff.turn);
      } else if ((existing.count || 0) < maxStack) {
        existing.count = (existing.count || 0) + 1;
        if (eff.turn) existing.turn = Math.max(existing.turn || 0, eff.turn);
        gainedStack = true;
      } else {
        if (eff.turn) existing.turn = Math.max(existing.turn || 0, eff.turn);
      }
      highestStack = Math.max(highestStack, existing.count || 1);

      // Apply real stat buff ONLY when a new stack was actually gained (respecting HP/ATK stack caps!)
      if (gainedStack) {
        const allowHpBuff = eff.buff_hp && (effId !== 42 || star >= 4) && ((effId !== 42 && effId !== 44) || existing.count <= 20);
        if (allowHpBuff) {
          const hpAdd = eff.buff_hp >= 100 ? eff.buff_hp : Math.round(holder.mhp * (eff.buff_hp / 100));
          holder.mhp += hpAdd;
          holder.hp = Math.min(holder.mhp, holder.hp + hpAdd);
        }
        // Real server formula: +buff_atk base Kiếm stat scaled by holder's (1 + dmg_percent / 100)!
        if (eff.buff_atk) {
          const pctMult = Number(holder._dmgPercentMult) || 1;
          holder._dmg = (holder._dmg || 1000) + Math.round(Number(eff.buff_atk) * pctMult);
        }
      }

      // Milestone passive statuses granted on stack thresholds:
      if (effId === 42) {
        // 3019 GL Chess Master: 20 Nước cờ -> Kháng Hút Mana (id:40); 30 -> Kháng Hút Nộ (id:41)
        if (existing.count >= 20 && !hasStatus(holder, 40)) holder.a_stt.push({ id: 40, turn: 9999, target: 'me' });
        if (existing.count >= 30 && !hasStatus(holder, 41)) holder.a_stt.push({ id: 41, turn: 9999, target: 'me' });
      }
      if (effId === 44) {
        // 3021 GL God: 10 Tầng Kim Cang -> Kháng Hút Nộ (id:41); 20 -> Kháng Hút Mana (id:40)
        if (existing.count >= 10 && !hasStatus(holder, 41)) holder.a_stt.push({ id: 41, turn: 9999, target: 'me' });
        if (existing.count >= 20 && !hasStatus(holder, 40)) holder.a_stt.push({ id: 40, turn: 9999, target: 'me' });
      }

      // Check 3-stack mark detonation & reset!
      if (isTriggerMark && existing.count >= triggerAt) {
        holder.a_stt = holder.a_stt.filter((s) => Number(s.id) !== effId);
        if (effId === 26 && Array.isArray(eff.effect)) {
          // MG Prysma 3 Mảnh Băng -> Đóng Băng (id: 27)!
          applyStatusList(caster, target, eff.effect);
        } else if (effId === 31) {
          // GL Aqua 3 Kết Ấn -> 7% target maxHP dmg + 5% heal (500k cap on infinite WorldBoss only!)
          const capMhp = getPercentHpCap(holder, 'mhp');
          const markDmg = Math.round(capMhp * ((Number(eff.hp) || 7) / 100));
          const markHeal = Math.round(capMhp * ((Number(eff.heal) || 5) / 100));
          applyDamageToTarget(holder, markDmg);
          caster.hp = Math.min(caster.mhp, caster.hp + markHeal);
        } else if (effId === 33 && Array.isArray(eff.effect)) {
          // GL Aqua 3 turns -> Reflect Shield (id: 32)
          applyStatusList(caster, target, eff.effect);
        } else if (effId === 45 && Array.isArray(eff.effect_shield)) {
          // GL God 3 Hộ Thể -> Cleanse all debuffs + Shield (id: 46)
          holder.a_stt = holder.a_stt.filter((s) => s.target !== 'op');
          applyStatusList(caster, target, eff.effect_shield);
        } else if (effId === 51) {
          // GL Perona 3-cast counter (id:51) tracks 4★ cleanse ONLY — Bất Tử (id:52) is triggered strictly ONCE
          // at 4★ & >=10 Đoạt Mệnh with permanent turn=99999 (never overwritten with turn=1!).
        }
      }
    } else {
      // Never re-grant Bất Tử (id:52) once consumed, and always keep it permanent (turn: 99999) until lethal hit!
      if (effId === 52 && holder._peronaBattuConsumed) continue;
      const effTurn = effId === 52 ? 99999 : (eff.turn || 2);
      const existing = holder.a_stt.find((s) => Number(s.id) === effId && (effId!==12 || !!s.ele===!!eff.ele));
      if (existing) {
        if (eff.ele) existing.ele=eff.ele;
        existing.turn = effId === 52 ? 99999 : Math.max(existing.turn || 0, effTurn);
        if (eff.v !== undefined) existing.v = eff.v;
        if (eff.reduce !== undefined) existing.reduce = eff.reduce;
        if (eff.more_st !== undefined) existing.more_st = eff.more_st;
        if (eff._is4Star !== undefined) existing._is4Star = eff._is4Star;
      } else {
        holder.a_stt.push({ ...eff, turn: effTurn });
      }
    }
  }
  return highestStack;
}

// Helper: cap %HP damage at 500k ONLY for infinite-HP WorldBoss ("Boss vô hạn máu", verbatim from 2301 GL Lucky 4★)!
// On normal bosses (Campaign, FairyLand, Tower, AVC, Arena PVP), use full real HP / maxHP!
function getPercentHpCap(target, field = 'hp') {
  if (!target) return 0;
  const val = Math.max(0, Number(field === 'mhp' ? (target.mhp || 0) : (target.hp || 0)));
  return Number(target.mhp || 0) >= 1000000000 ? Math.min(val, 500000) : val;
}

const PET_STACK_STATUS_ID = {
  2301: 76, // Vận Mệnh
  3013: 21, // GL DKnight Stack
  3019: 42, // Nước cờ
  3021: 44, // Tầng Kim Cang
  3023: 35, // Tầng Khí
  3025: 59, // Điểm Công Nghệ
  3027: 56, // Long Nhãn
  3029: 50, // Đoạt Mệnh
  3031: 64, // Tình Yêu
  2003: 78, // Long Huyết
  3033: 72, // Thiên Huyết
  3081: 70, // Linh Hồn
};

function getPetStackCount(fighter, cardId) {
  const sid = PET_STACK_STATUS_ID[Number(cardId)];
  if (!sid || !fighter) return 0;
  const st = getStatus(fighter, sid);
  return st ? Math.max(0, Number(st.count || 0)) : 0;
}

// Helper: look up threshold map like { "5": 10, "10": 30, "20": 60 }
function lookupThreshold(mapObj, count) {
  if (!mapObj || typeof mapObj !== 'object' || count <= 0) return 0;
  let best = 0;
  for (const [k, v] of Object.entries(mapObj)) {
    const req = Number(k);
    if (!isNaN(req) && count >= req) {
      best = Math.max(best, Number(v) || 0);
    }
  }
  return best;
}

// Clear specific cell list [{r, c}] on board and run gravity + cascades
// initialMultMap multiplies ONLY Step 0 (skill-cleared tiles); Step 1+ cascades stay 1x and add on top!
function clearBoardCells(board, cells, initialMultMap = {}) {
  const seen = new Set();
  const initialMatches = [];
  for (const pos of cells) {
    const r = Number(pos.r);
    const c = Number(pos.c);
    if (r < 0 || r >= board.rows || c < 0 || c >= board.cols) continue;
    const key = `${r},${c}`;
    if (seen.has(key)) continue;
    seen.add(key);
    const t = board.grid[r][c];
    const mult = Number(initialMultMap[t]) || 1;
    initialMatches.push({ q: mult, r, c, t });
  }
  if (initialMatches.length === 0) return { l_rd: [], l_ad: [], totalCounts: [0, 0, 0, 0, 0, 0, 0], initialCount: 0 };

  const l_rd = [];
  const l_ad = [];
  const totalCounts = [0, 0, 0, 0, 0, 0, 0];
  let matches = initialMatches;
  let guard = 0;

  while (matches.length > 0 && guard < 10) {
    guard++;
    const stepCounts = [0, 0, 0, 0, 0, 0, 0];
    for (const m of matches) {
      const q = Number(m.q) || 1;
      if (m.t >= 0 && m.t <= 6) {
        stepCounts[m.t] += q;
        totalCounts[m.t] += q;
      }
      board.grid[m.r][m.c] = -1;
      if (board.lockGrid && board.lockGrid[m.r]) board.lockGrid[m.r][m.c] = 0;
    }

    const added = [];
    for (let c = 0; c < board.cols; c++) {
      let writeRow = board.rows - 1;
      for (let r = board.rows - 1; r >= 0; r--) {
        if (board.grid[r][c] !== -1) {
          board.grid[writeRow][c] = board.grid[r][c];
          if (board.lockGrid) board.lockGrid[writeRow][c] = board.lockGrid[r][c];
          if (writeRow !== r) {
            board.grid[r][c] = -1;
            if (board.lockGrid) board.lockGrid[r][c] = 0;
          }
          writeRow--;
        }
      }
      for (let r = 0; r <= writeRow; r++) {
        const nt = 1 + Math.floor(Math.random() * 6);
        board.grid[r][c] = nt;
        if (board.lockGrid) board.lockGrid[r][c] = 0;
        added.push({ q: 1, r, c, t: nt });
      }
    }
    added.sort((a, b) => (a.r - b.r) || (a.c - b.c));
    matches.sort((a, b) => (a.r - b.r) || (a.c - b.c));

    l_rd.push({ dps: {}, l_drit: matches, acdis: stepCounts });
    l_ad.push(added);
    matches = board.findMatches();
  }

  return { l_rd, l_ad, totalCounts, initialCount: initialMatches.length };
}

function selectCellsForSkill(board, cardId, plain, cardCfg, caster = null) {
  const cells = [];

  // 0a. 3031 GL Akuma (Slash board-clearing pet: t=1 right-diag, t=2 left-diag, t=3 vertical col, t=4 horizontal row!)
  if (cardId === 3031) {
    const t = Number(plain.t || 1);
    const sel = Array.isArray(plain.selected) && plain.selected[0];
    const sr = sel && sel.r !== undefined ? Number(sel.r) : (plain.r !== undefined ? Number(plain.r) : 3);
    const sc = sel && sel.c !== undefined ? Number(sel.c) : (plain.c !== undefined ? Number(plain.c) : 3);
    if (t === 1) {
      // Thuận Kiếm: Right diagonal (r + c === 7)
      for (let i = 0; i < board.rows; i++) cells.push({ r: i, c: board.cols - 1 - i });
    } else if (t === 2) {
      // Nghịch Kiếm: Left diagonal (r === c)
      for (let i = 0; i < board.rows; i++) cells.push({ r: i, c: i });
    } else if (t === 3) {
      // Trực Kiếm: Vertical column
      for (let r = 0; r < board.rows; r++) cells.push({ r, c: sc });
    } else {
      // Hoành Kiếm: Horizontal row
      for (let c = 0; c < board.cols; c++) cells.push({ r: sr, c });
    }
    return cells;
  }

  // 0b. 3029 GL Perona (Truy Hồn: clear column c0, AND every tile in col c0 matching grid[r0][c0] ALSO clears its entire row!)
  if (cardId === 3029) {
    const sel = Array.isArray(plain.selected) && plain.selected[0];
    const r0 = sel && sel.r !== undefined ? Number(sel.r) : (plain.r !== undefined ? Number(plain.r) : 3);
    const c0 = sel && sel.c !== undefined ? Number(sel.c) : (plain.c !== undefined ? Number(plain.c) : 3);
    const targetType = board.grid[r0] && board.grid[r0][c0];
    let explodedRows = 0;
    for (let r = 0; r < board.rows; r++) {
      cells.push({ r, c: c0 });
      if (board.grid[r][c0] === targetType) {
        explodedRows++;
        for (let c = 0; c < board.cols; c++) cells.push({ r, c });
      }
    }
    if (caster) caster._peronaExplodedRows = explodedRows;
    return cells;
  }

  // 0c. 3027 Galaxy X (Thủy Kích: 2 crosses + at 3★: 3x3 at tile 1 if >=30 Long Nhãn (id:56), 3x3 at tile 2 if >=50 Long Nhãn!)
  if (cardId === 3027) {
    const { star } = getSkillIdentity(caster);
    const stLn = caster && getStatus(caster, 56);
    const lnCount = stLn ? Number(stLn.count || 0) : 0;
    const rawList = Array.isArray(plain.selected) && plain.selected.length > 0
      ? plain.selected
      : [{ r: 2, c: 2 }, { r: 5, c: 5 }];
    rawList.forEach((item, idx) => {
      const tr = item && item.r !== undefined ? Number(item.r) : 3;
      const tc = item && item.c !== undefined ? Number(item.c) : 3;
      for (let c = 0; c < board.cols; c++) cells.push({ r: tr, c });
      for (let r = 0; r < board.rows; r++) cells.push({ r, c: tc });
      if (star >= 3 && ((idx === 0 && lnCount >= 30) || (idx === 1 && lnCount >= 50))) {
        for (let dr = -1; dr <= 1; dr++) {
          for (let dc = -1; dc <= 1; dc++) cells.push({ r: tr + dr, c: tc + dc });
        }
      }
    });
    return cells;
  }

  // 1. Row-clear pets FIRST (client sends plain.selected = [3, 6, 7] as row indices!)
  if (ROW_CLEAR_PETS.has(cardId)) {
    const { star } = getSkillIdentity(caster);
    const rowCount = Number((cardCfg && cardCfg.row) || 3);
    let rows = null;
    if (Array.isArray(plain.selected) && plain.selected.length > 0) {
      rows = plain.selected.map((x) => (typeof x === 'object' && x !== null && x.r !== undefined ? Number(x.r) : Number(x)));
    } else if (Array.isArray(plain.rows) && plain.rows.length > 0) {
      rows = plain.rows.map(Number);
    } else if (plain.r !== undefined) {
      rows = [Number(plain.r)];
    } else {
      const pool = [0, 1, 2, 3, 4, 5, 6, 7];
      rows = [];
      for (let i = 0; i < rowCount && pool.length > 0; i++) {
        const idx = Math.floor(Math.random() * pool.length);
        rows.push(pool.splice(idx, 1)[0]);
      }
    }
    // 200024 MG Elpidios 3★ verbatim: "Tự ăn thêm 1 hàng ngang (ưu tiên từ trên xuống)"
    if (cardId === 200024 && star >= 3) {
      const rowSet = new Set(rows);
      for (let r = 0; r < board.rows; r++) {
        if (!rowSet.has(r)) { rows.push(r); break; }
      }
    }
    for (const r of rows) {
      if (r >= 0 && r < board.rows) {
        for (let c = 0; c < board.cols; c++) cells.push({ r, c });
      }
    }
    return cells;
  }

  // 2. Multi-bomb 3x3 clear (200021 MG Issylt: 3 selected 3x3 bombs; 3★ 10% per bomb to explode 5x5!)
  if (BOMB_CLEAR_PETS.has(cardId)) {
    const { star } = getSkillIdentity(caster);
    const bigChance = Number((cardCfg && cardCfg.ratio_3star) || 10);
    const list = plain.selected || plain.list || plain.l_d;
    const centers = [];
    if (Array.isArray(list) && list.length > 0) {
      for (const item of list) {
        if (item && typeof item === 'object' && item.r !== undefined && item.c !== undefined) {
          centers.push([Number(item.r), Number(item.c)]);
        } else if (typeof item === 'number' && item >= 0 && item < 64) {
          centers.push([Math.floor(item / 8), item % 8]);
        }
      }
    }
    if (centers.length === 0) {
      const bombCount = Number((cardCfg && cardCfg.bomb) || 3);
      const defaults = [[2, 2], [2, 5], [5, 3], [5, 6]];
      for (let i = 0; i < Math.min(bombCount, defaults.length); i++) centers.push(defaults[i]);
    }
    for (const [cr, cc] of centers) {
      const rad = (star >= 3 && Math.random() * 100 < bigChance) ? 2 : 1;
      for (let dr = -rad; dr <= rad; dr++) {
        for (let dc = -rad; dc <= rad; dc++) {
          cells.push({ r: cr + dr, c: cc + dc });
        }
      }
    }
    return cells;
  }

  // 3. Large region clear (3004 MG Icarus: 100% exact 28-tile shape from real online capture!)
  if (AREA_CLEAR_PETS.has(cardId)) {
    const ICARUS_ROWS = [
      [4],                   // r0: 1 tile
      [2, 3, 5],             // r1: 3 tiles
      [0, 2, 4, 5, 6],       // r2: 5 tiles
      [2, 3, 4, 5, 6, 7],    // r3: 6 tiles
      [2, 3, 4, 5, 6],       // r4: 5 tiles
      [2, 3, 4, 5],          // r5: 4 tiles
      [1, 2, 3, 5],          // r6: 4 tiles
      [],                    // r7: 0 tiles
    ];
    for (let r = 0; r < ICARUS_ROWS.length; r++) {
      for (const c of ICARUS_ROWS[r]) {
        cells.push({ r, c });
      }
    }
    return cells;
  }

  // 3b. 2001 HT Yingbei FIRST before generic selected-tile handler (plain.t or plain.selected are GEM TYPES 1..6!)
  // Verified verbatim: 0-3★ eats ONLY chosen type t (3★ x2); 4★ ALSO eats 1 random other type; max count per type scales with pet level (lv)!
  if (cardId === 2001) {
    const { star } = getSkillIdentity(caster);
    const lv = Math.max(3, Number((caster && caster.pet && caster.pet.lv) || 12));
    const types = [];
    if (plain.t !== undefined && Number(plain.t) >= 1 && Number(plain.t) <= 6) types.push(Number(plain.t));
    if (plain.type !== undefined && Number(plain.type) >= 1 && Number(plain.type) <= 6) types.push(Number(plain.type));
    if (Array.isArray(plain.selected)) {
      for (const x of plain.selected) {
        const n = Number(x);
        if (n >= 1 && n <= 6) types.push(n);
      }
    }
    if (types.length === 0) types.push(6);
    if (star >= 4) {
      const others = [1, 2, 3, 4, 5, 6].filter((x) => !types.includes(x));
      if (others.length > 0) types.push(others[Math.floor(Math.random() * others.length)]);
    }
    const perTypeCount = {};
    const typeSet = new Set(types);
    for (let r = 0; r < board.rows; r++) {
      for (let c = 0; c < board.cols; c++) {
        const t = board.grid[r][c];
        if (typeSet.has(t) && (perTypeCount[t] || 0) < lv) {
          perTypeCount[t] = (perTypeCount[t] || 0) + 1;
          cells.push({ r, c });
        }
      }
    }
    return cells;
  }

  // 4. Explicit tile list from client (plain.selected / plain.list / plain.l_d) for Cross-clear & targeted skills
  const list = plain.selected || plain.list || plain.l_d;
  if (Array.isArray(list) && list.length > 0) {
    for (const item of list) {
      let tr = -1;
      let tc = -1;
      if (item && typeof item === 'object' && item.r !== undefined && item.c !== undefined) {
        tr = Number(item.r);
        tc = Number(item.c);
      } else if (typeof item === 'number' && item >= 0 && item < 64) {
        tr = Math.floor(item / 8);
        tc = item % 8;
      }
      if (tr >= 0 && tc >= 0) {
        if (CROSS_CLEAR_PETS.has(cardId)) {
          for (let c = 0; c < board.cols; c++) cells.push({ r: tr, c });
          for (let r = 0; r < board.rows; r++) cells.push({ r, c: tc });
        } else {
          cells.push({ r: tr, c: tc });
        }
      }
    }
    if (cells.length > 0) return cells;
  }

  // 5. Single tile target from client (plain.r, plain.c)
  if (plain.r !== undefined && plain.c !== undefined) {
    const tr = Number(plain.r);
    const tc = Number(plain.c);
    if (CROSS_CLEAR_PETS.has(cardId)) {
      for (let c = 0; c < board.cols; c++) cells.push({ r: tr, c });
      for (let r = 0; r < board.rows; r++) cells.push({ r, c: tc });
      return cells;
    }
    for (let dr = -1; dr <= 1; dr++) {
      for (let dc = -1; dc <= 1; dc++) {
        cells.push({ r: tr + dr, c: tc + dc });
      }
    }
    return cells;
  }

  // 6. Cross-clear default (center row + center col)
  if (CROSS_CLEAR_PETS.has(cardId)) {
    const tr = 3;
    const tc = 3;
    for (let c = 0; c < board.cols; c++) cells.push({ r: tr, c });
    for (let r = 0; r < board.rows; r++) cells.push({ r, c: tc });
    return cells;
  }

  // 7. Type-clear skills (2002, 2007, 2008, 3017, 3019, 3021, 3023, 200022, 200023)
  // For HT pets (2002, 2007, 2008, 200022, 200023), max gems cleared per type scales with pet level (lv)!
  const targetTypes = TYPE_CLEAR_MAP[cardId] || [6, 3];
  const isHtCap = HT_BOARD_PETS.has(cardId);
  const lvCap = isHtCap ? Math.max(3, Number((caster && caster.pet && caster.pet.lv) || 12)) : 64;
  const perTypeCount = {};
  const typeSet = new Set(targetTypes);
  for (let r = 0; r < board.rows; r++) {
    for (let c = 0; c < board.cols; c++) {
      const t = board.grid[r][c];
      if (typeSet.has(t) && (perTypeCount[t] || 0) < lvCap) {
        perTypeCount[t] = (perTypeCount[t] || 0) + 1;
        cells.push({ r, c });
      }
    }
  }
  return cells;
}

function initPetBattleState(fighter, petConfig) {
  const pid = Number(fighter.pet && fighter.pet.pid);
  const star = Number((fighter.pet && fighter.pet.star) || 0);
  const cardCfg = petConfig && petConfig.card;
  fighter._cardCfg = cardCfg || null;

  // Pet 1207 GiantWhale: passive +2000 HP at battle start
  if (pid === 1207 && cardCfg && cardCfg.passive && cardCfg.hp) {
    const bonusHp = Number(cardCfg.hp) || 2000;
    fighter.mhp += bonusHp;
    fighter.hp += bonusHp;
  }

  // Pet 3013 GL DKnight 3-star: +200 Max Mana (mmp = 500)
  if (pid === 3013 && star >= 3) {
    fighter.mmp = (Number(fighter.mmp) || 300) + 200;
  }

  // Pet 3015 GL Sword: passive swap counter state (4-star reduces every milestone by 1: 8/9/10/11!)
  if (pid === 3015) {
    const baseCost = (cardCfg && Array.isArray(cardCfg.cost)) ? cardCfg.cost : [9, 10, 11, 12];
    const reduction = star >= 4 ? 1 : 0;
    fighter.dataSkill3015 = {
      current: 0,
      cost: baseCost,
      need: Math.max(1, (baseCost[0] || 9) - reduction),
      currentIndex: 0,
    };
  }
}

// Optimal AI Skill Parameter Selector (maximizes Swords, Mana & AP for continuous skill chaining + smart tactical sub-cards!)
function chooseOptimalSkillParams(board, cardId, cardCfg, caster, target) {
  const hpRatio = caster.mhp > 0 ? caster.hp / caster.mhp : 1.0;
  const defHpRatio = target && target.mhp > 0 ? target.hp / target.mhp : 1.0;
  const { star } = getSkillIdentity(caster);
  const reqMp = Number((cardCfg && cardCfg.mp !== undefined) ? cardCfg.mp : 100);
  const reqAp = Number((cardCfg && cardCfg.ap !== undefined) ? cardCfg.ap : 100);
  const postMp = Math.max(0, Number(caster.mp || 0) - reqMp);
  const postAp = Math.max(0, Number(caster.ap || 0) - reqAp);

  // Dynamically weight Sword (6), Mana (2), and AP (3) so EVERY board-clearing cast
  // maximizes burst damage AND refills MP/AP to keep spamming skills continuously!
  const wHeart = hpRatio < 0.35 ? 6.5 : (hpRatio < 0.55 ? 3.2 : 0.8);
  const wMp = postMp < reqMp ? 5.8 : (postMp < 200 ? 4.4 : 2.2);
  const wAp = postAp < reqAp ? 6.0 : (postAp < 200 ? 4.6 : 2.6);
  const wSteal = (target && ((target.mp || 0) >= 100 || (target.ap || 0) >= 100)) ? 2.4 : 1.0;
  const wSword = (defHpRatio < 0.45 || postAp >= 100) ? 7.8 : 6.6;
  const weights = [0, wHeart, wMp, wAp, wSteal, 0.9, wSword];

  const starMults = getInitialGemMultipliers(cardId, star, 6);
  const tileValue = (t) => (weights[t] || 1) * (starMults[t] || 1);

  // 1. Sub-card & tactical pets: smart choice based on HP / MP / AP / enemy CC & debuffs
  if (cardId === 3013) {
    if (hpRatio < 0.50 && Number(caster._dknightMarkDmg || 0) > 0) return { t: 2 }; // Heal from mark dmg
    if ((caster.mp || 0) < 150 && (caster.ap || 0) < 150) return { t: 3 }; // Regen 200 MP/AP
    return { t: 1 }; // Burst + apply mark
  }
  if (cardId === 2301) {
    if (hpRatio < 0.52 || (caster.ap || 0) < 120) return { t: 'red' }; // Lifesteal + 100 AP
    if (target && !hasStatus(target, 6) && ((target.mp || 0) >= 100 || (target.ap || 0) >= 100)) return { t: 'yellow' }; // Stun
    return { t: 'blue' }; // High burst + 100 MP + MP drain
  }
  if (cardId === 3031) {
    if (target && !hasStatus(target, 6)) return { t: 1 }; // Stun
    if (target && !hasStatus(target, 30) && (target.mp || 0) >= 100) return { t: 2 }; // Silence
    if (target && !hasStatus(target, 49)) return { t: 4 }; // +40% dmg taken
    return { t: 3 }; // Heavy burst
  }
  if (cardId === 3017) {
    return { t: 1 }; // Kết Ấn + burst
  }
  if (cardId === 3019) {
    if (hpRatio < 0.45) return { t: 2 };
    return { t: 1 };
  }
  if (cardId === 3023) {
    if (hpRatio < 0.50) return { t: 2 };
    return { t: 1 };
  }
  if (cardId === 3021) {
    return { t: 1 };
  }

  // 2. Type-clear choice (2001 HT Yingbei): maximize Sword/Mana/AP value with 3★ x2 chosen gem!
  if (cardId === 2001) {
    let bestT = 6;
    let bestScore = -1;
    for (let t = 1; t <= 6; t++) {
      let cnt = 0;
      for (let r = 0; r < board.rows; r++) {
        for (let c = 0; c < board.cols; c++) if (board.grid[r][c] === t) cnt++;
      }
      const mult = star >= 3 ? 2 : 1;
      const sc = cnt * (weights[t] || 1) * mult;
      if (sc > bestScore) { bestScore = sc; bestT = t; }
    }
    return { t: bestT };
  }

  // 3. Row-clear pets (3001, 3008, 3081, 200024): pick top N highest Sword+Mana+AP rows!
  if (ROW_CLEAR_PETS.has(cardId)) {
    const needRows = (cardId === 200024 && star >= 3) ? 4 : Number((cardCfg && cardCfg.row) || 3);
    const rowScores = [];
    for (let r = 0; r < board.rows; r++) {
      let sc = 0;
      for (let c = 0; c < board.cols; c++) {
        sc += tileValue(board.grid[r][c]);
      }
      rowScores.push({ r, sc });
    }
    rowScores.sort((a, b) => b.sc - a.sc);
    const out = { selected: rowScores.slice(0, needRows).map((x) => x.r) };
    if (cardId === 3081) out.t = 1;
    return out;
  }

  // 4. Multi-bomb pets (200021 MG Issylt): greedily pick optimal 3x3 (or 5x5 at 3★+) bomb centers!
  if (BOMB_CLEAR_PETS.has(cardId)) {
    const is5x5 = cardId === 200021 && star >= 3;
    const rad = is5x5 ? 2 : 1;
    const needBombs = is5x5 ? 1 : Number((cardCfg && cardCfg.bomb) || 3);
    const chosen = [];
    const covered = new Set();
    for (let b = 0; b < needBombs; b++) {
      let best = { r: 3, c: 3, sc: -1 };
      for (let r = rad; r < board.rows - rad; r++) {
        for (let c = rad; c < board.cols - rad; c++) {
          let sc = 0;
          for (let dr = -rad; dr <= rad; dr++) {
            for (let dc = -rad; dc <= rad; dc++) {
              const k = `${r + dr},${c + dc}`;
              if (covered.has(k)) continue;
              sc += tileValue(board.grid[r + dr][c + dc]);
            }
          }
          if (sc > best.sc) best = { r, c, sc };
        }
      }
      chosen.push(best.r * 8 + best.c);
      for (let dr = -rad; dr <= rad; dr++) {
        for (let dc = -rad; dc <= rad; dc++) covered.add(`${best.r + dr},${best.c + dc}`);
      }
    }
    return { selected: chosen, r: Math.floor(chosen[0] / 8), c: chosen[0] % 8 };
  }

  // 5. Cross-clear pets (3005, 3007, 3012, 3014, 3016, 3018, 3027, 3029, 200025): pick best 1 or 2 cross centers!
  if (CROSS_CLEAR_PETS.has(cardId)) {
    const needPicks = (cardId === 3007 || cardId === 3016) ? 2 : 1;
    const chosen = [];
    const covered = new Set();
    for (let p = 0; p < needPicks; p++) {
      let best = { r: 3, c: 3, sc: -1 };
      for (let r = 0; r < board.rows; r++) {
        for (let c = 0; c < board.cols; c++) {
          let sc = 0;
          for (let cc = 0; cc < board.cols; cc++) {
            const k = `${r},${cc}`;
            if (!covered.has(k)) sc += tileValue(board.grid[r][cc]);
          }
          for (let rr = 0; rr < board.rows; rr++) {
            if (rr === r) continue;
            const k = `${rr},${c}`;
            if (!covered.has(k)) sc += tileValue(board.grid[rr][c]);
          }
          if (sc > best.sc) best = { r, c, sc };
        }
      }
      chosen.push({ r: best.r, c: best.c });
      for (let cc = 0; cc < board.cols; cc++) covered.add(`${best.r},${cc}`);
      for (let rr = 0; rr < board.rows; rr++) covered.add(`${rr},${best.c}`);
    }
    const baseOut = needPicks === 1 ? { r: chosen[0].r, c: chosen[0].c } : { selected: chosen };
    if (cardId === 3027 || cardId === 3029) baseOut.t = 1;
    return baseOut;
  }

  return {};
}

// Execute any of the 46 Active Skill Pets using exact pet_configs.json card config!
// Supports BOTH Player casting (isBossCaster=false) AND Arena AI Opponent casting (isBossCaster=true)!
function executePetActiveSkill(room, cardId, plain, petConfig, stripInternal, buildWinRewards, isBossCaster = false) {
  const caster = isBossCaster ? room.boss : room.player;
  const target = isBossCaster ? room.player : room.boss;
  const cardCfg = (petConfig && petConfig.card) || {};
  const { star, d_p: casterDp } = getSkillIdentity(caster);
  const subKey = plain.t !== undefined ? String(plain.t) : (plain.cardType !== undefined ? String(plain.cardType) : null);
  const subCfg = (cardCfg.cards && subKey && cardCfg.cards[subKey]) ? cardCfg.cards[subKey] : null;

  // Exact MP/AP post-skill regen gated by verbatim star descriptions:
  let mpCost = 0;
  let apCost = 0;
  let rgMp = Number((subCfg && subCfg.rg_mp) || 0);
  let rgAp = Number((subCfg && subCfg.rg_ap) || 0);
  // Top-level rg_mp/rg_ap: 403/3011 always; 3023 & 3031 ONLY at 4★ (per verbatim text!)
  if (cardCfg.rg_mp && (cardId !== 3023 && cardId !== 3031 || star >= 4)) {
    rgMp += Number(cardCfg.rg_mp);
  }
  if (cardCfg.rg_ap && (cardId !== 3023 && cardId !== 3031 || star >= 4)) {
    rgAp += Number(cardCfg.rg_ap);
  }

  if (cardId === 2301 && subCfg) {
    if (subKey === 'yellow') {
      mpCost = Number(subCfg.mp !== undefined ? subCfg.mp : 150);
      apCost = Number(subCfg.ap !== undefined ? subCfg.ap : 150);
    } else {
      mpCost = Number(cardCfg.mp !== undefined ? cardCfg.mp : 100);
      apCost = Number(cardCfg.ap !== undefined ? cardCfg.ap : 100);
      if (subKey === 'red' && subCfg.ap) rgAp += Number(subCfg.ap);
      if (subKey === 'blue' && subCfg.mn) rgMp += Number(subCfg.mn);
    }
  } else if (subCfg) {
    if (subCfg.mp !== undefined) mpCost = Number(subCfg.mp);
    else if (subCfg.mn !== undefined) mpCost = Number(subCfg.mn);
    else if (cardCfg.mp !== undefined) mpCost = Number(cardCfg.mp);

    if (subCfg.ap !== undefined) apCost = Number(subCfg.ap);
    else if (cardCfg.ap !== undefined) apCost = Number(cardCfg.ap);
  } else {
    mpCost = cardCfg.mp !== undefined ? Number(cardCfg.mp) : 100;
    apCost = cardCfg.ap !== undefined ? Number(cardCfg.ap) : 100;
  }

  caster.mp = Math.max(0, (caster.mp || 0) - mpCost);
  caster.ap = Math.max(0, (caster.ap || 0) - apCost);

  // Snapshot before skill bonus damage/stack for a_user_perona / a_user_x / a_user_akuma / a_user_megas1
  const preSkillUsers = [stripInternal(room.boss), stripInternal(room.player)];

  if (star >= 3 && cardCfg.rg_mp_3star) rgMp += Number(cardCfg.rg_mp_3star);
  if (star >= 3 && cardCfg.rg_ap_3star) rgAp += Number(cardCfg.rg_ap_3star);

  // Apply status effects & stacks (deduplicated & exact to verbatim star/probability rules!)
  let stackCount = 0;
  const isArena = room && room.mode === 'arena';
  const isDp = casterDp > 0;

  if (subCfg && subCfg.effect) {
    // 3031 GL Akuma: couple with Angelina (20831) upgrades ratio_couple (40%/80%) and effect_couple (-50% Kiếm / +40% ST nhận)!
    const isCouple = cardId === 3031 && !!caster._akumaAngelina;
    const effToApply = (isCouple && Array.isArray(subCfg.effect_couple)) ? subCfg.effect_couple : subCfg.effect;
    const procRatio = cardId === 3031 && (isCouple ? subCfg.ratio_couple : subCfg.ratio)
      ? Number(isCouple ? subCfg.ratio_couple : subCfg.ratio)
      : 100;
    if (procRatio >= 100 || Math.random() * 100 < procRatio) {
      stackCount = Math.max(stackCount, applyStatusList(caster, target, effToApply));
    }
  }
  if (subCfg && subCfg.effect_4star && star >= 4) stackCount = Math.max(stackCount, applyStatusList(caster, target, subCfg.effect_4star));

  const upgradedIds = new Set();
  if (star >= 4 && Array.isArray(cardCfg.effect_4star)) {
    for (const e of cardCfg.effect_4star) if (e && e.id !== undefined) upgradedIds.add(Number(e.id));
  }
  if (star >= 3 && Array.isArray(cardCfg.effect_3star)) {
    for (const e of cardCfg.effect_3star) if (e && e.id !== undefined) upgradedIds.add(Number(e.id));
  }
  if (Array.isArray(cardCfg.effect)) {
    const baseEffs = cardCfg.effect
      .filter((e) => e && !upgradedIds.has(Number(e.id)))
      .map((e) => {
        const copy = { ...e };
        // 3010 MG Yuki: tag _is4Star & Arena 1-turn duration
        if (cardId === 3010 && Number(copy.id) === 60) {
          copy._is4Star = star >= 4;
          if (isArena) copy.turn = 2;
        }
        // 3081 MGs Reaper 3★: Lưỡi Hái scales from -10%/+10% -> -20%/+20%!
        if (cardId === 3081 && Number(copy.id) === 69 && star >= 3) {
          copy.reduce = Number(copy.reduce_4star || 20);
          copy.more_st = Number(copy.more_st_4star || 20);
        }
        // 200025 MG TwinFlame 4★: crit dmg buff scales 20% -> 35%!
        if (cardId === 200025 && Number(copy.id) === 43 && star >= 4) {
          copy.v = Number(copy.v_4star || 35);
        }
        return copy;
      });
    if (baseEffs.length > 0) {
      if (cardId === 3018) {
        const procPct = star >= 3 ? Number(cardCfg.ratio_3star || 33) : (star >= 2 ? Number(cardCfg.ratio_2star || 11) : Number(cardCfg.ratio_0star || 5));
        if (Math.random() * 100 < procPct) stackCount = Math.max(stackCount, applyStatusList(caster, target, baseEffs));
      } else if (cardId === 3016 && isArena) {
        // 3016 MG Hyon: 40% Silence chance in Arena PVP
        if (Math.random() * 100 < Number(cardCfg.ratio_pvp || 40)) stackCount = Math.max(stackCount, applyStatusList(caster, target, baseEffs));
      } else if (cardId === 3081) {
        // 3081 MGs Reaper: 35% (3★: 50%) chance to inflict Lưỡi Hái (id:69)!
        const procPct = star >= 3 ? Number(cardCfg.ratio_3star || 50) : Number(cardCfg.ratio || 35);
        if (Math.random() * 100 < procPct) stackCount = Math.max(stackCount, applyStatusList(caster, target, baseEffs));
      } else {
        stackCount = Math.max(stackCount, applyStatusList(caster, target, baseEffs));
      }
      // 3019 GL Chess Master 2★ verbatim: "x2 Nước cờ khi ra kỹ năng"
      if (cardId === 3019 && star >= 2) {
        stackCount = Math.max(stackCount, applyStatusList(caster, target, baseEffs));
      }
    }
  }
  if (cardCfg.effect_3star && star >= 3) stackCount = Math.max(stackCount, applyStatusList(caster, target, cardCfg.effect_3star));
  // 2301 GL Lucky ONLY accumulates Vận Mệnh when Đột Phá (d_p > 0)!
  // 3027 (Mana eaten), 3029 (exploded rows), 3031 (Heart eaten) accumulate strictly post-clear!
  const POST_CLEAR_STACK_PETS = new Set([3027, 3029, 3031]);
  if (cardCfg.effect_stack && (cardId !== 2301 || isDp) && !POST_CLEAR_STACK_PETS.has(cardId)) {
    stackCount = Math.max(stackCount, applyStatusList(caster, target, cardCfg.effect_stack));
  }
  // Note: 3017 GL Aqua 3★ effect_shield (id:33 -> id:32) increments every 3 player turns in applyPassiveAfterSwap!
  if (cardCfg.effect_shield && cardId !== 3017 && star >= 3) stackCount = Math.max(stackCount, applyStatusList(caster, target, cardCfg.effect_shield));
  if (cardCfg.effect_clean && (cardId !== 2301 || isDp)) stackCount = Math.max(stackCount, applyStatusList(caster, target, cardCfg.effect_clean));
  // 3029 GL Perona Bất Tử is triggered strictly at 4★ & >=10 Đoạt Mệnh (once/match) after row-clear below!
  if (cardCfg.effect_4star && star >= 4) {
    const eff4 = cardCfg.effect_4star.map((e) => {
      if (cardId === 3010 && Number(e.id) === 60) {
        return { ...e, _is4Star: true, turn: isArena ? 2 : Number(e.turn || 3) };
      }
      return e;
    });
    stackCount = Math.max(stackCount, applyStatusList(caster, target, eff4));
  }

  // Exact per-pet cleanse mechanics from verbatim descriptions:
  // - 355 Sphinx: "Xóa bỏ hiệu ứng bất lợi trên bản thân và đồng đội"
  if (cardId === 355 && Array.isArray(caster.a_stt)) {
    caster.a_stt = caster.a_stt.filter((s) => s.target !== 'op');
  }
  // - 3014 MG Nhusago 4★: "Có 30% tỉ lệ giải độc cho mỗi đồng đội"
  if (cardId === 3014 && star >= 4 && Math.random() * 100 < Number(cardCfg.ratio_4star || 30) && Array.isArray(caster.a_stt)) {
    caster.a_stt = caster.a_stt.filter((s) => Number(s.id) !== 12 && Number(s.id) !== 49 && s.target !== 'op');
  }
  // - 3023 GL Fairy: Each Tầng Khí adds 5% (4★: 10%) chance to cleanse all debuffs on skill cast!
  if (cardId === 3023 && Array.isArray(caster.a_stt)) {
    const st35 = getStatus(caster, 35);
    const tkCount = st35 ? Number(st35.count || 1) : Math.max(1, stackCount);
    const cleanPct = tkCount * (star >= 4 ? 10 : 5);
    if (Math.random() * 100 < cleanPct) {
      caster.a_stt = caster.a_stt.filter((s) => s.target !== 'op');
    }
  }
  // - 2301 GL Lucky Đột Phá (d_p >= 1): +4/+5 Vận Mệnh + ally +50 MP/AP + cumulative 30% cleanse!
  if (cardId === 2301 && isDp) {
    if (cardCfg.effect_stack) {
      const vmGain = subKey === 'yellow' ? 5 : 4;
      for (let k = 1; k < vmGain; k++) stackCount = Math.max(stackCount, applyStatusList(caster, target, cardCfg.effect_stack));
    }
    if (subKey === 'blue') rgMp += 50;
    if (subKey === 'red') rgAp += 50;
    if (Array.isArray(caster.a_stt)) {
      caster._luckyCleanAcc = (Number(caster._luckyCleanAcc) || 0) + 30;
      if (Math.random() * 100 < caster._luckyCleanAcc) {
        caster.a_stt = caster.a_stt.filter((s) => s.target !== 'op');
        caster._luckyCleanAcc = 0;
      }
    }
  }
  if (cardId === 2301 && star >= 4 && subKey === 'blue') {
    target.mp = Math.max(0, (target.mp || 0) - 100);
  }
  // - 3013 GL DKnight Skill 1 places mark (starts tracking accumulated damage for Skill 2 heal!)
  if (cardId === 3013 && subKey === '1') {
    caster._dknightMarked = true;
  }

  // Direct heals (exact per verbatim descriptions!)
  let directHeal = 0;
  if (cardId === 3013 && subKey === '2') {
    // 3013 GL DKnight Skill 2: "10000 + 30% ST gây ra từ khi có dấu ấn (tối đa 100k ST tích lũy)"
    const accDmg = Math.min(100000, Number(caster._dknightMarkDmg || 0));
    directHeal += 10000 + Math.round(accDmg * 0.30);
    caster._dknightMarkDmg = 0;
  } else if (cardId === 3019) {
    // 3019 GL Chess Master: "Hồi (2% x Nước cờ) HP tối đa cho bản thân (tối đa 10 Nước cờ)"
    const st42 = getStatus(caster, 42);
    const nc = Math.min(10, st42 ? Number(st42.count || 1) : Math.max(1, stackCount));
    directHeal += Math.round(caster.mhp * (0.02 * nc));
  } else if (subCfg && subCfg.heal) {
    const hVal = Number(subCfg.heal);
    directHeal += hVal > 100 ? hVal : Math.round(caster.mhp * (hVal / 100));
  } else if (cardCfg.heal && !subCfg && cardId !== 2005) {
    // Note: 2005 HT Shura heals 10% of DAMAGE DEALT (lifesteal below), NOT % maxHP!
    const hVal = Number(cardCfg.heal);
    directHeal += hVal > 100 ? hVal : Math.round(caster.mhp * (hVal / 100));
  }
  if (star >= 3 && cardCfg.heal_3star && cardId !== 3011) {
    // Note: 3011 GL Glank heals 50% of DAMAGE DEALT at 4★ (below), NOT 50% maxHP at 3★!
    directHeal += Math.round(caster.mhp * (Number(cardCfg.heal_3star) / 100));
  }
  // Stack-milestone heals (3021 requires 2★+; 2301 requires Đột Phá; 3027 >=50 -> 40%)
  if (cardCfg.heals && stackCount > 0) {
    const allowStackHeal = (cardId !== 3021 || star >= 2) && (cardId !== 2301 || isDp);
    if (allowStackHeal) {
      const pct = (cardId === 3027 && stackCount >= 50) ? 40 : lookupThreshold(cardCfg.heals, stackCount);
      if (pct > 0) directHeal += Math.round(caster.mhp * (pct / 100));
    }
  }
  if (cardCfg.heals_by_stack && stackCount > 0) {
    const pct = lookupThreshold(cardCfg.heals_by_stack, stackCount);
    if (pct > 0) directHeal += Math.round(caster.mhp * (pct / 100));
  }
  if (directHeal > 0) {
    caster.hp = Math.min(caster.mhp, caster.hp + directHeal);
  }

  if (cardCfg.destroy_mana) target.mp = Math.max(0, (target.mp || 0) - Number(cardCfg.destroy_mana));
  if (cardCfg.destroy_angry) target.ap = Math.max(0, (target.ap || 0) - Number(cardCfg.destroy_angry));

  const isDirect = DIRECT_SKILL_PETS.has(cardId);
  let boardRes = null;
  let clearedCount = 0;
  const i_dm = {};
  if (directHeal > 0) i_dm.heal = directHeal;
  if (rgMp > 0) i_dm.mp = rgMp;
  if (rgAp > 0) i_dm.ap = rgAp;

  if (!isDirect) {
    const cells = selectCellsForSkill(room.board, cardId, plain, cardCfg, caster);
    const chosenT = Number(plain.t || plain.type || (Array.isArray(plain.selected) ? plain.selected[0] : 0));
    const multMap = getInitialGemMultipliers(cardId, star, chosenT);
    boardRes = clearBoardCells(room.board, cells, multMap);
    const tc = boardRes.totalCounts;
    for (let t = 1; t <= 6; t++) clearedCount += (tc[t] || 0);

    // Exact per-pet post-clear stack accumulation from verbatim in-game descriptions:
    // - 3029 GL Perona: +1 Đoạt Mệnh per exploded horizontal row (3★ max 50; 4★ every 3rd cast cleanses; >=10 triggers Bất Tử once/match!)
    if (cardId === 3029 && cardCfg.effect_stack) {
      const rows = Math.max(1, Number(caster._peronaExplodedRows || 1));
      for (let k = 0; k < rows; k++) applyStatusList(caster, target, cardCfg.effect_stack);
      stackCount = getPetStackCount(caster, 3029);
      caster._castCount3029 = (Number(caster._castCount3029) || 0) + 1;
      if (star >= 4 && caster._castCount3029 % 3 === 0 && Array.isArray(caster.a_stt)) {
        caster.a_stt = caster.a_stt.filter((s) => s.target !== 'op');
      }
      if (star >= 4 && stackCount >= 10 && !caster._peronaBattuUsed) {
        caster._peronaBattuUsed = true;
        // Always grant permanent Bất Tử (turn: 99999, non-stacking) until consumed by lethal hit!
        if (!Array.isArray(caster.a_stt)) caster.a_stt = [];
        if (!hasStatus(caster, 52)) {
          caster.a_stt.push({ id: 52, v: 35, turn: 99999, target: 'team' });
        }
      }
    }
    // - 3027 Galaxy X: +1 Long Nhãn per Mana gem eaten (0 if 0 Mana! 3★ max 100); 4★ every 3rd cast cleanses; >=80 Tất Sát executes <20% HP on 3rd cast!
    if (cardId === 3027 && cardCfg.effect_stack) {
      const manaEaten = Number(tc[2] || 0);
      for (let k = 0; k < manaEaten; k++) applyStatusList(caster, target, cardCfg.effect_stack);
      stackCount = getPetStackCount(caster, 3027);
      caster._castCount3027 = (Number(caster._castCount3027) || 0) + 1;
      if (star >= 4 && caster._castCount3027 % 3 === 0 && Array.isArray(caster.a_stt)) {
        caster.a_stt = caster.a_stt.filter((s) => s.target !== 'op');
      }
      if (stackCount >= 80 && caster._castCount3027 % 3 === 0 && target.mhp < 1000000000 && target.hp <= target.mhp * 0.2) {
        target.hp = 0;
      }
    }
    // - 3031 GL Akuma: +1 Tình Yêu per Heart gem eaten (0 if 0 Hearts! 4★ x2 Hearts); 4★ cumulative 35% cleanse!
    if (cardId === 3031 && cardCfg.effect_stack) {
      const heartsEaten = Number(tc[1] || 0) * (star >= 4 ? 2 : 1);
      for (let k = 0; k < heartsEaten; k++) applyStatusList(caster, target, cardCfg.effect_stack);
      stackCount = getPetStackCount(caster, 3031);
      if (star >= 4 && Array.isArray(caster.a_stt)) {
        caster._akumaCleanAcc = (Number(caster._akumaCleanAcc) || 0) + 35;
        if (Math.random() * 100 < caster._akumaCleanAcc) {
          caster.a_stt = caster.a_stt.filter((s) => s.target !== 'op');
          caster._akumaCleanAcc = 0;
        }
      }
    }
    // Refresh exact live stack count for all other stack-based pets (3013, 3019, 3021, 3023, 3081, 2301)
    if (PET_STACK_STATUS_ID[cardId]) {
      stackCount = getPetStackCount(caster, cardId);
    }
    // - 3012 Mega FirePunch 4★: reduce opponent AP by 10 x AP gems cleared!
    if (cardCfg.destroy_angry_factor && clearedCount > 0) {
      const apDrain = cardId === 3012
        ? (star >= 4 ? Number(tc[3] || 0) * 10 : 0)
        : clearedCount * Number(cardCfg.destroy_angry_factor);
      if (apDrain > 0) target.ap = Math.max(0, (target.ap || 0) - apDrain);
    }

    const starMult = (cardCfg.value_4star && star >= 4) ? Number(cardCfg.value_4star) : 1;
    if (tc[1] > 0) {
      // Exact real online Heart-gem heal rate (~1.5% baseMhp/gem for Player/AI, ~0.25%/gem for PvE Boss)
      const isPveBoss = caster.is_boss && !caster.is_bot;
      const baseHpRef = Number(caster._baseMhp || caster.mhp || 50000);
      const rawH = target._isFairy || caster._isFairy
        ? fairyHeartAmount(caster,target,tc[1],cardId===3015 && star>=3 ? 2 : 1)
        : Math.round(baseHpRef * (isPveBoss ? 0.0025 : 0.015) * tc[1]);
      const actualH = Math.max(0, Math.min(caster.mhp - caster.hp, rawH));
      caster.hp = Math.min(caster.mhp, caster.hp + actualH);
      i_dm.heal = (i_dm.heal || 0) + actualH;
    }
    if (tc[2] > 0) {
      const m = tc[2] * 20 * starMult;
      caster.mp = Math.min(caster.mmp, caster.mp + m);
      i_dm.mp = (i_dm.mp || 0) + m;
    }
    if (tc[3] > 0) {
      const rawAp = tc[3] * 25 * starMult;
      const a = target._isFairy ? Math.min(rawAp, Math.max(0,caster.map-caster.ap)) : rawAp;
      caster.ap = Math.min(caster.map, caster.ap + a);
      i_dm.ap = (i_dm.ap || 0) + a;
    }
    if (tc[4] > 0) {
      if (Math.random() < 0.5) {
        if (drainAllowed(target,41)) {
          const stAp = Math.min(target.ap || 0, tc[4] * (target._isFairy ? 25 : 20));
          const received = Math.min(stAp,Math.max(0,caster.map - caster.ap));
          target.ap = Math.max(0, (target.ap || 0) - stAp);
          caster.ap = Math.min(caster.map, caster.ap + stAp);
          i_dm.st_ap = -stAp;
          i_dm.ab_ap = target._isFairy ? received : stAp;
        }
      } else {
        if (drainAllowed(target,40)) {
          const stMp = Math.min(target.mp || 0, tc[4] * 20);
          target.mp = Math.max(0, (target.mp || 0) - stMp);
          caster.mp = Math.min(caster.mmp, caster.mp + stMp);
          i_dm.st_mp = -stMp;
          i_dm.ab_mp = stMp;
        }
      }
    }
    if (tc[5] > 0) {
      caster._ar = (caster._ar || 0) + tc[5] * 40;
      i_dm.ar = tc[5];
    }
  }

  const isPureSupportSub = subCfg && !subCfg.factor && (subCfg.heal || subCfg.rg_mp || subCfg.rg_ap);
  const hasExplicitSkillDmg = !!(
    (subCfg && subCfg.factor) ||
    cardCfg.factor ||
    (Array.isArray(cardCfg.factors) && cardCfg.factors.length > 0) ||
    cardCfg.factor_diamond
  );
  const isPureBoardClear = !isDirect && !hasExplicitSkillDmg;
  // Active board-clearing pets that ALSO have a separate dataSkill<PID> damage popup (verified from real online captures:
  // dot.i_dm.datt.dmg = Sword-gem damage ONLY, a_user_* = HP AFTER sword damage / BEFORE skill damage,
  // dataSkill<PID>.dmg = Skill bonus damage ONLY, top.a_user & dataSkill<PID>.a_user = HP AFTER both!)
  const ACTIVE_DATA_SKILL_8 = new Set([3017, 3019, 3021, 3023, 3027, 3029, 3031, 3081]);
  const isSplitDmgPet = ACTIVE_DATA_SKILL_8.has(cardId);
  const swordsCleared = (boardRes && boardRes.totalCounts && boardRes.totalCounts[6]) || 0;
  let swordDmg = 0;
  let skillDmg = 0;
  let finalDmg = 0;
  let isCrit = false;
  let useAngry = false;

  // Snapshot HP after sword phase (for a_user_x / a_user_perona / a_user_akuma / a_user_megas1)
  // while keeping exact pre-skill a_stt snapshot so client animates status popups accurately!
  const targetIdx = isBossCaster ? 1 : 0;

  if (isSplitDmgPet) {
    // Phase 1: Sword-gem damage (if swordsCleared > 0)
    if (swordsCleared > 0) {
      useAngry = (caster.ap || 0) >= 100;
      if (useAngry) caster.ap = Math.max(0, caster.ap - 100);
      const swordScale = swordGemScale(caster,target,swordsCleared,useAngry);
      const swRes = computeDamage(caster, target, swordScale);
      swordDmg = swRes.finalDmg;
      if (isBossCaster && caster._isWorldBoss && swordDmg > 0) {
        caster._wbDmgHits = (Number(caster._wbDmgHits) || 0) + 1;
        caster._wbSkillHitCounted = true;
        if (caster._wbDmgHits >= 10) swordDmg = 1000000000;
      }
      applyDamageToTarget(target, swordDmg);
      if (swRes.isCrit) isCrit = true;
      i_dm.datt = {
        have_use_angry: useAngry,
        v_use_angry: useAngry ? -100 : 0,
        return_dmg: false,
        is_crit: swRes.isCrit,
        dmg: -swordDmg,
      };
    }
    // Sync preSkillUsers target HP right after Sword damage (BEFORE Skill bonus damage!)
    if (preSkillUsers[targetIdx]) {
      preSkillUsers[targetIdx].hp = target.hp;
    }

    // Phase 2: Separate Skill / passive bonus damage (shown by dataSkill<PID>.dmg and subtracted from mid -> final HP!)
    const arrFactor = Array.isArray(cardCfg.factors) ? Number(cardCfg.factors[Math.min(star, cardCfg.factors.length - 1)]) : 0;
    const rawFactor = Number((subCfg && subCfg.factor) || cardCfg.factor || arrFactor || 0);
    const stackBonusPct = lookupThreshold(cardCfg.bonus_dmg, stackCount);
    const stackMult = 1 + stackBonusPct / 400;
    const skillAngry = !useAngry && (caster.ap || 0) >= 100;
    if (skillAngry) {
      caster.ap = Math.max(0, caster.ap - 100);
      useAngry = true;
    }
    if (rawFactor > 0) {
      const skScale = rawFactor * 0.85 * stackMult * (skillAngry ? 1.5 : 1.0);
      const skRes = computeDamage(caster, target, skScale);
      skillDmg += skRes.finalDmg;
      if (skRes.isCrit) isCrit = true;
    }
    if ((cardCfg.factor_diamond || cardId === 3029) && clearedCount > 0) {
      let bonusGemDmg = 0;
      const fd = Number(cardCfg.factor_diamond || 10);
      if (cardId === 3027) {
        // 3027 Galaxy X verbatim: "Gây ST: [Hệ số Tổng viên ăn] x Kiếm x 10" (config factor_diamond=10 -> 10% x tổng viên x ATK)
        const xRes = computeDamage(caster, target, (fd * clearedCount) / 100);
        bonusGemDmg = xRes.finalDmg;
        if (xRes.isCrit) isCrit = true;
      } else if (cardId === 3029) {
        // 3029 GL Perona verbatim: "Gây ST: [Hệ số Tổng viên ăn] x [Hệ số viên Kiếm ăn được] x Kiếm"
        // (hệ số viên Kiếm = số lượng viên Kiếm ăn được; config factor_diamond=10 -> 10% x tổng_viên x số_kiếm x 1 Kiếm,
        // matches real online captures across 10 samples!)
        const pScale = Math.max(0.85, clearedCount * Math.max(1, swordsCleared) * (fd / 100) * 0.85);
        const pRes = computeDamage(caster, target, pScale);
        bonusGemDmg = pRes.finalDmg;
        if (pRes.isCrit) isCrit = true;
      } else {
        bonusGemDmg = Math.round(fd * clearedCount);
        if (cardId === 3021 && stackBonusPct > 0) {
          bonusGemDmg = Math.round(fd * (boardRes ? boardRes.initialCount : clearedCount) * (stackBonusPct / 100));
        }
        if (cardId === 3019 && star >= 3) {
          const st42 = getStatus(caster, 42);
          const nc = st42 ? Number(st42.count || 0) : stackCount;
          if (nc >= 10) {
            bonusGemDmg = Math.round(bonusGemDmg * (1 + 0.1 * (Math.min(30, nc) - 9)));
          }
        }
      }
      skillDmg += bonusGemDmg;
    }
    if (star >= 4 && cardCfg.dmg_hp_4star) {
      skillDmg += Math.round(caster.hp * (Number(cardCfg.dmg_hp_4star) / 100));
    }
    const cappedTargetMaxHp = getPercentHpCap(target, 'mhp');
    if (star >= 4 && cardCfg.bonus_dmg_4star) {
      const reqStacks = { 3027: 50, 3029: 30, 3031: 50, 3081: 10 }[cardId] || 0;
      if (stackCount >= reqStacks) {
        skillDmg += Math.round(cappedTargetMaxHp * (Number(cardCfg.bonus_dmg_4star) / 100));
      }
    }
    if (cardId === 3017 && target.mhp < 1000000000 && target.hp > 0) {
      const hpRatio = target.mhp > 0 ? (target.hp / target.mhp) * 100 : 100;
      if (hpRatio <= (star >= 4 ? 30 : 10) && Math.random() * 100 < (star >= 4 ? 30 : 5)) {
        skillDmg = Math.max(skillDmg, target.hp);
      }
    }
    if (skillDmg > 0) {
      if (isBossCaster && caster._isWorldBoss && !caster._wbSkillHitCounted) {
        caster._wbDmgHits = (Number(caster._wbDmgHits) || 0) + 1;
        if (caster._wbDmgHits >= 10) skillDmg = 1000000000;
      }
      applyDamageToTarget(target, skillDmg);
    }
    if (caster._wbSkillHitCounted) caster._wbSkillHitCounted = false;
    finalDmg = swordDmg + skillDmg;
  } else if (!isPureSupportSub && (!isPureBoardClear || swordsCleared > 0)) {
    // Pure board-clearing pets (2001, 2002, 2007, 2008, 3001, 3004, 3005, 3007, 3008, 3012, 3014, 3016, 3018, 200021..200025)
    // and direct-skill pets (84..3013, 2301, 3025, 3033):
    const arrFactor = Array.isArray(cardCfg.factors) ? Number(cardCfg.factors[Math.min(star, cardCfg.factors.length - 1)]) : 0;
    const rawFactor = Number((subCfg && subCfg.factor) || cardCfg.factor || arrFactor || 0);
    const stackBonusPct = lookupThreshold(cardCfg.bonus_dmg, stackCount);
    const stackMult = 1 + stackBonusPct / 400;

    useAngry = (caster.ap || 0) >= 100;
    if (useAngry) caster.ap = Math.max(0, caster.ap - 100);
    const scale = isPureBoardClear
      ? swordGemScale(caster,target,swordsCleared,useAngry)
      : (rawFactor || 3.5) * 0.85 * (useAngry ? 1.5 : 1);
    let forceCrit = false;
    if (cardId === 2301) {
      caster._castCount2301 = (Number(caster._castCount2301) || 0) + 1;
      if (caster._castCount2301 % 4 === 0) forceCrit = true;
    }
    const savedCrit = caster._crit;
    if (forceCrit) caster._crit = 100;
    const dmgRes = computeDamage(caster, target, scale * stackMult);
    if (forceCrit) caster._crit = savedCrit;
    finalDmg = dmgRes.finalDmg;

    if (cardId === 3011 && cardCfg.factor_diamond) {
      let shieldsOnBoard = 0;
      for (let r = 0; r < room.board.rows; r++) {
        for (let c = 0; c < room.board.cols; c++) if (room.board.grid[r][c] === 5) shieldsOnBoard++;
      }
      finalDmg += Math.round(Number(cardCfg.factor_diamond) * shieldsOnBoard);
    } else if (cardCfg.factor_diamond && clearedCount > 0) {
      finalDmg += Math.round(Number(cardCfg.factor_diamond) * clearedCount);
    }
    if (star >= 4 && cardCfg.dmg_hp_4star) {
      finalDmg += Math.round(caster.hp * (Number(cardCfg.dmg_hp_4star) / 100));
    }
    if (cardCfg.bonus_percent_hp_attack) {
      finalDmg += Math.round(getPercentHpCap(target, 'hp') * (Number(cardCfg.bonus_percent_hp_attack) / 100));
    }

    const cappedTargetHp = getPercentHpCap(target, 'hp');
    const cappedTargetMaxHp = getPercentHpCap(target, 'mhp');
    if (star >= 4 && subCfg && subCfg.bonus_dmg_4star) {
      const liveSt = PET_STACK_STATUS_ID[cardId] ? getPetStackCount(caster, cardId) : stackCount;
      finalDmg += Math.round(cappedTargetMaxHp * ((Number(subCfg.bonus_dmg_4star) * Math.max(1, liveSt)) / 100));
    } else if (star >= 4 && cardCfg.bonus_dmg_4star) {
      if (cardId === 2301 && isDp) {
        const lowHp = target.mhp > 0 && target.hp < target.mhp * 0.1;
        finalDmg += Math.round(cappedTargetMaxHp * (lowHp ? 0.06 : 0.05));
      } else if (cardId === 2301) {
        finalDmg += Math.round(cappedTargetHp * (Number(cardCfg.bonus_dmg_4star) / 100));
      }
    }

    isCrit = dmgRes.isCrit;
    if (isBossCaster && caster._isWorldBoss && finalDmg > 0) {
      caster._wbDmgHits = (Number(caster._wbDmgHits) || 0) + 1;
      if (caster._wbDmgHits >= 10) finalDmg = 1000000000;
    }
    applyDamageToTarget(target, finalDmg);
    if (cardId === 3013 && caster._dknightMarked && finalDmg > 0) {
      caster._dknightMarkDmg = Math.min(100000, (Number(caster._dknightMarkDmg) || 0) + finalDmg);
    }

    if (subCfg && subCfg.ls) {
      const lsHeal = Math.round(finalDmg * Number(subCfg.ls));
      caster.hp = Math.min(caster.mhp, caster.hp + lsHeal);
      directHeal += lsHeal;
      i_dm.heal = (i_dm.heal || 0) + lsHeal;
    } else if (cardId === 2005 && finalDmg > 0) {
      const lsHeal = Math.round(finalDmg * 0.10);
      caster.hp = Math.min(caster.mhp, caster.hp + lsHeal);
      directHeal += lsHeal;
      i_dm.heal = (i_dm.heal || 0) + lsHeal;
    } else if (cardId === 3011 && star >= 4 && finalDmg > 0) {
      const lsHeal = Math.round(finalDmg * 0.50);
      caster.hp = Math.min(caster.mhp, caster.hp + lsHeal);
      directHeal += lsHeal;
      i_dm.heal = (i_dm.heal || 0) + lsHeal;
    }

    i_dm.datt = {
      have_use_angry: useAngry,
      v_use_angry: useAngry ? -100 : 0,
      return_dmg: false,
      is_crit: isCrit,
      dmg: -finalDmg,
    };
  }

  // Refund post-skill MP/AP AFTER useAngry so refunded AP (e.g. 2301 Red +100 AP, 3013 S1 +50 AP, 3023/3031 +50 AP) is never consumed by useAngry!
  if (rgMp > 0) caster.mp = Math.min(caster.mmp, (caster.mp || 0) + rgMp);
  if (rgAp > 0) caster.ap = Math.min(caster.map, (caster.ap || 0) + rgAp);

  const users = [stripInternal(room.boss), stripInternal(room.player)];
  const teamWin = target.hp <= 0 ? (isBossCaster ? 'B' : 'A') : '';

  const payload = {
    t_card: 1,
    code: 1,
    card: cardId,
    team_win: teamWin,
    return_dmg: false,
    is_crit: isCrit,
    dot: { i_dm },
    a_user: users,
  };
  // NOTE: Real online ActiveCard (t_card=1) does NOT include d_card/mp/ap on pure board-clear pets (e.g. 2001 HT Yingbei)
  // because Unity's board-clear handler double-deducts d_card.mp! Direct-skill pets (activeSkill84..3013) DO read
  // dmg, heal, heal_op, rg_mp, rg_ap, mp, ap, is_crit, return_dmg, a_user (verified from GameAssembly.dll!).
  // Active dataSkill* pets (3017..3081) split Sword damage (dot.i_dm.datt.dmg) and Skill damage (dataSkill<PID>.dmg),
  // and NEVER include top-level payload.dmg!
  if (isDirect) {
    payload.dmg = finalDmg > 0 ? -finalDmg : 0;
    payload.heal = directHeal;
    payload.heal_op = 0;
    payload.rg_mp = rgMp;
    payload.rg_ap = rgAp;
    payload.mp = rgMp - mpCost;
    payload.ap = rgAp - apCost;
    payload.d_card = {
      dmg: finalDmg > 0 ? -finalDmg : 0,
      heal: directHeal,
      heal_op: 0,
      rg_mp: rgMp,
      rg_ap: rgAp,
      mp: rgMp - mpCost,
      ap: rgAp - apCost,
      is_crit: isCrit,
      return_dmg: false,
      a_user: users,
    };
  } else if (isSplitDmgPet) {
    if (directHeal > 0) payload.heal = directHeal;
  } else {
    if (finalDmg > 0) payload.dmg = -finalDmg;
    if (directHeal > 0) payload.heal = directHeal;
  }
  if (plain && plain.t !== undefined) {
    const numT = Number(plain.t);
    payload.t = isNaN(numT) ? String(plain.t) : numT;
  }

  // Exact top-level response fields verified from real online captures (36 pets):
  if (cardId === 2301) {
    payload.skill2301 = true;
    if (rgAp > 0) payload.rg_ap = rgAp;
    if (rgMp > 0) payload.rg_mp = rgMp;
    if (subKey === 'blue' && star >= 4) payload.destroy_mp = -100;
  }
  if (cardId === 3013) {
    payload.skill3013 = true;
    payload.haveAttack = subKey === '1';
  }
  if (cardId === 196 && cardCfg.destroy_mana) {
    payload.destroy_mp = -Number(cardCfg.destroy_mana);
  }
  if (cardId === 3021) {
    payload.swap = false;
  }
  if (CROSS_CLEAR_PETS.has(cardId) && boardRes && boardRes.l_rd.length > 0) {
    const step0 = (boardRes.l_rd[0] && boardRes.l_rd[0].l_drit) || [];
    payload.total_dm = step0.length;
    payload.count_mana = step0.filter((d) => d.t === 2).length;
    payload.count_angry = step0.filter((d) => d.t === 3).length;
  }

  // Only attach dataSkill<id> for the 12 pets whose dataSkill* exists in the Unity client (matches real online captures!)
  const DATA_SKILL_PETS = new Set([2301, 3015, 3017, 3019, 3021, 3023, 3025, 3027, 3029, 3031, 3033, 3081]);
  const skillT = plain && plain.t !== undefined
    ? (isNaN(Number(plain.t)) ? String(plain.t) : Number(plain.t))
    : 1;
  if (DATA_SKILL_PETS.has(cardId)) {
    const dsDmgVal = isSplitDmgPet ? (skillDmg > 0 ? -skillDmg : 0) : (finalDmg > 0 ? -finalDmg : 0);
    payload[`dataSkill${cardId}`] = {
      t_card: 1,
      card: cardId,
      t: skillT,
      is_crit: isCrit,
      return_dmg: false,
      haveAttack: cardId === 3013 ? (subKey === '1') : (isSplitDmgPet ? skillDmg > 0 : finalDmg > 0),
      rg_mp: rgMp,
      rg_ap: rgAp,
      mp: rgMp - mpCost,
      ap: rgAp - apCost,
      heal_op: 0,
      team_win: teamWin,
      a_user: users,
      dmg: dsDmgVal,
      heal: directHeal,
      ...(cardId === 3017 ? { dottu: target.hp <= 0 } : {}),
    };
  }

  // IMPORTANT: activeSkill3017..3081 check ContainsKey("active_diamond") (NOT GetBool!), then immediately read l_dd & l_dit
  // on the TOP-LEVEL response (verified from real online captures of 3019, 3021, 3027 — dataSkill* NEVER contains
  // active_diamond / l_dd / l_dit! Duplicating them inside dataSkill* caused Unity to run two overlapping
  // processOneWave/showAnimationAllPiece sequences, leaving empty board holes & floating gems!).
  if (boardRes && boardRes.l_rd.length > 0) {
    if (DATA_SKILL_PETS.has(cardId)) {
      payload.active_diamond = true;
    }
    payload.l_dd = [{ l_dit: boardRes.totalCounts.join('_'), l_ad: boardRes.l_ad, l_rd: boardRes.l_rd }];
    payload.l_dit = boardRes.totalCounts;
  }

  if (cardId === 3029) payload.a_user_perona = preSkillUsers;
  if (cardId === 3027) payload.a_user_x = preSkillUsers;
  if (cardId === 3031) payload.a_user_akuma = preSkillUsers;
  if (cardId === 3081 || cardId === 3033) payload.a_user_megas1 = preSkillUsers;

  payload.dot.team_win = teamWin;
  if (teamWin) {
    room.ended = true;
    const winGifts = teamWin === 'A' ? buildWinRewards(room) : [];
    payload.dt_eg = {};
    payload.gifts = winGifts;
    payload.dot.dt_eg = {};
    payload.dot.gifts = winGifts;
    payload.dot.a_user = users;
    if (payload[`dataSkill${cardId}`]) {
      payload[`dataSkill${cardId}`].dt_eg = {};
      payload[`dataSkill${cardId}`].gifts = winGifts;
    }
  }
  return payload;
}

// Passive triggers after SwapDiamond (3015 GL Sword, 3021 GL God, 3025 GL Four, 3027 X, 3029 Perona, 3031 Akuma, 3033 Hagi, 3081 MGs Reaper, 2301 Lucky)
function applyPassiveAfterSwap(room, attacker, defender, totalCounts, dot, stripInternal) {
  let totalThisTurn = 0;
  for (let t = 1; t <= 6; t++) totalThisTurn += (totalCounts[t] || 0);
  if (totalThisTurn <= 0) return;

  const { pid, star, d_p } = getSkillIdentity(attacker);
  const cardCfg = attacker._cardCfg || {};

  // 0. 3017 GL Aqua 3★ verbatim: "Mỗi 3 lượt bản thân, tạo 1 lớp giáp (tồn tại 2 lượt), phản 150% ST"
  // (3-turn charge threshold is tracked natively inside applyStatusList via cardCfg.effect_shield!)
  if (pid === 3017 && star >= 3 && Array.isArray(cardCfg.effect_shield)) {
    applyStatusList(attacker, defender, cardCfg.effect_shield);
  }

  // 1. Pet 3015 GL Sword: counter triggers auto-skill + lifesteal (4-star: -1 milestone & 40% cleanse!)
  if (pid === 3015) {
    if (!attacker.dataSkill3015) initPetBattleState(attacker, { card: cardCfg });
    const st = attacker.dataSkill3015;
    st.current = (Number(st.current) || 0) + totalThisTurn;
    if (st.current >= st.need) {
      const idx = Math.min(st.cost.length - 1, Number(st.currentIndex) || 0);
      const reduction = star >= 4 ? 1 : 0;
      st.current = 0;
      st.currentIndex = Math.min(st.cost.length - 1, idx + 1);
      st.need = Math.max(1, (st.cost[st.currentIndex] || 9) - reduction);
      if (star >= 4 && Math.random() * 100 < (Number(cardCfg.ratio_clean_4star) || 40) && Array.isArray(attacker.a_stt)) {
        attacker.a_stt = attacker.a_stt.filter((s) => s.target !== 'op');
      }

      const factorArr = (cardCfg.cards && cardCfg.cards.factor) || [6, 7, 8, 9];
      const lsArr = (cardCfg.cards && cardCfg.cards.ls) || [15, 25, 35, 45];
      const useAngry = (attacker.ap || 0) >= 100;
      if (useAngry) attacker.ap = Math.max(0, attacker.ap - 100);
      const scale = (Number(factorArr[idx]) || 6) * 0.85 * (useAngry ? 1.5 : 1.0);
      const { finalDmg, isCrit } = computeDamage(attacker, defender, scale);
      applyDamageToTarget(defender, finalDmg);
      const lsHeal = Math.round(finalDmg * ((Number(lsArr[idx]) || 15) / 100));
      attacker.hp = Math.min(attacker.mhp, attacker.hp + lsHeal);

      const teamWin = defender.hp <= 0 ? (attacker.is_boss ? 'B' : 'A') : '';
      const users = [stripInternal(room.boss), stripInternal(room.player)];
      const sk = {
        t_card: 1,
        t: 1,
        haveAttack: true,
        return_dmg: false,
        heal: lsHeal,
        heal_op: 0,
        rg_mp: 0,
        rg_ap: 0,
        mp: 0,
        ap: useAngry ? -100 : 0,
        is_crit: isCrit,
        team_win: teamWin,
        card: 3015,
        a_user: users,
        dmg: -finalDmg,
      };
      if (teamWin) sk.dt_eg = {};
      dot.dataSkill3015 = sk;
    }
    return;
  }

  // 2. Swap-triggered skills — 100% VERBATIM from in-game descriptions!
  let distinctKinds = 0;
  for (let t = 1; t <= 6; t++) if ((totalCounts[t] || 0) > 0) distinctKinds++;
  const hasHeart = (totalCounts[1] || 0) > 0;
  const hasMana = (totalCounts[2] || 0) > 0;
  const hasAp = (totalCounts[3] || 0) > 0;
  const hasHut = (totalCounts[4] || 0) > 0;
  const hasShield = (totalCounts[5] || 0) > 0;
  const hasSword = (totalCounts[6] || 0) > 0;

  // --- 2301 GL Lucky Đột Phá (Tay Đôi): auto-cast 50%-effectiveness card on SwapDiamond! ---
  if (pid === 2301 && d_p > 0) {
    const stVm = getStatus(attacker, 76);
    const vmCount = stVm ? Number(stVm.count || 0) : 0;
    let autoCard = null;
    if (hasMana && hasAp && distinctKinds >= 3) autoCard = 'yellow';
    else if (hasMana) autoCard = 'blue'; // Mana prioritized over AP!
    else if (hasAp) autoCard = 'red';
    else if (distinctKinds >= 2 && vmCount >= 20) {
      const pool = ['red', 'blue', 'yellow'];
      autoCard = pool[Math.floor(Math.random() * pool.length)];
    }
    if (autoCard) {
      const sub = (cardCfg.cards && cardCfg.cards[autoCard]) || { factor: 6 };
      const vmGain = autoCard === 'yellow' ? 5 : 4;
      let stackNow = vmCount;
      if (Array.isArray(cardCfg.effect_stack)) {
        for (let k = 0; k < vmGain; k++) applyStatusList(attacker, defender, cardCfg.effect_stack);
        stackNow = getPetStackCount(attacker, 2301);
      }
      // Deduct 100 AP to boost Tay Đôi auto-skill damage by 1.5x when AP >= 100 (BEFORE card AP/MP refund!)
      const useAngry = (attacker.ap || 0) >= 100;
      if (useAngry) attacker.ap = Math.max(0, attacker.ap - 100);
      const scale = Number(sub.factor || 6) * 0.85 * 0.5 * (useAngry ? 1.5 : 1.0); // 50% effectiveness + 1.5x AP boost!
      const dmgRes = computeDamage(attacker, defender, scale);
      let finalDmg = dmgRes.finalDmg;
      if (star >= 4) {
        const capMaxHp = getPercentHpCap(defender, 'mhp');
        const lowHp = defender.mhp > 0 && defender.hp < defender.mhp * 0.1;
        finalDmg += Math.round(capMaxHp * (lowHp ? 0.03 : 0.025)); // 50% of 5%/6% maxHP
      }
      applyDamageToTarget(defender, finalDmg);

      let swapHeal = 0;
      if (autoCard === 'red' && sub.ls) swapHeal += Math.round(finalDmg * Number(sub.ls) * 0.5);
      const vmHealPct = lookupThreshold(cardCfg.heals, stackNow);
      if (vmHealPct > 0) swapHeal += Math.round(attacker.mhp * (vmHealPct / 100) * 0.5);
      if (swapHeal > 0) {
        attacker.hp = Math.min(attacker.mhp, attacker.hp + swapHeal);
        if (dot.i_dm) dot.i_dm.heal = (dot.i_dm.heal || 0) + swapHeal;
      }
      if (autoCard === 'blue') {
        attacker.mp = Math.min(attacker.mmp, (attacker.mp || 0) + 50);
        if (star >= 4) defender.mp = Math.max(0, (defender.mp || 0) - 50);
      } else if (autoCard === 'red') {
        attacker.ap = Math.min(attacker.map, (attacker.ap || 0) + 50);
        if (star >= 4 && Array.isArray(sub.effect_4star)) applyStatusList(attacker, defender, sub.effect_4star);
      } else if (autoCard === 'yellow' && Array.isArray(sub.effect)) {
        applyStatusList(attacker, defender, sub.effect);
      }

      const teamWin = defender.hp <= 0 ? (attacker.is_boss ? 'B' : 'A') : '';
      const users = [stripInternal(room.boss), stripInternal(room.player)];
      const sk = {
        t_card: 1,
        t: autoCard,
        swap: true,
        skill2301: true,
        haveAttack: true,
        have_use_angry: useAngry,
        v_use_angry: useAngry ? -100 : 0,
        return_dmg: false,
        heal: swapHeal,
        heal_op: 0,
        rg_mp: autoCard === 'blue' ? 50 : 0,
        rg_ap: autoCard === 'red' ? 50 : 0,
        mp: autoCard === 'blue' ? 50 : 0,
        ap: (autoCard === 'red' ? 50 : 0) - (useAngry ? 100 : 0),
        is_crit: dmgRes.isCrit,
        team_win: teamWin,
        card: 2301,
        a_user: users,
        dmg: -finalDmg,
      };
      if (autoCard === 'blue' && star >= 4) sk.destroy_mp = -50;
      if (teamWin) sk.dt_eg = {};
      dot.dataSkill2301 = sk;
      return;
    }
  }

  // --- 3033 GL Hagi: triggers on EVERY swap (totalThisTurn >= 3)! ---
  if (pid === 3033) {
    const dragon = Number(attacker._skillPid || attacker.pet?.pid) === 2003;
    let stackNow = 0;
    // Gains distinctKinds x 2 Thiên Huyết points (id:72, max 50, 3★ max 100)
    if (Array.isArray(cardCfg.effect_stack) && cardCfg.effect_stack.length > 0) {
      const pts = distinctKinds * 2;

      const effects = dragon ? cardCfg.effect_stack.map(e => e.id === 72 ? {...e, id:78} : e) : cardCfg.effect_stack;
      for (let k = 0; k < pts; k++) applyStatusList(attacker, defender, effects);
      stackNow = getPetStackCount(attacker, dragon ? 2003 : 3033);
    }
    // Per-gem-type buffs (2★/3★)
    if (star >= 2) {
      if (hasMana && cardCfg.effect_mana) applyStatusList(attacker, defender, cardCfg.effect_mana);
      if (hasAp && cardCfg.effect_angry) applyStatusList(attacker, defender, cardCfg.effect_angry);
      if (hasShield && cardCfg.effect_giap) applyStatusList(attacker, defender, cardCfg.effect_giap);
      if (hasHut) {
        if (cardCfg.effect_hut) applyStatusList(attacker, defender, cardCfg.effect_hut);
        if (star >= 3 && cardCfg.effect_hut_3sao) applyStatusList(attacker, defender, cardCfg.effect_hut_3sao);
      }
    }
    // 4★ cumulative cleanse (distinctKinds * 15%, accumulates until success)
    if (star >= 4 && Array.isArray(attacker.a_stt)) {
      attacker._hagiCleanAcc = (Number(attacker._hagiCleanAcc) || 0) + distinctKinds * 15;
      if (Math.random() * 100 < attacker._hagiCleanAcc) {
        attacker.a_stt = attacker.a_stt.filter((s) => s.target !== 'op');
        attacker._hagiCleanAcc = 0;
        if (Array.isArray(cardCfg.effect_clean)) applyStatusList(attacker, defender, cardCfg.effect_clean);
      }
    }
    // Heals: Heart gem (+5%), 3★ multi-kind (10/20/30/40/50% for 2..6 kinds), Thiên Huyết milestones (5->10%, 10->15%, 30->30%)
    let swapHeal = 0;
    if (hasHeart) swapHeal += Math.round(attacker.mhp * 0.05);
    if (star >= 3 && distinctKinds >= 2) {
      const kindHealPct = lookupThreshold(cardCfg.heals, distinctKinds);
      if (kindHealPct > 0) swapHeal += Math.round(attacker.mhp * (kindHealPct / 100));
    }
    const stackHealPct = lookupThreshold(cardCfg.heals_by_stack, stackNow);
    if (stackHealPct > 0) swapHeal += Math.round(attacker.mhp * (stackHealPct / 100));
    if (swapHeal > 0) {
      attacker.hp = Math.min(attacker.mhp, attacker.hp + swapHeal);
      if (!dragon && dot.i_dm) dot.i_dm.heal = (dot.i_dm.heal || 0) + swapHeal;
    }
    // Skill damage: factors[distinctKinds - 1] + 4★ Sword (+3% target maxHP) + 4★ >=30 Thiên Huyết (+1% x distinctKinds target HP)
    // Uses real boss HP/maxHP on all normal bosses (500k cap applies ONLY to infinite-HP WorldBoss!)
    const kindIdx = Math.max(0, Math.min(5, distinctKinds - 1));
    const arrFactor = Array.isArray(cardCfg.factors) ? Number(cardCfg.factors[kindIdx] || 5.1) : 5.1;
    const useAngry = (attacker.ap || 0) >= 100;
    if (useAngry) attacker.ap = Math.max(0, attacker.ap - 100);
    const dmgRes = computeDamage(attacker, defender, arrFactor * 0.85 * (useAngry ? 1.5 : 1.0));
    let finalDmg = dmgRes.finalDmg;
    const capMaxHp = getPercentHpCap(defender, 'mhp');
    const capCurHp = getPercentHpCap(defender, 'hp');
    if (star >= 4 && hasSword) finalDmg += Math.round(capMaxHp * 0.03);
    if (star >= 4 && stackNow >= 30) finalDmg += Math.round(capCurHp * (distinctKinds / 100));
    applyDamageToTarget(defender, finalDmg);

    const teamWin = defender.hp <= 0 ? (attacker.is_boss ? 'B' : 'A') : '';
    const users = [stripInternal(room.boss), stripInternal(room.player)];
    const sk = {
      t_card: 1, t: 1, swap: true, haveAttack: true, return_dmg: false,
      heal: swapHeal, heal_op: 0, rg_mp: 0, rg_ap: 0, mp: 0, ap: useAngry ? -100 : 0,
      is_crit: dmgRes.isCrit, team_win: teamWin, card: dragon ? 2003 : 3033, a_user: users, dmg: -finalDmg,
    };
    if (teamWin) sk.dt_eg = {};
    // 2003 has Flash att_2 and att_3. Let Unity finish the Hagi sequence before showing the board.
    // Keep the compatibility path if the visible pet is a different fusion host.
    if (dragon && Number(attacker.pet?.pid) !== 2003) {
      delete sk.swap;
      dot.dataSkill3015 = sk;
    } else {
      dot.dataSkill3033 = sk;
    }
    return;
  }

  // --- 3025 GL Four: Combos 1..6 when matching >= 2 distinct gem types! ---
  if (pid === 3025 && distinctKinds >= 2) {
    let combo = 1;
    if (hasSword && hasHeart && distinctKinds >= 3) combo = 6;
    else if (distinctKinds >= 3) combo = 5;
    else if (hasSword && hasHeart) combo = 4;
    else if (hasHeart) combo = 3;
    else if (hasSword) combo = 2;

    const techGain = { 1: 3, 2: 4, 3: 4, 4: 4, 5: 8, 6: 10 }[combo] || 3;
    let stackNow = 0;
    if (Array.isArray(cardCfg.effect_stack) && cardCfg.effect_stack.length > 0) {
      for (let k = 0; k < techGain; k++) applyStatusList(attacker, defender, cardCfg.effect_stack);
      stackNow = getPetStackCount(attacker, 3025);
    }
    // Cleanse rates for Combos 2/3/4/5/6: 50%/50%/50%/80%/100%
    const cleanPct = { 1: 0, 2: 50, 3: 50, 4: 50, 5: 80, 6: 100 }[combo] || 0;
    if (cleanPct > 0 && Math.random() * 100 < cleanPct && Array.isArray(attacker.a_stt)) {
      attacker.a_stt = attacker.a_stt.filter((s) => s.target !== 'op');
    }
    // Heal from Combo 3/4/5/6 + Điểm Công Nghệ milestones read dynamically from pet_configs.json (5->20%, 15->30%, 30->40%, 50->50%)
    let swapHeal = 0;
    if (combo >= 3) swapHeal += Math.round(attacker.mhp * (combo === 3 ? Math.min(0.2, (totalCounts[1] || 3) * 0.03) : 0.1));
    const techHealPct = lookupThreshold(cardCfg.heals, stackNow);
    if (techHealPct > 0) swapHeal += Math.round(attacker.mhp * (techHealPct / 100));
    if (swapHeal > 0) {
      attacker.hp = Math.min(attacker.mhp, attacker.hp + swapHeal);
      if (dot.i_dm) dot.i_dm.heal = (dot.i_dm.heal || 0) + swapHeal;
    }
    // Skill damage: factors[combo - 1] + 4★ bonus %HP + 4★ >=50 Công Nghệ super burst (spend 200 MP & 150 AP -> +150% dmg!)
    const factor = Array.isArray(cardCfg.factors) ? Number(cardCfg.factors[combo - 1] || 7.1) : 7.1;
    let superMult = 1.0;
    if (star >= 4 && stackNow >= 50 && (attacker.mp || 0) >= 200 && (attacker.ap || 0) >= 150) {
      attacker.mp -= 200;
      attacker.ap -= 150;
      superMult = 2.5;
    }
    const useAngry = superMult === 1.0 && (attacker.ap || 0) >= 100;
    if (useAngry) attacker.ap = Math.max(0, attacker.ap - 100);
    const dmgRes = computeDamage(attacker, defender, factor * 0.85 * superMult * (useAngry ? 1.5 : 1.0));
    let finalDmg = dmgRes.finalDmg;
    const capMaxHp = getPercentHpCap(defender, 'mhp');
    const capCurHp = getPercentHpCap(defender, 'hp');
    if (star >= 4) {
      if (combo === 6) finalDmg += Math.round(capCurHp * 0.10);
      else if (combo === 5) finalDmg += Math.round(capCurHp * 0.08);
      else if (combo === 4) finalDmg += Math.round(capCurHp * 0.05);
      else if (combo === 2) finalDmg += Math.round(capMaxHp * (Math.min(15, totalCounts[6] || 3) / 100));
      else if (combo === 1 && stackNow >= 30) finalDmg += Math.round(capCurHp * 0.01);
    }
    applyDamageToTarget(defender, finalDmg);

    const teamWin = defender.hp <= 0 ? (attacker.is_boss ? 'B' : 'A') : '';
    const users = [stripInternal(room.boss), stripInternal(room.player)];
    const sk = {
      t_card: combo, t: combo, swap: true, haveAttack: true, return_dmg: false,
      heal: swapHeal, heal_op: 0, rg_mp: 0, rg_ap: 0,
      mp: superMult > 1 ? -200 : 0, ap: superMult > 1 ? -150 : (useAngry ? -100 : 0),
      is_crit: dmgRes.isCrit, team_win: teamWin, card: 3025, a_user: users, dmg: -finalDmg,
    };
    if (teamWin) sk.dt_eg = {};
    dot.dataSkill3025 = sk;
    return;
  }

  // --- 3021 GL God 3★ Phục Ma: when matching >= 2 distinct gem types! ---
  if (pid === 3021 && star >= 3 && distinctKinds >= 2) {
    let stackNow = 0;
    if (Array.isArray(cardCfg.effect_swap) && cardCfg.effect_swap.length > 0) {
      applyStatusList(attacker, defender, cardCfg.effect_swap);
      stackNow = getPetStackCount(attacker, 3021);
    }
    const bonusPct = lookupThreshold(cardCfg.bonus_dmg, stackNow);
    const kcMult = bonusPct > 0 ? bonusPct / 100 : 1.0; // 1 / 1.5 / 2 / 2.5 / 3 / 3.5 / 4
    const useAngry = (attacker.ap || 0) >= 100;
    if (useAngry) attacker.ap = Math.max(0, attacker.ap - 100);
    const dmgRes = computeDamage(attacker, defender, 4 * 0.85 * kcMult * (useAngry ? 1.5 : 1.0));
    const finalDmg = dmgRes.finalDmg;
    applyDamageToTarget(defender, finalDmg);
    let swapHeal = 0;
    if (distinctKinds >= 3) {
      const healPct = distinctKinds >= 5 ? 0.8 : 0.1;
      swapHeal = Math.round(finalDmg * healPct);
      attacker.hp = Math.min(attacker.mhp, attacker.hp + swapHeal);
      if (dot.i_dm) dot.i_dm.heal = (dot.i_dm.heal || 0) + swapHeal;
    }
    const teamWin = defender.hp <= 0 ? (attacker.is_boss ? 'B' : 'A') : '';
    const users = [stripInternal(room.boss), stripInternal(room.player)];
    const sk = {
      t_card: 1, t: 1, swap: true, haveAttack: true, return_dmg: false,
      heal: swapHeal, heal_op: 0, rg_mp: 0, rg_ap: 0, mp: 0, ap: useAngry ? -100 : 0,
      is_crit: dmgRes.isCrit, team_win: teamWin, card: 3021, a_user: users, dmg: -finalDmg,
    };
    if (teamWin) sk.dt_eg = {};
    dot.dataSkill3021 = sk;
    return;
  }
  // 3. 1-star passive procs on swap (3021, 3025, 3033)
  // NOTE: Do NOT roll ratio_noi_tai_4star on normal swaps!
  // On 3027 (10%), 3029 (10%), and 3031 (20%), ratio_noi_tai_4star is their debuff-resistance chance
  // (already enforced in isHolderImmuneToDebuff). Calling applyStatusList(effect_stack) here wrongly
  // granted GL Akuma +1 Tình Yêu (and Galaxy X +1 Long Nhãn / Perona +1 Đoạt Mệnh) on Turn 1 swaps!
  if (star >= 1 && cardCfg.noi_tai_1star && cardCfg.ratio_noi_tai_1star) {
    if (Math.random() * 100 < Number(cardCfg.ratio_noi_tai_1star)) {
      const bonusDmg = Math.round(getPercentHpCap(defender, 'hp') * (Number(cardCfg.noi_tai_1star) / 100));
      applyDamageToTarget(defender, bonusDmg);
    }
  }
}

module.exports = {
  fairySpecial, fairyImpact, fairyRegen, fairyTickDamage, drainAllowed,
  swordGemScale,
  fairyHeartAmount,
  skillForPet,
  computeDamage,
  computeElementMultiplier,
  getStatus,
  hasStatus,
  tickStatuses,
  applyStatusList,
  applyDamageToTarget,
  checkBossTransform,
  chooseOptimalSkillParams,
  initBossPassives,
  initPetBattleState,
  executePetActiveSkill,
  applyPassiveAfterSwap,
};
