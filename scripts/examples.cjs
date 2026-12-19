const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const root=path.resolve(__dirname,'..'),ctx={structuredClone};vm.createContext(ctx);
vm.runInContext(fs.readFileSync(path.join(root,'src/model.js'),'utf8')+fs.readFileSync(path.join(root,'src/player.js'),'utf8')+';globalThis.api={Studio,exportQuiz}',ctx);
const {Studio,exportQuiz}=ctx.api,p=Studio.create({title:'An Evening of Curiosity',n:3,x:3});
const content=[['Around the World',[['Which city is the capital of Japan?','Tokyo.'],['Which ocean lies between Africa and Australia?','The Indian Ocean.'],['Which country is home to the city of Florence?','Italy.']]],['A Little Science',[['What is the chemical formula for water?','H₂O.'],['What force keeps the planets in orbit around the Sun?','Gravity.'],['Which organ pumps blood through the human body?','The heart.']]],['Arts & Letters',[['Who wrote Romeo and Juliet?','William Shakespeare.'],['How many strings does a standard violin have?','Four.'],['Which artist painted The Starry Night?','Vincent van Gogh.']]]];
content.forEach(([name,questions],i)=>{p.cats[i].name=name;questions.forEach(([question,answer],j)=>{p.cats[i].qs[j].q[0].elements.find(e=>e.role==='title').text=question;p.cats[i].qs[j].a[0].elements.find(e=>e.role==='title').text=answer;});});
const dir=path.join(root,'examples');fs.mkdirSync(dir,{recursive:true});
fs.writeFileSync(path.join(dir,'evening-of-curiosity.project.json'),JSON.stringify(p,null,2));fs.writeFileSync(path.join(dir,'evening-of-curiosity.html'),exportQuiz(p));
console.log('Created editable example and standalone presentation in examples/.');
