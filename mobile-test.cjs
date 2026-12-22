const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const context=vm.createContext(Object.create(null));
vm.runInContext(fs.readFileSync('build/mobile-logic.js','utf8'),context);
const d=context.PukiwoCore.mobile;
let seed=53;
context.nextRandom=()=>((seed=(1664525*seed+1013904223)>>>0)/4294967296);
vm.runInContext('Math.random=nextRandom',context);
let cat={pets:[],fairy:[{hp:10000,dmg:400,ar:20,lv:1,bid:306,land:7,have_diff:true,hp_hard:200,hp_ez:70,dmg_hard:200,dmg_ez:70,ar_ez:80,ar_hard:200}],cam:[{bid:14,hp:60,ar:5,dmg:50}]};
const pack=process.argv[2];
let index=null;
if(pack){
 const fd=fs.openSync(pack,'r'),n=fs.fstatSync(fd).size;
 function read(o,l){const b=Buffer.alloc(l);assert.equal(fs.readSync(fd,b,0,l,o),l);return b}
 const len=read(n-4,4).readUInt32LE();
 index=JSON.parse(read(n-4-len,len));
 cat=JSON.parse(read(...index.catalog));
 fs.closeSync(fd)
}
let num=0,moves=0,wins=0,loss=0;
for(const type of ['fairy','cam']){
 for(const row of cat[type]){
  for(const mode of row.have_diff?['easy','normal','hard']:['normal']){
   const pet=cat.pets.find(p=>p.id===row.bid)||{ele:'e'};
   let s=d.start(mode,row,pet,{hp:0,ar:0,dmg:0},type==='fairy',false);
   assert(s.boss.mhp>0);
   if(row.have_diff&&mode==='hard')assert.equal(s.boss.mhp,Math.round(row.hp*row.hp_hard/100));
   for(let i=0;i<(pack?4:30)&&!s.result;i++){
    const step=d.step(s,...d.hint(s));assert(step?.events?.length);
    s=d.restore(JSON.parse(JSON.stringify(step.state)));
    assert(Number.isFinite(s.player.hp)&&Number.isFinite(s.boss.hp));
    assert.equal(s.round,i+1);moves++;
   }
   num++;wins+=s.result==='win';loss+=s.result==='loss';
  }
 }
}
console.log({num,moves,wins,loss});
