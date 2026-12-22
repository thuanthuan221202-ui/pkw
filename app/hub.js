const make=(tag,txt,cls)=>{const e=document.createElement(tag);if(txt!=null)e.textContent=txt;if(cls)e.className=cls;return e};
const btn=(txt,fn,cls)=>{const b=make('button',txt,cls);b.onclick=fn;return b};
const list=$('list');
let timer;
function note(t){$('note').textContent=t}
function panel(title){
 clearInterval(timer);refreshDay();$('heading').textContent=title;
 $('panel').hidden=false;list.replaceChildren();list.scrollTop=0;note('')
}
function row(title,sub,...controls){
 const line=make('div',null,'row'),label=make('span',title);
 if(sub)label.append(make('small',sub));
 line.append(label,...controls);list.append(line);return line
}
function menu(values,change){
 const s=make('select');for(const [k,t] of values){const o=make('option',t);o.value=k;s.append(o)}
 s.onchange=()=>change(s.value);return s
}
function launchHome(){
 $('home').style.backgroundImage='url('+homeImages.MainHome+')';
 $('home').style.backgroundSize='156% 149%';$('home').style.backgroundPosition='50% 87%';
 $('place').replaceChildren();
 function place(icon,txt,x,y,w,h,fn){
  const b=btn(null,fn,'land'+(w<=10?' side':''));
  Object.assign(b.style,{left:x+'%',top:y+'%',width:w+'%',height:h+'%'});
  const img=new Image();img.src=homeImages[icon];b.append(img,make('span',txt));$('place').append(b)
 }
 place('btnUpgrade','Linh thú',21,32,13,16,companions);
 place('btnTop','Kho pet',35,48,13,17,pets);
 place('mysticshop','Shop thần bí',49,15,16,23,()=>market('MysticShop'));
 place('campaign','Phó bản',75,27,15,23,()=>stages('cam'));
 place('island','Đảo Thần Tiên',82,55,19,25,()=>stages('fairy'));
 place('shop','Cửa hàng',24,63,14,22,()=>market('Shop'));
 place('arena','Đấu trường',52,51,21,24,()=>stages('arena'));
 place('wheel','Vòng quay',57,86,14,20,wheel);
 place('chest_0001','Rương',88,7,8,12,chests);
 place('btnQuest','Nhiệm vụ',96,7,8,12,quests);
 place('btnCheckIn','Điểm danh',95,28,10,13,checkIn);
 place('eventNoel','Noel',96,44,8,13,christmas);
 place('eventFlipCard','Lật thẻ',96,65,8,15,flip);
 $('account').onclick=inventory;
 $('ongoing').onclick=()=>enter(null);
 $('loading').hidden=true;goHome()
}
function goHome(){
 $('help').close();$('panel').hidden=true;$('home').hidden=false;clearInterval(timer);
 $('account').textContent='Túi đồ  ·  '+profile.gold.toLocaleString('vi-VN')+' vàng  ·  '+profile.arena+' xu';
 $('ongoing').hidden=!game||!!game.result;
 if(game)$('ongoing').textContent='Tiếp tục · '+opponent();
}
$('closePanel').onclick=$('leave').onclick=$('exitResult').onclick=goHome;
function stages(type){
 const island=type==='fairy',arena=type==='arena',data=type==='cam'?catalog.cam:catalog.fairy;
 panel(arena?'Đấu trường · Đấu máy':island?'Đảo Thần Tiên':'Phó bản');
 function display(group){
  list.replaceChildren();
  const key=type==='cam'?'cpt':'land';
  const values=[...new Set(data.map(x=>x[key]))].sort((a,b)=>a-b).map(i=>[i,island||arena?catalog.lands[i]||'Đảo '+i:'Chương '+i]);
  const select=menu(values,v=>display(+v));select.value=group;
  row(arena?'Đấu máy tính xu':island?'Chọn đảo':'Chọn chương',null,select);
  data.forEach((r,i)=>{
   if(r[key]!==group)return;
   const able=Object.hasOwn(index,String(r.bid)),mode=menu(Object.entries(levels),()=>showStats());
   mode.value='normal';
   const title=(type==='cam'?r.cpt+'-'+r.node+' · ':'')+nameOf(r.bid);
   const go=btn(able?'Vào trận':'Thiếu ảnh',()=>{
    if(game&&!game.result){
     const old=game;
     panel('Đổi trận?');row('Trận '+opponent()+' đang chơi sẽ kết thúc.',null,btn('Giữ trận',goHome),btn('Đổi trận',()=>{if(game===old)enter({i,type,mode:mode.value})},'go'))
    }else enter({i,type,mode:mode.value})
   },'go');go.disabled=!able;
   const line=row(title,' ',...(r.have_diff?[mode]:[]),go);
   function showStats(){
    const c=PukiwoCore.content.selectDifficulty(r,mode.value);
    line.querySelector('small').textContent='HP '+c.hp+' · Công '+c.dmg+' · Giáp '+c.ar+(island?' · Mốc '+r.win+' trận':'')
   }
   showStats();
   if(type==='cam'&&profile.clears[i]){
    const n=make('input');n.type='number';n.value=1;n.min=1;n.max=10000;n.style.maxWidth='5em';
    row('Càn quét nhanh','Đã thắng '+profile.clears[i]+' lần',n,btn('Quét',()=>sweep(i,Number(n.value))))
   }
  })
 }
 display(type==='cam'?1:7);
 note('Các trận dùng GLX Xích Long · Hồ sơ riêng trên iPhone')
}
function pets(){
 panel('Kho pet · '+profile.pets.length+' đã nhận');
 const search=make('input');search.placeholder='Tên hoặc mã pet';
 const box=make('div');let owned=true;
 const toggle=btn('Xem tất cả',()=>{owned=!owned;toggle.textContent=owned?'Xem tất cả':'Đã có';fill()});
 row('Danh mục '+catalog.pets.length+' pet',null,search,toggle);list.append(box);
 function fill(){
  box.replaceChildren();
  for(const p of catalog.pets){
   const pet=profile.pets.find(x=>x.pid===p.id);
   if(owned&&!pet||!(p.name+' '+p.id).toLowerCase().includes(search.value.trim().toLowerCase()))continue;
   const skill=catalog.skills['card_'+p.id]?.replace(/<[^>]*>/g,'');
   const line=row(p.name+(pet?' · Lv '+pet.lv+' · '+pet.star+' ★':''),elements[p.ele]+' · HP gốc '+p.hp+' · Công '+p.dmg+' · Giáp '+p.ar+' · Mảnh '+(profile.pieces[p.id]||0));
   if(skill){const details=make('details');details.append(make('summary','Kỹ năng'),make('small',skill));line.firstChild.append(details)}
   box.append(line)
  }
 }
 search.oninput=fill;fill()
}
function inventory(){
 panel('Túi đồ · '+profile.gold+' vàng');
 row('Xu đấu trường '+profile.arena,'Tất Noel '+profile.socks+' · Đá avatar '+profile.dust,btn('Danh hiệu',titles),btn('Kho pet',pets));
 for(const [k,v] of Object.entries(profile.stones))if(v)row('Đá '+elements[k[0]]+' cấp '+k.slice(1),'×'+v);
 for(const [k,v] of Object.entries(profile.pieces))if(v)row('Mảnh '+nameOf(+k),'×'+v);
 for(const [k,v] of Object.entries(profile.life))if(v)row('Tim '+k,'×'+v);
 for(const [k,v] of Object.entries(profile.linhthe))if(v)row('Linh thể '+k,'×'+v);
 for(const [k,v] of Object.entries(profile.items))if(v)row(k,'×'+v)
}
function titles(){
 panel('Danh hiệu · Danh mục thử');
 for(const t of tables.titles)row(t,null,btn(profile.title===t?'Tháo':'Dùng',()=>{profile.title=profile.title===t?'':t;persist();titles()}));
 note(profile.title?'Đang dùng '+profile.title:'Chưa đeo danh hiệu')
}
function companions(){
 panel('Linh thú');
 for(const p of catalog.lt){
  const lv=profile.linhthus.find(x=>x.lid===p.id)?.lv||0;
  const next=lv?('lv_'+(lv+1)):'unlock',need=p.upgrade[next];
  const equip=btn(profile.lid===p.id?'Đang dùng':'Chọn',()=>{profile.lid=p.id;persist();companions()});
  equip.disabled=!lv;
  const level=btn(lv?'Nâng cấp':'Mở',()=>{
   const r=PukiwoCore.content.upgrade(store(),lv?'OnUpgradeLinhThu':'OnUnlockLinhThu',{lid:p.id});
   if(!r.code)return note(r.msg);
   profile.lid=p.id;persist();companions();note('Áp dụng từ trận mới')
  });
  const line=row('Linh thú '+p.id+' · Cấp '+lv,need?need.map(describe).join(' · '):'Tối đa',equip,...(need?[level]:[]));
  const info=make('details');info.append(make('summary','Chỉ số 4 cấp'));
  for(let i=0;i<4;i++)info.append(make('small',(i+1)+' · HP '+p.bonus.hp[i]+' · Công '+p.bonus.dmg[i]+' · '+p.skill_detail['lv_'+(i+1)]));
  line.firstChild.append(info)
 }
}
function chests(){
 panel('Rương quà · '+profile.chests.length+' / 4');
 if(!profile.chests.length)row('Chưa có rương','Thắng trận hoặc dùng xu đấu trường.',btn('Cửa hàng',()=>market('Shop')));
 profile.chests.forEach((c,i)=>{
  const t=chestTable[c.tier],b=btn('Mở',()=>openChest(i));
  const update=()=>{let rest=c.end-now();b.disabled=rest>0;b.textContent=!c.end?'Bắt đầu':rest<=0?'Nhận':Math.floor(rest/60)+'m '+rest%60+'s'};
  row(t.name+' · '+t.min+' phút',c.bought?'Rương đấu trường · 10–15 mảnh':t.gold+' vàng · '+100*t.rate+'% nhận mảnh',b);update();b.update=update
 });
 timer=setInterval(()=>list.querySelectorAll('button').forEach(b=>b.update?.()),1000)
}
