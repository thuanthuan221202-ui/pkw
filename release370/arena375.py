"""Admin configuration for the local opponent, per save. Leave the random path intact."""
from pathlib import Path
from hashlib import sha256

def extend(engine,panel):
    def content(lines):
        return '\n'.join(lines[1:])+'\n'
    js=content(engine)
    ui=content(panel)
    assert sha256(js.encode()).hexdigest()=='36ce9f5e92c3acb4f7f6ab1cf8136fd6bf67a9ae71d3fed91fed6e8eac47b611'
    assert sha256(ui.encode()).hexdigest()=='c65a5ae09e6f47c2fc541671e235a1b712b684eb5ac2386c1e3ea9cc33f1a489'
    def edit(old,new):
        nonlocal js
        assert js.count(old)==1,old
        js=js.replace(old,new)
    # Share validation between the panel and room creation. Unknown or
    # obsolete saved configurations safely fall back to regular matchmaking.
    edit('  getMaxDotPha(pid) {', '''  arenaOpponent(choice=this.data.arenaOpponent375) {
    if (!choice || !Number.isSafeInteger(choice.pid))return null;
    const cfg=this.getPetConfigList().find(p=>Number(p.id)===choice.pid);
    if(!cfg || !Number.isInteger(choice.star) || choice.star<0 ||
        choice.star>Number(cfg.star?.max||0) ||
        (choice.d_p!==0 && !(choice.d_p===1 && cfg.dotpha)) ||
        typeof choice.fusion!=='boolean')return null;
    return {pid:choice.pid,star:choice.star,d_p:choice.d_p,fusion:choice.fusion};
  }

  getMaxDotPha(pid) {''')
    edit("sweep151 chests').split", "sweep151 chests arenaOpponent375').split")
    edit("wb_rank151,...payload}=this.data;", "wb_rank151,arenaOpponent375,...payload}=this.data;")
    edit("    starter.created = new Date().toISOString();","    delete starter.arenaOpponent375;\n    starter.created = new Date().toISOString();")
    edit("    res.end(JSON.stringify(panelData(store.data)));","    res.end(JSON.stringify({...panelData(store.data),arenaOpponent375:store.arenaOpponent()}));")
    edit('    res.end(JSON.stringify(store.getPetCatalog()));','''    const cfg=new Map(store.getPetConfigList().map(p=>[Number(p.id),p]));
    res.end(JSON.stringify(store.getPetCatalog().map(p=>{
      const row=cfg.get(p.id);
      return {...p,skill:!!row.card,maxStar:Number(row.star?.max||0),canDp:!!row.dotpha};
    })));''')
    anchor="if(req.url==='/api/sweep151'){"
    edit(anchor,'''if(req.url==='/api/arena-opponent'){
          const pick=body.random===true?null:store.arenaOpponent(body);
          if(!pick && body.random!==true)throw Error('Pet, số sao hoặc đột phá không hợp lệ.');
          data.arenaOpponent375=pick;
          return sendOk({opponent:pick});
        }
        '''+anchor)
    edit("}else if(q.url==='/api/profiles/new'){return reply", "}else if(q.url==='/api/profiles/new'||q.url==='/api/arena-opponent'){return reply")
    # SearchArenaPVP and InitGameArenaPVP both rebuild the fighter here.
    edit('    const pid = pool[Math.floor(Math.random() * pool.length)];',
         '''    const chosen=this.store.arenaOpponent();
    const pid = chosen ? chosen.pid : pool[Math.floor(Math.random() * pool.length)];''')
    edit('const aiStar = this.skillTier(pid,isStarter','const aiStar = chosen ? chosen.star : this.skillTier(pid,isStarter')
    edit('const aiDp = isLuckyAi ?', 'const aiDp = chosen ? chosen.d_p : isLuckyAi ?')
    edit('const allowFusion = Boolean(player.pet_fusion) || (!isStarter && pLv >= 10);',
         'const allowFusion = (!chosen || chosen.fusion) && (Boolean(player.pet_fusion) || (!isStarter && pLv >= 10));')
    anchor="marker+=' pid='+(store?.data?.pid||0);}"
    edit(anchor,anchor+'''
  if(cmd==='InitGameArenaPVP'){
    const ai=battleManager.getRoomForSession(session,room)?.boss;
    if(ai?.pet)marker+=' ai='+ai.pet.pid+' star='+ai.pet.star+' dp='+ai.pet.d_p+' fixed='+(store.data.arenaOpponent375?.pid===ai.pet.pid?1:0);
  }''')
    tab='    <div class="tab" onclick="openTab(\'opponent\', this)">9. AI Đấu Trường</div>'
    section=Path(__file__).with_name('opponent.html').read_text(encoding='utf-8')
    head,script=section.split('<!-- script -->')
    ui=ui.replace('  <div id="tab-profiles"',head+'\n  <div id="tab-profiles"')
    ui=ui.replace('8. Tài khoản / Profile</div>','8. Tài khoản / Profile</div>\n'+tab)
    ui=ui.replace('  renderAll();\n  el151', '  renderAll();\n  renderOpponent();\n  el151')
    ui=ui.replace('\nloadAll();\n</script>',script+'\nloadAll();\n</script>')
    assert ui.count(tab)==1 and ui.count('function renderOpponent()')==1 and ui.count('  renderOpponent();')==1
    return js,ui
