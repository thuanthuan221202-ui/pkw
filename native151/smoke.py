import os, socket, subprocess, struct, zlib, time
from pathlib import Path
Path("echo.js").write_text("""
globalThis.pkCall = function(input){
  const x=JSON.parse(input);
  const events=x.op==='frame'?[{payload:x.frame}]:[];
  return JSON.stringify({ok:true,delay:-1,state:'',events});
};
""")
def read(s,n):
    r=bytearray()
    while len(r)<n:
        b=s.recv(n-len(r))
        assert b
        r.extend(b)
    return bytes(r)
def frame(b,compress):
    b=zlib.compress(b) if compress else b
    big=len(b)>65535
    return bytes([128+32*compress+8*big])+len(b).to_bytes(4 if big else 2,'big')+b
def recv(s):
    flag=read(s,1)[0]
    size=int.from_bytes(read(s,4 if flag & 8 else 2),'big')
    b=read(s,size)
    return zlib.decompress(b) if flag&32 else b
p=subprocess.Popen(['./test-host','echo.js'])
try:
    for i in range(80):
        assert p.poll() is None
        if Path('Offline-status.txt').exists() and 'listening' in Path('Offline-status.txt').read_text(): break
        time.sleep(.1)
    for _ in range(2):
        with socket.create_connection(('127.0.0.1',19011),5) as s:
            items=[b'ping',os.urandom(120000),b'A'*80000,b'hello']
            data=b''.join(frame(b,i%2==1) for i,b in enumerate(items))
            s.sendall(data[:2]);time.sleep(.02);s.sendall(data[2:])
            assert [recv(s) for b in items]==items
    print("Local TCP, JavaScriptCore, zlib, split and large frames, reconnect OK")
finally:
    p.terminate();p.wait()
