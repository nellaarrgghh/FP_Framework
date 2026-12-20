const fs=require('fs'),vm=require('vm')
const draw=vm.runInNewContext(fs.readFileSync(__dirname+'/sprites.js','utf8')+'\ntrinket')
module.exports=name=>draw(name,'icon '+name)
