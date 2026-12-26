const fs=require('fs'),path=require('path'),modules=new Map,parts=[];
function pack(file){
 if(modules.has(file))return modules.get(file);
 const id=modules.size; modules.set(file,id);
 let s=fs.readFileSync(file,'utf8').replace(/\/\/# sourceMappingURL=.*/g,'');
 if(file.endsWith('.json'))s='module.exports='+s;
 else s=s.replace(/\brequire\((['"])([^'"]+)\1\)/g,(_,q,n)=>'get('+pack(require.resolve(n,{paths:[path.dirname(file)]}))+')');
 parts[id]='function(module,exports,get){\n'+s+'\n}';
 return id
}
pack(require.resolve('pdf-lib'));
fs.writeFileSync('dist/writer.js','const modules=['+parts.join(',\n')+'],cache={};function get(id){if(!cache[id]){let m=cache[id]={exports:{}};modules[id](m,m.exports,get)}return cache[id].exports} export default get(0);');
let licenses='';
for(const name of ['pdf-lib','pako','@pdf-lib/standard-fonts','@pdf-lib/upng','tslib']){
 const dir=path.dirname(require.resolve(name==='tslib'?name:name+'/package.json'));const l=fs.readdirSync(dir).find(x=>/^license/i.test(x));if(l)licenses+=name+'\n'+fs.readFileSync(dir+'/'+l)+'\n'
}
fs.writeFileSync('dist/writer-licenses.txt',licenses)
