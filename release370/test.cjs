const fs=require('fs'),vm=require('vm'),assert=require('assert').strict;
let code=fs.readFileSync('LocalEngine.js','utf8')
.replace("module.exports = { handleHomeCommand, sweepCampaign","module.exports = { grantGift, handleHomeCommand, sweepCampaign")
.replace('const allFlipCards=buildFullFlipCatalog();','const allFlipCards=buildFullFlipCatalog();global.catalog=allFlipCards;')
.replace('const pid = chosen ? chosen.pid : pool[Math.floor(Math.random() * pool.length)];','const pid = global.aiPick || pool[0];')
.replace('global.pkCall=function','global.api={init:()=>{phase=2;postLogin=2;},load,session, vaultSnapshot, get s(){return store},get b(){return battleManager}};global.pkCall=function');
let ctx={},a;let seed=826227;
function start(state=''){
 ctx={};vm.runInNewContext(code,ctx);a=ctx.api;
 vm.runInNewContext('Math.random=()=>globalThis.rand()',ctx);ctx.rand=()=>((seed=1664525*seed+1013904223>>>0)/4294967296);
 call({op:'open',nonce:'test-0',state});a.init();
}
function call(msg){
 const x=JSON.parse(ctx.pkCall(JSON.stringify(msg)));assert(x.ok,x.error);return x;
}
function panel(url,body){
 const revision=body?panel('save').admin.revision:'';
 return call({op:'panel',request:{method:body?'POST':'GET',url:'/api/'+url,revision,body:JSON.stringify(body)}})
}
function change(cmd,id,commit){
 const res=panel('profiles/'+cmd,{id,p_name:id,mode:'fresh'});
 assert(res.admin.value.ok,res.admin.value.error);
 assert(!res.state && res.transition.wire && res.transition.previousWire);
 const {decodeSFSObject}=a.load('./sfs_codec');
 const decoded=decodeSFSObject(Buffer.from(res.transition.wire,'base64'));
 assert.equal(decoded.get('p_name'),a.s.data.p_name);
 call({op:'finishProfile',commit});
 if(commit)assert.equal(a.vaultSnapshot(),res.transition.candidate);
 return commit?res.transition.candidate:'';
}
function exerciseSkins(){
 start();
 const original=JSON.stringify(a.s.data.equip);
 const state=change('create','skincheck',true);
 start(state);
 const db=JSON.parse(a.s.configs.avatars).avatars;
 const skins=Object.values(db).filter(x=>Number(x.kd)===9);
 assert.equal(skins.length,72);
 const home=a.load('./handlers/home_handlers'),events=a.load('./handlers/events151.cjs');
 const run=(cmd,p)=>home.handleHomeCommand(a.s,cmd,p);
 const admin=panel('items/avatar',{mode:'add',a_id:227,q:1});
 assert(admin.admin.value.ok);assert.equal(a.s.data.avatars.at(-1).skin_id,227);
 for(const m of skins){
   const g={t:'ava',a_id:m._id,q:1};
   events.give(a.s.data,g,home.grantGift);
   assert.equal(g.skin_id,Number(m._id));
   assert.equal(a.s.data.avatars.at(-1).skin_id,g.skin_id);
 }
 const item=a.s.data.avatars[0],_id=item._id;
 assert.equal(run('EquipAvatar',{_id}).equip.skin.skin_id,227);
 assert.equal(run('ChangeSkinAvatar',{_id,a_id:131}).skin_id,227);
 assert.equal(run('ChangeSkinAvatar',{_id,a_id:254}).skin_id,254);
 const items=a.s.data.avatars;
 const ids=items.map(x=>x._id).join(',');
 for(const x of items)x.skin_id=db[x.a_id].a_id;
 a.s.data.equip.skin.skin_id=131;
 delete a.s.data.equip.show_skin;
 items[1].skin_id=254;
 items.push({_id:'ordinary',a_id:197,skin_id:174});
 a.s.save();
 change('switch','default',true);
 assert.equal(JSON.stringify(a.s.data.equip),original);
 const fixed=change('switch','skincheck',true);
 function check(){
   const {avatars,equip}=a.s.getLoginPayload('Offline');
   assert.equal(avatars.slice(0,-1).map(x=>x._id).join(','),ids);
   assert.equal(avatars.at(-1).skin_id,174);
   avatars.slice(0,-1).forEach((item,i)=>assert.equal(item.skin_id,i===1?254:item.a_id));
   assert.equal(equip.skin.skin_id,227);assert.equal(equip.show_skin,true);
 }
 check();start(fixed);check();
 a.s.data.equip.show_skin=false;
 assert.equal(a.s.getLoginPayload('Offline').equip.show_skin,false);
 console.log('Skin migration, equips, Admin, 72 event skins, profile switch, restart OK');
}
function exerciseInventory(){
 start();
 const origin=a.s.data.p_name;
 const beforePets=JSON.stringify(a.s.data.pets);
 const only=panel('profiles/new',{id:'next',p_name:'Tân Thủ',mode:'fresh'});
 assert(only.admin.value.createdOnly && !only.transition && only.state);
 assert.equal(a.s.data.p_name,origin);
 start(only.state);
 assert.equal(a.s.data.p_name,origin);
 assert.equal(panel('profiles/new',{id:'next',mode:'fresh'}).admin.status!==200,true);
 change('switch','next',true);
 assert.equal(a.s.data.p_name,'Tân Thủ');
 const pet={pid:2301,lv:12,star:4,d_p:1};
 const roster=wire=>a.load('./sfs_codec').decodeSFSObject(Buffer.from(wire,'base64')).get('pets').toPlainArray();
 const lookup=list=>list.find(p=>p.pid===pet.pid);
 assert(!lookup(a.s.data.pets));
 for(const commit of [false,true]){
   const res=panel('pet',pet);
   assert(res.admin.value.ok,res.admin.value.error);
   assert(!res.state && !lookup(roster(res.transition.previousWire)));
   assert.equal(lookup(roster(res.transition.wire)).star,4);
   call({op:'finishProfile',commit});
   assert.equal(!!lookup(a.s.data.pets),commit);
   if(commit)start(res.transition.candidate);
 }
 assert.equal(lookup(a.s.data.pets).star,4);
 const upd=panel('pet',{...pet,star:2});
 assert.equal(lookup(roster(upd.transition.wire)).star,2);
 assert.equal(lookup(roster(upd.transition.previousWire)).star,4);
 call({op:'finishProfile',commit:false});
 assert.equal(lookup(a.s.data.pets).star,4);
 const all=panel('unlock-all-pets',{lv:12,star:0,d_p:0});
 assert(roster(all.transition.wire).length>100);
 call({op:'finishProfile',commit:false});
 change('switch','default',true);
 assert.equal(a.s.data.p_name,origin);assert.equal(JSON.stringify(a.s.data.pets),beforePets);
 change('switch','next',true);assert.equal(lookup(a.s.data.pets).star,4);
 console.log('Create-only, typed pet list, add, update, bulk, rollback, restart and profile isolation OK');
}
exerciseInventory();
exerciseSkins();
start();
const previous=a.s.data.p_name;
change('create','cancelled',false);assert.equal(a.s.data.p_name,previous);
assert(!JSON.parse(a.vaultSnapshot()).profiles.cancelled);
let saved=change('create','fresh',true);assert.equal(JSON.parse(saved).active,'fresh');
start(saved);assert.equal(a.s.data.p_name,'fresh');a.s.data.gold=12345;a.s.save();
change('switch','default',true);assert.equal(a.s.data.p_name,previous);
change('switch','fresh',true);assert.equal(a.s.data.gold,12345);
for(let i=0;i<150;i++)assert(!call({op:'poll'}).state);
console.log('Vault: typed payload, rollback, restart, two hot switches, 150 clean polls OK');
const s=a.s,b=a.b;
const {grantGift,handleHomeCommand,sweepCampaign}=a.load('./handlers/home_handlers');
const event=a.load('./handlers/events151.cjs'),loot=a.load('./handlers/rewards151.cjs');
const sk=a.load('./handlers/pet_skills');
const time=1956500000,ev=(cmd,p={})=>event.handle(s,cmd,p,grantGift,time);
s.data.offer151={end:1,received:[],topup:115500};
for(const x of ev('GetInfoEventNap').packages){
 assert(ev('GetInfoEventNap').end>time);
 assert.equal(ev('ReceivedGiftEventNap',{value:x.need,index:0}).code,1);
 assert.equal(ev('ReceivedGiftEventNap',{value:x.need,index:0}).code,0);
}
assert(ev('GetInfoNoel2026').endTime>time);assert(ev('GetInfoFlipCard').end>time);
const cards=ctx.catalog;
console.log('Offer, Noel and Flip active after expiry. Catalog',cards.length,[...new Set(cards.map(c=>c.gift.t))]);
s.data.gold=2000000;s.data.flipcard_ticket=2000;
// On previously acquired skins, skin_id can be the underlying outfit, not the reward.
const worn={avatars:Array.from({length:10},()=>({a_id:227,skin_id:131}))};
assert.equal(loot.eligible(worn,{t:'ava',a_id:227,q:1}),false);
worn.avatars.pop();assert.equal(loot.eligible(worn,{t:'ava',a_id:227,q:1}),true);
let blocked=new Set();
for(const c of cards){
 let g=c.gift;
 if(g.t==='pet')grantGift(s.data,{...g});
 if(g.t==='ava')for(let n=0;n<10;n++)grantGift(s.data,{...g});
 if(!loot.eligible(s.data,g))blocked.add(c.id);
}
let visible=0;
for(let i=0;i<32;i++){
 const pack=ev('ChangePackCards');assert.equal(pack.code,1);
 const ids=pack.gifts.map(g=>g.id);assert.equal(new Set(ids).size,9);
 visible+=ids.filter(id=>blocked.has(id)).length;
 assert.equal(ev('GetInfoFlipCard').gifts.map(g=>g.id).join(),ids.join());
 const res=ev('OpenCard',{t:'ten'});assert.equal(res.code,1);assert.equal(res.gifts.length,10);
 for(const g of res.gifts)assert(loot.eligible(s.data,g));
}
assert(visible);console.log('Flip 320 prizes OK, blocked cards visible',visible);
const petCard=cards.find(x=>x.gift.t==='pet');
const outfit=cards.find(x=>x.gift.t==='ava'&&x.gift.a_id===227);
const normal=cards.find(x=>x.gift.t==='gold');
assert(outfit&&petCard&&normal);
s.data.avatars=worn.avatars;s.data.pets=[];
s.data._current_flipcard_gifts=[petCard,outfit,...cards.filter(x=>x.gift.t!=='ava' && x.gift.t!=='pet').slice(0,7)];
const oldRand=ctx.rand;ctx.rand=()=>0;
const ten=ev('OpenCard',{t:'ten'});
ctx.rand=oldRand;
assert.equal(ten.gifts.filter(x=>x.t==='pet').length,1);
assert.equal(ten.gifts.filter(x=>x.t==='ava').length,1);
assert.equal(s.data.avatars.length,10);
assert(!loot.eligible(s.data,outfit.gift)&&!loot.eligible(s.data,petCard.gift));
s.data.pets=[];
const shop=()=>handleHomeCommand(s,'GetInfoMysticShop',{}).packs.filter(x=>x.gift.t==='pet');
let packs=shop();assert(packs.length);
assert.equal(packs.length,63);
const ids=rows=>rows.map(p=>p._id).join(',');
const allShop=()=>handleHomeCommand(s,'GetInfoMysticShop',{}).packs;
const initial=allShop();
const topup=handleHomeCommand(s,'GetInfoTopUpGift',{}).data.totals;
let fromTopup=0;
for(const [key,gifts] of Object.entries(topup)){
 if(!Array.isArray(gifts))continue;
 const pet=gifts.find(g=>g.t==='pet'&&packs.some(p=>p.gift.pid===g.pid));
 if(!pet)continue;
 assert.equal(handleHomeCommand(s,'ReceivedGiftTopUpGift',{type:'total',key,value:key}).code,1);
 const owned=s.data.pets.find(p=>+p.pid===+pet.pid);
 const pack=shop().find(p=>p.gift.pid===pet.pid);
 assert(owned && pack && owned.lv>=pack.gift.lv);
 fromTopup++;
}
assert(fromTopup>=5);
for(const lv of [1,12,13]){
 s.data.pets=[];
 for(const pack of packs)grantGift(s.data,{...pack.gift,lv});
 const current=allShop();
 assert.equal(ids(current),ids(initial));
 for(const [i,p] of current.entries()){
   const expected=JSON.parse(JSON.stringify(initial[i]));
   if(expected.gift.t==='pet')expected.gift.lv=Math.min(lv,expected.gift.lv||12);
   assert.equal(JSON.stringify(p),JSON.stringify(expected));
 }
}
s.data.pets=[];
assert.equal(JSON.stringify(allShop()),JSON.stringify(initial));
for(const pack of packs)grantGift(s.data,{...pack.gift,lv:1});
assert.equal(ids(shop()),ids(packs));
for(const pack of packs){
 const before=JSON.stringify(s.data);
 const denied=handleHomeCommand(s,'ChangeItemMyscticShop',{_id:pack._id});
 assert.equal(denied.code,0);
 assert.equal(denied.msg,'Đã sở hữu pet');
 assert.equal(JSON.stringify(s.data),before);
}
console.log('Mystic shop: original order and costs, owned label threshold, duplicate protection OK',packs.length,'top-up cases',fromTopup);
s.data.node=5;s.data.event.dust_g=0;s.data.quick_clear={count:800};
let r=sweepCampaign(s,{node:1},time,200);assert.equal(r.code,1,r.msg);
let dust=s.data.event.dust_g;assert(dust>=100000&&dust<=400000);
assert.equal(r.gifts.find(g=>g.ele==='dust_g').q,dust);
const convert=handleHomeCommand(s,'GetInfoMysticShop',{}).packs.find(x=>x.active && x.require.some(i=>i.ele==='dust_g' && i.q===5000) && x.require.some(i=>i.t==='card'&&i.c_id===4));
assert(convert);s.data.cards=[{c_id:4,q:10}];
assert.equal(handleHomeCommand(s,'ChangeItemMyscticShop',{_id:convert._id}).code,1);
dust-=5000;assert.equal(s.data.event.dust_g,dust);
for(const mode of ['campaign','tower','fairy','avc','worldboss','arena']){
 const room=b.createBattleRoom(a.session,mode,{node:1,land:1,pid:2});
 const gs=b.buildWinRewards(room);b.buildWinRewards(room);
 let q=s.data.event.dust_g-dust;
 if(mode==='arena')assert.equal(q,0);else {assert(q>=500&&q<=2000,mode);assert.equal(gs.find(g=>g.ele==='dust_g').q,q);}
 dust+=q;
}
assert.equal(panel('profiles/switch',{id:'default'}).admin.status,409);
console.log('Dust 5 modes and 200 sweeps, arena excluded; in-battle switch blocked');
s.data.equip={};s.data.lid=0;s.data.pvp={elo:1000};
const petList=s.getPetConfigList();let pairs=0,zero=0;
const cam=JSON.parse(s.configs.camps);assert.equal(cam.length,199);assert.equal(new Set(cam.map(x=>x.bid)).size,131);
for(const cfg of petList){
 const pid=+cfg.id;
 if(!cfg.card&&pid!==2)continue;
 for(let star=0;star<=(cfg.star?.max||0);star++){
  s.data.pets=[{pid,lv:12,star,d_p:0}];s.data.pid=pid;
  let player=b.buildPlayerFighter(a.session,{pid,star:4,d_p:1,equip:{}},'arena');
  assert.equal(player._skillStar,star);assert.equal(player._skillDp,0);
  ctx.aiPick=pid;s.data.pvp.elo=star>2?1200:1000;let ai=b.buildArenaAIFighter(player);
  const expect=pid===2301?4:star;
  assert.equal(ai.pet.star,expect,pid);assert.equal(ai._skillStar,expect);assert.equal(ai._crit,Number(cfg.crit??0));
  if(pid===3013)for(let f of [player,ai])assert.equal(f.mmp,star>=3?500:300);
  if(pid===3015)assert.equal(ai.dataSkill3015.need,player.dataSkill3015.need);
  if(pid===3033)for(const f of [player,ai]){
    const enemy=f===ai?player:ai;
    sk.applyPassiveAfterSwap({player,boss:ai,mode:'arena'},f,enemy,{2:3,3:3,4:3,5:3,6:3},{i_dm:{}},x=>x);
    assert.equal(!!sk.getStatus(f,75),star>=2);
  }
  if(!player._crit){zero++;for(let j=0;j<150;j++)assert(!sk.computeDamage(player,ai).isCrit);}
  pairs++;
 }
}
assert(zero);console.log('map 199 / 131. Tier pairs, player zero crit cases:',pairs,zero);
let cast=0,passive=0;
for(const cfg of petList.filter(c=>c.card)){
 const pid=+cfg.id;
 for(let star=0;star<=(cfg.star?.max||0);star++)for(const isAI of [false,true]){
  s.data.pets=[{pid,lv:12,star,d_p:0}]; s.data.pid=pid;ctx.aiPick=pid;
  s.data.pvp.elo=star>2?1200:1000;
  const room=b.createBattleRoom(a.session,'arena',{pid,star:4,d_p:1,equip:{}});
  const src=isAI?room.boss:room.player,dst=isAI?room.player:room.boss;
  if(isAI&&pid===2301&&star!==4)continue;
  assert.equal(src._skillStar,star);
  src.mp=src.ap=300;dst.hp=dst.mhp=2000000;
  if([1207,3015,3025,3033,2003].includes(pid)){
    sk.applyPassiveAfterSwap(room,src,dst,{1:3,2:3,3:3,4:3,5:3,6:3},{i_dm:{}},x=>x);
    passive++;
  }else{
    const params=sk.chooseOptimalSkillParams(room.board,pid,cfg.card,src,dst);
    const pay=sk.executePetActiveSkill(room,pid,params||{},cfg,x=>x,()=>[],isAI);
    assert(pay&&Number.isFinite(dst.hp)&&Number.isFinite(src.hp),'cast '+pid+' '+star);
    if(pid===3005)assert.equal(sk.getStatus(dst,26)?.turn,star>=3?4:3);
    cast++;
  }
 }
}
console.log('Active casts',cast,'passive checks',passive);

