"""Pukiwo 1.51: apply identical card data to the iOS bootstrap and local engine."""
import json, plistlib, hashlib, re

def cards(raw):
    rows=json.loads(raw)
    db={int(r['id']):r['card'] for r in rows if r.get('card')}
    assert len(db)==48 and db[3025]['heals']=={'5':20,'15':30,'30':40,'50':50}
    assert db[2301]['effect_stack'][0]['buff_atk']==30
    db[2301]['effect_stack'][0]['buff_atk']=25
    db[3031]['heals']['30']=40
    db[146]['effect'][0]['turn']=3  # ticks before the affected unit acts
    return json.dumps(rows,ensure_ascii=False,separators=(',',':'))

def bootstrap(raw):
    boot=plistlib.loads(raw)
    boot['pet']=cards(boot['pet']).encode()
    return plistlib.dumps(boot,fmt=plistlib.FMT_BINARY)

def descriptions(raw):
    defaults=plistlib.loads(raw)
    d=json.loads(defaults['skill'])
    def replace(i,old,new):
        key='card_'+str(i)
        assert old in d[key],(i,old)
        d[key]=d[key].replace(old,new,1)
    replace(3001,'120 mana','100 mana')
    replace(3001,'120 nộ','100 nộ')
    replace(3025,'+ 50 Điểm <color=#ff6600>Công Nghệ:</color> Hồi 40% <color=#00FF00>HP</color> khi ra kỹ năng.',
      '+ 30 Điểm <color=#ff6600>Công Nghệ</color> hồi 40% HP khi ra kỹ năng.\n + 50 Điểm <color=#ff6600>Công Nghệ</color> hồi 50% HP khi ra kỹ năng.')
    replace(3025,'+1% HP của mục tiêu.','+1% HP hiện tại của mục tiêu).')
    replace(3025,'dựa vào số viên <color=#FAFF00>Kiếm</color> để gây thêm ST = % HP tối đa của đối thủ','mỗi Kiếm thêm 1% HP tối đa của đối thủ, tối đa 15%')
    replace(3025,'Khi sử dụng <color=#ffff00>Combo','Từ 0 Sao, khi sử dụng <color=#ffff00>Combo')
    replace(3025,'hồi lại HP dựa vào số viên <color=#00FF00>HP</color> ăn được.', 'hồi thêm 3% HP mỗi viên Máu, tối đa 20%.')
    d['card_3025']=d['card_3025'].replace('hồi lại <color=#00FF00>HP</color> cho bản thân','hồi thêm 10% HP tối đa').replace('hồi lại HP cho bản thân','hồi thêm 10% HP tối đa')
    # Keep Unity rich text and avoid the retired card_2301_old string.
    lucky=d['card_2301']
    d['card_2301']=('Chọn một bài chủ động. Bài xanh và đỏ tốn <color=#0062ff>100 mana</color> - <color=#ff8c00>100 nộ</color>.\n'+lucky.split('\n',1)[1])
    replace(2301,'Bài vàng:</color> Gây','Bài vàng:</color> <color=#0062ff>150 mana</color> - <color=#ff8c00>150 nộ</color>. Gây')
    replace(2301,'Mỗi lần ra skill thứ 4, 100% chí mạng.', 'Mỗi lần dùng bài chủ động thứ 4 chắc chắn chí mạng. Khiên và bất tử vẫn có tác dụng.')
    replace(2301,'(hồi 50 Mana cho đồng đội)','(bản thân hồi thêm 50 mana)')
    replace(2301,'(hồi 50 Nộ cho đồng đội)','(bản thân hồi thêm 50 nộ)')
    d['card_2301']=d['card_2301'].split('<color=#ffff00>Tay Đôi')[0]+'''<color=#ffff00>Tay Đôi</color>
 - Ăn Mana + Nộ + loại khác sẽ tự ra bài vàng.
 - Nếu không đủ điều kiện trên, ưu tiên bài xanh khi ăn Mana, bài đỏ khi ăn Nộ.
 - Với ít nhất 20 Vận Mệnh, ăn 2 loại khác sẽ tự ra bài ngẫu nhiên.
 - Bài tự động giữ đủ ST, hồi HP, tích điểm và hiệu ứng. Chỉ hồi 50% năng lượng cơ bản (xanh 50 mana, đỏ 50 nộ). Nếu đủ 100 nộ, tiêu 100 nộ để nhân 1,5 ST phần Kiếm. Không tính vào lần chủ động thứ 4.'''
    replace(3031,'4 Sao: khi xài kỹ năng hồi lại','Chỉ khi hợp thể với Angelina ở 4 Sao, dùng kỹ năng hồi lại')
    replace(3013,'Nâng giới hạn Skill 3 lên 10.', 'Skill 3 có thể tích đến 10 tầng. Skill 1 và 2 chỉ cộng tới 6, giữ nguyên nếu đã vượt 6.')
    for i in (3013,3019,3021,3023):
        d['card_'+str(i)]+='\nHP cộng theo tầng được tính trên HP tối đa gốc, làm tròn tổng đến đơn vị.'
    replace(3027,'[Hệ số Tổng viên ăn] x <color=#FAFF00>Kiếm</color> x 10','10% <color=#FAFF00>Kiếm</color> mỗi viên ăn được, tính riêng với đòn Kiếm.')
    replace(3029,'[Hệ số Tổng viên ăn] x [Hệ số viên Kiếm ăn được] x <color=#FAFF00>Kiếm</color>',
      '8,5% <color=#FAFF00>Kiếm</color> × tổng số viên × số viên Kiếm (tính ít nhất 1 viên Kiếm, ST cơ bản tối thiểu 85% Kiếm).')
    d['card_3031']=d['card_3031'].replace(' x Hệ số viên ăn được', ' × 85% Kiếm, đòn Kiếm tính riêng')
    d['card_2301']=d['card_2301'].replace(':</color>:', ':</color>').replace('tỉ lệ 30% xóa hiệu ứng xấu cho toàn đội, nếu chưa kích hoạt được sẽ cộng dồn lần tiếp theo (tồn tại 2 lượt)', '30% cơ hội thanh tẩy. Mỗi lần thất bại cộng thêm 30 điểm phần trăm trong 2 lượt. Thành công sẽ xóa số tầng.')
    replace(3025,'sẽ tiêu hao và gây thêm 150% ST','sẽ tiêu hao lượng này để nhân 2,5 ST cơ bản, trước khi cộng ST theo HP đối thủ')
    for i in (801,3033,3031,2301,3025,3027,3029,3001):
        text=d['card_'+str(i)]
        assert text.count('<color=')==text.count('</color>'),i
    defaults['skill']=json.dumps(d,ensure_ascii=False,separators=(',',':'))
    return plistlib.dumps(defaults,fmt=plistlib.FMT_BINARY)

def amend(lines):
    raw='\n'.join(lines[1:])+'\n'
    assert hashlib.sha256(raw.encode()).hexdigest()=='8c0cc6f952992e29ecc13dff5af89e71ffbd794c1a7e1ffac82bd3c6a6341bf2'
    a=['']+raw[:-1].split('\n')
    def sub(n,x,y):
        assert a[n].count(x)==1,(n,x,a[n][:140])
        a[n]=a[n].replace(x,y)
    def before(n,body):a[n]=body+'\n'+a[n]
    def block(i,j,body):a[i:j+1]=[body]+['']*(j-i)
    files=json.loads(a[136][len('Object.assign(files,'):-2])
    k='/data/configs/pet_configs.json'
    files[k]=cards(files[k])
    a[136]='Object.assign(files,'+json.dumps(files,separators=(',',':'),ensure_ascii=True)+');'
    # Only heal gem scaling on Sword. Do not double mana or fury.
    for n,pid in [(3842,'aiPid'),(4990,'pid')]:
        sub(n,'v4 >= 2',pid+' !== 3015 && v4 >= 2')
    # Anchored % HP. Round total at each threshold so a 20-stack total never
    # drifts by 20 times the per-stack rounding error. No extra wire fields.
    a[7032]='''          const base=holder._stackHpBase ?? (holder._stackHpBase=holder.mhp);
          const at=n=>Math.round(base*Number(eff.buff_hp)*n/100);
          const hpAdd=eff.buff_hp>=100?Number(eff.buff_hp):at(existing.count)-at(existing.count-1);'''
    sub(7002,'star >= 4','star >= 4 && Number(eff.cd)===3')
    before(4610,'    fighter._dmg+=fighter._flatSkillAtk||0;')
    sub(7039,'Math.round(Number(eff.buff_atk) * pctMult)','gain')
    before(7039,'''          const gain=Math.round(Number(eff.buff_atk)*pctMult);
          holder._flatSkillAtk=(holder._flatSkillAtk||0)+gain;''')
    # Lucky: no implicit 4th cast on automatic draws. Immunity to crit
    # suppression here does not remove shields, immortality or damage caps.
    sub(6791,'swordCount = 3','swordCount = 3, guaranteed = false')
    sub(6794,'isCrit: false','isCrit: guaranteed')
    sub(6810,'!!third','guaranteed || !!third')
    block(8240,8243,'    const dmgRes=computeDamage(caster,target,scale*stackMult,3,forceCrit);')
    # Status 77 owns the cleanse probability and its two-turn lifetime.
    block(7854,7860,'''    luckyClean(caster);''')
    before(7688,'''function luckyClean(fighter) {
  const effect=getStatus(fighter,77);
  if(!effect)return;
  if(Math.random()*100<Math.min(100,30*effect.count)){
    cleanseDebuffs(fighter);
    fighter.a_stt=fighter.a_stt.filter(e=>Number(e.id)!==77);
  }
}''')
    before(8576,'''      if(cardCfg.effect_clean){
        applyStatusList(attacker,defender,cardCfg.effect_clean);
        luckyClean(attacker);
      }''')
    sub(8578,'* 0.5 *','*')
    sub(8584,'0.03 : 0.025','0.06 : 0.05')
    sub(8589,' * 0.5','')
    sub(8591,' * 0.5','')
    sub(8599,'- 50','- 100')
    sub(7525,'if (target','if (caster.mp>=150 && caster.ap>=150 && target')
    # Use the actual source after fusion. Reject a stale active card before
    # consuming the turn. Both AI and player must afford the chosen sub-card.
    sub(5714,'const cardId =','let cardId =')
    before(5742,'''        if(tCard===1 && room.mode==='arena'){
          const p=room.player, source=Number(p._skillPid||p.pet?.pid);
          if(p._fused && cardId===Number(p.pet?.pid))cardId=source;
          if(cardId!==source || !p._cardCfg || room.turn%2!==1)
            return {handled:true,response:{code:0,msg:'Chưa thể dùng kỹ năng này.'}};
        }''')
    a[5747]=''
    before(5757,"          if(payload?.code===1)room._playerActedThisTurn=true;")
    before(7731,'''  if(room.mode==='arena' && ((caster.mp||0)<mpCost || (caster.ap||0)<apCost ||
      ([2301,3013,3031].includes(cardId) && !subCfg)))
    return {code:0,msg:'Kiểm tra lựa chọn kỹ năng, mana và nộ.'};''')
    # Poison only, not burn, anti-heal or elemental vulnerability (also id 12).
    block(7834,7835,'''    caster.a_stt=caster.a_stt.filter(s=>Number(s.id)!==49 && (Number(s.id)!==12 || !!s.ele));''')
    sub(5078,'!hasStatus(attacker, 13)','!hasStatus(attacker, 13) && !hasStatus(attacker,47)')
    sub(8220,'swordsCleared > 0',"(swordsCleared>0 && !hasStatus(caster,13) && !hasStatus(caster,47))")
    sub(8000,'Number(tc[3] || 0)',"boardRes.l_rd[0].l_drit.filter(x=>x.t===3).length")
    sub(8147,'cardId === 3021 && stackBonusPct > 0','cardId === 3021')
    sub(8148,'(stackBonusPct / 100)','((stackBonusPct || 100) / 100)')
    # The angry bonus only scales the factor term. No charge for HP/flat
    # damage or for an absent/blocked sword. Preserve a real sword spend.
    block(8118,8122,'')
    sub(8124,' * (skillAngry ? 1.5 : 1.0)','')
    for n in (7702,7705):
        sub(n,'|| star >= 4','|| star >= 4 && (cardId !== 3031 || caster._akumaAngelina)')
    sub(7895,'cardCfg.heals &&','!POST_CLEAR_STACK_PETS.has(cardId) && cardCfg.heals &&')
    sub(8205,'hpRatio <= threshold','hpRatio < threshold')
    sub(8212,'target.hp <= target.mhp','target.hp < target.mhp')
    for n in (6562,6573):
        sub(n,'attacker, refDmg','attacker, Math.min(refDmg,Math.max(0,attacker.hp-1))')
    # Both AI planning and execution use the same selection limits.
    before(7211,'''function crossLimit(id,star) {
  if(id===3014)return star>=3?2:1;
  if(id===3005||id===3018)return star>=4?2:1;
  return id===3029?1:2;
}
function selectedPoints(board,plain,limit){
  const src=[plain.selected,plain.list,plain.l_d].find(x=>Array.isArray(x)&&x.length)||[plain];
  const seen=new Set(),out=[];
  for(const item of src){
    const r=typeof item==='number'?Math.floor(item/board.cols):Number(item?.r);
    const c=typeof item==='number'?item%board.cols:Number(item?.c);
    const key=r*board.cols+c;
    if(!Number.isInteger(r)||!Number.isInteger(c)||r<0||c<0||r>=board.rows||c>=board.cols||seen.has(key))continue;
    seen.add(key);out.push({r,c});if(out.length>=limit)break;
  }
  return out;
}''')
    before(7215,'''  if(CROSS_CLEAR_PETS.has(cardId)){
    const pts=selectedPoints(board,plain,crossLimit(cardId,getSkillIdentity(caster).star));
    plain={...plain,selected:pts,list:[],l_d:[],r:pts[0]?.r,c:pts[0]?.c};
  }''')
    a[7654]='    const needPicks=crossLimit(cardId,star);'
    before(7296,'''    rows=Array.from(new Set(rows.filter(r=>Number.isInteger(r)&&r>=0&&r<board.rows))).slice(0,rowCount);''')
    a[7314]='    const list=selectedPoints(board,plain,Number(cardCfg.bomb||3));'
    before(7376,"    types.length=1;")
    before(7395,'''  if(TYPE_CLEAR_MAP[cardId])plain={};''')
    # Ready callbacks on direct skills sometimes come just before 1300 ms.
    # Keep short callbacks pending until the animation floor. Do not treat the
    # room-entry ack as a completion, and leave cascades time to finish.
    block(6133,6139,'''                  const minAfterSendMs=hasBoardClear?2400:2200;
                  const safetyAfterSendMs=hasBoardClear
                    ? Math.min(14500,9500+Math.min(8,waves)*600)
                    : (aiPid===2301?3900:5100);''')
    sub(9787,'!cast.sentAt || (now - cast.sentAt) < 1300','!cast.sentAt || (now-cast.sentAt)<(cast.hasBoardClear?1300:600)')
    sub(9788,'armArenaSkillSafety(socket, session, room, cast);','if(cast.sentAt)armArenaSkillSafety(socket,session,room,cast);')
    # Allow creating a profile independently of a scene change.
    sub(1174,"starterMode = 'fresh'","starterMode = 'fresh', activate = true")
    before(1183,"    if(!activate)return {id,p_name:starter.p_name,createdOnly:true};")
    sub(514,"req.url === '/api/profiles/create'","req.url === '/api/profiles/create' || req.url === '/api/profiles/new'")
    sub(516,"'fresh');","'fresh', req.url !== '/api/profiles/new');")
    before(next(n for n,line in enumerate(a) if "}else if(q.method==='POST' && store && store.data)" in line),"     }else if(q.url==='/api/profiles/new'){return reply(status,result,rev,vaultSnapshot());")
    # Refresh Unity from a complete snapshot for either kind of inventory edit.
    sub(next(n for n,line in enumerate(a) if 'const switching=q.method' in line),"'/api/profiles/create'","'/api/profiles/create','/api/pet','/api/unlock-all-pets'")
    sub(next(n for n,line in enumerate(a) if 'previousProfile={id:store.activeProfile' in line),'data:store.data','data:structuredClone(store.data)')
    a[next(n for n,line in enumerate(a) if "if(q.url==='/api/profiles/switch'" in line)]="     if(switching){"
    return a
