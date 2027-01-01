// v19.4 mirrored battle tests. No access to live saves.
const fs=require('fs'),vm=require('vm'),assert=require('assert/strict');
const code=fs.readFileSync('LocalEngine.js','utf8');

const ctx={};
vm.runInNewContext(code.replace('global.pkCall=function','global.api={init:()=>open({nonce:"test"}),get b(){return battleManager},get s(){return store},load};global.pkCall=function')
.replace('function selectCellsForSkill(', 'module.exports.selectCellsForSkill=selectCellsForSkill;function selectCellsForSkill(').replace('  skillForPet,\n  computeDamage,','  skillForPet,selectCellsForSkill,\n  computeDamage,'),ctx);
ctx.api.init();
let {s,b,load}=ctx.api,sk=load('./handlers/pet_skills'),pets=s.getPetConfigList().filter(p=>p.card);
let rng=0.93;ctx.random=()=>rng;vm.runInNewContext('Math.random=()=>random()',ctx);
function probe(id,star,ai=false,dp=0){
 const cfg=pets.find(p=>+p.id===id);
 const fighter=(pid,side)=>({pet:{pid,lv:12,star,d_p:dp},_skillStar:star,_skillPid:pid,_skillDp:dp,
  _dmg:1000,_ar:0,_crit:0,_ele:'m',_arena:true,_baseMhp:100000,_arenaDmgLimit:500000,_dmgPercentMult:1,
  mhp:100000,hp:10000,mp:150,ap:150,mmp:300,map:300,is_boss:side,is_bot:side,a_stt:[]});
 const src=fighter(id,ai),dst=fighter(2,!ai);
 dst.hp=dst.mhp=2000000;
 sk.initPetBattleState(src,cfg);
 const board={rows:8,cols:8,grid:Array.from({length:8},(_,r)=>Array.from({length:8},(_,c)=>1+(r*2+c)%6)),findMatches:()=>[]};
 const room={mode:'arena',turn:ai?2:1,player:ai?dst:src,boss:ai?src:dst,board};
 const strip=f=>JSON.parse(JSON.stringify(f)),cast=(params=sk.chooseOptimalSkillParams(board,id,cfg.card,src,dst))=>sk.executePetActiveSkill(room,id,params,cfg,strip,()=>[],ai);
 const swap=(counts={1:3,2:3,3:3,4:3,5:3,6:3})=>{let dot={i_dm:{}};sk.applyPassiveAfterSwap(room,src,dst,counts,dot,strip);return dot};
 const seed=(sid,count)=>src.a_stt.push({id:sid,count,turn:99999,target:'me'});
 const tiles=p=>new Set(sk.selectCellsForSkill(board,id,p,cfg.card,src).filter(x=>x.r>=0&&x.r<8&&x.c>=0&&x.c<8).map(x=>x.r*8+x.c)).size;
 return {src,dst,cast,swap,seed,room,board,tiles,cfg};
}
const result=[];
const passive=[3015,3025,3033,2003,1207];
const brief=unit=>unit.a_stt.map(e=>[e.id,e.count||1,e.turn].join('/')).join(' ');
for(const pet of pets){
 const id=pet.id;
 for(let star=0;star<=(pet.star?.max||0);star++){
  function run(ai){
   let {src,dst,cast,swap,board,tiles,cfg}=probe(id,star,ai);
   const p=sk.chooseOptimalSkillParams(board,id,cfg.card,src,dst);
   const total=passive.includes(id)?0:tiles(p);
   const pt=passive.includes(id)?swap():cast(p);
   if(!passive.includes(id))assert.equal(pt.code,1,id);assert(Number.isFinite(src.hp)&&Number.isFinite(dst.hp));
   const trace=[src.hp,src.mhp,src.mp,src.ap,2000000-dst.hp,brief(src),brief(dst),total];
   assert.equal(src.mmp,id===3013&&star>=3?500:300);
   if([3014,3016,3018,3005,3007,3012,200025,3027].includes(id))
     assert.equal(total,(id===3014?star>=3:[3018,3005].includes(id)?star>=4:true)?28:15);
   if([3001,3008,200024,3081].includes(id))assert.equal(total,(id===3008?2:id===200024&&star>=3?4:3)*8);
   const st=(f,sid)=>sk.getStatus(f,sid);
   if(id===3019)assert.equal(st(src,42).count,star>=2?2:1);
   if(id===3021)assert.equal(st(src,44).count,2);
   if(id===3023)assert.equal(!!st(dst,36),star>=3);
   if(id===3005){assert.equal(st(dst,26).turn,star>=3?4:3);sk.tickStatuses(dst);assert.equal(st(dst,26).turn,star>=3?3:2);}
   if([2003,3033].includes(id)){assert.equal(st(src,id===2003?78:72).count,12);assert.equal(!!st(src,75),star>=2);assert.equal(!!st(src,41),star>=3)}
   if(id===1207)assert.equal(src.mhp,102000);
   if(id===3015)assert.equal(src.dataSkill3015.need,star>=4?9:10);
   if(id===200025)assert.equal(st(src,43).v,star>=4?35:20);
   if(id===3010)assert.equal(st(dst,60)._is4Star,star>=4);
   if(id===3025)assert.equal(st(src,59).count,10);
   return trace;
  }
  let A=run(false),B=run(true);
  result.push({id,star,A,B});
 }
}
console.log('paired',result.length,'differences',result.filter(x=>JSON.stringify(x.A)!==JSON.stringify(x.B)).map(x=>x.id));
assert.equal(result.length,184); for(const {A,B} of result)assert.deepEqual(A,B);
const observed=new Map();
function both(label,cb){
 const a=cb(false),b=cb(true);
 assert.deepEqual(a,b,label);
 observed.set(label,JSON.parse(JSON.stringify(a)));
}
both('Four combo 1',ai=>[5,15,30,50].map(n=>{
 let {src,swap,seed}=probe(3025,3,ai);seed(59,n-3);return swap({2:3,3:3}).dataSkill3025.heal/src.mhp*100;
}));
both('Lucky',ai=>['blue','red','yellow'].map(t=>{
 let {src,dst,cast}=probe(2301,4,ai,1);
 let r=cast({t});return [t,src.mp,src.ap,src._dmg-1000,sk.getStatus(src,76).count,r.rg_mp,r.rg_ap];
}));
both('Lucky fourth crit under debuff',ai=>{
 let {src,cast}=probe(2301,4,ai);src._castCount2301=3;src.a_stt.push({id:28,v:10,target:'op',turn:2});return cast({t:'blue'}).is_crit;
});
both('Sword mana/rage for 3 of each',ai=>[0,3,4].map(star=>{
 let {src,dst}=probe(3015,star,ai);src.mp=src.ap=0;b.computeTurnEffects(src,dst,{2:3,3:3});return [src.mp,src.ap]
}));
both('Nhusago cleanse remaining ids',ai=>{
 let {src,cast}=probe(3014,4,ai);src.a_stt=[12,17,49,55].map(id=>({id,turn:3,target:'op'}));rng=0.2;cast();rng=.93;return src.a_stt.map(s=>s.id);
});
both('Akuma unpaired',ai=>{
 let {src,cast,seed,board}=probe(3031,4,ai);seed(64,30);board.grid.forEach(r=>r.fill(2));let r=cast({t:3,c:3});return [r.heal,src.hp,src.mhp,src.ap,src.mp];
});
both('FirePunch x3 rage gems',ai=>{
 let {src,dst,cast,board}=probe(3012,4,ai);board.grid.forEach(r=>r.fill(5));board.grid[0].fill(3,0,3);cast({selected:[0,9]});return 150-dst.ap;
});
both('armor break effective opponent turns',ai=>{
 let {dst,cast}=probe(146,0,ai);cast();return [0,1,2].map(n=>{if(n)sk.tickStatuses(dst);return sk.getStatus(dst,5)?.turn||0});
});
both('God initial draws and extra cascade',ai=>{
 let {src,dst,cast,board}=probe(3021,0,ai);board.grid.forEach(r=>r.fill(5));board.grid[0].fill(3,0,3);let count=0;board.findMatches=()=>count++?[]:[0,1,2].map(c=>({t:5,c,r:0,q:1}));cast({t:1});return [2000000-dst.hp,src.ap];
});
both('God no sword 2nd source',ai=>{
 let {src,dst,cast,board}=probe(3021,0,ai);board.grid.forEach(r=>r.fill(5));board.grid[0].fill(3,0,3);cast({t:1});return [2000000-dst.hp,src.ap];
});
both('Glank HP recovery, DK stacks, Fairy two stacks',ai=>[3013,3023,3019,3021].map(id=>{
 const {src,dst,cast}=probe(id,4,ai);for(let i=0;i<2;i++){src.mp=src.ap=120;cast({t:1});}return [id,src.mhp,brief(src)]
}));
both('cross size when supplying 2 centers at 0 star',ai=>[3005,3014,3018].map(id=>probe(id,0,ai).tiles({selected:[0,9]})));
both('Lunaria & Mieu block board sword',ai=>[13,47].map(id=>{
 const {src,dst,cast,board}=probe(3007,0,ai);board.grid.forEach(r=>r.fill(6));src.a_stt=[{id,target:'op',turn:2}];cast({selected:[0,9]});return 2000000-dst.hp;
}));
both('reflect damage at 101 HP',ai=>{
 const {src,dst}=probe(3017,3,ai);dst.hp=101;src.a_stt=[{id:32,return_dmg:150,turn:2}];return [sk.applyReflection(dst,src,1000),101-dst.hp];
});
both('resource costs without matches',ai=>[3001,3008].map(id=>{
 let {src,cast,board}=probe(id,0,ai);
 board.grid.forEach(r=>r.fill(5));cast();return [id,150-src.mp,150-src.ap];
}));
both('Four all combos at 50 tech',ai=>[[2,3],[6,2],[1,2],[6,1],[1,2,3],[6,1,3]].map((tt,i)=>{
 let {src,seed,swap}=probe(3025,4,ai);seed(59,50);src.mp=200;
 const rec=swap(Object.fromEntries(tt.map(t=>[t,3]))).dataSkill3025;
 assert.equal(rec.t,i+1);assert.equal(src.ap+src.mp,0);
 return [rec.t,rec.heal,rec.dmg];
}));
both('Akuma style and HP on two different boards',ai=>[2,6].map(t=>{
 let {src,cast,seed,board}=probe(3031,0,ai);board.grid.forEach(r=>r.fill(t));let out=cast({t:1});return out.dataSkill3031.dmg;
}));
both('Lucky blue vs immune',ai=>{
 const {src,dst,cast}=probe(2301,4,ai);dst.a_stt=[{id:40,turn:2}];cast({t:'blue'});return dst.mp;
});
both('Lucky low resources and yellow',ai=>{
 let {src,dst,cfg,board,cast}=probe(2301,4,ai);src.mp=100;src.ap=120;src.hp=src.mhp;
 const params=sk.chooseOptimalSkillParams(board,2301,cfg.card,src,dst);const rec=cast(params);return [params.t,rec.code,src.mp,src.ap,sk.getStatus(dst,6)?.turn]
});
both('AP after active with no swords',ai=>[3017,3019,3021,3023,3027,3029,3031,3081].map(id=>{
 const {src,dst,board,cast}=probe(id,0,ai);
 board.grid.forEach(r=>r.fill(5));src.ap=220;cast({t:1});return [id,src.ap,2000000-dst.hp]
}));
both('DKnight first skill cap',ai=>[0,4].map(star=>{
 const {src,dst,board,cast}=probe(3013,star,ai);
 for(let i=0;i<10;i++){src.mp=100;src.ap=100;cast({t:1});}
 return [sk.getStatus(src,21).count,src.mhp]
}));
both('Four dispel at 0',ai=>{
 let {src,swap}=probe(3025,0,ai);src.a_stt.push({id:17,turn:3,target:'op'});swap({1:3,6:3,2:3});return !!sk.getStatus(src,17)
});
both('Hagi/XL resist threshold',ai=>[3033,2003].map(id=>[0,1,2,3,4].map(star=>{
 let {src,dst,swap}=probe(id,star,ai);swap({1:3,2:3,3:3,4:3,5:3});sk.applyStatusList(dst,src,[30,49,55].map(id=>({id,turn:2,target:'op'})));
 return [30,49,55].filter(id=>!sk.getStatus(src,id))
})));
both('Aqua, Prysma, God three casts',ai=>[3017,3005,3021].map(id=>{
 const {src,dst,board,cast}=probe(id,4,ai);for(let i=0;i<3;i++){src.mp=src.ap=120;cast({t:1})}
 return [id,brief(src),brief(dst),2000000-dst.hp];
}));
both('TwinFrost cap then reset',ai=>[0,3,4].map(star=>{
 const {src,dst,cast}=probe(3007,star,ai);let seq=[];for(let i=0;i<11;i++){src.mp=src.ap=120;cast();seq.push(sk.getStatus(src,34).count)}return seq
}));
both('Ahrina locks sword without consuming rage',ai=>{
 let {src,dst}=probe(3018,0,ai);src.a_stt.push({id:47,turn:2,target:'op'});b.computeTurnEffects(src,dst,{6:3});return [src.ap,2000000-dst.hp]
});
both('Fire Punch & Yuki',ai=>{
 let {src,dst,cast}=probe(3010,4,ai);cast();return [sk.applyReflection(dst,src,10000),src.hp,src.mp,src.ap]
});
both('Aqua shield hit and heal',ai=>{
 let {src,dst,cast}=probe(3017,3,ai);for(let i=0;i<3;i++)sk.applyStatusList(src,dst,src._cardCfg.effect_shield);
 const reflect=sk.applyReflection(dst,src,10000);return [reflect,src.hp,dst.hp]
});
both('Glank different shield counts',ai=>[0,1,5].map(n=>{
 let {src,dst,cast,board}=probe(3011,0,ai);board.grid.forEach(r=>r.fill(1));board.grid[0].fill(5,0,n);cast();return 2000000-dst.hp
}));
both('GLX Lucky second cast after cleanse expires',ai=>{
 const {src,dst,cast}=probe(2301,4,ai,1);cast({t:'blue'});for(let i=0;i<4;i++)sk.tickStatuses(src);src.ap=100;src.a_stt.push({id:17,turn:2,target:'op'});rng=.45;cast({t:'blue'});rng=.93;return !!sk.getStatus(src,17);
});
both('Akuma flat and coupled',ai=>[0,3,4].map(star=>[false,true].map(pair=>{
 let {src,dst,board,cast}=probe(3031,star,ai);src._akumaAngelina=pair;board.grid.forEach(r=>r.fill(5));let out=cast({t:3,c:2});return [src.mp,src.ap,sk.getStatus(dst,62).v]
})));
both('extra AP',ai=>[3017,3019,3021,3023,3027,3029,3031,3081].map(id=>{
 let {src,dst,board,cast}=probe(id,0,ai);board.grid.forEach(r=>r.fill(5));src.ap=220;
 if(id===3017||id===3019)board.grid[0].fill(2,0,3);
 if(id===3021)board.grid[0].fill(3,0,3);
 if(id===3023)board.grid[0].fill(1,0,3);
 cast({t:1});return [id,src.ap,2000000-dst.hp]
}));
both('God 5 stack versus no stack',ai=>[0,5].map(n=>{
 let {src,dst,seed,board,cast}=probe(3021,0,ai);if(n)seed(44,n);board.grid.forEach(r=>r.fill(5));board.grid[0].fill(3,0,3);
 let count=0;board.findMatches=()=>count++?[]:[0,1,2].map(c=>({t:5,c,r:0,q:1}));cast({t:1});return 2000000-dst.hp
}));
both('Aqua third mark enemy hp threshold',ai=>{
 let {src,dst,seed,board,cast}=probe(3017,4,ai);board.grid.forEach(r=>r.fill(5));dst.hp=740000;dst.a_stt=[{id:31,count:2,turn:2,target:'op'}];rng=.1;cast();rng=.93;return dst.hp;
});
both('Yingbei selected 2 types without 4 star',ai=>probe(2001,0,ai).tiles({selected:[1,2]}));
both('Lucky automatic blue',ai=>{
 const {src,dst,swap}=probe(2301,4,ai,1);src.mp=0;src.ap=0;swap({2:3});return [src.mp,sk.getStatus(src,76)?.count,src._dmg];
});
both('Knight and Fairy HP stacks',ai=>[3013,3023,3019,3021].map(id=>{
 const {src,dst,board,cast}=probe(id,4,ai);board.grid.forEach(r=>r.fill(5));for(let i=0;i<10;i++){src.mp=src.ap=120;cast({t:1})}return [id,src.mhp];
}));

function expect(label,value){assert.deepEqual(observed.get(label),value,label)}
expect('Four combo 1',[20,30,40,50]);
expect('Lucky',[['blue',200,50,100,4,150,0],['red',50,200,100,4,0,150],['yellow',0,0,125,5,0,0]]);
expect('Lucky fourth crit under debuff',true);
expect('Sword mana/rage for 3 of each',[[60,75],[60,75],[60,75]]);
expect('Nhusago cleanse remaining ids',[17,55]);
expect('Akuma unpaired',[40000,50000,100000,30,190]);
expect('Akuma flat and coupled',[[[30,30,30],[30,30,50]],[[30,30,30],[30,30,50]],[[30,30,30],[80,80,50]]]);
expect('FirePunch x3 rage gems',30);
expect('armor break effective opponent turns',[3,2,1]);
expect('God initial draws and extra cascade',[4500,105]);
expect('God 5 stack versus no stack',[4500,6750]);
expect('cross size when supplying 2 centers at 0 star',[15,15,15]);
expect('Lunaria & Mieu block board sword',[0,0]);
expect('reflect damage at 101 HP',[100,100]);
expect('resource costs without matches',[[3001,100,100],[3008,120,100]]);
expect('Lucky low resources and yellow',['blue',1,100,20,null]);
expect('Ahrina locks sword without consuming rage',[150,0]);
expect('GLX Lucky second cast after cleanse expires',true);
expect('Aqua third mark enemy hp threshold',600000);
expect('Knight and Fairy HP stacks',[[3013,160000],[3023,125000],[3019,160000],[3021,160000]]);
for(const [,ap] of observed.get('AP after active with no swords'))assert.equal(ap,100);
for(const ai of [false,true]){
 for(let star=0;star<=4;star++){
  const {src,cast}=probe(3013,star,ai);
  src.mhp=src._baseMhp=100017;
  for(const t of [1,2,1,2,1,2,1,2,3,3,3,3,3,1,2]){
   src.mp=src.ap=100;assert.equal(cast({t}).code,1);
  }
  assert.equal(sk.getStatus(src,21).count,star<4?6:10);
  assert.equal(src.mhp,star<4?160027:200034);
  for(const effect of [46,52,28]){
   const {src,dst,cast}=probe(2301,star,ai,1);
   src._castCount2301=3;src.a_stt.push({id:28,v:100,target:'op',turn:3});
   dst.hp=100;
   if(effect!==28)dst.a_stt.push({id:effect,turn:2});
   const attack=cast({t:'blue'});
   assert.equal(attack.is_crit,true);
   assert.equal(dst.hp,effect===46?100:effect===52?1:0);
   assert(!attack.l_dd?.length);
  }
 }
 for(const ap of [99,100]){
  const {src,dst,swap}=probe(2301,4,ai,1);
  src.mp=0;src.ap=ap;src._castCount2301=3;
  swap({2:3});
  assert.deepEqual([src.mp,src.ap,dst.mp,src._castCount2301],[50,ap%100,50,3]);
  assert.equal(2000000-dst.hp,100000+Math.round(1100*(7*.85*(ap===100?1.5:1))));
 }
 const {src,cast}=probe(2301,4,ai,1);
 src.mp=149;
 assert.equal(cast({t:'yellow'}).code,0);assert.equal(src.mp,149);
 src.mp=150;src.a_stt.push({id:17,target:'op',turn:3});
 rng=.45;cast({t:'blue'});assert(sk.getStatus(src,17));
 src.ap=100;cast({t:'blue'});assert(!sk.getStatus(src,17));assert(!sk.getStatus(src,77));rng=.93;
}
console.log('Verified manual and automatic cards, cleanse, costs, shields, HP rounding and stack limits');
function clockTest(times,expected,board=false,leave=false,pid=2301){
 let now=10000,queue=[],turns=[];
 const room={turn:2,id:1,mode:'arena'};
 const socket={};
 const c={room,aiPid:pid,hasBoardClear:board,waves:3,skillDelay:450,Date:{now:()=>now},
   battleManager:{getRoomForSession:()=>room},sendExtResponse(){},
   SFSObject:class {putInt(k,v){this[k]=v}},
   setTimeout:(fn,delay)=>queue.push({fn,when:now+delay}),
   handleExtension:(_,s,cmd,p)=>{assert.equal(cmd,'ChangeTurn');assert.equal(p.game_turn,2);turns.push(now-10000)}
 };
 const begin=code.indexOf('const minAfterSendMs='),finish=code.indexOf('} else {',begin);
 const first=code.indexOf('function armArenaSkillSafety('),last=code.indexOf('function handleExtension(',first);
 assert(first>0&&last>first&&begin>0&&finish>begin);
 vm.runInNewContext(code.slice(begin,finish)+code.slice(first,last),c);
 const advance=t=>{while(queue.sort((a,b)=>a.when-b.when)[0]?.when<=t){const job=queue.shift();now=job.when;job.fn()}now=t};
 const signal=turn=>{
   const p={game_turn:turn};
   if(!c.deferWorldBossTurn(socket,{},p,1,p))c.handleExtension(socket,{},'ChangeTurn',p);
 };
 signal(2);
 c.sendScheduledCard(socket,{},room,{cmd:'ActiveCard',data:{t_card:1}});
 signal(1);
 for(const t of times){advance(10000+t);signal(2)}
 if(leave)room.ended=true;
 advance(50000);assert.deepEqual(turns,expected);
}
clockTest([900,1200],[2200]);clockTest([2800],[2800]);clockTest([],[3900]);
clockTest([50],[3900]);clockTest([900],[],false,true);clockTest([8000],[8000],true);
clockTest([],[11300],true);clockTest([],[5100],false,false,3013);
console.log('Arena turn timers, early and missing callbacks, stale turns, leave, cascades OK');