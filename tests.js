(function(){
  "use strict";
  const {content, skills, island} = globalThis.PukiwoCore;
  const check = (ok, name) => { if (!ok) throw Error(name); };
  const base = {have_diff:true,hp:100,ar:10,dmg:30,hp_hard:150,ar_hard:200,dmg_hard:120};
  const hard = content.selectDifficulty(base,'hard');
  check(hard.hp===150 && hard.ar===20 && hard.dmg===36 && base.hp===100,'difficulty');
  const data = {land_win:{l_1:{b_17:0}},pets:[]};
  const cfg = {win:5,land:1,bid:17,have_diff:true};
  const gifts=[];
  function win() {
    data.land_win.l_1.b_17++;
    island.awardIslandPet(data,cfg,1,17,'hard',gifts);
  }
  for (let n=0;n<4;n++) win();
  check(gifts.length===0,'early gift');
  win();
  check(gifts.length===1 && data.pets[0].star===3,'hard reward');
  win();
  check(gifts.length===1 && data.pets.length===1,'duplicate reward');
  check(skills.skillForPet(2003)===3033,'skill routing');
  const boss={_isFairy:true,_heartUnit:100};
  const effect={passive:{effect:[{id:17,v:25}]}};
  skills.initBossPassives(boss,effect);
  skills.initBossPassives(boss,effect);
  check(boss.a_stt.length===1,'passive duplicate');
  check(skills.fairyHeartAmount(boss,{},4)===300,'healing');
  check(Math.abs(skills.swordGemScale(boss,{},3,true)-3.825)<0.00001,'rage');
  check(Math.abs(skills.computeElementMultiplier('f','m',{})-1.2)<0.00001,'element');
  return true;
})()
