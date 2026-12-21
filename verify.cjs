const fs = require("node:fs");
const vm = require("node:vm");
const ctx = vm.createContext(Object.create(null), {codeGeneration:{strings:false,wasm:false}});
for (const file of ["logic","tests"]) {
  const code = fs.readFileSync(__dirname + "/build/" + file + ".js","utf8");
  const value = vm.runInContext(code,ctx,{filename:file,timeout:5000});
  if(file==="tests" && value!==true) throw Error("assertions did not finish");
}
const html=fs.readFileSync(__dirname+"/build/LongHuyet.html","utf8");
const scripts=[...html.matchAll(/<script>([\s\S]*?)<\/script>/g)];
if(scripts.length!==2) throw Error("Missing scripts");
for(const script of scripts)new vm.Script(script[1]);
console.log("Core, duel, save and reward tests passed. UI scripts parsed.");
