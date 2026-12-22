const levels={easy:'Dễ',normal:'Thường',hard:'Khó'};
const chestTable=[
 {name:'Thường',min:10,rate:.25,gold:5000,dust:5,lv:1,lo:3,hi:5},
 {name:'Hiếm',min:30,rate:.50,gold:10000,dust:10,lv:3,lo:6,hi:10},
 {name:'Cao cấp',min:60,rate:.75,gold:20000,dust:20,lv:5,lo:11,hi:15}
];
const add=(obj,key,n)=>obj[key]=(obj[key]||0)+n;
function refreshDay(){
 if(profile.day!==today()){
  profile.day=today();profile.daily=0;profile.claims=[];profile.sockToday=0;profile.spins=0;profile.paid=0;profile.points=0;profile.earn={};
 }
}
function rememberPet(pid,lv=1){
 if(!profile.pets.some(p=>p.pid===pid))profile.pets.push({pid,lv,star:0})
}
function stone(level,qty){
 const key=pick(Object.keys(elements));
 add(profile.stones,key+level,qty);
 return 'Đá '+elements[key]+' cấp '+level+' ×'+qty
}
function clearRewards(isMap){
 refreshDay();profile.daily++;
 if(profile.chests.length<4&&Math.random()<.1){
  const r=Math.random();profile.chests.push({tier:r<.5?0:r<.8?1:2,end:0})
 }
 if(isMap){
  stone(roll(1,7),roll(5,10));
  if(profile.sockToday<2000&&Math.random()<.50){
   const q=Math.min(2000-profile.sockToday,roll(5,10));profile.sockToday+=q;profile.socks+=q
  }
 }
}
function winBattle(){
 const row=current(),{type,i}=profile.stage;
 clearRewards(type==='cam');
 if(type==='cam')add(profile.clears,i,1);
 if(type==='fairy'){
  winterBonus('fairy');
  const wins=profile.land_win['l_'+row.land]??={};
  add(wins,'b_'+row.bid,1);
  const gifts=[];
  PukiwoCore.island.awardIslandPet(profile,row,row.land,row.bid,game.mode,gifts);
  if(gifts.length)game.reward='Nhận '+nameOf(row.bid)+' '+gifts[0].star+' ★'
 }
 if(type==='arena'){
  const speed=Math.round(150*Math.max(0,Math.min(1,(105-(Date.now()-game.started)/1000)/90)));
  const coins=Math.min(1000,500+speed+game.combo+Math.round(100*game.quality/Math.max(1,game.round)));
  profile.arena+=coins;game.reward='+'+coins+' xu đấu trường'
 }
}
function progress(){
 const r=current(),type=profile.stage.type;
 if(game.reward)return game.reward;
 if(type==='arena')return 'Đấu máy · '+profile.arena+' xu';
 if(type==='cam')return 'Phó bản '+r.cpt+'-'+r.node+' · Thắng '+(profile.clears[profile.stage.i]||0);
 const level=r.have_diff?(game.mode==='easy'?'ez':game.mode):'base';
 const p=profile.fairy_pet_progress?.[r.land+'_'+r.bid+'_'+level];
 return (r.have_diff?levels[game.mode]+' · ':'')+'Thắng '+(p?.wins||0)+' / '+r.win+(p?.claimed?' · Đã nhận':'')
}
function openChest(i){
 const chest=profile.chests[i],t=chestTable[chest.tier];
 if(!chest.end){chest.end=now()+60*t.min;persist();return chests()}
 if(chest.end>now())return;
 profile.chests.splice(i,1);profile.gold+=t.gold;profile.dust+=t.dust;
 let msg='+'+t.gold+' vàng · '+stone(roll(t.lv,t.lv+2),roll(t.lo,t.hi));
 if(chest.bought||Math.random()<t.rate){
  const pet=pick(catalog.pets.filter(p=>p.card&&p.star)),q=chest.bought?roll(10,15):roll(5,10);
  add(profile.pieces,pet.id,q);msg+=' · '+q+' mảnh '+pet.name;
  if(chest.bought&&Math.random()<.05){
   const pool=[320,248,196,355,193,801,383,84].filter(id=>!profile.pets.some(p=>p.pid===id));
   if(pool.length){const id=pick(pool);rememberPet(id,12);msg+=' · '+nameOf(id)}
   else add(profile.pieces,pet.id,roll(10,15))
  }
 }
 persist();chests();note(msg)
}
function sweep(i,n){
 if(!profile.clears[i]||!Number.isInteger(n)||n<1||n>10000)return note('Số lượt hợp lệ từ 1 đến 10.000.');
 const before=profile.socks,boxes=profile.chests.length;
 for(let j=0;j<n;j++)clearRewards(true);
 add(profile.clears,i,n);persist();
 note('Đã quét '+n+' lượt · +'+(profile.socks-before)+' tất · +'+(profile.chests.length-boxes)+' rương. Đá đã vào kho.')
}
