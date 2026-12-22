"use strict";
const $=id=>document.getElementById(id),duel=PukiwoCore.mobile;
let clips={},images={};
const sprites=Object.create(null),ctx=$('field').getContext('2d',{alpha:false});
const names=['','Tim','Lửa','Sét','Hút','Khiên','Kiếm'];
const cells=Array.from({length:64},(_,i)=>{const b=document.createElement('button');b.className='gem';b.dataset.i=i;$('board').append(b);return b});
let selected=-1,locked=true,pointer=null,game,saveOK=true,shown,run=null,dead='',loaded=false;
const key='duel.art.151.1';


function layout(){
 const box=document.querySelector('main');
 const pad=getComputedStyle(document.body);
 const width=document.body.clientWidth-parseFloat(pad.paddingLeft)-parseFloat(pad.paddingRight);
 const height=document.body.clientHeight-parseFloat(pad.paddingTop)-parseFloat(pad.paddingBottom);
 box.style.setProperty('--w',Math.min(width,height*16/9)+'px');
}
layout();window.addEventListener('resize',layout);
function text(msg,x,y,size,color='#fff',align='center',outline=5){
 ctx.font='900 '+size+'px Arial, sans-serif';ctx.textAlign=align;ctx.lineJoin='round';
 ctx.lineWidth=outline;ctx.strokeStyle='#080d19';ctx.strokeText(msg,x,y);ctx.fillStyle=color;ctx.fillText(msg,x,y)
}
function pic(name,x,y,w,h){const im=sprites[name];ctx.drawImage(im,x,y,w||im.width,h||im.height)}
function label(x,y,w,h){
 const fill=ctx.createLinearGradient(x,y,x,y+h);fill.addColorStop(0,'#17293bdb');fill.addColorStop(1,'#154373e0');
 ctx.fillStyle=fill;ctx.fillRect(x,y,w,h);ctx.strokeStyle='#38c6df';ctx.lineWidth=2;ctx.strokeRect(x,y,w,h)
}
function hud(f,right){
 const x=right?1026:15;
 ctx.save();ctx.translate(x+(right?399:0),0);if(right)ctx.scale(-1,1);
 ctx.fillStyle='#001329aa';ctx.fillRect(0,4,399,95);
 pic('frame_3',7,7,387,88);
 const vals=[f.hp/f.mhp,f.mp/300,f.ap/300];
 for(let i=0;i<3;i++){
  const w=[378,229,178][i],h=[28,18,17][i],y=[12,45,70][i],a=392-w;
  ctx.save();ctx.beginPath();ctx.rect(392-w*vals[i],y,w*vals[i],h);ctx.clip();
  if(!i)pic('redHp',a,y,w,h);
  else{ctx.fillStyle=i===1?'#0eb5f2':'#ffc11f';ctx.fillRect(a,y,w,h)}
  ctx.restore();
 }
 pic('redHp_top',14,11,379,30);
 ctx.restore();
 text(f.hp+' / '+f.mhp,x+203,36,26);
 text(f.mp+' / 300',right?x+12:x+386,61,18,'white',right?'left':'right',3);
 text(f.ap+' / 300',right?x+12:x+386,85,18,'white',right?'left':'right',3);
 text(right?opponent():'GLX Xích Long',right?x+389:x+12,63,18,'#53fafa',right?'right':'left',3);
 const p=right?1165:0;
 pic('mainPet',p,754,275,56);
 text(right?opponent()+' (Lv '+f.pet.lv+')':'GLX Xích Long (Lv 12)',p+138,789,22,'#5afff7');
 if(!right){
  pic('card_2003_texture',24,120,78,101);
  const marks=PukiwoCore.skills.getStatus(f,78)?.count||0;
  if(marks){pic('effect_78_texture',110,120,49,49);text(marks,153,169,22)}
  ctx.lineWidth=11;ctx.strokeStyle='#e4c013';ctx.beginPath();ctx.arc(343,648,55,0,2*Math.PI);ctx.stroke();
  ctx.fillStyle='#220a28cf';ctx.fill();
  ctx.strokeStyle='#ff4730';ctx.beginPath();ctx.arc(343,648,47,-Math.PI/2,2*Math.PI*f.ap/300-Math.PI/2);ctx.stroke();
  pic('pow',306,618,75,60);
 }
}
function frame(key,index,right=false,loop=false){
 const c=clips[key],list=c.frames,t=list[loop?index%list.length:Math.min(index,list.length-1)];
 if(!t)return;
 ctx.save();ctx.translate(right?1248:189,582);if(right)ctx.scale(-1,1);
 pic(...t);ctx.restore()
}
function render(now){
 if(!loaded||!$('home').hidden)return;
 if(profile.stage.type==='arena')pic('GameBGArena',0,0,1440,810);else pic('BGTeThan',-816,-758,3072,1735);
 const t=run?Math.max(0,now-run.start):0;
 let i=run?Math.floor(t*clips[run.clip].fps/1000):0;
 const hit=run?.landed!=null?Math.max(0,now-run.landed):-1;
 if(run&&run.hit!==null)i=hit<0?Math.min(run.hit-1,i):Math.max(run.hit,i);
 const idle=Math.floor(now*.012);
 function hero(){
  if(dead==='player')return;
  if(run&&!run.right)frame(run.clip,i);
  else if(hit>=0&&hit<500)frame('hurt',Math.floor(hit*.024));
  else frame('idle',idle,false,true)
 }
 function boss(){
  if(dead==='boss')return;
  ctx.save();
  if(hit>=0&&!run.right&&hit<180)ctx.translate(16*Math.sin(hit*Math.PI/180),0);
  if(run&&run.right){frame(run.clip,i,true);if(run.clip==='lord_att_1'&&clips.lord_eff)frame('lord_eff',i,true)}
  else frame('lord_idle',idle,true,true);
  ctx.restore()
 }
 if(run?.right){hero();boss()}else{boss();hero()}
 hud(shown.player,false);hud(shown.boss,true);
 if(hit>=0&&run.amount)text('−'+run.amount,run.right?190:1240,302-Math.min(65,hit*.17),57,'#ffe044','center',9);
 if(run&&run.amount)text(run.title,720,166,49,'#fff2af','center',9);
 text('Lượt '+Math.max(1,game.round+(locked||game.result?0:1)),1307,144,27,'#ffdc54');
}
let last=-Infinity;
function paint(now){
 if(now-last>= (run?15:70)){last=now;render(now)}
 requestAnimationFrame(paint)
}
function draw(s=game,mark=[]){
 shown=s;
 $('mode').value=game.mode;
 const r=profile;
 $('wins').textContent=progress();
 $('progress').textContent=progress();
 $('result').textContent=game.result==='win'?'Chiến thắng!':'Thất bại';
 $('outcome').hidden=locked||!game.result;
 $('board').hidden=!!game.result&&!locked;
 cells.forEach((b,i)=>{
  const n=s.grid[i>>3][i%8];
  if(b.dataset.gem!=n){
   b.dataset.gem=n;b.replaceChildren(sprites['gem'+n].cloneNode());
   b.setAttribute('aria-label',names[n]+', hàng '+(1+(i>>3))+', cột '+(1+i%8));
  }
  b.className='gem'+(i===selected?' chosen':mark.includes(i)?' suggest':'');
 });
 $('hint').disabled=locked||!!game.result;
 $('info').disabled=$('again').disabled=locked;$('mode').disabled=locked||!current().have_diff;
 $('again').textContent=game.result?'Chơi tiếp':'Trận mới';
}
function summary(){return game.result==='win'?'Đã thắng '+opponent():game.result?'Thử ghép thêm khiên và tim.':'Kéo hoặc chạm hai viên cạnh nhau.'}
function feed(msg){$('feed').textContent=msg}
const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms));
async function animate(clip,right,amount,title,atHit){
 if(!clips[clip]){if(atHit)atHit();return}
 const {frames,fps,hit}=clips[clip];
 const duration=frames.length*1000/fps,delay=hit===null?0:hit*1000/fps;
 run={clip,right,amount,title,hit,start:performance.now()};
 if(delay)await wait(delay);
 if(atHit){run.landed=performance.now();atHit();render(run.landed)}
 await wait(duration-delay);
 run=null
}
async function play(i,j){
 if(locked||game.result)return;
 selected=-1;
 const next=duel.step(game,i,j);
 if(!next){draw();feed('Cần ghép từ 3 viên cùng loại.');return}
 locked=true;
 try{
  let prior=game;
  game=next.state;
  if(game.result==="win")winBattle();
  const saving=persist();
  for(const [k,e] of next.events.entries()){
   const right=k===1,target=right?'player':'boss';
   draw(prior,[e.from,e.to]);feed((right?opponent():'Xích Long')+' · '+e.waves+' chuỗi');
   await wait(325);
   const afterSword={...e,[target]:{...e[target],hp:e[target].hp+e.eye}};
   draw({...e,[target]:prior[target]});
   await wait(180);
   if(e.sword||e.eye)$('board').hidden=true;
   if(e.sword){
    feed((right?opponent():'Trảm Kích')+'  −'+e.sword);
    await animate(right?'lord_att_1':'att_1',right,e.sword,right?opponent():'Trảm Kích',()=>{shown=afterSword});
   }
   if(e.eye){
    feed('Ma Nhãn  −'+e.eye);
    await animate('att_2',false,e.eye,'Ma Nhãn',()=>{shown=e});
   }
   shown=e;
   if(e[target].hp<=0){
    await animate(right?'die':'lord_die',!right,0,'');
    dead=target;
   }else{
    draw(e);
    if(!e.eye&&!e.sword)feed(e.heal?'Hồi +'+e.heal:'Ghép '+e.counts.reduce((a,b)=>a+b)+' viên');
    await wait(300)
   }
   prior=e
  }
  await saving;
  if(game.result)feed(summary())
 }finally{run=null;locked=false;draw()}
}
function pickGem(i){
 if(locked||game.result)return;
 if(selected<0||selected===i){selected=selected===i?-1:i;draw()}else play(selected,i)
}
function indexAt(x,y){const b=document.elementFromPoint(x,y)?.closest('.gem');return b?Number(b.dataset.i):-1}
$('board').onpointerdown=e=>{
 if(locked||game.result||!e.isPrimary)return;
 const i=indexAt(e.clientX,e.clientY);
 if(i<0)return;
 pointer={i,x:e.clientX,y:e.clientY,id:e.pointerId};$('board').setPointerCapture(e.pointerId)
};
$('board').onpointercancel=()=>{pointer=null};
$('board').onpointerup=e=>{
 if(!pointer||pointer.id!==e.pointerId)return;
 const {i,x,y}=pointer;pointer=null;
 let dx=e.clientX-x,dy=e.clientY-y;
 if(Math.max(Math.abs(dx),Math.abs(dy))<cells[0].offsetWidth*.42)pickGem(i);
 else play(i,i+(Math.abs(dx)>Math.abs(dy)?Math.sign(dx):Math.sign(dy)*8))
};
$('board').onclick=e=>{const b=e.target.closest('.gem');if(e.detail===0&&b)pickGem(Number(b.dataset.i))};
$('hint').onclick=()=>{selected=-1;draw(game,duel.hint(game));feed('Đổi chỗ hai viên được đánh dấu.')};
function reset(){dead="";newFight();selected=-1;draw();persist();feed(summary())}
function ask(){if(game.round&&!game.result)$('confirm').showModal();else reset()}
$('mode').onchange=ask;$('again').onclick=ask;
$('restart').onclick=()=>{$('confirm').close();reset()};
$('cancel').onclick=()=>{$('confirm').close();$('mode').value=game.mode};
$('confirm').oncancel=()=>{$('mode').value=game.mode};

$('info').onclick=()=>$('help').showModal();
$('back').onclick=()=>$('help').close();
$('resume').onclick=reset;
