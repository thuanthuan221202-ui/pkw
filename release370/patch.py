import zipfile,pathlib,hashlib,sys
P=pathlib.Path
root='Payload/PukiwoPS.app/'
def check(fn):
 h=hashlib.sha256()
 with open(fn,'rb') as f:
  while chunk:=f.read(2**20): h.update(chunk)
 return h.hexdigest()
def patch(fn):
 assert check(fn)=='9c08bc3783f313e10927d3070f12d905543a22b920e80035a482f168339e6528'
 z=zipfile.ZipFile(fn)
 def read(name):return z.read(root+name).decode('utf8').splitlines()
 a=['']+read('LocalEngine.js')
 def sub(n,x,y):
  assert x in a[n],(n,x)
  a[n]=a[n].replace(x,y)
 def put(i,j,s):
  a[i:j+1]=[s]+['']*(j-i)
 for i in (1140,1181,1191,1196,1197):sub(i,', null, 2','')
 for i,k,v in [(769,'pCfg',12),(4408,'base',10),(4456,'bossCfg',5),(4602,'mainBase',10)]:
  sub(i,'Number('+k+'.crit) || '+str(v),'Number('+k+'.crit ?? 0)')
 a[4683]='    const aiCrit=Math.max(0,Math.min(100,Number(aiPet.crit ?? 0)));'
 a[6788]='  let critRate=Math.max(0,Number(attacker._crit ?? 0));'
 for i,v in [(6790,10),(6794,20),(6796,10),(6798,10)]:sub(i,'.v || ','.v ?? ')
 sub(4161,'parseJSON(this.store.configs.pets, [])','this.store.getPetConfigList()')
 sub(4168,'crit: 10','crit: 0')
 a[4344]='''  skillTier(pid,value){
    const cfg=this.getPetBase(pid);
    return Math.max(0,Math.min(Math.trunc(Number(value)||0),Number(cfg.star?.max)||0));
  }
'''+a[4344]
 a[4353]='    const star=this.skillTier(pid,ownedPet?.star ?? params.star);'
 a[4354]='    const d_p=Number(ownedPet?.d_p ?? params.d_p ?? 0)>0 && this.getPetBase(pid).dotpha ? 1:0;'
 sub(4421,'Number(ownedFusion.star || 0)','this.skillTier(ownedFusion.pid,ownedFusion.star)')
 sub(4563,'Number(source?.star ?? 0)','this.skillTier(fusionId,source?.star)')
 sub(4690,'= isStarter','= this.skillTier(pid,isStarter')
 sub(4694,';',');')
 sub(4745,'Math.min(5, aiStar + 1)','this.skillTier(fusionPid,aiStar+1)')
 a[1901]="  if(pack.gift.t==='pet'&&!loot.eligible(data,pack.gift))return {...fail,msg:'Đã sở hữu pet'};\n"+a[1901]
 a[2020]='      if(pid)gift.pid=pid; gift.star=star;'
 sub(2022,'Number(p.pid)','Number(p.pid ?? p.id)')
 # Keep v18's native "Đã sở hữu" level check in the display copy.
 # Exchanges still resolve the original recipe and block duplicates before spending.
 sub(2486,'Number(pt.pid) === Number(pack.gift.pid)','Number(pt.pid ?? pt.id) === Number(pack.gift.pid || pack.gift.id)')
 a[9315]='''const owns=(data,id)=>data.pets?.some(p=>Number(p.pid ?? p.id)===Number(id));
function awardDust(data,gifts,count=1){
  let q=0;
  for(let i=0;i<count;i++)q+=int(500,2000);
  data.event??={};
  const prev=Number(data.event.dust_g||0);
  q=Math.min(q,2147483647-prev);
  if(q>0){data.event.dust_g=prev+q;gifts.push({t:'event',ele:'dust_g',q});}
}'''
 sub(9318,'!owns(data,g.pid)','Number(g.pid || g.id)>0&&!owns(data,g.pid || g.id)')
 sub(9319,'avatars[g.a_id]?.kd','Number(avatars[g.a_id ?? g.skin_id]?.kd)')
 a[9320]='    const used=(data.avatars||[]).filter(a=>Number(a.a_id??a.skin_id)===Number(g.a_id??g.skin_id)).length;'
 sub(9321,'(g.q||1)','Number(g.q||1)')
 sub(9429,'{campaignStone','{awardDust,campaignStone')
 a[2108]='    loot.awardDust(data,gifts,count);'
 a[5197]="    if(room.mode!=='arena')loot.awardDust(this.store.data,gifts);\n"+a[5197]
 a[8911]='''// The Unity countdown requires an epoch. Keep a rolling display window without expiring progress.
const eventEnd=t=>t+365*86400;
const openNoel=()=>true;'''
 a[8942]='  if (!data.offer151)'
 a[8943]+='''
  const saved=data.offer151;
  saved.received=Array.from(new Set((Array.isArray(saved.received)?saved.received:[]).map(Number)));
  saved.topup=Math.max(0,Number(saved.topup??offer.topup)||0);'''
 put(9028,9040,'')
 put(9046,9048,'  const cards=copy(allFlipCards);')
 a[9053]+='''
  // A ten-draw must still have a legal repeatable outcome even on a full collection.
  const repeat=c=>!['pet','ava'].includes(c.gift.t);
  if(!out.some(repeat)){
    const guaranteed=cards.slice(9).find(repeat);
    if(guaranteed)out[8]=guaranteed;
  }'''
 a[9061]+='d.flipcardUsed=[];'
 a[9098]+='a.end=eventEnd(t);'
 sub(9104,'p.value','p.value??p.need')
 sub(9105,'t>=offer.end||','')
 sub(9106,'Chưa đủ mốc, đã nhận hoặc hết hạn','Chưa đủ mốc hoặc đã nhận')
 a[9114]='''  if(cmd==='GetInfoNoel2026'){
    const a=copy(winter);
    a.now=t;a.endTime=eventEnd(t);a.noel=copy(d.noel2026);
    a.config.active=1;
    a.config.end=new Date((a.endTime+25200)*1000).toISOString().slice(0,16)+'+07:00[Asia/Ho_Chi_Minh]';
    return a;
  }'''
 put(9144,9145,'  const end=eventEnd(t);')
 put(9148,9158,'    const gifts=copy(deck(d));')
 sub(9188,'eligibleDeck(x,newDeck(deck(x),x))','newDeck(deck(x),x)')
 sub(9194,'step>9 ||','step>9')
 sub(9195,'(p.day && p.day!==today(t))','')
 put(9884,9903,'''let lastVault;
function vaultSnapshot(){
  const active=JSON.parse(files[activeProfileFile]||'{}').id||'default';
  const profiles=Object.create(null);
  for(const k of Object.keys(files)){
    if(k.startsWith(profilesPrefix)&&k.endsWith('.json'))profiles[k.slice(profilesPrefix.length,-5)]=files[k];
  }
  if(files[saveFile])profiles[active]=files[saveFile];
  const keys=Object.keys(profiles);
  if(lastVault&&lastVault.active===active&&lastVault.count===keys.length&&
      keys.every(k=>profiles[k]===lastVault.profiles[k]))return lastVault.text;
  // Only internally serialized profile JSON is stored in files.
  const text='{"__pkw_vault__":1,"active":'+JSON.stringify(active)+',"profiles":{'+
    keys.map(k=>JSON.stringify(k)+':'+profiles[k]).join(',')+'}}';
  lastVault={active,profiles,count:keys.length,text};
  return text;
}''')
 a[10050]+='''
let previousProfile;
function finishProfile(ok){
  if(!previousProfile)return JSON.stringify({ok:false});
  if(!ok){
    for(const k of Object.keys(files))if(k.startsWith(profilesPrefix))delete files[k];
    Object.assign(files,previousProfile.files);
    store.data=previousProfile.data;store.activeProfile=previousProfile.id;
  }else{
    timers.clear();session.dragonCast=null;session.turnTimer=null;
    battleManager=new BattleManager(store);
  }
  previousProfile=null;
  return JSON.stringify({ok:true,state:'',events:[]});
}
function profileWire(source=store){
  return base64(encodeSFSObject(SFSObject.fromJSON(source.getLoginPayload('Offline'))));
}'''
 a[10063]='''   const switching=q.method==='POST'&&['/api/profiles/switch','/api/profiles/create'].includes(q.url);
   let previousWire;
   if(switching && phase===2){
     const prev=Object.create(store);
     prev.data=structuredClone(store.data);prev.save=()=>{};
     previousWire=profileWire(prev);
     previousProfile={id:store.activeProfile,data:store.data,files:{...files}};
   }
'''+a[10063]+'''
   if(previousProfile && (!result?.ok || status!==200))finishProfile(false);'''
 a[10067]='''       if(previousProfile){
         const wire=profileWire();
         return JSON.stringify({ok:true,state:'',events:[],transition:{wire,previousWire,candidate:vaultSnapshot(),pid:store.data.pid||0},
           admin:{status,value:result,revision:rev}});
       }'''
 sub(10084,'catch(_){','catch(_){if(previousProfile)finishProfile(false);')
 put(10092,10093,'''    if(msg.op==='finishProfile')return finishProfile(msg.commit===true);
    if(msg.op==='panel')return accessPanel(msg.request);
    const before=store?vaultSnapshot():'';''')
 # Unity resolves skin_id as an inventory catalog entry, then reads its art index.
 sub(472,'isSkin ? integer(meta.a_id,1) : aid','aid')
 sub(9024,'a.skin_id=meta.a_id;', 'g.skin_id=a.skin_id=Number(g.a_id);')
 a[8903]='''definitions["/src/handlers/skin151.cjs"]=function(require,module,exports,__dirname){
const catalog=require('../../data/configs/avatar_configs.json').avatars;
const isSkin=id=>Number(catalog[id]?.kd)===9;
const byArt=new Map(Object.keys(catalog).filter(isSkin).map(id=>[Number(catalog[id].a_id),Number(id)]));
function displayId(item,requested,items){
  const base=Number(item.a_id),id=Number(requested);
  if(!(id>0))return base;
  if(!isSkin(base)||isSkin(id))return id;
  const mapped=byArt.get(id);
  return mapped && (mapped===base||items.some(i=>Number(i?.a_id)===mapped)) ? mapped : base;
}
function repair(data){
  const items=Array.isArray(data.avatars)?data.avatars:[];
  const eq=data.equip||(data.equip={});
  for(const item of items){
    if(item && isSkin(item.a_id))item.skin_id=displayId(item,item.skin_id,items);
  }
  const worn=eq.skin;
  if(worn && typeof worn==='object'){
    const owned=worn._id && items.find(i=>i && String(i._id)===String(worn._id) && isSkin(i.a_id));
    if(owned){
      worn.a_id=Number(owned.a_id);
      worn.skin_id=owned.skin_id;
    }else if(isSkin(worn.a_id))worn.skin_id=displayId(worn,worn.skin_id,items);
    if(isSkin(worn.a_id)&&eq.show_skin==null)eq.show_skin=true;
  }
}
module.exports={repair,displayId};
};
'''+a[8903]
 for n in (1119,1196,1234):
  a[n]="    require('./handlers/skin151.cjs').repair(this.data);\n"+a[n]
 sub(2371,'skinId > 0 ? skinId : Number(av.a_id)',"require('./skin151.cjs').displayId(av,skinId,data.avatars)")
 from skills374 import amend
 a=amend(a)
 panel=['']+read('Panel.html')
 panel[83]='    <div class="sub">Dữ liệu trên iPhone · Chuyển hồ sơ ở màn hình chính.</div></div>'
 panel[101]='      <div class="sub">Tạo hồ sơ riêng từ cấp 1 hoặc sao chép hồ sơ hiện tại. Hãy về sảnh trước khi chuyển.</div>'
 panel[764]='  if (!confirm(\'Chuyển sang hồ sơ "\' + id + \'"?\')) return;'
 for n in [759,766]:
  panel[n]=panel[n].replace('! Hãy mở lại game để tải.','.')
  panel[n+1]="  if(j.ok) el151('pfMsg').textContent='Đang tải hồ sơ…';"
 panel[111]=panel[111].replace('</button>', '</button><button onclick="createProfile(true)">Chỉ tạo</button>')
 panel[753]='async function createProfile(only=false) {'
 panel[758]="""  const j = await postApi(only?'/api/profiles/new':'/api/profiles/create', { id, p_name, mode });
  if(j.ok && j.createdOnly){
    el151('pfMsg').textContent='Đã tạo hồ sơ '+j.id+'. Hồ sơ hiện tại vẫn đang dùng.';
    await loadAll();await loadProfiles();return;
  }"""
 panel[101]='    <div class="sub">Tạo và chuyển ngay khi ở sảnh. Chọn Chỉ tạo để lưu hồ sơ mới và chuyển sau.</div>'
 from arena375 import extend
 js,html=extend(a,panel)
 P('Panel.html').write_bytes(html.encode('utf8'))
 P('LocalEngine.js').write_bytes(js.encode('utf8'))
if __name__=='__main__':patch(sys.argv[1])

