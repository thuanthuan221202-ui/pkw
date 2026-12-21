'use strict';
// The PC engine's board and per-turn rules, without network or account handlers.
const { skillForPet, swordGemScale, fairyHeartAmount, fairySpecial, fairyImpact,
        drainAllowed, computeDamage, getStatus, hasStatus, applyStatusList, applyDamageToTarget } = api.skills;
const MAX_ROW = 8;
const MAX_COL = 8;
const MIN_TYPE = 1;
const MAX_TYPE = 6;

function applyReflection(attacker,defender,finalDmg) {
  // Reflect damage ONLY from real Reflect statuses:
  // id:32 (GL Aqua 3★ Khiên Aqua 150% reflect) and id:60 (MG Yuki mark on attacker 20%/50% reflect).
  let reflected = false;
  if (!hasStatus(attacker, attacker._isFairy ? 38 : 48)) {
    const st32 = getStatus(defender, 32);
    const st60 = getStatus(attacker, 60); // MG Yuki mark on attacker reflects damage back!
    if (st32 && finalDmg > 0) {
      const refDmg = Math.round(finalDmg * (Number(st32.return_dmg || 150) / 100));
      attacker.hp = Math.max(1, attacker.hp - refDmg);
      reflected = true;
    } else if (st60 && finalDmg > 0) {
      const isYuki4 = !!st60._is4Star;
      const refPct = isYuki4 ? Number(st60.return_dmg_4star || 50) : Number(st60.return_dmg || 20);
      const maxCap = Math.abs(isYuki4 ? Number(st60.max_dmg_4star || 250000) : Number(st60.max_dmg || 100000));
      const refDmg = Math.min(maxCap, Math.round(finalDmg * (refPct / 100)));
      attacker.hp = Math.max(1, attacker.hp - refDmg);
      // 3010 MG Yuki 4★: when hit by bubbled enemy, cleanse debuffs & heal 25% of attack dmg!
      if (isYuki4 && defender.hp>0 && Array.isArray(defender.a_stt)) {
        defender.a_stt = defender.a_stt.filter((s) => s.target !== 'op');
        defender.hp = Math.min(defender.mhp, defender.hp + Math.round(finalDmg * 0.25));
      }
      reflected = true;
    }
  }
  return reflected;
}

function randType() {
  return MIN_TYPE + Math.floor(Math.random() * (MAX_TYPE - MIN_TYPE + 1));
}

// ---------- Exact Match-3 Board Engine (types 1..6) ----------
class Match3Board {
  constructor(rows = MAX_ROW, cols = MAX_COL) {
    this.rows = rows;
    this.cols = cols;
    this.grid = [];
    this.lockGrid = []; // 2D remaining turn_lock per tile (moves WITH gravity, Boss passive id:67)
    this.initBoard();
  }

  initBoard() {
    this.lockGrid = Array.from({ length: this.rows }, () => Array(this.cols).fill(0));
    this.grid = Array.from({ length: this.rows }, () => Array(this.cols).fill(1));
    for (let r = 0; r < this.rows; r++) {
      for (let c = 0; c < this.cols; c++) {
        let t;
        let guard = 0;
        do {
          t = randType();
          guard++;
        } while (
          guard < 25 &&
          ((c >= 2 && this.grid[r][c - 1] === t && this.grid[r][c - 2] === t) ||
           (r >= 2 && this.grid[r - 1][c] === t && this.grid[r - 2][c] === t))
        );
        this.grid[r][c] = t;
      }
    }
    if (this.lookForPossibles().length === 0) {
      this.grid[0][0] = 1;
      this.grid[0][1] = 2;
      this.grid[0][2] = 1;
      this.grid[0][3] = 1;
    }
  }

  findMatches() {
    const matched = new Set();
    for (let r = 0; r < this.rows; r++) {
      let c = 0;
      while (c < this.cols) {
        const t = this.grid[r][c];
        let end = c + 1;
        while (end < this.cols && this.grid[r][end] === t) end++;
        if (end - c >= 3) {
          for (let k = c; k < end; k++) matched.add(`${r},${k}`);
        }
        c = end;
      }
    }
    for (let c = 0; c < this.cols; c++) {
      let r = 0;
      while (r < this.rows) {
        const t = this.grid[r][c];
        let end = r + 1;
        while (end < this.rows && this.grid[end][c] === t) end++;
        if (end - r >= 3) {
          for (let k = r; k < end; k++) matched.add(`${k},${c}`);
        }
        r = end;
      }
    }
    return [...matched]
      .map((key) => {
        const [r, c] = key.split(',').map(Number);
        return { q: 1, r, c, t: this.grid[r][c] };
      })
      .sort((a, b) => (a.r - b.r) || (a.c - b.c));
  }

  isLocked(r, c) {
    return (this.lockGrid[r] && this.lockGrid[r][c] > 0) || false;
  }

  lockRandomTiles(count, turns = 2) {
    const unlocked = [];
    for (let r = 0; r < this.rows; r++) {
      for (let c = 0; c < this.cols; c++) {
        if (!this.isLocked(r, c)) unlocked.push([r, c]);
      }
    }
    const n = Math.min(count, unlocked.length);
    for (let i = 0; i < n; i++) {
      const idx = Math.floor(Math.random() * unlocked.length);
      const [r, c] = unlocked.splice(idx, 1)[0];
      this.lockGrid[r][c] = Math.max(1, Number(turns) || 2);
    }
  }

  tickLocks() {
    for (let r = 0; r < this.rows; r++) {
      for (let c = 0; c < this.cols; c++) {
        if (this.lockGrid[r][c] > 0) this.lockGrid[r][c]--;
      }
    }
  }

  lookForPossibles(bossHpRatio = 1.0) {
    const moves = [];
    const dirs = [[0, 1], [1, 0]];
    // Gem weights: 1=Heart, 2=Fire(MP), 3=Lightning(AP), 4=YinYang(Steal), 5=Shield, 6=Sword(ATK)
    const heartWeight = bossHpRatio < 0.7 ? 3.2 : (bossHpRatio < 0.9 ? 2.2 : 1.1);
    const weights = [0, heartWeight, 1.3, 1.4, 1.2, 1.0, 2.8];
    for (let r = 0; r < this.rows; r++) {
      for (let c = 0; c < this.cols; c++) {
        if (this.isLocked(r, c)) continue;
        for (const [dr, dc] of dirs) {
          const r2 = r + dr;
          const c2 = c + dc;
          if (r2 >= this.rows || c2 >= this.cols) continue;
          if (this.isLocked(r2, c2)) continue;
          if (this.grid[r][c] === this.grid[r2][c2]) continue;
          this._swapRaw(r, c, r2, c2);
          const m = this.findMatches();
          this._swapRaw(r, c, r2, c2);
          if (m.length > 0) {
            let score = m.length >= 5 ? 18 : (m.length === 4 ? 8 : 0);
            for (const tile of m) {
              score += weights[tile.t] || 1.0;
            }
            moves.push({ r1: r, c1: c, r2, c2, score });
          }
        }
      }
    }
    return moves;
  }

  _swapRaw(r1, c1, r2, c2) {
    const tmp = this.grid[r1][c1];
    this.grid[r1][c1] = this.grid[r2][c2];
    this.grid[r2][c2] = tmp;
  }

  executeSwap(r1, c1, r2, c2) {
    if (
      r1 < 0 || r1 >= this.rows || c1 < 0 || c1 >= this.cols ||
      r2 < 0 || r2 >= this.rows || c2 < 0 || c2 >= this.cols ||
      this.isLocked(r1, c1) || this.isLocked(r2, c2)
    ) {
      return { isSwap: false, l_rd: [], l_ad: [], totalCounts: [0, 0, 0, 0, 0, 0, 0] };
    }

    this._swapRaw(r1, c1, r2, c2);
    let matches = this.findMatches();
    if (matches.length === 0) {
      this._swapRaw(r1, c1, r2, c2);
      return { isSwap: false, l_rd: [], l_ad: [], totalCounts: [0, 0, 0, 0, 0, 0, 0] };
    }

    const l_rd = [];
    const l_ad = [];
    const totalCounts = [0, 0, 0, 0, 0, 0, 0];
    let guard = 0;

    while (matches.length > 0 && guard < 15) {
      guard++;
      const stepCounts = [0, 0, 0, 0, 0, 0, 0];
      for (const m of matches) {
        if (m.t >= 0 && m.t <= 6) {
          stepCounts[m.t]++;
          totalCounts[m.t]++;
        }
        this.grid[m.r][m.c] = -1;
        // Locked tile CAN still be eaten in a match — clear its lock when matched!
        if (this.lockGrid[m.r]) this.lockGrid[m.r][m.c] = 0;
      }

      const added = [];
      for (let c = 0; c < this.cols; c++) {
        let writeRow = this.rows - 1;
        for (let r = this.rows - 1; r >= 0; r--) {
          if (this.grid[r][c] !== -1) {
            this.grid[writeRow][c] = this.grid[r][c];
            this.lockGrid[writeRow][c] = this.lockGrid[r][c];
            if (writeRow !== r) {
              this.grid[r][c] = -1;
              this.lockGrid[r][c] = 0;
            }
            writeRow--;
          }
        }
        for (let r = 0; r <= writeRow; r++) {
          const nt = randType();
          this.grid[r][c] = nt;
          this.lockGrid[r][c] = 0;
          added.push({ q: 1, r, c, t: nt });
        }
      }

      added.sort((a, b) => (a.r - b.r) || (a.c - b.c));

      l_rd.push({
        dps: {},
        l_drit: matches,
        acdis: stepCounts,
      });
      l_ad.push(added);

      matches = this.findMatches();
    }

    return { isSwap: true, l_rd, l_ad, totalCounts };
  }

  // Tactical AI move chooser: deterministic cascade evaluation (no random-fill bias!),
  // heavily prioritizes Swords + Multi-gem/4+/5+ Combos + Mana/AP skill chaining + Lethal finish!
  chooseBestAIMove(attacker, defender, review=null) {
    const moves = this.lookForPossibles(attacker.mhp > 0 ? attacker.hp / attacker.mhp : 1.0);
    if (moves.length === 0) return null;

    const hpRatio = attacker.mhp > 0 ? attacker.hp / attacker.mhp : 1.0;
    const defHpRatio = defender.mhp > 0 ? defender.hp / defender.mhp : 1.0;
    const attMp = Number(attacker.mp || 0);
    const attAp = Number(attacker.ap || 0);
    const defMp = Number(defender.mp || 0);
    const defAp = Number(defender.ap || 0);
    const cardCfg = attacker._cardCfg || {};
    const pid = Number(attacker._skillPid || (attacker.pet && attacker.pet.pid) || 0);
    const needMp = Math.max(100, Number(cardCfg.mp !== undefined ? cardCfg.mp : 100));
    const needAp = Math.max(100, Number(cardCfg.ap !== undefined ? cardCfg.ap : 100));
    const isSwapSkillPet = [2301, 3015, 3021, 3025, 3033].includes(skillForPet(pid));

    // Dynamic weights: strongly favor Swords (6), Mana (2), and AP (3) for continuous skill spam;
    // switch to emergency Heart (1) only when low HP!
    const wHeart = hpRatio < 0.35 ? 6.8 : (hpRatio < 0.55 ? 3.5 : 1.0);
    const wMp = attMp < needMp ? 5.6 : (attMp < 220 ? 3.8 : 1.5);
    const wAp = attAp < needAp ? 5.8 : (attAp < 220 ? 4.2 : 2.0);
    const wSteal = (defMp >= 100 || defAp >= 100) ? 3.0 : 1.0;
    const wShield = hpRatio < 0.5 ? 1.8 : 0.9;
    const wSword = (attAp >= 100 || defHpRatio < 0.45) ? 7.6 : 6.4;
    const weights = [0, wHeart, wMp, wAp, wSteal, wShield, wSword];

    // Deterministic gravity-only simulation of existing tiles (sets newly emptied top cells to -2 so
    // random tile spawns NEVER distort combo/cascade evaluation!)
    const evalDeterministicMove = (mv) => {
      const g = this.grid.map((row) => row.slice());
      const tmp = g[mv.r1][mv.c1];
      g[mv.r1][mv.c1] = g[mv.r2][mv.c2];
      g[mv.r2][mv.c2] = tmp;

      const findInGrid = () => {
        const matched = new Set();
        let maxRun = 0;
        for (let r = 0; r < this.rows; r++) {
          let c = 0;
          while (c < this.cols) {
            const t = g[r][c];
            if (t <= 0) { c++; continue; }
            let end = c + 1;
            while (end < this.cols && g[r][end] === t) end++;
            if (end - c >= 3) {
              maxRun = Math.max(maxRun, end - c);
              for (let k = c; k < end; k++) matched.add(`${r},${k}`);
            }
            c = end;
          }
        }
        for (let c = 0; c < this.cols; c++) {
          let r = 0;
          while (r < this.rows) {
            const t = g[r][c];
            if (t <= 0) { r++; continue; }
            let end = r + 1;
            while (end < this.rows && g[end][c] === t) end++;
            if (end - r >= 3) {
              maxRun = Math.max(maxRun, end - r);
              for (let k = r; k < end; k++) matched.add(`${k},${c}`);
            }
            r = end;
          }
        }
        return { matched, maxRun };
      };

      const counts = [0, 0, 0, 0, 0, 0, 0];
      let cascades = 0;
      let maxRunOverall = 0;
      let totalGems = 0;

      for (let step = 0; step < 8; step++) {
        const { matched, maxRun } = findInGrid();
        if (matched.size === 0) break;
        cascades++;
        maxRunOverall = Math.max(maxRunOverall, maxRun);
        for (const key of matched) {
          const [r, c] = key.split(',').map(Number);
          const t = g[r][c];
          if (t >= 1 && t <= 6) { counts[t]++; totalGems++; }
          g[r][c] = -1;
        }
        // Apply gravity ONLY to existing tiles (leave newly vacated top cells as -2)
        for (let c = 0; c < this.cols; c++) {
          let writeRow = this.rows - 1;
          for (let r = this.rows - 1; r >= 0; r--) {
            if (g[r][c] > 0) {
              g[writeRow][c] = g[r][c];
              if (writeRow !== r) g[r][c] = -2;
              writeRow--;
            }
          }
          for (let r = 0; r <= writeRow; r++) g[r][c] = -2;
        }
      }

      let score = 0;
      let distinctTypes = 0;
      for (let t = 1; t <= 6; t++) {
        if (counts[t] > 0) {
          distinctTypes++;
          score += counts[t] * (weights[t] || 1.0);
        }
      }
      // Strong combo & cascade bonuses (4-match, 5-match, L/T-match, multi-wave cascades, multi-gem types)
      if (maxRunOverall >= 5) score += 28;
      else if (maxRunOverall === 4) score += 14;
      if (totalGems >= 6) score += 16 + (totalGems - 6) * 4;
      else if (totalGems >= 4) score += 8;
      score += Math.max(0, cascades - 1) * 16; // Deterministic cascade chain!
      score += distinctTypes * (isSwapSkillPet ? 11.0 : 5.5);

      // Swap-triggered pet synergies (3025 Combo 6 Sword+Heart+3rd, 2301 Mana+AP+3rd, 3033/3021 multi-type!)
      if (pid === 3025 && counts[6] > 0 && counts[1] > 0 && distinctTypes >= 3) score += 25;
      if (pid === 2301 && counts[2] > 0 && counts[3] > 0 && distinctTypes >= 3) score += 20;

      // Resource-threshold completion bonus: eating Mana/AP that crosses skill cost right now!
      if (counts[2] > 0 && attMp < needMp && attMp + counts[2] * 20 >= needMp) score += 14;
      if (counts[3] > 0 && attAp < needAp && attAp + counts[3] * 25 >= needAp) score += 14;

      // Lethal Sword detection: if this Sword combo can finish the enemy right now, TAKE IT IMMEDIATELY!
      if (counts[6] > 0 && defender && Number(defender.hp || 0) > 0) {
        const canAngry = !attacker.is_boss || !!attacker.is_bot || hasStatus(attacker, attacker._isFairy ? 29 : 24);
        const apForHit = attAp + (attacker._isFairy ? counts[3] * 25 : 0);
        const scale = swordGemScale(attacker,defender,counts[6],canAngry && apForHit >= 100);
        const estDmg = Math.round((Number(attacker._dmg) || 1000) * scale * 0.75);
        if (estDmg >= Number(defender.hp)) score += 500;
      }

      return { score, counts, totalGems, cascades, distinctTypes };
    };

    let bestMove = moves[0];
    let bestScore = -1e9;
    for (const mv of moves) {
      const ev = evalDeterministicMove(mv);
      if(review && ((review.r1===mv.r1 && review.c1===mv.c1 && review.r2===mv.r2 && review.c2===mv.c2) ||
         (review.r2===mv.r1 && review.c2===mv.c1 && review.r1===mv.r2 && review.c1===mv.c2))){
        review.score=ev.score;
      }
      if (ev.score > bestScore) {
        bestScore = ev.score;
        bestMove = { ...mv, _eval: ev };
      }
    }
    if(review && bestScore>0)review.quality=(review.score||0)/bestScore;
    return bestMove;
  }

  toBoardList() {
    const list = [];
    for (let r = 0; r < this.rows; r++) {
      for (let c = 0; c < this.cols; c++) {
        const tile = { q: 1, r, c, t: this.grid[r][c] };
        const lk = (this.lockGrid[r] && this.lockGrid[r][c]) || 0;

        if (lk > 0) tile.turn_lock = lk;
        list.push(tile);
      }
    }
    return list;
  }
}

const rules = {
  computeTurnEffects(attacker, defender, totalCounts, waves=[]) {

    // 1: Heart (Tim)      -> Heal HP ("heal")
    // 2: Fire (Lửa)       -> +MP ("mp") — x2 if pet has value_4star=2 at 4 star!
    // 3: Lightning (Sét)  -> +AP ("ap") — x2 if pet has value_4star=2 at 4 star!
    // 4: Yin-Yang (Hút)   -> Steal AP/MP ("st_ap"/"ab_ap", "st_mp"/"ab_mp")
    // 5: Shield (Khiên)   -> Armor stacks ("ar")
    // 6: Sword (Kiếm)     -> Attack damage ("datt"; auto-spends 100 AP if AP >= 100!)
    const heart = totalCounts[1] || 0;
    const fire = totalCounts[2] || 0;
    const lightning = totalCounts[3] || 0;
    const yinYang = totalCounts[4] || 0;
    const shield = totalCounts[5] || 0;
    let sword = totalCounts[6] || 0;
    // id:53: "Khi ăn kim cương được hàng 4 hoặc giao nhau sẽ tự động tăng thêm viên Kiếm"
    const totalGemsTurn = heart + fire + lightning + yinYang + shield + sword;
    const special = attacker._isFairy && fairySpecial(waves);
    const kinds = attacker._isFairy ? [heart,fire,lightning,yinYang,shield,sword].filter(n=>n>0).length : 0;
    if (special) {
      const bonus=attacker._fairyMatch?.find(e=>e.id===54);
      sword += Number(bonus?.v ?? getStatus(attacker,54)?.v ?? 0);
      // l_dit includes generated swords, but each wave's acdis stays physical.
      if (sword) totalCounts[6]=sword;
    } else if (!attacker._isFairy && hasStatus(attacker, 53) && totalGemsTurn >= 4) {
      sword += 2;
    }

    const pid = Number(attacker._skillPid || (attacker.pet && attacker.pet.pid));
    const star = Number(attacker._skillStar !== undefined ? attacker._skillStar : ((attacker.pet && attacker.pet.star) || 0));
    const v4 = Number((attacker._cardCfg && attacker._cardCfg.value_4star) || 0);
    // Exact star gem multipliers:
    // - 3015 GL Sword at >=3★: Heart (Máu) x2
    // - 2301 GL Lucky & 3011 GL Glank at >=3★: Mana/Nộ x2
    // - 3013 GL DKnight (and other value_4star pets) at >=4★: Mana/Nộ x2
    const heartStarMult = (pid === 3015 && star >= 3) ? 2 : 1;
    const starGemMult = (v4 >= 2 && ((pid === 2301 || pid === 3011) ? star >= 3 : star >= 4)) ? v4 : 1;

    const i_dm = {};

    const fairy = attacker._isFairy || defender._isFairy;
    if (heart > 0 && fairy) {
      const amount = fairyHeartAmount(attacker,defender,heart,heartStarMult);
      i_dm.heal = Math.max(0,Math.min(attacker.mhp-attacker.hp,amount));
      attacker.hp += i_dm.heal;
    }
    // Legacy heart rates outside Fairy Land.



    if (heart > 0 && !fairy) {
      let healMult = 1.0;
      const st14 = getStatus(attacker, 14);
      if (st14) {
        const pct = Math.max(0, Number(st14.v ?? 100));
        healMult *= 1 + Math.min(700,pct) / 100;
      }
      const st17 = getStatus(attacker, 17);
      if (st17) healMult *= Math.max(0.1, 1 - Number(st17.v || 50) / 100);
      const st71Def = getStatus(defender, 71);
      if (st71Def) healMult *= Math.max(0.2, 1 - Number(st71Def.v || 30) / 100);
      const isPveBoss = attacker.is_boss && !attacker.is_bot;
      const baseHpRef = Number(attacker._baseMhp || attacker.mhp || 50000);
      const perGemPct = isPveBoss ? 0.0025 : 0.015;
      const heartBase = baseHpRef * perGemPct;
      const healAmt = Math.max(100, Math.round(heartBase * heart * heartStarMult * healMult * (1+(attacker._lt?.heal||0))));
      const actualHeal = Math.max(0, Math.min(attacker.mhp - attacker.hp, healAmt));
      attacker.hp = Math.min(attacker.mhp, attacker.hp + actualHeal);
      i_dm.heal = actualHeal;
    }

    // Type 2: Fire -> +MP (blocked if id:23 Lock Mana; boosted by Boss passive id:3 +v%!)
    const st3Mult = !attacker._isFairy && getStatus(attacker, 3) ? (1 + Number(getStatus(attacker, 3).v || 40) / 100) : 1.0;
    if (fire > 0 && !hasStatus(attacker, 23)) {
      const mpVal = Math.round(fire * 20 * starGemMult * st3Mult * (1+(attacker._lt?.energy||0)));
      attacker.mp = Math.min(attacker.mmp, attacker.mp + mpVal);
      i_dm.mp = mpVal;
    }

    // Type 3: Lightning -> +AP (25 per gem * starGemMult * st3Mult)
    if (lightning > 0) {
      const gain = Math.round(lightning * 25 * starGemMult * st3Mult * (1+(attacker._lt?.energy||0)));
      const apVal = fairy ? Math.min(gain,attacker.map-attacker.ap) : gain;
      attacker.ap = Math.min(attacker.map, attacker.ap + apVal);
      i_dm.ap = apVal;
    }

    // Type 4: Yin-Yang -> Randomly steal EITHER AP OR MP (respects id:40 MP-steal resist & id:41 AP-steal resist!)
    if (yinYang > 0) {
      const defAp = Number(defender.ap || 0);
      const defMp = Number(defender.mp || 0);
      const stealApMode = Math.random() < 0.5;
      if (stealApMode) {
        if (drainAllowed(defender,41)) {
          // Most Fairy swaps take 37 AP per three yin-yang gems. Cards use 25/gem.
          const stealRate = attacker._stealAP ?? defender._playerStealAP ?? 12.5;
          const stealApVal = fairy ? Math.floor(yinYang * stealRate) : yinYang * 20;
          const actualApSteal = Math.min(defAp, stealApVal);
          const received = Math.min(actualApSteal,Math.max(0,attacker.map-attacker.ap));
          defender.ap = Math.max(0, defAp - actualApSteal);
          attacker.ap = Math.min(attacker.map, attacker.ap + actualApSteal);
          i_dm.st_ap = -actualApSteal;
          i_dm.ab_ap = fairy ? received : actualApSteal;
        }
      } else {
        if (drainAllowed(defender,40)) {
          const stealMpVal = yinYang * (fairy ? 10 : 20);
          const actualMpSteal = Math.min(defMp, stealMpVal);
          defender.mp = Math.max(0, defMp - actualMpSteal);
          attacker.mp = Math.min(attacker.mmp, attacker.mp + actualMpSteal);
          i_dm.st_mp = -actualMpSteal;
          i_dm.ab_mp = actualMpSteal;
        }
      }
    }

    // Type 5: Shield -> Armor stacks ("ar")
    if (shield > 0) {
      const armor = shield * (attacker._isFairy ? (getStatus(attacker,24)?.v ?? 1) : 1);
      attacker._ar = (attacker._ar || 0) + armor * 40;
      i_dm.ar = shield;
    }

    // Type 6: Sword -> Attack Damage (blocked if id:13 Lock Sword is active; respects id:52 Bất tử & Boss passives!)
    if (sword > 0 && !hasStatus(attacker, 13)) {
      // Fairy ID 29 spends AP after energy gains. ID 24 affects shields only.
      const canUseAngry = !attacker.is_boss || !!attacker.is_bot || hasStatus(attacker, attacker._isFairy ? 29 : 24);
      const useAngry = canUseAngry && (attacker.ap || 0) >= 100;
      if (useAngry) {
        attacker.ap = Math.max(0, attacker.ap - 100);
      }
      const scale = swordGemScale(attacker,defender,sword,useAngry) * (1+(attacker._lt?.sword||0));
      // 3018 MG Ahrina Miêu Thuật (id:47): cannot use Sword or POW -> 0 Sword dmg!
      const mieuThuat = hasStatus(attacker, 47);
      let { finalDmg, isCrit } = mieuThuat ? { finalDmg: 0, isCrit: false } : computeDamage(attacker, defender, scale, sword);
      // WorldBoss finisher: on its 10th damage-dealing hit, unleash 1,000,000,000 (1 tỷ) damage!
      if (attacker._isWorldBoss && finalDmg > 0) {
        attacker._wbDmgHits = (Number(attacker._wbDmgHits) || 0) + 1;
        if (attacker._wbDmgHits >= 10) finalDmg = 1000000000;
      }
      const apBeforeHit=defender.ap||0;
      const parry=attacker._isFairy && finalDmg>0 && hasStatus(defender,32);
      if (parry) {
        // GL Aqua absorbs Garnet's third hit. Resistance 38 stops return damage.
        applyReflection(attacker,defender,finalDmg);
        defender.a_stt=defender.a_stt.filter(e=>e.id!==32);
        if (getStatus(attacker,66)?.count===2) {
          attacker.a_stt=attacker.a_stt.filter(e=>e.id!==66);
          // Garnet vs Aqua: the next hit cleared the parried finisher.
          attacker._parriedThird=true;
        }
        finalDmg=0;
      }
      if (finalDmg > 0) {
        applyDamageToTarget(defender, finalDmg);
        fairyImpact(attacker,defender,true,special,kinds);
        // Track Sword damage toward 3013 GL DKnight Skill 2 mark heal (capped at 100k)!
        if (pid === 3013 && attacker._dknightMarked) {
          attacker._dknightMarkDmg = Math.min(100000, (Number(attacker._dknightMarkDmg) || 0) + finalDmg);
        }
      }

      // 3025 GL Four 4★ defense: after taking Sword dmg (outside Arena), trigger -15% dmg taken (id:1, 1 turn)
      const defSkillPid = Number(defender._skillPid || (defender.pet && defender.pet.pid));
      const defSkillStar = Number(defender._skillStar !== undefined ? defender._skillStar : ((defender.pet && defender.pet.star) || 0));
      if (finalDmg > 0 && defSkillPid === 3025 && defSkillStar >= 4 && !defender.is_bot) {
        applyStatusList(defender, attacker, [{ id: 1, v: 15, turn: 2, target: 'me' }]);
      }

      // id:71: "Giảm nộ đối thủ khi đánh"
      const st71 = !attacker._isFairy && getStatus(attacker, 71);
      if (st71 && finalDmg > 0) {
        defender.ap = Math.max(0, (defender.ap || 0) - Number(st71.v || 30));
      }

      const reflected = parry || applyReflection(attacker,defender,finalDmg);

      // Queue Boss on-hit CC procs (id:37 Silence, id:61 Stun) to apply AFTER Boss attack animation completes
      // so the Silence/Stun icon NEVER appears on Player before Boss deals damage!
      const st37 = !attacker._isFairy && getStatus(attacker, 37);
      if (st37 && Array.isArray(st37.effect) && Math.random() * 100 < Number(st37.v || 10)) {
        if (!defender._pendingDebuffs) defender._pendingDebuffs = [];
        defender._pendingDebuffs.push(...st37.effect);
      }
      const st61 = !attacker._isFairy && getStatus(attacker, 61);
      if (st61 && Array.isArray(st61.effect) && Math.random() * 100 < Number(st61.v || 10)) {
        if (!defender._pendingDebuffs) defender._pendingDebuffs = [];
        defender._pendingDebuffs.push(...st61.effect);
      }

      i_dm.datt = {
        have_use_angry: useAngry,
        v_use_angry: useAngry ? -100 : 0,
        ...(attacker._isFairy && finalDmg>0 && hasStatus(attacker,58) ? {destroy_ap:defender.ap-apBeforeHit} : {}),
        return_dmg: reflected,
        is_crit: isCrit,
        dmg: -finalDmg,
      };
    }

    if (special && !i_dm.datt) fairyImpact(attacker,defender,false,true,kinds);
    return i_dm;
  }

};
module.exports = {Match3Board,computeTurnEffects:rules.computeTurnEffects};
