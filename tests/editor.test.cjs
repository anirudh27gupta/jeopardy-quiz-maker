const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const {JSDOM,VirtualConsole}=require('jsdom');
const {IDBFactory}=require('fake-indexeddb');
const code=['model.js','player.js','app.js'].map(f=>fs.readFileSync(path.join(__dirname,'../src',f),'utf8')).join('\n');
const tick=()=>new Promise(r=>setTimeout(r,20));
async function until(check){for(let i=0;i<150;i++){if(check())return;await tick();}throw Error('Timed out waiting for editor state');}
async function editor(idb=new IDBFactory()){
  const errors=[],virtualConsole=new VirtualConsole();virtualConsole.on('jsdomError',e=>errors.push(e));
  const dom=new JSDOM('<div id="app"></div><div id="toast"></div><input id="file-input" type="file">',{url:'http://studio.test',runScripts:'outside-only',pretendToBeVisual:true,virtualConsole});
  const w=dom.window;w.structuredClone=structuredClone;w.indexedDB=idb;w.confirm=()=>true;w.URL.createObjectURL=()=> 'blob:test';w.URL.revokeObjectURL=()=>{};
  w.HTMLDialogElement.prototype.showModal=function(){this.setAttribute('open','');};w.HTMLDialogElement.prototype.close=function(){this.removeAttribute('open');this.dispatchEvent(new w.Event('close'));};
  w.eval(code);await until(()=>w.document.querySelector('[data-action="create"]'));
  const $=s=>w.document.querySelector(s),click=s=>{assert($(s),'Missing control '+s);$(s).click();},value=(s,v)=>{$(s).value=v;$(s).dispatchEvent(new w.Event('change',{bubbles:true}));};
  const read=()=>new Promise((resolve,reject)=>{const r=idb.open('quiz-studio-library');r.onsuccess=()=>{const q=r.result.transaction('projects').objectStore('projects').getAll();q.onsuccess=()=>{r.result.close();resolve(q.result);};q.onerror=reject;};r.onerror=reject;});
  async function create(){click('[data-action="create"]');value('[name="title"]','Test Night');value('[name="n"]',2);value('[name="x"]',2);$('#setup-form').dispatchEvent(new w.Event('submit',{bubbles:true,cancelable:true}));await until(()=>$('#stage-wrap'));}
  return {dom,w,$,click,value,read,create,errors,idb};
}
test('wall canvas: inline edits persist, sync controls, undo together, and appear in the presentation',async()=>{
  const ui=await editor();try{
    await ui.create();assert.equal(ui.$('.topbar'),null,'editor reclaims the branded header');
    for(const action of ['home','undo','redo','project','preview','export'])assert(ui.$('.navigation [data-action="'+action+'"]'));
    ui.click('[data-action="wall"]');
    const edit=(selector,text)=>{const el=ui.$(selector);el.focus();el.textContent=text;el.dispatchEvent(new ui.w.Event('input',{bubbles:true}));return el;};
    const original=ui.$('[data-wall-edit="title"]').textContent;
    edit('[data-wall-edit="title"]','Choose');edit('[data-wall-edit="title"]','Choose a world');
    assert.equal(ui.$('[data-prop="title"]').value,'Choose a world');
    ui.click('[data-action="undo"]');assert.equal(ui.$('[data-wall-edit="title"]').textContent,original);
    ui.click('[data-action="redo"]');assert.equal(ui.$('[data-wall-edit="title"]').textContent,'Choose a world');
    edit('[data-wall-edit="subtitle"]','Your next adventure awaits').blur();
    edit('[data-wall-name="1"]','Discovery & science').blur();assert.equal(ui.$('[data-category-name="1"]').value,'Discovery & science');
    await until(()=>ui.$('#save-status').textContent==='Saved in this browser');const [p]=await ui.read();
    assert.equal(p.wall.title,'Choose a world');assert.equal(p.wall.subtitle,'Your next adventure awaits');assert.equal(p.cats[1].name,'Discovery & science');
    ui.click('[data-action="preview"]');const html=ui.$('#preview-frame').srcdoc;assert.match(html,/Choose a world/);assert.match(html,/Discovery & science/);assert(!html.includes('data-wall-edit'));ui.click('#close-modal');
    edit('[data-wall-name="1"]','  ').blur();assert.equal(ui.$('[data-category-name="1"]').value,'Category 2');
    assert.equal(ui.errors.length,0,ui.errors.map(e=>e.message).join('\n'));
  }finally{ui.dom.window.close();}
});

test('wall canvas: double-click category or press Enter to open its first question',async()=>{
  const ui=await editor();try{
    await ui.create();ui.click('[data-action="wall"]');
    ui.$('[data-wall-name="1"]').dispatchEvent(new ui.w.MouseEvent('dblclick',{bubbles:true}));
    assert(ui.$('[data-question="1,0"]').classList.contains('active'));assert.match(ui.$('.editor-heading h2').textContent,/Category 2 \/ Question 1/);
    ui.click('[data-action="wall"]');ui.$('[data-wall-category="0"]').dispatchEvent(new ui.w.KeyboardEvent('keydown',{key:'Enter',bubbles:true,cancelable:true}));
    assert(ui.$('[data-question="0,0"]').classList.contains('active'));
    assert.equal(ui.errors.length,0,ui.errors.map(e=>e.message).join('\n'));
  }finally{ui.dom.window.close();}
});

test('editor: setup, template, typography, undo, opening slides, wall customization and score swap',async()=>{
  const ui=await editor();try{await ui.create();assert.equal(ui.$('#project-title').value,'Test Night');assert.equal(ui.w.document.querySelectorAll('[data-category-name]').length,2);
    ui.click('[data-action="design"]');ui.click('[data-theme="ocean"]');assert.equal(ui.$('#stage-wrap .slide-canvas').style.background,'rgb(6, 45, 60)');
    ui.click('[data-question="0,0"]');ui.click('[data-add="text"]');ui.value('[data-prop="size"]','72');ui.value('[data-prop="spacing"]','2');ui.click('[data-toggle="bold"]');assert.match(ui.$('#stage-wrap .selected .text-content').getAttribute('style'),/font-weight:700/);
    ui.click('[data-action="undo"]');assert.match(ui.$('#stage-wrap .selected .text-content')?.getAttribute('style')||ui.$('#stage-wrap .slide-canvas').innerHTML,/font-weight:400/);
    ui.click('[data-action="add-intro"]');assert.equal(ui.w.document.querySelectorAll('.navigation [data-intro]').length,3);
    ui.click('[data-action="wall"]');ui.value('[data-prop="title"]','Pick your next discovery');ui.value('[data-prop="columns"]','2');ui.value('[data-prop="accent"]','#abcdef');assert.equal(ui.$('.wall-preview h2').textContent,'Pick your next discovery');
    ui.click('[data-question="0,0"]');ui.click('[data-action="swap"]');ui.value('#swap-target','1');ui.click('#swap-now');assert.match(ui.$('.editor-heading h2').textContent,/Question 2/);
    await until(()=>ui.$('#save-status').textContent==='Saved in this browser');const [p]=await ui.read();assert.equal(p.intro.length,3);assert.equal(p.wall.accent,'#abcdef');assert.equal(p.cats[0].qs[1].q[0].elements.at(-1).size,72);assert.equal(p.cats[0].qs[1].q[0].elements.at(-1).spacing,2);assert.equal(ui.errors.length,0,ui.errors.map(e=>e.message).join('\n'));
  }finally{ui.dom.window.close();}
});
test('editor: drag, resize, media import, safety editing, preview, and persistence across reload',async()=>{
  const ui=await editor();try{await ui.create();ui.click('[data-action="safety"]');ui.click('[data-add="shape"]');
    const canvas=ui.$('#stage-wrap .slide-canvas');canvas.getBoundingClientRect=()=>({width:1000,height:562.5,left:0,top:0});
    const pointer=(type,target,x,y)=>target.dispatchEvent(new ui.w.MouseEvent(type,{bubbles:true,clientX:x,clientY:y,button:0}));
    pointer('pointerdown',ui.$('#stage-wrap .selected'),250,140);pointer('pointermove',ui.w,350,196.25);pointer('pointerup',ui.w,350,196.25);assert.equal(+ui.$('[data-prop="x"]').value,35);assert.equal(+ui.$('[data-prop="y"]').value,35);
    const c2=ui.$('#stage-wrap .slide-canvas');c2.getBoundingClientRect=()=>({width:1000,height:562.5,left:0,top:0});pointer('pointerdown',ui.$('#stage-wrap .resize-handle'),0,0);pointer('pointermove',ui.w,100,56.25);pointer('pointerup',ui.w,100,56.25);assert.equal(+ui.$('[data-prop="w"]').value,45);
    ui.value('[data-prop="fill"]','#abcdef');ui.value('[data-prop="opacity"]','0.5');ui.click('[data-action="preview"]');const html=ui.$('#preview-frame').srcdoc;assert.match(html,/Ready for the reveal/);assert.match(html,/"fill":"#abcdef"/);ui.click('#close-modal');
    ui.click('[data-add="image"]');const file=new ui.w.File([new Uint8Array([137,80,78,71])],'test.png',{type:'image/png'});Object.defineProperty(ui.$('#file-input'),'files',{configurable:true,value:[file]});ui.$('#file-input').dispatchEvent(new ui.w.Event('change'));await until(()=>ui.$('#stage-wrap img'));
    assert.match(ui.$('#stage-wrap img').src,/^data:image\/png;base64,/);await until(()=>ui.$('#save-status').textContent==='Saved in this browser');const [p]=await ui.read();assert.equal(p.safety.elements.at(-2).fill,'#abcdef');
    const second=await editor(ui.idb);try{assert.match(second.$('.project-card').textContent,/Test Night/);second.click('[data-project]');assert.equal(second.$('#project-title').value,'Test Night');}finally{second.dom.window.close();}
    assert.equal(ui.errors.length,0,ui.errors.map(e=>e.message).join('\n'));
  }finally{ui.dom.window.close();}
});
