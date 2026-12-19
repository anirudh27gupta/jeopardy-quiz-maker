const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
const read = p => fs.readFileSync(path.join(root,p),'utf8');
const js = ['model','player','app'].map(p=>read('src/'+p+'.js')).join('\n;\n');
const html = read('src/index.html').replace('<!-- STYLES -->','<link rel="stylesheet" href="studio.css">').replace('<!-- SCRIPTS -->','<script src="studio.js"></script>');
for(const dir of [root,path.join(root,'dist')]) {
  fs.mkdirSync(dir,{recursive:true});
  fs.writeFileSync(path.join(dir,'index.html'),html);
  fs.writeFileSync(path.join(dir,'studio.js'),js);
  fs.writeFileSync(path.join(dir,'studio.css'),read('src/studio.css'));
}
console.log('Built website in dist/ and refreshed the direct-open index.html.');
