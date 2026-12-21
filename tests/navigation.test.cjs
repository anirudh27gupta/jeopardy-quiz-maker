const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const {JSDOM,VirtualConsole}=require('jsdom');
const {IDBFactory}=require('fake-indexeddb');

const read=f=>fs.readFileSync(path.join(__dirname,'../src',f),'utf8');
test('integration: reordering past another selected item keeps that selection',()=>{
  const source=read('app.js');
  for(const [fn,kind,key] of [['moveIntro','intro','index'],['moveCategory','question','c'],['moveQuestion','question','q']]){
    const line=source.split('\n').find(s=>s.startsWith('  function '+fn+'('));
    const items=Array.from({length:4},(_,i)=>({id:i,qs:Array.from({length:4},(_,j)=>({id:j}))}));
    const state={p:{intro:items,cats:items},loc:{kind,index:2,c:0,q:2}};
    if(key==='c')state.loc.c=2;
    const ctx={state,change:f=>f(),toast:()=>{}};vm.createContext(ctx);vm.runInContext(line,ctx);
    if(key==='q')ctx[fn](0,3,1);else ctx[fn](3,1);
    assert.equal(state.loc[key],3,fn+' must increment the selected index when another item moves above it');
  }
});
test('integration: private navigation labels never enter exported HTML',()=>{
  const ctx={structuredClone};vm.createContext(ctx);vm.runInContext(read('model.js')+read('player.js')+';globalThis.api={Studio,exportQuiz}',ctx);
  const {Studio,exportQuiz}=ctx.api,p=Studio.create({n:1,x:1});
  p.intro[0].name='PRIVATE_OPENING_942';p.cats[0].qs[0].name='PRIVATE_QUESTION_832';
  const html=exportQuiz(p);
  assert(!html.includes('PRIVATE_OPENING_942'));assert(!html.includes('PRIVATE_QUESTION_832'));assert(!html.includes('pageRole'));
  assert.equal(p.intro[0].name,'PRIVATE_OPENING_942');assert.equal(p.cats[0].qs[0].name,'PRIVATE_QUESTION_832');
});
const fullCode=['model.js','player.js','app.js'].map(read).join('\n;\n');
const tick=()=>new Promise(r=>setTimeout(r,20));
async function until(check){for(let i=0;i<150;i++){if(check())return;await tick();}throw Error('Timed out waiting for editor state');}

function modelSandbox(){
  const ctx={structuredClone,Date,Math,console};
  vm.createContext(ctx);
  vm.runInContext(read('model.js')+'\nglobalThis.Studio=Studio;',ctx);
  return ctx.Studio;
}

async function openEditor(idb=new IDBFactory()){
  const errors=[],virtualConsole=new VirtualConsole();
  virtualConsole.on('jsdomError',e=>errors.push(e));
  const dom=new JSDOM('<div id="app"></div><div id="toast"></div><input id="file-input" type="file">',{
    url:'http://studio.test',runScripts:'outside-only',pretendToBeVisual:true,virtualConsole
  });
  const w=dom.window;
  w.structuredClone=structuredClone;
  w.indexedDB=idb;
  w.confirm=()=>true;
  w.URL.createObjectURL=()=>'blob:test';
  w.URL.revokeObjectURL=()=>{};
  w.HTMLDialogElement.prototype.showModal=function(){this.setAttribute('open','');};
  w.HTMLDialogElement.prototype.close=function(){this.removeAttribute('open');this.dispatchEvent(new w.Event('close'));};
  w.eval(fullCode);
  await until(()=>w.document.querySelector('[data-action="create"]'));
  const $=s=>w.document.querySelector(s);
  const $$=s=>[...w.document.querySelectorAll(s)];
  const click=s=>{const el=$(s);assert(el,'Missing control '+s);el.click();};
  const value=(s,v)=>{const el=$(s);assert(el,'Missing input '+s);el.value=v;el.dispatchEvent(new w.Event('change',{bubbles:true}));};
  const drag=(fromSel,toSel)=>{
    const from=$(fromSel),to=$(toSel);
    assert(from,'Missing drag source '+fromSel);
    assert(to,'Missing drop target '+toSel);
    const dt={effectAllowed:'',data:{},setData(k,v){this.data[k]=v;},getData(k){return this.data[k];}};
    const mk=type=>{const ev=new w.Event(type,{bubbles:true,cancelable:true});ev.dataTransfer=dt;return ev;};
    from.dispatchEvent(mk('dragstart'));
    to.dispatchEvent(mk('dragover'));
    to.dispatchEvent(mk('drop'));
    from.dispatchEvent(mk('dragend'));
  };
  const readProjects=()=>new Promise((resolve,reject)=>{
    const r=idb.open('quiz-studio-library');
    r.onsuccess=()=>{
      const q=r.result.transaction('projects').objectStore('projects').getAll();
      q.onsuccess=()=>{r.result.close();resolve(q.result);};
      q.onerror=reject;
    };
    r.onerror=reject;
  });
  async function create(n=2,x=3,title='Nav Quiz'){
    click('[data-action="create"]');
    value('[name="title"]',title);
    value('[name="n"]',n);
    value('[name="x"]',x);
    $('#setup-form').dispatchEvent(new w.Event('submit',{bubbles:true,cancelable:true}));
    await until(()=>$('#stage-wrap'));
  }
  return {dom,w,$,$$,click,value,drag,readProjects,create,errors,idb};
}

test('model: legacy migration assigns exactly one title slide first and preserves content',()=>{
  const Studio=modelSandbox();
  // Project without pageRole marks first existing intro slide as title
  const noRoles={
    version:3,title:'Legacy Roles',scores:[10,20],themeId:'ocean',
    intro:[
      {id:'i1',name:'  Welcome Slide  ',background:'#062d3c',elements:[{id:'t1',type:'text',text:'First intro text',x:10,y:10,w:80,h:20,font:'Arial',size:40,color:'#ffffff'}]},
      {id:'i2',name:'   ',background:'#062d3c',elements:[{id:'t2',type:'text',text:'Second intro text',x:10,y:10,w:80,h:20,font:'Arial',size:40,color:'#ffffff'}]}
    ],
    cats:[{name:'History',qs:[
      {name:'  Trophy  ',q:[{elements:[{type:'text',text:'Q1'}]}],a:[{elements:[{type:'text',text:'A1'}]}]},
      {name:'   ',q:[{elements:[{type:'text',text:'Q2'}]}],a:[{elements:[{type:'text',text:'A2'}]}]}
    ]}]
  };
  const p=Studio.normalize(noRoles);
  assert.equal(p.version,3);
  assert.equal(p.intro[0].pageRole,'title');
  assert.equal(p.intro[0].name,'Welcome Slide');
  assert.equal(p.intro[0].elements[0].text,'First intro text');
  assert.equal(p.intro[1].pageRole,'opening');
  assert.equal(p.intro[1].name,undefined);
  assert.equal(p.intro[1].elements[0].text,'Second intro text');
  assert.equal(p.cats[0].qs[0].name,'Trophy');
  assert.equal(p.cats[0].qs[1].name,undefined);
  assert.equal(Studio.questionLabel(p.cats[0].qs[0],0),'Trophy');
  assert.equal(Studio.questionLabel(p.cats[0].qs[1],1),'Question 2');
  assert.equal(Studio.questionLabel({name:'   '},4),'Question 5');
  assert.equal(Studio.openingLabel(p.intro[0],0),'Welcome Slide');
  assert.equal(Studio.openingLabel({pageRole:'title',name:'  '},0),'Title page');
  assert.equal(Studio.openingLabel(p.intro[1],1),'Opening page 1');

  // Empty intro creates a themed title slide
  const emptyIntro={...noRoles,intro:[]};
  const p2=Studio.normalize(emptyIntro);
  assert.equal(p2.intro.length,1);
  assert.equal(p2.intro[0].pageRole,'title');
  assert.equal(p2.intro[0].background,Studio.theme('ocean').bg);
  assert(p2.intro[0].elements.some(e=>e.role==='title'&&e.text==='Legacy Roles'));

  // Out-of-order or duplicate title markers normalize to exactly one at index 0
  const dupTitles={
    ...noRoles,
    intro:[
      {id:'a',pageRole:'opening',elements:[]},
      {id:'b',pageRole:'title',name:'Main Title',elements:[]},
      {id:'c',pageRole:'title',name:'Extra Title',elements:[]}
    ]
  };
  const p3=Studio.normalize(dupTitles);
  assert.equal(p3.intro[0].id,'b');
  assert.equal(p3.intro[0].pageRole,'title');
  assert.equal(p3.intro[1].pageRole,'opening');
  assert.equal(p3.intro[2].pageRole,'opening');
  assert.equal(p3.intro.filter(s=>s.pageRole==='title').length,1);
});

test('editor: title protection, independent opening names, layout preservation and undo/redo',async()=>{
  const ui=await openEditor();
  try{
    await ui.create(2,2,'Opening Night');
    // Title row has no delete/move controls and is not draggable
    const titleRow=ui.$('.navigation .nav-row.is-title');
    assert(titleRow);
    assert.equal(titleRow.getAttribute('draggable'),'false');
    assert.equal(titleRow.querySelector('[data-delete-intro]'),null);
    assert.equal(titleRow.querySelector('[data-move-intro]'),null);
    assert.equal(ui.$('[data-action="delete-slide"]').disabled,true);
    assert.equal(ui.$('[data-action="slide-left"]').disabled,true);
    assert.equal(ui.$('[data-action="slide-right"]').disabled,true);

    // Rename title page independently of visible slide text
    const visibleBefore=ui.$('#stage-wrap .slide-canvas').innerHTML;
    ui.value('#slide-name','Curtain Rises');
    assert.equal(ui.$('.navigation [data-intro="0"]').textContent.includes('Curtain Rises'),true);
    assert.equal(ui.$('.editor-heading h2').textContent,'Curtain Rises');
    assert.equal(ui.$('.filmstrip [data-intro="0"] span').textContent,'Curtain Rises');
    assert.equal(ui.$('#stage-wrap .slide-canvas').innerHTML,visibleBefore);

    // Undo and redo rename
    ui.click('[data-action="undo"]');
    assert.equal(ui.$('.editor-heading h2').textContent,'Title page');
    ui.click('[data-action="redo"]');
    assert.equal(ui.$('.editor-heading h2').textContent,'Curtain Rises');

    // Blank name falls back to Title page
    ui.value('#slide-name','   ');
    assert.equal(ui.$('.editor-heading h2').textContent,'Title page');
    ui.click('[data-action="undo"]');

    // Applying a layout to the title page preserves pageRole and name
    ui.click('[data-action="layouts"]');
    ui.click('[data-layout="editorial"]');
    await until(()=>ui.$('#save-status').textContent==='Saved in this browser');
    let [p]=await ui.readProjects();
    assert.equal(p.intro[0].pageRole,'title');
    assert.equal(p.intro[0].name,'Curtain Rises');

    // Duplicating the title slide marks the copy as ordinary opening
    ui.click('[data-action="duplicate-slide"]');
    await until(()=>ui.$('#save-status').textContent==='Saved in this browser');
    [p]=await ui.readProjects();
    assert.equal(p.intro.length,3);
    assert.equal(p.intro.filter(s=>s.pageRole==='title').length,1);
    assert.equal(p.intro[1].pageRole,'opening');
    assert.equal(ui.errors.length,0,ui.errors.map(e=>e.message).join('\n'));
  }finally{ui.dom.window.close();}
});

test('editor: add, remove, reorder opening pages via buttons & drag with selection stability and undo',async()=>{
  const ui=await openEditor();
  try{
    await ui.create(1,2);
    // Initial: Title (0), Opening page 1 (1)
    ui.click('[data-action="add-intro"]');
    ui.value('#slide-name','Rules Two');
    ui.click('[data-action="add-intro"]');
    ui.value('#slide-name','Bonus Intro');
    assert.equal(ui.$$('.navigation [data-intro]').length,4);

    // Selected is index 3 ("Bonus Intro"). Opening page 1 (index 1) cannot move up past title.
    assert.equal(ui.$('[data-move-intro="1,0"]').disabled,true);

    // Move "Bonus Intro" up via button -> moves to index 2, selection follows
    ui.click('[data-move-intro="3,2"]');
    assert.equal(ui.$('.editor-heading h2').textContent,'Bonus Intro');
    assert.equal(ui.$('.navigation [data-intro="2"]').textContent.includes('Bonus Intro'),true);

    // Drag "Bonus Intro" (index 2) onto index 1 -> moves to index 1, selection follows
    ui.drag('[data-drag-intro="2"]','[data-drag-intro="1"]');
    assert.equal(ui.$('.editor-heading h2').textContent,'Bonus Intro');
    assert.equal(ui.$('.navigation [data-intro="1"]').textContent.includes('Bonus Intro'),true);

    // Inline sidebar rename on index 2 ("Rules Two") -> "House Rules"
    ui.click('[data-rename-intro="2"]');
    const inlineInput=ui.$('.nav-rename-input');
    assert(inlineInput);
    inlineInput.value='House Rules';
    inlineInput.dispatchEvent(new ui.w.KeyboardEvent('keydown',{key:'Enter',bubbles:true,cancelable:true}));
    assert.equal(ui.$('.navigation [data-intro="2"]').textContent.includes('House Rules'),true);

    // Delete "House Rules" (index 2) from left panel while "Bonus Intro" (index 1) is selected
    ui.click('[data-delete-intro="2"]');
    assert.equal(ui.$$('.navigation [data-intro]').length,3);
    assert.equal(ui.$('.editor-heading h2').textContent,'Bonus Intro');

    // Undo deletion restores it
    ui.click('[data-action="undo"]');
    assert.equal(ui.$$('.navigation [data-intro]').length,4);
    assert.equal(ui.$('.navigation [data-intro="2"]').textContent.includes('House Rules'),true);
    assert.equal(ui.errors.length,0,ui.errors.map(e=>e.message).join('\n'));
  }finally{ui.dom.window.close();}
});

test('editor: question labels, bottom thumbnails, duplication, swap, reordering & cross-category block',async()=>{
  const ui=await openEditor();
  try{
    await ui.create(2,3);
    ui.value('[data-category-name="0"]','History');
    ui.value('[data-category-name="1"]','Science');

    // Select Category 0, Question 0 and rename to "Trophy"
    ui.click('[data-question="0,0"]');
    ui.value('#slide-name','Trophy');
    // Add extra question page and answer page
    ui.click('[data-new-slide="q"]');
    ui.click('[data-new-slide="a"]');

    // Check sidebar, editor heading, and bottom thumbnail names
    assert(ui.$('.navigation [data-question="0,0"]').textContent.includes('Trophy'));
    assert.equal(ui.$('.editor-heading h2').textContent,'History / Trophy');
    assert.deepEqual(
      ui.$$('.filmstrip .thumbnail span').map(el=>el.textContent),
      ['Trophy - page 1','Trophy - page 2','Trophy - answer page 1','Trophy - answer page 2']
    );
    // No separate answer sidebar
    assert.equal(ui.$('.navigation [data-slide]'),null);

    // Duplicating a question slide preserves question name
    ui.click('[data-action="duplicate-slide"]');
    assert.deepEqual(
      ui.$$('.filmstrip .thumbnail span').map(el=>el.textContent),
      ['Trophy - page 1','Trophy - page 2','Trophy - answer page 1','Trophy - answer page 2','Trophy - answer page 3']
    );

    // Reorder question "Trophy" down within category (slot 0 -> slot 1): moves all pages & keeps selection
    ui.click('[data-move-question="0,0,1"]');
    assert.equal(ui.$('.editor-heading h2').textContent,'History / Trophy');
    assert(ui.$('.navigation [data-question="0,1"]').textContent.includes('Trophy'));
    assert(ui.$('.navigation [data-question="0,1"]').textContent.includes('20 pts'));
    assert.equal(ui.$$('.filmstrip .thumbnail').length,5);

    // Cross-category question drag is rejected and leaves order unchanged
    ui.drag('[data-drag-question="0,1"]','[data-drag-question="1,0"]');
    assert.match(ui.$('#toast').textContent,/within their category/i);
    assert(ui.$('.navigation [data-question="0,1"]').textContent.includes('Trophy'));

    // Drag category "History" (0) below "Science" (1) -> selection follows to category index 1
    ui.drag('[data-drag-category="0"]','[data-drag-category="1"]');
    assert.equal(ui.$('[data-category-name="1"]').value,'History');
    assert.equal(ui.$('.editor-heading h2').textContent,'History / Trophy');
    assert(ui.$('.navigation [data-question="1,1"]').textContent.includes('Trophy'));

    // Swap modal shows custom label and moves it to target slot
    ui.click('[data-action="swap"]');
    assert(ui.$('#swap-target').textContent.includes('Trophy'));
    ui.value('#swap-target','2');
    ui.click('#swap-now');
    assert(ui.$('.navigation [data-question="1,2"]').textContent.includes('Trophy'));

    // Clear name -> falls back to Question 3
    ui.value('#slide-name','   ');
    assert.equal(ui.$('.editor-heading h2').textContent,'History / Question 3');
    assert(ui.$('.filmstrip [data-slide="q,0"] span').textContent.startsWith('Question 3 - page 1'));

    // Undo restores "Trophy" and persists via autosave
    ui.click('[data-action="undo"]');
    await until(()=>ui.$('#save-status').textContent==='Saved in this browser');
    const [saved]=await ui.readProjects();
    assert.equal(saved.cats[1].name,'History');
    assert.equal(saved.cats[1].qs[2].name,'Trophy');
    assert.equal(saved.cats[1].qs[2].q.length,2);
    assert.equal(saved.cats[1].qs[2].a.length,3);
    assert.equal(ui.errors.length,0,ui.errors.map(e=>e.message).join('\n'));
  }finally{ui.dom.window.close();}
});

test('editor: safety panel wording matches requirement and wall stays fixed destination',async()=>{
  const ui=await openEditor();
  try{
    await ui.create(1,1);
    ui.click('[data-action="safety"]');
    const expected='This same safety slide is automatically used before every answer sequence throughout this quiz.';
    assert(ui.$('#inspector').textContent.includes(expected));
    assert(ui.$('.filmstrip').textContent.includes(expected));
    assert.equal(ui.$('[data-action="delete-slide"]').disabled,true);
    // Wall has no remove/move controls
    const wallBtn=ui.$('.navigation [data-action="wall"]');
    assert(wallBtn);
    assert.equal(wallBtn.closest('.nav-row'),null);
    assert.equal(ui.errors.length,0,ui.errors.map(e=>e.message).join('\n'));
  }finally{ui.dom.window.close();}
});
