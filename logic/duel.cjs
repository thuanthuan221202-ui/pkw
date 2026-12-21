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
function fighter(enemy,mode){
  const row = api.content.selectDifficulty({have_diff:true,hp:68000,ar:500,dmg:2450,
    hp_ez:70,ar_ez:70,dmg_ez:70,hp_hard:145,ar_hard:130,dmg_hard:155}, mode);
  const hp=enemy?row.hp:46000;
  const f={pet:{pid:enemy?306:2003,star:enemy?0:4},hp,mhp:hp,mp:0,ap:0,mmp:300,map:300,
    is_boss:enemy,_dmg:enemy?row.dmg:1350,_ar:enemy?row.ar:420,_ele:enemy?'m':'g',_crit:12,a_stt:[]};
  if(!enemy) f._cardCfg={effect_stack:[{id:72,target:'me',stack:true,max_buff:100,turn:9999}]};
  return f;
}
function start(mode='normal',record=null) {
  check(modes.includes(mode));
  const board=new Match3Board();
  settle(board);
  return {v:1,mode,round:0,player:fighter(false,mode),boss:fighter(true,mode),
    grid:board.grid,locks:board.lockGrid,result:'',record:record?clone(record):{easy:0,normal:0,hard:0,star:0}};
}
function restore(text) {
  check(typeof text==='string' && text.length<32768);
  const s=JSON.parse(text);
  check(s && s.v===1 && modes.includes(s.mode) && between(s.round,0,1000000));
  const matrix=(m,l,h)=>Array.isArray(m)&&m.length===8&&m.every(row=>Array.isArray(row)&&
    row.length===8&&row.every(n=>between(n,l,h)));
  check(matrix(s.grid,1,6)&&matrix(s.locks,0,100));
  for(const enemy of [false,true]){
    const key=enemy?'boss':'player';
    const ref=fighter(enemy,s.mode), f=s[key];
    check(f && f.pet?.pid===ref.pet.pid && between(f.hp,0,ref.mhp) && between(f.mp,0,300) &&
      between(f.ap,0,300) && between(f._ar,ref._ar,1000000000));
    const stacks=skills.getStatus(f,78)?.count??0;
    check(between(stacks,0,100) && between(f._hagiCleanAcc??0,0,100));
    if(!enemy && stacks)ref.a_stt.push({id:78,count:stacks,target:'me',turn:9999,stack:true,max_buff:100,cd:0});
    if(!enemy && f._hagiCleanAcc!=null)ref._hagiCleanAcc=f._hagiCleanAcc;
    s[key]=Object.assign(ref,{hp:f.hp,mp:f.mp,ap:f.ap,_ar:f._ar});
  }
  check(s.record && modes.every(m=>between(s.record[m],0,1000000)));
  const earned=Math.max(0,...modes.map((m,i)=>s.record[m]>=5?i+1:0));
  check(s.record.star===earned);
  check(s.result===(s.boss.hp===0?'win':s.player.hp===0?'loss':'') && ready(boardFrom(s)));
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
  function move(actor,target,from,to,passive) {
    const swap=board.executeSwap(from>>3,from%8,to>>3,to%8);
    if(!swap.isSwap)return false;
    const hp=target.hp, own=actor.hp;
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
  if(s.boss.hp<=0) {
    s.result='win';
    const n=++s.record[s.mode];
    const level=s.mode==='easy'?'ez':s.mode;
    const data={land_win:{l_7:{b_306:n}},pets:s.record.star?[{pid:306,star:s.record.star,lv:1}]:[],
      fairy_pet_progress:{['7_306_'+level]:{wins:n-1,claimed:n>5}}};
    api.island.awardIslandPet(data,{land:7,bid:306,win:5,have_diff:true},7,306,s.mode,[]);
    s.record.star=data.pets[0]?.star||0;
  } else if(s.player.hp<=0)s.result='loss';
  return {state:s,events};
}
module.exports={start,step,restore,hint};
