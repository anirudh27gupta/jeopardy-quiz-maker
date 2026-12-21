const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {JSDOM,VirtualConsole}=require('jsdom');
const {IDBFactory}=require('fake-indexeddb');

const read=f=>fs.readFileSync(path.join(__dirname,'../src',f),'utf8');
const fullCode=['model.js','player.js','app.js'].map(read).join('\n;\n');
const tick=()=>new Promise(r=>setTimeout(r,20));
async function until(check){for(let i=0;i<150;i++){if(check())return;await tick();}throw Error('Timed out waiting for editor state');}

async function openEditor(fileReaderOverride){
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
  if(fileReaderOverride)w.FileReader=fileReaderOverride(w.FileReader);
  w.eval(fullCode);
  await until(()=>w.document.querySelector('[data-action="create"]'));
  const $=s=>w.document.querySelector(s);
  const $$=s=>[...w.document.querySelectorAll(s)];
  const click=s=>{const el=$(s);assert(el,'Missing control '+s);el.click();};
  const value=(s,v)=>{const el=$(s);assert(el,'Missing input '+s);el.value=v;el.dispatchEvent(new w.Event('change',{bubbles:true}));};
  const paste=(target,{files=[],text='',html='',types=[]}={})=>{
    const ev=new w.Event('paste',{bubbles:true,cancelable:true});
    const dataMap={'text/plain':text,'text/html':html};
    const autoTypes=[...new Set([...types,...(text?['text/plain']:[]),...(html?['text/html']:[]),...(files.length?['Files']:[])])];
    Object.defineProperty(ev,'clipboardData',{value:{files,items:[],types:autoTypes,getData:k=>dataMap[k]||''}});
    target.dispatchEvent(ev);
    return ev;
  };
  const mkFile=(name,type,bytes=[1,2,3,4])=>new w.File([new Uint8Array(bytes)],name,{type});
  async function create(title='Media Quiz'){
    click('[data-action="create"]');
    value('[name="title"]',title);
    value('[name="n"]',1);
    value('[name="x"]',1);
    $('#setup-form').dispatchEvent(new w.Event('submit',{bubbles:true,cancelable:true}));
    await until(()=>$('#stage-wrap'));
  }
  return {dom,w,$,$$,click,value,paste,mkFile,create,errors};
}

test('clipboard paste embeds image, audio and video files in a single undoable operation',async()=>{
  const ui=await openEditor();
  try{
    await ui.create();
    const before=ui.$$('#stage-wrap [data-element]').length;
    const files=[
      ui.mkFile('pic.png','image/png',[137,80,78,71]),
      ui.mkFile('clip.mp3','audio/mpeg',[73,68,51]),
      ui.mkFile('vid.mp4','video/mp4',[0,0,0,24])
    ];
    const ev=ui.paste(ui.w.document.body,{files});
    assert.equal(ev.defaultPrevented,true);
    await until(()=>ui.$$('#stage-wrap [data-element]').length===before+3);
    assert.match(ui.$('#stage-wrap img').src,/^data:image\/png;base64,/);
    assert.match(ui.$('#stage-wrap audio').src,/^data:audio\/mpeg;base64,/);
    assert.match(ui.$('#stage-wrap video').src,/^data:video\/mp4;base64,/);
    assert.match(ui.$('#toast').textContent,/Pasted 3 media files/);

    // Single undo removes all 3 pasted elements at once
    ui.click('[data-action="undo"]');
    assert.equal(ui.$$('#stage-wrap [data-element]').length,before);
    assert.equal(ui.errors.length,0,ui.errors.map(e=>e.message).join('\n'));
  }finally{ui.dom.window.close();}
});

test('clipboard media beats stale internal clipboard; internal copy/paste & native text paste remain intact',async()=>{
  const ui=await openEditor();
  try{
    await ui.create();
    ui.click('[data-add="shape"]');
    const countAfterShape=ui.$$('#stage-wrap [data-element]').length;

    // Copy selected shape internally via copy event with marker
    const copyEv=new ui.w.Event('copy',{bubbles:true,cancelable:true});
    const stored={};
    Object.defineProperty(copyEv,'clipboardData',{value:{setData:(k,v)=>stored[k]=v}});
    ui.w.document.body.dispatchEvent(copyEv);
    assert.equal(stored['application/x-quizzard-elements'],'1');

    // Paste with internal marker pastes shape copy
    const evInternal=ui.paste(ui.w.document.body,{types:['application/x-quizzard-elements']});
    assert.equal(evInternal.defaultPrevented,true);
    assert.equal(ui.$$('#stage-wrap [data-element]').length,countAfterShape+1);

    // Paste with actual media file takes precedence over stale internal shape clipboard
    const evMedia=ui.paste(ui.w.document.body,{files:[ui.mkFile('shot.png','image/png',[137,80,78,71])]});
    assert.equal(evMedia.defaultPrevented,true);
    await until(()=>ui.$('#stage-wrap img'));
    assert.equal(ui.$$('#stage-wrap [data-element]').length,countAfterShape+2);

    // Copying a URL / plain text announces unsupported clipboard content & does not paste stale element
    const evUrl=ui.paste(ui.w.document.body,{text:'https://example.com/video.mp4'});
    assert.equal(evUrl.defaultPrevented,true);
    assert.match(ui.$('#toast').textContent,/do not provide media files/i);
    assert.equal(ui.$$('#stage-wrap [data-element]').length,countAfterShape+2);

    // Native text paste inside inputs and contenteditable is untouched
    const titleInput=ui.$('#project-title');
    assert.equal(ui.paste(titleInput,{text:'Hello'}).defaultPrevented,false);
    const editable=ui.w.document.createElement('div');
    editable.setAttribute('contenteditable','true');
    ui.w.document.body.append(editable);
    assert.equal(ui.paste(editable,{text:'Hello'}).defaultPrevented,false);
    const dialog=ui.w.document.createElement('dialog');
    dialog.setAttribute('open','');
    const inside=ui.w.document.createElement('div');
    dialog.append(inside);
    ui.w.document.body.append(dialog);
    assert.equal(ui.paste(inside,{files:[ui.mkFile('x.png','image/png')]}).defaultPrevented,false);
    dialog.remove();

    assert.equal(ui.errors.length,0,ui.errors.map(e=>e.message).join('\n'));
  }finally{ui.dom.window.close();}
});

test('read failures leave draft intact and unsupported binary files are announced',async()=>{
  const ui=await openEditor(Orig=>class FailingReader extends Orig{
    readAsDataURL(file){
      if(file.name==='bad.png'){setTimeout(()=>this.onerror?.(new Error('boom')),5);return;}
      super.readAsDataURL(file);
    }
  });
  try{
    await ui.create();
    const before=ui.$$('#stage-wrap [data-element]').length;

    // One good + one failing file -> nothing inserted, draft uncorrupted
    ui.paste(ui.w.document.body,{files:[ui.mkFile('ok.png','image/png',[1,2,3]),ui.mkFile('bad.png','image/png',[4,5,6])]});
    await until(()=>ui.$('#toast').classList.contains('visible'));
    assert.match(ui.$('#toast').textContent,/Could not read/);
    assert.equal(ui.$$('#stage-wrap [data-element]').length,before);
    assert.equal(ui.$('[data-action="undo"]').disabled,true);

    // Unsupported binary file is announced clearly
    ui.paste(ui.w.document.body,{files:[ui.mkFile('notes.pdf','application/pdf',[37,80,68,70])]});
    assert.match(ui.$('#toast').textContent,/Unsupported clipboard file/);
    assert.equal(ui.$$('#stage-wrap [data-element]').length,before);
    assert.equal(ui.errors.length,0,ui.errors.map(e=>e.message).join('\n'));
  }finally{ui.dom.window.close();}
});

test('async paste ignores project switch and deleted target slide without corrupting wrong quiz',async()=>{
  const pending=[];
  const ui=await openEditor(()=>class DeferredReader{
    readAsDataURL(file){pending.push({file,reader:this});}
  });
  try{
    await ui.create('Quiz A');
    ui.click('[data-action="add-intro"]'); // now on intro index 2 (deletable)
    const beforeOnIntro=ui.$$('#stage-wrap [data-element]').length;

    // Scenario 1: Target slide deleted while read is in flight
    ui.paste(ui.w.document.body,{files:[ui.mkFile('late-del.png','image/png')]});
    assert.equal(pending.length,1);
    ui.click('[data-action="delete-slide"]');
    const p1=pending.shift();
    p1.reader.result='data:image/png;base64,AA==';
    p1.reader.onload?.();
    await until(()=>/target page was removed/i.test(ui.$('#toast').textContent));
    assert.equal(ui.$('#stage-wrap img'),null);

    // Scenario 2: Project switched while read is in flight
    ui.paste(ui.w.document.body,{files:[ui.mkFile('late-proj.png','image/png')]});
    assert.equal(pending.length,1);
    ui.click('[data-action="home"]');
    await until(()=>ui.$('[data-action="create"]'));
    await ui.create('Quiz B');
    const beforeB=ui.$$('#stage-wrap [data-element]').length;
    const p2=pending.shift();
    p2.reader.result='data:image/png;base64,BB==';
    p2.reader.onload?.();
    await until(()=>/quiz changed/i.test(ui.$('#toast').textContent));
    assert.equal(ui.$$('#stage-wrap [data-element]').length,beforeB);
    assert.equal(ui.$('#stage-wrap img'),null);

    assert(beforeOnIntro>=0);
    assert.equal(ui.errors.length,0,ui.errors.map(e=>e.message).join('\n'));
  }finally{ui.dom.window.close();}
});
