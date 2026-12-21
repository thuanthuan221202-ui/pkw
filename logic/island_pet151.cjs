'use strict';

// Preserve the client's cumulative land_win. Old entries do not identify difficulty.
function awardIslandPet(data, cfg, land, bid, diff, gifts) {
  const need=Number(cfg?.win);
  if (!Number.isSafeInteger(need) || need<=0 || Number(cfg.land)!==land || Number(cfg.bid)!==bid) return;
  const level=cfg.have_diff ? (diff==='easy'?'ez':diff) : 'base';
  const stars={base:0,ez:1,normal:2,hard:3}[level];
  if(!Number.isInteger(stars) || (cfg.have_diff && level==='base'))return;
  const key=land+'_'+bid+'_'+level;
  const all=data.fairy_pet_progress??={};
  const progress=all[key]??={wins:0,claimed:false};
  if(progress.claimed)return;
  const total=Number(data.land_win['l_'+land]['b_'+bid]);
  progress.wins=Math.min(need,cfg.have_diff ? progress.wins+1 : total);
  if(progress.wins<need)return;
  const pets=data.pets??=[];
  let pet=pets.find(p=>Number(p.pid)===bid);
  progress.claimed=true;
  if(pet){
    if(Number(pet.star||0)>=stars)return;
    pet.star=stars;
  }else{
    pet={pid:bid,lv:1,star:stars,d_p:0,bn_ratio:0};
    pets.push(pet);
  }
  gifts.push({t:'pet',q:1,pid:bid,lv:pet.lv||1,star:stars});
}
module.exports={awardIslandPet};
