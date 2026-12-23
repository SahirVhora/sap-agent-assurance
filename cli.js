const fs=require('node:fs'),{sample,verify,schemas}=require('./engine');
let [path,type,mode]=process.argv.slice(2);
if(path==='sample'&&Object.hasOwn(schemas,type)){
 console.log(JSON.stringify(sample(type,mode),null,2));
}else{
 try{
 const bundle=JSON.parse(fs.readFileSync(path,'utf8'));
 const report={...verify(bundle),checked:new Date().toISOString(),source:'CLI'};
 console.log(JSON.stringify({report,bundle},null,2));
 process.exitCode={PASS:0,BLOCK:1,UNVERIFIED:2}[report.decision];
 }catch{console.error('UNVERIFIED: provide a readable JSON input file');process.exitCode=2}
}
