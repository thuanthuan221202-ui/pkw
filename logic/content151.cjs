'use strict';

// Only explicit difficulty names are supported until the client contract is verified.
function selectDifficulty(base, mode) {
  if (!base.have_diff || !['hard','easy','ez'].includes(mode)) return base;
  const suffix = mode === 'hard' ? 'hard' : 'ez';
  const result = { ...base };
  for (const stat of ['hp','ar','dmg']) {
    const pct = base[stat + '_' + suffix];
    if (!(Number.isFinite(pct) && pct > 0)) return base;
    result[stat] = Math.round(base[stat] * pct / 100);
  }
  if (suffix === 'hard') {
    for (const type of ['passive','attack']) {
      if (base[type + '_hard']) result[type] = base[type + '_hard'];
    }
  }
  return result;
}

function factors(config, id) {
  const list = JSON.parse(config);
  const cfg = list.find(item => item.id === id);
  const effect = cfg?.passive?.effect?.find(v => v.id === 1000 + id);
  if (!Array.isArray(effect?.factor) || !effect.factor.every(Number.isFinite)) {
    throw new Error('Missing linhthu factors '+id);
  }
  return effect.factor.slice();
}

function upgrade(store, cmd, plain) {
  const data = store.data;
  const lid = Number(plain.lid ?? plain.id);
  const configs = JSON.parse(store.configs.linhthus);
  const cfg = configs.find(v => v.id === lid);
  const current = data.linhthus?.find(v => Number(v.lid) === lid);
  const unlock = cmd === 'OnUnlockLinhThu';
  const fail = msg => ({code:0,status:0,msg,gifts:[]});
  if (!cfg || unlock === !!current) return fail('Linh thú hoặc trạng thái mở khóa không hợp lệ');
  const lv = unlock ? 1 : Number(current.lv)+1;
  const reqs = cfg.upgrade[unlock ? 'unlock' : 'lv_'+lv];
  if (!Number.isInteger(lv) || !Array.isArray(reqs) || !reqs.length) return fail('Không có cấp nâng tiếp theo');
  const next = {gold:data.gold,life:{...data.life},linhthe:{...data.linhthe}};
  for (const r of reqs) {
    const key = r.t === 'gold' ? 'gold' : r.t === 'life' ? r.ele : r.t === 'linhthe' ? r.l_id : null;
    const obj = r.t === 'gold' ? next : next[r.t];
    if (key == null || !Object.hasOwn(obj,key) || !Number.isSafeInteger(obj[key]) ||
        !Number.isSafeInteger(r.q) || r.q <= 0 || obj[key] < r.q) return fail('Không đủ tài nguyên');
    obj[key] -= r.q;
  }
  Object.assign(data,next);
  if (unlock) (data.linhthus ??= []).push({lid,lv});
  else current.lv = lv;
  store.save();
  return {code:1,status:1,lid,lv,linhthus:data.linhthus,...next,gifts:[{t:'linhthu',lid,lv}]};
}
function companion(store,lid) {
  const current=store.data.linhthus?.find(e=>Number(e.lid)===lid);
  const row=JSON.parse(store.configs.linhthus).find(e=>e.id===lid);
  if(!current||!row)return {hp:0,dmg:0,ar:0};
  const i=Math.min(current.lv,row.bonus.hp.length)-1;
  const pct=factors(store.configs.linhthus,lid)[i]/100;
  return {hp:row.bonus.hp[i]||0,dmg:row.bonus.dmg[i]||0,ar:row.bonus.ar?.[i]||0,
          sword:lid===1?pct:0,heal:lid===2?pct:0,energy:lid===3?pct:0,crit:lid===4?pct:0,armor:lid===5?pct:0};
}
module.exports = {selectDifficulty,factors,upgrade,companion};
