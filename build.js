const fs=require('node:fs');
const read=p=>fs.readFileSync(p,'utf8');
fs.writeFileSync('index.html',read('template.html').replace('/*ENGINE*/',()=>read('engine.js')));
