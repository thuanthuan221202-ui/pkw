'use strict';
// Standalone sandbox. No live player data or production reward writes.
const { Match3Board, computeTurnEffects } = api.turn;
const { skills } = api;
const modes = ['easy','normal','hard'];
const clone = value => JSON.parse(JSON.stringify(value));
const between = (n,lo,hi) => Number.isSafeInteger(n) && lo <= n && n <= hi;
const check = ok => { if (!ok) throw Error('Dữ liệu trận thử không hợp lệ'); };
function boardFrom(state) {
  return Object.assign(Object.create(Match3Board.prototype),{
    rows:8,cols:8,grid:state.grid,lockGrid:state.locks
  });
}
function ready(board) {
  return !board.findMatches().length && board.lookForPossibles().length>0;
}
function settle(board) {
  for(let n=0;n<12;n++){
    if(ready(board))return;
    board.initBoard();
  }
  throw Error('Không thể tạo bàn mới');
}

function comboScore(waves){
  let score=40*(waves.length-1);
  const colors=new Set();
  for(const w of waves){
    const tiles=new Map();
    for(const {r,c,t} of w.l_drit){if(t>=1&&t<=6){tiles.set(16*r+c,t);colors.add(t)}}
    for(const [p,t] of tiles){
      const q=[p];tiles.delete(p);
      for(const i of q)for(const j of [i-16,i+16,i-1,i+1])if(tiles.get(j)===t){tiles.delete(j);q.push(j)}
      score+=q.length>=5?60:q.length===4?30:0;
    }
  }
  return score+20*Math.max(0,colors.size-1);
}
function start(mode,row,pet,lt,island,arena){
  const cfg=api.content.selectDifficulty(row,mode),board=new Match3Board();
  settle(board);
  const actor=(pid,hp,dmg,ar,crit,ele,resist,enemy)=>({
    pet:{pid,star:enemy?0:4,lv:enemy?cfg.lv||1:12},hp,mhp:hp,mp:0,ap:0,mmp:300,map:300,
    is_boss:enemy,_dmg:dmg,_ar:ar,_ele:ele,_crit:crit,_resist:resist,a_stt:[],team:enemy?'B':'A'
  });
  const player=actor(2003,46000+lt.hp,1350+lt.dmg,420+lt.ar,12,'g',null,false);
  player._lt=lt;
  player._cardCfg={effect_stack:[{id:72,target:'me',stack:true,max_buff:100,turn:9999}]};
  const boss=actor(cfg.bid,cfg.hp,Math.max(island?0:500,Math.round(cfg.dmg*(island?2.5:1.5))),cfg.ar??50,cfg.crit??5,pet.ele,cfg.resist,true);
  boss._arp=cfg.arp||0;boss._arp_p=cfg.arp_p||0;
  if(island){
    Object.assign(boss,{diff:mode,_isFairy:true,_fairyAttack:cfg.attack?.effect||[],
      _fairyMatch:cfg.active_dm?.effect||[],_stealAP:12.5,_playerStealAP:cfg.land===7?25:12.5,
      _fairyDmg100:cfg.fairyDmg100??cfg.dmg*100,
      _hitMarks:(cfg.attack?.effect||[]).filter(e=>e.target==='op'&&e.v>0&&e.turn>0&&(e.id===17||(e.ele&&[7,9,10,11,12].includes(e.id)))).map(e=>({...e,cd:0,count:0}))});
  }
  if(arena)boss.is_bot=true;
  skills.initBossPassives(boss,cfg);
  return {v:1,mode,round:0,player,boss,grid:board.grid,locks:board.lockGrid,result:'',started:Date.now(),combo:0,quality:0};
}
function restore(s){
  check(s&&s.v===1&&modes.includes(s.mode)&&s.player?.pet?.pid===2003&&s.boss?.mhp>0);
  check(Array.isArray(s.grid)&&s.grid.length===8&&s.grid.every(r=>r.length===8&&r.every(n=>between(n,1,6)))&&ready(boardFrom(s)));
  return s;
}
function hint(s) {
  if(s.result)return null;
  const m=boardFrom(s).chooseBestAIMove(s.player,s.boss);
  return m && [m.r1*8+m.c1,m.r2*8+m.c2];
}
function step(input,a,b){
  if(input.result || !between(a,0,63)||!between(b,0,63)||
    Math.abs((a>>3)-(b>>3))+Math.abs(a%8-b%8)!==1)return null;
  const s=clone(input), board=boardFrom(s), events=[];
  const recommended=hint(input)||[];
  function move(actor,target,from,to,passive) {
    const swap=board.executeSwap(from>>3,from%8,to>>3,to%8);
    if(!swap.isSwap)return false;
    const hp=target.hp, own=actor.hp;
    if(passive){
      s.combo=Math.min(250,s.combo+comboScore(swap.l_rd));
      s.quality+=(recommended.includes(a)&&recommended.includes(b))?1:0;
    }else{
      skills.tickStatuses(actor);
      skills.fairyRegen(actor,{});
    }
    const dot={i_dm:computeTurnEffects(actor,target,swap.totalCounts,swap.l_rd)};
    const afterSword=target.hp;
    if(passive && target.hp>0)skills.applyPassiveAfterSwap(s,actor,target,swap.totalCounts,dot,()=>({}));
    board.tickLocks();
    settle(board);
    s.grid=board.grid;s.locks=board.lockGrid;
    events.push({from,to,waves:swap.l_rd.length,sword:hp-afterSword,eye:afterSword-target.hp,
      heal:actor.hp-own,counts:swap.totalCounts,grid:clone(board.grid),player:clone(s.player),boss:clone(s.boss)});
    return true;
  }
  if(!move(s.player,s.boss,a,b,true))return null;
  s.round++;
  if(s.boss.hp>0){
    const m=board.chooseBestAIMove(s.boss,s.player);
    check(m && move(s.boss,s.player,m.r1*8+m.c1,m.r2*8+m.c2,false));
  }
  if(s.boss.hp>0&&s.player.hp>0){
    const dots=s.player.a_stt.filter(st=>[49,55].includes(st.id)).map(st=>({...st}));
    skills.tickStatuses(s.player);
    const amount=skills.fairyTickDamage(s.player,dots);
    if(amount>0){skills.applyDamageToTarget(s.player,amount);events[events.length-1].dot=amount;}
  }
  if(s.boss.hp<=0) {
    s.result='win';
  } else if(s.player.hp<=0)s.result='loss';
  return {state:s,events};
}
module.exports={start,step,restore,hint};
