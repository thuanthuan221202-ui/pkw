"""Package build 355 from verified build 354. All inputs are pinned and read-only."""
import argparse, hashlib, plistlib, zipfile
from copy import copy
from pathlib import Path

BASE='Payload/PukiwoPS.app/'
OLD='300232dfdd9291c03cb75f59763b14a98ed2697b35ef8885c7bf9b8b0bf7acbe'
HOST='ba37bdb2f04eed80f168de2716c39c3137e9d1ac7566919edfcf40dca3d2b0dc'
ENGINE='1f1a77a1c94529a6f43e7f367177a5a1a8d4dc53ce28a32bbef411737a534d60'
PATCH=b"""  // An offline app restart does not restore a live match. Only a room owned
  // by this in-memory player can still be active. Never take a client room ID.
  if(cmd==='ReJoinGameRoom'){
    const active=battleManager.getRoomForSession(session,0);
    if(active && !active.ended){
      sendRoomJoin(socket,session,active.id,active.name,true,battleManager.buildRoomVars(active));
      marker='ReJoinGameRoom: live local room returned';
    }else{
      clearTurnTimer(session);
      clearDragonCast(session);
      sendRoomJoin(socket,session,0,'The Lobby',false);
      marker='ReJoinGameRoom: no live battle, lobby reply written';
    }
    return;
  }
  if(postLogin<=8 && cmd!=='pg'){
    const known=/^(ClaimGiftLogin|ExitRoom[A-Za-z]*|Get[A-Za-z0-9_]*|StartGame[A-Za-z]*|PlayGame[A-Za-z]*|InitGame[A-Za-z]*|CheckIn|QuickClear|ChangeTurn|SearchArenaPVP)$/;
    marker=known.test(cmd)?('Local request '+cmd):'Other local request, command length '+cmd.length;
  }
"""

def checksum(file):
    with file.open('rb') as stream:
        return hashlib.file_digest(stream,'sha256').hexdigest()

def unchanged(src,dst,member,end):
    # All original records use the simple contiguous non-Zip64 layout.
    # Copy their already-compressed bytes verbatim, then let zipfile write
    # the new central directory. No recompression of assets or Unity.
    assert member.flag_bits==0 and not member.extra and not member.comment
    assert end-member.header_offset==30+len(member.filename.encode())+member.compress_size
    info=copy(member)
    src.fp.seek(info.header_offset)
    dst.fp.seek(dst.start_dir)
    info.header_offset=dst.fp.tell()
    left=end-member.header_offset
    while left:
        chunk=src.fp.read(min(1<<20,left))
        if not chunk: raise EOFError('Truncated member')
        dst.fp.write(chunk)
        left-=len(chunk)
    dst.start_dir=dst.fp.tell()
    dst.filelist.append(info)
    dst.NameToInfo[info.filename]=info

def build(source,host,dest):
    if not __debug__: raise ValueError('Enable verification')
    assert checksum(source)==OLD and checksum(host)==HOST
    assert dest.resolve() not in [source.resolve(),host.resolve()] and not dest.exists()
    with zipfile.ZipFile(source,'r') as src:
        members=src.infolist()
        assert len(members)==len(set(src.namelist()))==82
        info=plistlib.loads(src.read(BASE+'Info.plist'))
        assert info['CFBundleVersion']=='354' and info['CFBundleIdentifier']=='local.pukiwo.offline151'
        info.update(CFBundleVersion='355')
        engine=src.read(BASE+'LocalEngine.js')
        anchor=b"  if(cmd==='QuickClear'){"
        assert engine.count(anchor)==1
        engine=engine.replace(anchor,PATCH+anchor)
        assert hashlib.sha256(engine).hexdigest()==ENGINE
        updates={BASE+'PukiwoPS':host.read_bytes(),BASE+'LocalEngine.js':engine,
                 BASE+'Info.plist':plistlib.dumps(info,fmt=plistlib.FMT_BINARY)}
        assert b'Local session v4' in updates[BASE+'PukiwoPS']
        with zipfile.ZipFile(dest,'x') as dst:
            for i,item in enumerate(members):
                if item.filename in updates:
                    data=updates[item.filename]
                    entry=zipfile.ZipInfo(item.filename,(2026,12,22,0,0,0))
                    entry.create_system=3
                    entry.external_attr=item.external_attr
                    dst.writestr(entry,data,compress_type=zipfile.ZIP_STORED)
                else:
                    end=members[i+1].header_offset if i+1<len(members) else src.start_dir
                    unchanged(src,dst,item,end)
        with zipfile.ZipFile(dest) as built:
            assert src.namelist()==built.namelist() and built.testzip() is None
            for name in src.namelist():
                assert src.getinfo(name).external_attr==built.getinfo(name).external_attr
                if name in updates:
                    assert built.read(name)==updates[name]
                else:
                    with src.open(name) as f,built.open(name) as g:
                        assert hashlib.file_digest(f,'sha256').digest()==hashlib.file_digest(g,'sha256').digest(),name
            assert built.getinfo(BASE+'PukiwoPS').external_attr>>16 & 0o111
            assert plistlib.loads(built.read(BASE+'Info.plist'))['CFBundleVersion']=='355'
    print('PASS 82 archive entries, 79 unchanged, version 355',dest.stat().st_size,checksum(dest))

if __name__=='__main__':
    parser=argparse.ArgumentParser()
    for name in ['source','host','dest']:parser.add_argument(name,type=Path)
    args=parser.parse_args()
    build(args.source,args.host,args.dest)
