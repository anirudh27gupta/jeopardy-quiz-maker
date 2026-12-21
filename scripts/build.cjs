const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
const read = p => fs.readFileSync(path.join(root,p),'utf8');
const fontsSrc = path.join(root,'src','fonts');
const fontData = {};
if(fs.existsSync(path.join(fontsSrc,'manifest.json'))){
  const manifest = JSON.parse(fs.readFileSync(path.join(fontsSrc,'manifest.json'),'utf8'));
  for(const entry of manifest){
    for(const file of Object.values(entry.files)){
      fontData[file] = fs.readFileSync(path.join(fontsSrc,file)).toString('base64');
    }
  }
}
const fontBootstrap = 'globalThis.STUDIO_FONT_DATA=' + JSON.stringify(fontData) + ';';
const js = [fontBootstrap,...['model','player','app'].map(p=>read('src/'+p+'.js'))].join('\n;\n');
const html = read('src/index.html').replace('<!-- STYLES -->','<link rel="stylesheet" href="studio.css">').replace('<!-- SCRIPTS -->','<script src="studio.js"></script>');
function copyDir(from,to){
  if(!fs.existsSync(from))return;
  fs.mkdirSync(to,{recursive:true});
  for(const item of fs.readdirSync(from,{withFileTypes:true})){
    const s=path.join(from,item.name),d=path.join(to,item.name);
    if(item.isDirectory())copyDir(s,d);
    else fs.copyFileSync(s,d);
  }
}
for(const dir of [root,path.join(root,'dist')]) {
  fs.mkdirSync(dir,{recursive:true});
  fs.writeFileSync(path.join(dir,'index.html'),html);
  fs.writeFileSync(path.join(dir,'studio.js'),js);
  fs.writeFileSync(path.join(dir,'studio.css'),read('src/studio.css'));
  copyDir(fontsSrc,path.join(dir,'fonts'));
}
console.log('Built website in dist/ and refreshed the direct-open index.html.');
