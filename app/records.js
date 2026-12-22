const nativeFiles=window.webkit?.messageHandlers?.offline;
let catalog,index,profile,file,byId,homeImages,lastBoss=[],busy=false,baseReady=false,tables;
const send=(op,data={})=>nativeFiles.postMessage({op,...data});
const today=()=>new Date(Date.now()+7*3600000).toISOString().slice(0,10);
const pick=a=>a[Math.floor(Math.random()*a.length)];
const roll=(a,b)=>a+Math.floor(Math.random()*(b-a+1));
const elements={e:'Mộc',g:'Thổ',m:'Kim',f:'Hỏa',w:'Thủy'};
const now=()=>Math.floor(Date.now()/1000);
let writing=Promise.resolve();
async function persist(){
 if(!profile||!saveOK)return;
 const text=JSON.stringify({...profile,game});
 writing=writing.then(async()=>{
  try{
   if(nativeFiles)await send('save',{text});
   else localStorage.setItem('longhuyet.mobile.151',text);
   $('save').textContent=$('status').textContent='Đã lưu trên thiết bị';
  }catch(e){$('save').textContent=$('status').textContent='Chưa lưu được · Kiểm tra dung lượng'}
 });
 return writing
}
async function bytes(offset,length){
 if(file)return new Uint8Array(await file.slice(offset,offset+length).arrayBuffer());
 const out=new Uint8Array(length);
 for(let i=0;i<length;i+=1048576){
  const block=atob(await send('read',{offset:offset+i,length:Math.min(length-i,1048576)}));
  for(let j=0;j<block.length;j++)out[i+j]=block.charCodeAt(j)
 }
 return out
}
const parseRecord=async(o,l)=>JSON.parse(new TextDecoder().decode(await bytes(o,l)),(k,v)=>{
 if(k==='__proto__'||k==='constructor'||k==='prototype')throw Error('Dữ liệu không hợp lệ');
 return v
});
async function record(k){
 if(!Object.hasOwn(index,k))throw Error('Chưa có hoạt ảnh '+k);
 return parseRecord(...index[k])
}
async function openPack(){
 const n=file?.size||(nativeFiles?await send('size'):0);
 if(!n)throw Error('Trong ứng dụng Tệp, chép LongHuyet151.pkw vào “Trên iPhone của tôi” → “Long Huyết”. Sau đó bấm Đọc lại dữ liệu.');
 if(n<12||new TextDecoder().decode(await bytes(0,8))!=='PKW15101')throw Error('Cần đúng tệp LongHuyet151.pkw');
 const length=new DataView((await bytes(n-4,4)).buffer).getUint32(0,true);
 if(length<10||length>1000000||n<length+12)throw Error('Tệp chưa chép xong');
 index=await parseRecord(n-4-length,length);
 for(const [offset,size] of Object.values(index)){
  if(!Number.isSafeInteger(offset)||!Number.isSafeInteger(size)||offset<8||size<1||size>64000000||offset+size>n-length-4)throw Error('Thiếu dữ liệu')
 }
 catalog=await record('catalog');
 tables=await record('tables');
 if(catalog.v!==151||!catalog.fairy.length||!catalog.cam.length||!catalog.pets.length)throw Error('Phiên bản dữ liệu không phù hợp');
 byId=new Map(catalog.pets.map(p=>[p.id,p]));
 homeImages=await record('home');
 for(const value of Object.values(homeImages))checkImage(value);
 let text='';
 try{
  text=nativeFiles?await send('load'):localStorage.getItem('longhuyet.mobile.151');
  profile=text?JSON.parse(text):{
   version:151,gold:0,arena:0,pets:[{pid:2003,star:4,lv:12}],items:{},exchanges:{},life:{r:0,b:0,o:0},linhthe:{},linhthus:[],
   land_win:{},clears:{},chests:[],pieces:{},stones:{},dust:0,socks:0,lid:0
  };
  if(profile.version!==151||!profile.pets?.length)throw Error();
  game=profile.game?duel.restore(profile.game):null;
  if(game&&current().bid!==game.boss.pet.pid)throw Error();
  delete profile.game
 }catch(e){saveOK=false;throw Error('Không đọc được hồ sơ cũ. Đã giữ nguyên tệp lưu.')}
 saveOK=true;
 launchHome()
}
function checkImage(s){if(typeof s!=='string'||!/^data:image\/(webp|png);base64,/.test(s))throw Error('Định dạng hình không hỗ trợ')}
async function loadFrames(k){
 const pack=await record(k),keys=Object.keys(pack.images);
 for(const [,clip] of Object.entries(pack.clips)){
  if(!clip.frames?.length||!(clip.fps>0&&clip.fps<=100)||clip.frames.length>300)throw Error('Thiếu khung hình');
  for(const f of clip.frames)if(f&&!Object.hasOwn(pack.images,f[0]))throw Error('Thiếu ảnh')
 }
 for(const name of keys){
  const src=pack.images[name];checkImage(src);
  const image=new Image();image.src=src;sprites[name]=image
 }
 await Promise.all(keys.map(n=>sprites[n].decode()));
 Object.assign(clips,pack.clips);
 return keys
}
function current(){return profile.stage.type==='cam'?catalog.cam[profile.stage.i]:catalog.fairy[profile.stage.i]}
const nameOf=id=>byId.get(id)?.name||'Pet '+id;
const opponent=()=>nameOf(current().bid);
const store=()=>({data:profile,configs:{linhthus:JSON.stringify(catalog.lt)},save:()=>{}});
function newFight(){
 const row=current();
 game=duel.start(row.have_diff?$('mode').value:'normal',row,byId.get(row.bid)||{ele:'e'},PukiwoCore.content.companion(store(),profile.lid),profile.stage.type==='fairy',profile.stage.type==='arena')
}
async function enter(stage){
 if(busy)return;
 busy=true;
 $('connect').hidden=false;$('msg').textContent='Đang nạp khung hình…';
 $('reload').disabled=$('file').disabled=true;
 try{
  const next=stage||profile.stage;
  const row=(next.type==='cam'?catalog.cam:catalog.fairy)[next.i];
  if(!baseReady){await loadFrames('base');baseReady=true}
  for(const k of lastBoss)delete sprites[k];
  for(const k of ['idle','att_1','eff','die'])delete clips['lord_'+k];
  lastBoss=await loadFrames(String(row.bid));
  if(stage){
   profile.stage=stage;$('mode').value=stage.mode;
   newFight();await persist()
  }
  locked=false;dead=game.result==='win'?'boss':game.result?'player':'';
  selected=-1;pointer=null;
  $('home').hidden=true;$('connect').hidden=true;
  draw();feed(summary());
  if(!loaded){loaded=true;requestAnimationFrame(paint)}
  render(performance.now())
 }catch(e){$('connect').hidden=true;$('status').textContent=$('note').textContent='Lỗi nạp trận · '+e.message}
 finally{busy=false;$('reload').disabled=$('file').disabled=false}
}
async function connect(f){
 if(busy)return;
 busy=true;file=f;$('msg').textContent='Đang kiểm tra dữ liệu…';
 try{await openPack();$('connect').hidden=true}
 catch(e){$('msg').textContent=e.message}
 finally{busy=false}
}
$('reload').onclick=()=>connect(null);
$('file').onchange=e=>{const f=e.target.files[0];if(f)connect(f);e.target.value=''};
