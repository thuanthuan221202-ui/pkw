// End-to-end offline Admin requests, matchmaking, initial Unity data, profile isolation.
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const src=fs.readFileSync('LocalEngine.js','utf8').replace('global.pkCall=function',
  'global.test={init:()=>{phase=2;postLogin=2},session,get store(){return store},get b(){return battleManager}};global.pkCall=function');
let ctx,t;
function call(q){
  const res=JSON.parse(ctx.pkCall(JSON.stringify(q)));
  assert(res.ok,res.error);return res;
}
function start(state=''){
  ctx={};vm.runInNewContext(src,ctx);t=ctx.test;
  call({op:'open',nonce:'arena-qa',state});t.init();
}
function request(url,body,revision){
  if(body&&revision===undefined)revision=request('save').admin.revision;
  return call({op:'panel',request:{method:body?'POST':'GET',url:'/api/'+url,body:JSON.stringify(body),revision}});
}
function save(body){
  const result=request('arena-opponent',body);
  assert(result.admin.value.ok,JSON.stringify(result.admin.value));
  assert(!result.transition&&!result.admin.value.liveSync);
  assert.deepEqual(result.admin.value.opponent,body.random?null:body);
  return result.state;
}
function profile(route,id){
  const r=request('profiles/'+route,{id,p_name:id,mode:'clone'});
  assert(r.transition,r.admin.value.error);
  call({op:'finishProfile',commit:true});
}
function arena(pick){
  const a=t.b;
  const command=(cmd,id=0)=>a.handleBattleCommand(t.session,cmd,{},id);
  const room=command('SearchArenaPVP').joinRoom;
  const ai=command('InitGameArenaPVP',room.id).response.a_user[0];
  const cfg=t.store.getPetConfigList().find(x=>x.id===pick.pid);
  for(const actual of [room.boss.pet,ai.pet,command('InitGameArenaPVP',room.id).response.a_user[0].pet]){
    assert.deepEqual([actual.pid,actual.star,actual.d_p],[pick.pid,pick.star,pick.d_p]);
  }
  assert.equal(room.boss._skillStar,pick.star);assert.equal(room.boss._skillDp,pick.d_p);
  assert.equal(room.boss._skillPid,cfg.card?pick.pid:0);
  assert.equal(!!ai.pet_fusion,pick.fusion);
  if(pick.pid===3013)assert.equal(ai.mmp,pick.star>=3?500:300);
  if(pick.pid===2301){
    room.player.mp=150;room.turn=2;
    const dot=a.swapEffects(room,room.boss,room.player,{totalCounts:{2:3},l_rd:[]},true);
    assert.equal(!!dot.dataSkill2301,!!pick.d_p);
    assert.equal(room.player.mp,pick.star===4&&pick.d_p?50:150);
  }
  assert.equal(request('arena-opponent',{random:true},'').admin.status,409);
  assert(command('ExitRoomArenaPVP',room.id).leaveToLobby);
}
start();
const pick={pid:2301,star:0,d_p:1,fusion:false};
assert.equal(request('save').admin.value.arenaOpponent375,null);
const old=request('save').admin.revision;
const snapshot=save(pick);
assert.equal(request('arena-opponent',{random:true},old).admin.status,409);
start(snapshot);
assert.deepEqual(request('save').admin.value.arenaOpponent375,pick);
assert(!('arenaOpponent375' in t.store.getLoginPayload('Offline')));
profile('create','custom');
assert.equal(request('save').admin.value.arenaOpponent375,null);
const cfg={pid:2003,star:2,d_p:0,fusion:false};
save(cfg);
profile('switch','default');assert.deepEqual(request('save').admin.value.arenaOpponent375,pick);
profile('switch','custom');assert.deepEqual(request('save').admin.value.arenaOpponent375,cfg);
for(const bad of [{star:5},{pid:0},{star:1.5},{star:-1},{d_p:2},{pid:3001,d_p:1},{pid:801,d_p:0,star:1},{fusion:0}]){
  assert(!request('arena-opponent',{...pick,...bad}).admin.value.ok);
}
assert.deepEqual(request('save').admin.value.arenaOpponent375,cfg);
t.store.data.pvp={elo:1900};
t.store.data.pid=2;t.store.data.pets=[{pid:2,lv:12,star:0,d_p:0}];t.store.save();
const catalog=request('pet-catalog').admin.value;
assert.equal(catalog.length,465);assert.equal(catalog.filter(p=>p.skill).length,48);
assert.deepEqual(catalog.filter(p=>p.canDp).map(x=>x.id),[2301]);
const owned=JSON.stringify(t.store.data.pets);
let count=0;
for(const pet of catalog){
  for(let star=0;star<=pet.maxStar;star++)for(let d_p=0;d_p<=Number(pet.canDp);d_p++){
    const opt={pid:pet.id,star,d_p,fusion:false};
    save(opt);arena(opt);count++;
  }
}
assert.equal(JSON.stringify(t.store.data.pets),owned);
assert.equal(count,680);
t.store.data.pets[0].lv=1;t.store.data.pvp.elo=1000;t.store.save();
save(pick);arena(pick);
t.store.data.pets[0].lv=12;t.store.save();
const fusion={...pick,fusion:true};save(fusion);arena(fusion);
const campaign=t.b.createBattleRoom(t.session,'campaign',{node:1,pid:2});
assert.notEqual(campaign.boss.pet.pid,pick.pid);
t.b.handleBattleCommand(t.session,'ExitRoomBoss',{},campaign.id);
const regular=save({random:true});start(regular);
assert.equal(request('save').admin.value.arenaOpponent375,null);
const fighter=t.b.buildPlayerFighter(t.session,{pid:2},'arena');
assert(t.b.buildArenaAIFighter(fighter).pet_fusion);
console.log('PASS',count,'fixed opponent choices, fusion, profile switch, stale writes, room locks, restore random, campaign');
const html=fs.readFileSync('Panel.html','utf8');
const script=html.split('<script>').pop().split('</script>')[0];
new vm.Script(script);
const controls={};
for(const [,id] of html.matchAll(/id="(opp\w+)"/g)){
  assert(!controls[id]);
  controls[id]={value:'',checked:false,replaceChildren(...list){this.list=list},add(el){this.list.push(el)}};
}
const ui={el151:id=>controls[id],petCatalog:catalog,saveData:{arenaOpponent375:null},
 Option:class {constructor(label,value){this.label=label;this.value=value}},
 revision151:'1',postApi:async(url,data)=>request(url.slice(5),data).admin.value,
 loadAll:async()=>{ui.saveData=request('save').admin.value;ui.renderOpponent()}};
vm.runInNewContext(script.slice(script.indexOf('let oppBusy='),script.lastIndexOf('loadAll();')),ui);
(async()=>{
 ui.renderOpponent();assert.equal(controls.oppPet.list.length,48);
 assert.equal(controls.oppStar.list.length,5);assert.equal(controls.oppDp.list.length,2);
 controls.oppQuery.value='GLX lucky';ui.filterOpponents();assert.equal(controls.oppPet.value,'2301');
 controls.oppDp.value='1';await ui.saveOpponent(false);
 assert.deepEqual(ui.saveData.arenaOpponent375,pick);
 controls.oppQuery.value='xich long';ui.filterOpponents();assert.equal(controls.oppPet.value,'2003');
 assert.equal(controls.oppDp.value,'0');assert(controls.oppDp.disabled);
 controls.oppQuery.value='no such pet';ui.filterOpponents();assert(controls.oppSet.disabled);
 controls.oppQuery.value='';controls.oppSkill.checked=false;ui.filterOpponents();
 assert.equal(controls.oppPet.list.length,465);
 await ui.saveOpponent(true);assert.equal(ui.saveData.arenaOpponent375,null);
 console.log('PASS panel search, star and breakthrough limits, set and reset');
})().catch(e=>{console.error(e);process.exitCode=1});
