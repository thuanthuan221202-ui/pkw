'use strict';
// A synchronous, local-only contract. Callers own the serialized checkpoint.
// Return a flat board and ordered animation events for Unity's JsonUtility.
const duel = api.duel;
function actor(f) {
  return {id:f.pet.pid,hp:f.hp,maxHp:f.mhp,mp:f.mp,rage:f.ap,armor:f._ar,
          blood:api.skills.getStatus(f,78)?.count||0};
}
function snapshot(s) {
  return {tiles:s.grid.flat(),player:actor(s.player),boss:actor(s.boss)};
}
function run(command, data, a, b, expected) {
  const fail=error=>JSON.stringify({ok:false,error});
  if(!['start','resume','hint','swap'].includes(command))return fail('UNKNOWN_COMMAND');
  let s;
  if (data) {
    try {s=duel.restore(data);} catch {return fail('BAD_SAVE');}
  }
  let events=[],hint=[];
  if(command==='start'){
    const mode=['easy','normal','hard'][a];
    if(!mode)return fail('BAD_MODE');
    s=duel.start(mode,s?.record);
  }else if(!s)return fail('NO_SAVE');
  else if(command!=='resume'){
    if(s.result)return fail('FINISHED');
    if(s.round!==expected)return fail('STALE_ROUND');
    if(command==='hint')hint=duel.hint(s);
    if(command==='swap'){
      const next=duel.step(s,a,b);
      if(!next)return fail('INVALID_MOVE');
      s=next.state;
      events=next.events.map((e,i)=>({
        ...snapshot(e), side:i===0?'player':'boss',from:e.from,to:e.to,waves:e.waves,
        sword:e.sword,eye:e.eye,heal:e.heal,counts:e.counts
      }));
    }
  }
  return JSON.stringify({ok:true,error:'',round:s.round,mode:s.mode,result:s.result,
    wins:s.record[s.mode],star:s.record.star,board:snapshot(s),events,hint,checkpoint:JSON.stringify(s)});
}
module.exports=Object.freeze({run});
