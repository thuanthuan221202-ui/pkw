(function(){
  const d=PukiwoCore.duel;
  const check=(ok,msg)=>{if(!ok)throw Error(msg)};
  const random=Math.random;
  let seed=517;
  Math.random=()=>((seed=(Math.imul(1664525,seed)+1013904223)>>>0)/4294967296);
  try{
    const s=d.start();
    const raw=JSON.stringify(s);
    check(!d.step(s,0,63)&&!d.step(s,7,8)&&!d.step(s,-1,0),'adjacency');
    let refused=false;
    try{d.restore(raw.slice(0,60))}catch(_){refused=true}
    check(refused,'broken save');
    const pair=d.hint(s);
    const locked=JSON.parse(raw);
    locked.locks[pair[0]>>3][pair[0]%8]=1;
    check(!d.step(locked,...pair),'lock');
    const first=d.step(s,...pair);
    check(first.events.length===2 && first.state.round===1,'boss response');
    check(JSON.stringify(s)===raw,'immutable');
    check(first.events[0].eye>0 && first.state.player.a_stt.some(e=>e.id===78&&e.count>0),'eye');
    const saved=d.restore(JSON.stringify(first.state));
    check(JSON.stringify(saved.grid)===JSON.stringify(first.state.grid)&&saved.boss.hp===first.state.boss.hp,'resume');
    check(d.step(saved,...d.hint(saved)).state.round===2,'resumed round');
    const f=d.start();
    const hit=PukiwoCore.turn.computeTurnEffects;
    f.player.hp-=10000;
    hit(f.player,f.boss,[0,3,3,4,0,3,0]);
    check(f.player.mp===60 && f.player.ap===100 && f.player.hp===38070 && f.player._ar===540,'stats');
    hit(f.player,f.boss,[0,0,0,0,0,0,3]);
    check(f.boss.hp<f.boss.mhp && f.player.ap===0,'rage');
    for(const mode of ['easy','normal','hard']){
      let record=null;
      for(let i=1;i<=6;i++){
        const q=d.start(mode,record);
        q.boss.hp=1;
        const out=d.step(q,...d.hint(q));
        const end=d.restore(JSON.stringify(out.state));
        check(end.result==='win' && out.events.length===1 && !d.step(end,1,2),'final hit');
        check(end.record[mode]===i && end.record.star===(i<5?0:['','easy','normal','hard'].indexOf(mode)),'five wins');
        record=end.record;
      }
    }
    return true;
  }finally{Math.random=random}
})()
