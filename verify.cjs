const fs = require("node:fs");
const vm = require("node:vm");
const ctx = vm.createContext(Object.create(null), {codeGeneration:{strings:false,wasm:false}});
for (const file of ["logic","tests"]) {
  const code = fs.readFileSync(__dirname + "/build/" + file + ".js","utf8");
  const value = vm.runInContext(code,ctx,{filename:file,timeout:5000});
  if(file==="tests" && value!==true) throw Error("assertions did not finish");
}
console.log("9 tests passed without Node APIs in the game logic");
