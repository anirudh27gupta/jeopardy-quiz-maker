const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {JSDOM,VirtualConsole}=require('jsdom');
const {IDBFactory}=require('fake-indexeddb');

const read=f=>fs.readFileSync(path.join(__dirname,'../src',f),'utf8');
const fullCode=['model.js','player.js','app.js'].map(read).join('\n;\n')+'\nglobalThis.Studio=Studio;';
const tick=()=>new Promise(r=>setTimeout(r,20));
async function until(check){for(let i=0;i<150;i++){if(check())return;await tick();}throw Error('Timed out waiting for editor state');}

async function openEditor(){
  const errors=[],virtualConsole=new VirtualConsole();
  virtualConsole.on('jsdomError',e=>errors.push(e));
  const dom=new JSDOM('<div id="app"></div><div id="toast"></div><input id="file-input" type="file">',{
    url:'http://studio.test',runScripts:'outside-only',pretendToBeVisual:true,virtualConsole
  });
  const w=dom.window;
  w.structuredClone=structuredClone;
  w.indexedDB=new IDBFactory();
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
  const key=(target,init)=>{const ev=new w.KeyboardEvent('keydown',{bubbles:true,cancelable:true,...init});target.dispatchEvent(ev);return ev;};
  const ctx=(target,x=100,y=100)=>{const ev=new w.MouseEvent('contextmenu',{bubbles:true,cancelable:true,clientX:x,clientY:y,button:2});target.dispatchEvent(ev);return ev;};
  async function create(){
    click('[data-action="create"]');
    value('[name="title"]','Controls Quiz');
    value('[name="n"]',1);
    value('[name="x"]',1);
    $('#setup-form').dispatchEvent(new w.Event('submit',{bubbles:true,cancelable:true}));
    await until(()=>$('#stage-wrap'));
  }
  return {dom,w,$,$$,click,value,key,ctx,create,errors};
}

test('redo bindings (Ctrl+Y, Ctrl+Shift+Z, Cmd+Y) and native text input shortcuts',async()=>{
  const ui=await openEditor();
  try{
    await ui.create();
    assert.match(ui.$('[data-action="redo"]').title,/Ctrl\+Shift\+Z/);
    assert.match(ui.$('[data-action="redo"]').title,/Ctrl\+Y/);

    ui.click('[data-add="shape"]');
    const initialCount=ui.$$('#stage-wrap [data-element]').length;

    // Ctrl+Z undoes add
    ui.key(ui.w.document.body,{key:'z',ctrlKey:true});
    assert.equal(ui.$$('#stage-wrap [data-element]').length,initialCount-1);

    // Ctrl+Y redoes add
    ui.key(ui.w.document.body,{key:'y',ctrlKey:true});
    assert.equal(ui.$$('#stage-wrap [data-element]').length,initialCount);

    // Ctrl+Z then Ctrl+Shift+Z still redoes add
    ui.key(ui.w.document.body,{key:'z',ctrlKey:true});
    assert.equal(ui.$$('#stage-wrap [data-element]').length,initialCount-1);
    ui.key(ui.w.document.body,{key:'Z',ctrlKey:true,shiftKey:true});
    assert.equal(ui.$$('#stage-wrap [data-element]').length,initialCount);

    // Cmd+Z and Cmd+Y work too
    ui.key(ui.w.document.body,{key:'z',metaKey:true});
    assert.equal(ui.$$('#stage-wrap [data-element]').length,initialCount-1);
    ui.key(ui.w.document.body,{key:'y',metaKey:true});
    assert.equal(ui.$$('#stage-wrap [data-element]').length,initialCount);

    // Inside text inputs, Ctrl+Y and Ctrl+Z are NOT hijacked by editor
    const titleInput=ui.$('#project-title');
    const evY=ui.key(titleInput,{key:'y',ctrlKey:true});
    const evZ=ui.key(titleInput,{key:'z',ctrlKey:true});
    assert.equal(evY.defaultPrevented,false);
    assert.equal(evZ.defaultPrevented,false);
    assert.equal(ui.$$('#stage-wrap [data-element]').length,initialCount);
    assert.equal(ui.errors.length,0,ui.errors.map(e=>e.message).join('\n'));
  }finally{ui.dom.window.close();}
});

test('text-alignment buttons use SVG line icons with accessible state while page-alignment keeps words',async()=>{
  const ui=await openEditor();
  try{
    await ui.create();
    ui.click('[data-add="text"]');
    const btns=ui.$$('#inspector [data-text-align]');
    assert.equal(btns.length,3);
    for(const a of ['left','center','right']){
      const b=ui.$(`#inspector [data-text-align="${a}"]`);
      assert(b.querySelector('svg line'),`Missing SVG line icon for ${a}`);
      assert.equal(b.textContent.trim(),'','Text alignment button should use icon, not word');
      assert.equal(b.getAttribute('aria-label'),`Align text ${a}`);
      assert.equal(b.getAttribute('title'),`Align text ${a}`);
    }
    assert.equal(ui.$('#inspector [data-text-align="left"]').getAttribute('aria-pressed'),'true');
    ui.click('#inspector [data-text-align="center"]');
    assert.equal(ui.$('#inspector [data-text-align="center"]').getAttribute('aria-pressed'),'true');
    assert.match(ui.$('#stage-wrap .selected .text-content').getAttribute('style'),/text-align:center/);

    // Page alignment retains explicit text labels
    assert.deepEqual(
      ui.$$('#inspector .align-buttons [data-align]').map(b=>b.textContent),
      ['left','center','right','top','middle','bottom']
    );
    assert.equal(ui.errors.length,0,ui.errors.map(e=>e.message).join('\n'));
  }finally{ui.dom.window.close();}
});

test('context menu: element actions, dynamic Studio.fonts, multi-selection, locked elements & page menu',async()=>{
  const ui=await openEditor();
  try{
    await ui.create();
    // Add custom font dynamically to Studio.fonts to verify Task 6 compatibility
    ui.w.Studio.fonts.push('Test Display Font');
    ui.click('[data-add="text"]');
    const textIdx=ui.$$('#stage-wrap [data-element]').length-1;
    ui.click('[data-add="shape"]');
    const shapeIdx=ui.$$('#stage-wrap [data-element]').length-1;

    // Right-click unselected text element selects it and opens element menu
    ui.ctx(ui.$(`#stage-wrap [data-element="${textIdx}"]`),120,120);
    assert(ui.$('#context-menu'));
    assert(ui.$('#context-menu [data-ctx-prop="font"] option[value="Test Display Font"]'));
    assert(ui.$('#context-menu [data-ctx-prop="size"]'));
    assert(ui.$('#context-menu [data-ctx-toggle="bold"]'));
    assert(ui.$('#context-menu [data-ctx-toggle="italic"]'));
    assert.equal(ui.$$('#context-menu [data-ctx-text-align]').length,3);
    assert.equal(ui.$$('#context-menu [data-ctx-align]').length,6);
    assert(ui.$('#context-menu [data-ctx-action="duplicate-element"]'));
    assert(ui.$('#context-menu [data-ctx-action="front"]'));
    assert(ui.$('#context-menu [data-ctx-action="back"]'));
    assert(ui.$('#context-menu [data-ctx-toggle="locked"]'));
    assert(ui.$('#context-menu [data-ctx-action="delete-element"]'));

    // Toggle italic via context menu and verify undoability
    ui.click('#context-menu [data-ctx-toggle="italic"]');
    assert.equal(ui.$('#context-menu'),null);
    assert.match(ui.$('#stage-wrap .selected .text-content').getAttribute('style'),/font-style:italic/);
    ui.click('[data-action="undo"]');
    assert.match(ui.$(`#stage-wrap [data-element="${textIdx}"] .text-content`).getAttribute('style'),/font-style:normal/);
    // Re-select text element, then Shift-click shape to multi-select both
    ui.$(`#stage-wrap [data-element="${textIdx}"]`).dispatchEvent(new ui.w.MouseEvent('pointerdown',{bubbles:true,button:0}));
    ui.$(`#stage-wrap [data-element="${shapeIdx}"]`).dispatchEvent(new ui.w.MouseEvent('pointerdown',{bubbles:true,button:0,shiftKey:true}));
    assert.equal(ui.$$('#stage-wrap .selected').length,2);
    ui.ctx(ui.$(`#stage-wrap [data-element="${textIdx}"]`),90,90);
    assert.match(ui.$('#context-menu .ctx-title').textContent,/2 elements/);
    assert.equal(ui.$$('#stage-wrap .selected').length,2);

    // Lock both via context menu; reopen and verify Delete & Align disabled while Unlock enabled
    ui.click('#context-menu [data-ctx-toggle="locked"]');
    ui.ctx(ui.$(`#stage-wrap [data-element="${textIdx}"]`),90,90);
    assert.equal(ui.$('#context-menu [data-ctx-action="delete-element"]').disabled,true);
    assert.equal(ui.$('#context-menu [data-ctx-align="left"]').disabled,true);
    assert.equal(ui.$('#context-menu [data-ctx-toggle="locked"]').textContent,'Unlock');
    ui.click('#context-menu [data-ctx-toggle="locked"]');
    assert.equal(ui.$('#stage-wrap .locked'),null);

    // Empty canvas right-click opens page menu with background & layout actions
    ui.ctx(ui.$('#stage-wrap .slide-canvas'),9999,9999);
    const pageMenu=ui.$('#context-menu');
    assert(pageMenu);
    assert(pageMenu.querySelector('[data-ctx-page="background"]'));
    assert(pageMenu.querySelector('[data-ctx-action="layouts"]'));
    // Clamped inside viewport
    assert(parseFloat(pageMenu.style.left)>=0);
    assert(parseFloat(pageMenu.style.top)>=0);

    // Escape dismisses menu without clearing selection
    ui.key(pageMenu,{key:'Escape'});
    assert.equal(ui.$('#context-menu'),null);
    assert.equal(ui.$$('#stage-wrap .selected').length,2);

    // Outside pointerdown dismisses menu
    ui.ctx(ui.$('#stage-wrap .slide-canvas'),50,50);
    assert(ui.$('#context-menu'));
    ui.w.document.body.dispatchEvent(new ui.w.MouseEvent('pointerdown',{bubbles:true}));
    assert.equal(ui.$('#context-menu'),null);

    // Shift+F10 opens context menu from keyboard
    ui.key(ui.w.document.body,{key:'F10',shiftKey:true});
    assert(ui.$('#context-menu'));
    ui.key(ui.$('#context-menu'),{key:'Escape'});

    // Clear selection, then right-clicking a shape (non-text) opens menu without font controls and without throwing
    ui.key(ui.w.document.body,{key:'Escape'});
    assert.equal(ui.$$('#stage-wrap .selected').length,0);
    ui.ctx(ui.$(`#stage-wrap [data-element="${shapeIdx}"]`),100,100);
    assert(ui.$('#context-menu'));
    assert.equal(ui.$('#context-menu [data-ctx-prop="font"]'),null);
    ui.key(ui.$('#context-menu'),{key:'Escape'});

    // Native context menu respected inside contenteditable text editing & audio/video
    const textNode=ui.$(`#stage-wrap [data-element="${textIdx}"] .text-content`);
    textNode.setAttribute('contenteditable','true');
    assert.equal(ui.ctx(textNode).defaultPrevented,false);
    textNode.setAttribute('contenteditable','false');
    const video=ui.w.document.createElement('video');
    ui.$('#stage-wrap .slide-canvas').append(video);
    assert.equal(ui.ctx(video).defaultPrevented,false);

    assert.equal(ui.errors.length,0,ui.errors.map(e=>e.message).join('\n'));
  }finally{ui.dom.window.close();}
});
