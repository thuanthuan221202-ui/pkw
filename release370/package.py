from patch import check,root,P
import zipfile,plistlib,sys
from copy import copy
def unchanged(src,dst,member,end):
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
    if not __debug__:raise RuntimeError()
    exe=P(host).read_bytes()
    assert exe[:4]==b'\xcf\xfa\xed\xfe' and exe[4:8]==b'\x0c\x00\x00\x01'
    assert b'Local session v19.1' in exe
    with zipfile.ZipFile(source) as src:
        members=src.infolist()
        assert len(members)==len(set(src.namelist()))==82
        info=plistlib.loads(src.read(root+'Info.plist'))
        assert info['CFBundleVersion']=='369' and info['CFBundleIdentifier']=='local.pukiwo.offline151'
        assert info['CFBundleExecutable']=='PukiwoPS'
        info.update(CFBundleVersion='371',CFBundleShortVersionString='1.19.1')
        updates={root+'PukiwoPS':exe,root+'LocalEngine.js':P('LocalEngine.js').read_bytes(),
                 root+'Panel.html':P('Panel.html').read_bytes(),root+'Info.plist':plistlib.dumps(info,fmt=plistlib.FMT_BINARY)}
        with zipfile.ZipFile(dest,'x') as dst:
            for i,item in enumerate(members):
                if item.filename in updates:
                    dst.writestr(copy(item),updates[item.filename])
                else:
                    end=members[i+1].header_offset if i+1<len(members) else src.start_dir
                    unchanged(src,dst,item,end)
        with zipfile.ZipFile(dest) as out:
            assert out.namelist()==src.namelist() and out.testzip() is None
            for item in members:
                other=out.getinfo(item.filename)
                assert other.external_attr==item.external_attr
                if item.filename in updates:assert out.read(item.filename)==updates[item.filename]
                else:assert (other.CRC,other.file_size)==(item.CRC,item.file_size)
    print('PASS 82 archive entries, 78 unchanged, v19.1 build 371',P(dest).stat().st_size,check(dest))
if __name__=='__main__':build(*sys.argv[1:])

