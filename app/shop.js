const labels={gold:'Vàng',gold_star:'Sao',arena_coin:'Xu đấu trường',ava:'Avatar',ava_stone:'Đá avatar',ava_stone_gift:'Tim cánh',pet_piece:'Mảnh',life:'Tim',ele_stones:'Đá',pet:'Pet',chest:'Rương',eng:'Năng lượng',linhthe:'Linh thể',card:'Thẻ',event:'Tất Noel',ticket:'Vé',exp:'EXP',pet_soul:'Hồn pet'};
function item(g){
 const name=labels[g.t]||g.t;
 if(g.t==='pet'||g.t==='pet_piece')return name+' '+nameOf(g.pid);
 if(g.t==='ele_stones')return 'Đá '+elements[g.ele]+' cấp '+g.lv;
 if(g.t==='chest')return name+' '+({1:'thường',2:'hiếm',5:'cao cấp'})[g.ch_id];
 return (name+' '+(g.a_id??g.c_id??g.l_id??g.k??g.i_id??(g.t==='life'?g.ele:''))).trim()
}
function describe(g){return item(g)+' ×'+(g.q??1)}
function slot(p,g){
 switch(g.t){
 case 'gold':return [p,'gold'];
 case 'arena_coin':return [p,'arena'];
 case 'ava_stone':return [p,'dust'];
 case 'life':return [p.life,g.ele];
 case 'linhthe':return [p.linhthe,g.l_id];
 case 'pet_piece':return [p.pieces,g.pid];
 case 'ele_stones':return [p.stones,g.ele+String(g.lv)];
 case 'event':if(g.ele==='sock')return [p,'socks'];break
 }
 return [p.items,item(g)]
}
function allowed(p,g){
 if(g.t==='pet')return !p.pets.some(v=>v.pid===g.pid);
 if(g.t==='ava'&&tables.skinIds.includes(+g.a_id))return (p.items[item(g)]||0)+(g.q||1)<=10;
 return true
}
function exchange(cost,gifts){
 const p=JSON.parse(JSON.stringify(profile));
 for(const [list,dir] of [[cost,-1],[gifts,1]])for(const g of list){
  const q=g.q??1;
  if(!Number.isSafeInteger(q)||q<=0)return false;
  if(g.t==='pet'){
   const pos=p.pets.findIndex(v=>v.pid===g.pid);
   if(q!==1)return false;
   if(dir===1){
    if(pos>=0)return false;p.pets.push({pid:g.pid,lv:g.lv||1,star:g.star||0})
   }else{
    if(pos<0||g.pid===2003||p.pets[pos].lv<(g.lv||1)||p.pets[pos].star<(g.star||0))return false;
    p.pets.splice(pos,1)
   }
  }else if(g.t==='chest'){
   const tier=[1,2,5].indexOf(g.ch_id);
   if(tier<0||q!==1||dir<0||p.chests.length>=4)return false;
   p.chests.push({tier,end:0,bought:true})
  }else{
   const [o,k]=slot(p,g);if(k==null||!Number.isSafeInteger(o[k]||0)||add(o,k,dir*q)<0)return false
  }
 }
 profile=p;return true
}
function market(key){
 const special=key==='MysticShop';
 panel(special?'Cửa hàng thần bí':'Cửa hàng');
 const input=make('input');input.placeholder='Tìm vật phẩm';
 row(profile.gold+' vàng · '+profile.arena+' xu',null,input);
 const box=make('div');list.append(box);
 function display(){
  box.replaceChildren();
  for(const p of [...tables[key]].sort((a,b)=>Number(b.gift.t==='chest')-Number(a.gift.t==='chest'))){
   if(!describe(p.gift).toLowerCase().includes(input.value.toLowerCase()))continue;
   const cost=special?p.require:[{t:p.t||'gold',q:p.cost}];
   if(!Array.isArray(cost)||!cost.length)continue;
   const line=row(describe(p.gift),cost.map(describe).join(' · '),btn(special?'Đổi':'Mua',()=>{
    refreshDay();
    if(!exchange(cost,[p.gift]))return note('Thiếu nguyên liệu, pet đã sở hữu hoặc hết chỗ rương.');
    if(!special&&cost[0].t==='gold')profile.paid++;
    persist();market(key);note('Đã nhận '+describe(p.gift))
   }));box.append(line)
  }
 }
 input.oninput=display;display()
}
function winterBonus(key){
 refreshDay();
 const rule=tables.winter[key];if(!rule||Math.random()*100>=rule.r)return;
 const q=Math.min(rule.limit-(profile.earn[key]||0),pick(rule.gifts).q);
 if(q>0){profile.socks+=q;add(profile.earn,key,q)}
}
function christmas(){
 panel('Noel · '+profile.socks+' tất');
 for(const r of tables.winter.exchange){
  const count=profile.exchanges[r.key]||0;
  const b=btn('Đổi',()=>{
   if(r.limit>0&&count>=r.limit)return;
   if(!exchange(r.require,r.gifts))return note('Chưa đủ nguyên liệu hoặc đã có pet.');
   add(profile.exchanges,r.key,1);persist();christmas();note('Đã đổi quà')
  });
  b.disabled=r.limit>0&&count>=r.limit;
  row(r.gifts.map(describe).join(' · '),r.require.map(describe).join(' · ')+(r.limit>0?' · '+count+'/'+r.limit:''),b)
 }
 note('Tất từ phó bản hôm nay '+profile.sockToday+' / 2.000')
}
function quests(){
 panel('Nhiệm vụ · '+profile.points+' điểm');
 const stats={win_boss:profile.daily,spin_wheel:profile.spins,shoping:profile.paid};
 for(const q of tables.daily.quests){
  const n=stats[q.t];if(n==null)continue;
  const key='q'+q.id,done=profile.claims.includes(key);
  const b=btn(done?'Đã nhận':'Nhận',()=>{if(b.disabled)return;profile.points+=q.point;profile.claims.push(key);winterBonus('quest_daily');persist();quests()});
  b.disabled=done||n<q.total;
  row(q.des,n+'/'+q.total+' · '+q.point+' điểm',b)
 }
 for(const [need,r] of Object.entries(tables.daily.rewards)){
  const done=profile.claims.includes(need);
  const b=btn(done?'Đã nhận':'Nhận',()=>{if(!b.disabled&&exchange([],r.gifts)){profile.claims.push(need);persist();quests()}});
  b.disabled=done||profile.points<+need;
  row('Mốc '+need,r.gifts.map(describe).join(' · '),b)
 }
}
function checkIn(){
 panel('Điểm danh');
 tables.checkin.forEach(({gifts},i)=>{
  const b=btn('Nhận',()=>{
   if(!b.disabled&&profile.checkDay!==today()&&exchange([],gifts)){profile.checkDay=today();profile.checkNext=(i+1)%tables.checkin.length;persist();checkIn()}
  });
  b.disabled=profile.checkDay===today()||i!==(profile.checkNext||0);
  row('Ngày '+(i+1),gifts.map(describe).join(' · '),b)
 })
}
function wheel(){
 panel('Vòng quay · '+profile.spins+' lần hôm nay');
 const spin=n=>{
  refreshDay();const rewards=[];
  for(let i=0;i<n;i++){
   const pool=tables.wheel.slots.filter(s=>allowed(profile,s.gift));
   if(!pool.length)break;
   const g=pick(pool).gift;if(!exchange([],[g]))break;
   profile.spins++;rewards.push(describe(g))
  }
  persist();wheel();note(rewards.join(' · ')||'Đã hết quà phù hợp')
 };
 row('Vòng quay offline','Không trùng pet, tối đa 10 bản cùng skin.',btn('Quay',()=>spin(1),'go'),btn('×10',()=>spin(10)));
 for(const s of tables.wheel.slots)row(describe(s.gift),allowed(profile,s.gift)?'Có thể nhận':'Đã đủ')
}
function flip(){
 panel('Lật thẻ · '+profile.gold+' vàng');
 const data=tables.flip;
 profile.used??=[];
 const tickets=profile.items['Vé f']||0;
 row('Vé còn lại '+tickets,'1.000 vàng / vé',btn('Mua vé',()=>{
  if(!exchange([{t:'gold',q:1000}],[{t:'ticket',k:'f'}]))return note('Không đủ vàng');
  persist();flip()
 }),btn('Ván mới',()=>{profile.used=[];persist();flip()}));
 const grid=make('div');grid.style.cssText='display:grid;grid-template-columns:repeat(3,1fr);gap:.5em;margin:1em auto;width:80%';list.append(grid);
 for(let i=0;i<9;i++){
  const b=btn(profile.used[i]?.label||'✦ '+(i+1),()=>{
   const pool=data.gifts.filter(g=>allowed(profile,g.gift)&&!profile.used.some(v=>v?.id===g.id));
   if(!pool.length)return note('Hãy mở ván mới.');
   const card=pick(pool),price=[{t:'ticket',k:'f'}];
   if(profile.used.some(Boolean))price.push({t:'gold',q:data.cost_next});
   if(!exchange(price,[card.gift]))return note('Kiểm tra vé và số vàng.');
   profile.used[i]={id:card.id,label:describe(card.gift)};profile.flips=(profile.flips||0)+1;persist();flip()
  });
  b.disabled=!!profile.used[i];grid.append(b)
 }
 note('Mỗi thẻ tốn 1 vé. Từ thẻ thứ hai thêm '+data.cost_next+' vàng.')
}
connect(null);
