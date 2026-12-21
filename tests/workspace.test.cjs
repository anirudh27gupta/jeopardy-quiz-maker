const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const {JSDOM,VirtualConsole}=require('jsdom');
const {IDBFactory}=require('fake-indexeddb');
const src=f=>fs.readFileSync(path.join(__dirname,'../src',f),'utf8');
const code=['model.js','player.js','app.js'].map(src).join('\n');
const KEY='quizzard-wall.workspace.v1';
const tick=(ms=20)=>new Promise(r=>setTimeout(r,ms));
async function until(check){for(let i=0;i<150;i++){if(check())return;await tick();}throw Error('Timed out waiting for editor state');}
function model(){const ctx={structuredClone,Date,Math,console};vm.createContext(ctx);vm.runInContext(src('model.js')+'\nglobalThis.S=Studio;',ctx);return ctx.S;}
async function editor({prefs,width=1280,height=800}={}){
  const errors=[],virtualConsole=new VirtualConsole();virtualConsole.on('jsdomError',e=>errors.push(e));
  const dom=new JSDOM('<div id="app"></div><div id="toast"></div><input id="file-input" type="file">',{url:'http://studio.test',runScripts:'outside-only',pretendToBeVisual:true,virtualConsole});
  const w=dom.window;w.structuredClone=structuredClone;w.indexedDB=new IDBFactory();w.confirm=()=>true;w.URL.createObjectURL=()=>'blob:test';w.URL.revokeObjectURL=()=>{};
  Object.defineProperty(w,'innerWidth',{configurable:true,value:width});Object.defineProperty(w,'innerHeight',{configurable:true,value:height});
  if(prefs!==undefined)w.localStorage.setItem(KEY,typeof prefs==='string'?prefs:JSON.stringify(prefs));
  w.HTMLDialogElement.prototype.showModal=function(){this.setAttribute('open','');};w.HTMLDialogElement.prototype.close=function(){this.removeAttribute('open');this.dispatchEvent(new w.Event('close'));};
  w.eval(code);await until(()=>w.document.querySelector('[data-action="create"]'));
  const $=s=>w.document.querySelector(s),click=s=>{assert($(s),'Missing control '+s);$(s).click();},value=(s,v)=>{$(s).value=v;$(s).dispatchEvent(new w.Event('change',{bubbles:true}));};
  const stored=()=>JSON.parse(w.localStorage.getItem(KEY)||'null');
  async function create(){click('[data-action="create"]');value('[name="title"]','Test Night');value('[name="n"]',2);value('[name="x"]',2);$('#setup-form').dispatchEvent(new w.Event('submit',{bubbles:true,cancelable:true}));await until(()=>$('#stage-wrap'));}
  const key=(el,k,extra={})=>el.dispatchEvent(new w.KeyboardEvent('keydown',{key:k,bubbles:true,cancelable:true,...extra}));
  const pointer=(type,target,x,y,extra={})=>{const e=new w.MouseEvent(type,{bubbles:true,cancelable:true,clientX:x,clientY:y,button:0});for(const [k,v] of Object.entries(extra))Object.defineProperty(e,k,{value:v});target.dispatchEvent(e);return e;};
  const css=prop=>$('#app').style.getPropertyValue(prop);
  // Fake layout: stage is a 16:9 box whose width follows the inline percentage of a 1000px-wide content area, laid out from the area's scroll offsets.
  function fakeLayout({areaLeft=100,areaTop=50,content=1000,pad=30}={}){
    const area=$('.canvas-area'),wrap=$('#stage-wrap');
    const rect=()=>{const width=content*parseFloat(wrap.style.width||'100')/100,height=width*9/16;return {left:areaLeft+pad-area.scrollLeft,top:areaTop+35-area.scrollTop,width,height,right:0,bottom:0};};
    wrap.getBoundingClientRect=rect;
    const canvas=$('#stage-wrap .slide-canvas');if(canvas)canvas.getBoundingClientRect=rect;
    area.getBoundingClientRect=()=>({left:areaLeft,top:areaTop,width:content+2*pad,height:600,right:0,bottom:0});
    Object.defineProperty(area,'clientWidth',{configurable:true,value:content+2*pad});Object.defineProperty(area,'clientHeight',{configurable:true,value:600});
    return {area,wrap,rect};
  }
  return {dom,w,$,click,value,create,errors,stored,key,pointer,css,fakeLayout};
}

test('workspace helpers: panel limits keep the canvas usable, preferences are sanitized, gesture math is consistent',()=>{
  const W=model().workspace,vp={width:1280,height:800};
  assert.equal(W.KEY,KEY);
  assert.equal(W.clamp('nav',10,{insp:265},vp),160);assert.equal(W.clamp('nav',9999,{insp:265},vp),480);
  assert.equal(W.clamp('insp',9999,{nav:480},vp),Math.min(520,1280-360-12-480));
  assert.equal(W.limits('nav',{insp:520},{width:1000,height:800}).max,1000-360-12-520>160?1000-360-12-520:160,'nav never takes the canvas below its minimum width');
  assert.equal(W.clamp('film',5,{},vp),72);assert.equal(W.clamp('film',9999,{},{width:1280,height:1000}),420);assert.equal(W.clamp('film',9999,{},{width:1280,height:600}),600-346-6,'filmstrip leaves room for the canvas on short windows');
  assert.equal(W.limits('nav',{},{width:800,height:800}).max,480,'stacked layout ignores the inspector');
  const plain=v=>JSON.parse(JSON.stringify(v));
  assert.deepEqual(plain(W.sanitize('not json')),plain(W.defaults()));assert.deepEqual(plain(W.sanitize('[1]')),plain(W.defaults()));assert.deepEqual(plain(W.sanitize(null)),plain(W.defaults()));
  assert.deepEqual(plain(W.sanitize({nav:'wide',insp:600,film:-5,zoom:9999})),{v:1,nav:null,insp:520,film:72,zoom:300});
  assert.equal(W.clampZoom(1),25);assert.equal(W.clampZoom('x'),100);
  assert.equal(W.fitZoom(1000,300),Math.round(1600*300/9000*10)/10);assert.equal(W.fitZoom(1000,5000),100);assert.equal(W.fitZoom(0,0),100);
  assert(W.wheelFactor(-100)<=1.1&&W.wheelFactor(100)>=.9&&W.wheelFactor(-2)>1&&W.wheelFactor(2)<1&&W.wheelFactor(0)===1);
  assert.equal(W.pinchZoom(100,100,200),200);assert.equal(W.pinchZoom(100,100,1000),300);assert.equal(W.pinchZoom(100,100,1),25);
  const before={left:100,top:80,width:400,height:225},fr=W.anchorFraction(before,{x:300,y:190}),after={left:100,top:80,width:800,height:450},shift=W.anchorShift(fr,after,{x:300,y:190});
  assert.equal(fr.fx,.5);assert.ok(Math.abs(fr.fy-110/225)<1e-9);
  assert.deepEqual(plain(shift),{dx:200,dy:110},'doubling the page moves the scroller so the same page point stays under the cursor');
});

test('left navigation text is at least 13px and wraps instead of truncating',async()=>{
  const css=src('studio.css'),ui=await editor();try{
    const style=ui.w.document.createElement('style');style.textContent=css;ui.w.document.head.append(style);
    await ui.create();
    const size=sel=>parseFloat(ui.w.getComputedStyle(ui.$(sel)).fontSize);
    assert(size('.navigation .nav-item')>=13);assert(size('.navigation .category-name')>=14);assert(size('.navigation .section-label')>=14);
    const item=ui.w.getComputedStyle(ui.$('.navigation .nav-item'));assert.equal(item.whiteSpace,'normal');assert.notEqual(item.textOverflow,'ellipsis');assert(parseFloat(item.lineHeight)>=1.3*14||parseFloat(item.lineHeight)>=1.3);
    assert.equal(ui.$('[data-question="0,0"]').title,'Question 1 10 pts','tooltip carries the full label');
    const textStyle=ui.w.getComputedStyle(ui.$('[data-question="0,0"] .nav-item-text'));assert.equal(textStyle.whiteSpace,'normal');assert.notEqual(textStyle.textOverflow,'ellipsis');
    assert.equal(ui.$('[data-category-name="0"]').title,'Category 1');
  }finally{ui.dom.window.close();}
});

test('dividers: accessible separators resize panels by keyboard within limits, persist and leave project history alone',async()=>{
  const ui=await editor();try{
    await ui.create();
    const seps=[...ui.w.document.querySelectorAll('.workspace [role="separator"], .editor [role="separator"]')];
    assert.deepEqual(seps.map(s=>s.dataset.splitter).sort(),['film','insp','nav']);
    const nav=ui.$('[data-splitter="nav"]'),insp=ui.$('[data-splitter="insp"]'),film=ui.$('[data-splitter="film"]');
    assert.equal(nav.getAttribute('aria-orientation'),'vertical');assert.equal(insp.getAttribute('aria-orientation'),'vertical');assert.equal(film.getAttribute('aria-orientation'),'horizontal');
    for(const s of seps){assert(s.getAttribute('aria-label').length>5);assert.equal(s.tabIndex,0);assert(+s.getAttribute('aria-valuemin')<+s.getAttribute('aria-valuenow'));assert(+s.getAttribute('aria-valuenow')<=+s.getAttribute('aria-valuemax'));}
    assert(ui.$('.workspace').children[1]===nav&&ui.$('.workspace').children[3]===insp,'dividers sit between the panels');
    assert.equal(ui.$('.editor').querySelector('.splitter.h').nextElementSibling.className,'filmstrip');
    const undoDisabledBefore=ui.$('[data-action="undo"]').disabled;
    ui.key(nav,'ArrowRight');assert.equal(ui.css('--nav-w'),'256px');ui.key(nav,'ArrowRight',{shiftKey:true});assert.equal(ui.css('--nav-w'),'304px');ui.key(nav,'ArrowLeft');assert.equal(ui.css('--nav-w'),'288px');
    ui.key(ui.$('[data-splitter="nav"]'),'Home');assert.equal(ui.css('--nav-w'),'160px');ui.key(ui.$('[data-splitter="nav"]'),'End');
    const navMax=+ui.$('[data-splitter="nav"]').getAttribute('aria-valuemax');assert.equal(ui.css('--nav-w'),navMax+'px');assert.equal(navMax,480,'capped at the absolute maximum when the window is wide enough');
    ui.key(ui.$('[data-splitter="insp"]'),'ArrowLeft');assert(ui.css('--insp-w')==='281px'||+ui.css('--insp-w').slice(0,-2)<=265+16);
    ui.key(ui.$('[data-splitter="insp"]'),'End');assert(+ui.css('--insp-w').slice(0,-2)<=1280-360-12-navMax,'right panel cannot squeeze the canvas');
    ui.key(ui.$('[data-splitter="film"]'),'ArrowUp');assert.equal(ui.css('--film-h'),'120px');ui.key(ui.$('[data-splitter="film"]'),'ArrowDown',{shiftKey:true});assert.equal(ui.css('--film-h'),'72px');
    ui.key(ui.$('[data-splitter="film"]'),'End');assert.equal(ui.css('--film-h'),Math.min(420,800-346-6)+'px');ui.key(ui.$('[data-splitter="film"]'),'Home');assert.equal(ui.css('--film-h'),'72px');
    ui.key(ui.$('[data-splitter="film"]'),'x');assert.equal(ui.css('--film-h'),'72px','other keys are ignored');
    const saved=ui.stored();assert.equal(saved.v,1);assert.equal(saved.film,72);assert.equal(saved.nav,navMax);assert.equal(saved.zoom,100);
    assert.equal(ui.$('[data-action="undo"]').disabled,undoDisabledBefore,'panel resizing is not a project change');
    ui.$('[data-splitter="nav"]').dispatchEvent(new ui.w.MouseEvent('dblclick',{bubbles:true}));assert.equal(ui.css('--nav-w'),'');assert.equal(ui.stored().nav,null);
  }finally{ui.dom.window.close();}
});

test('dividers: pointer dragging maps pointer position to panel size and survives re-rendering',async()=>{
  const ui=await editor();try{
    await ui.create();
    ui.$('.workspace').getBoundingClientRect=()=>({left:0,top:73,right:1280,bottom:873,width:1280,height:800});
    ui.$('.editor').getBoundingClientRect=()=>({left:300,top:73,right:1015,bottom:800,width:715,height:727});
    ui.pointer('pointerdown',ui.$('[data-splitter="nav"]'),243,300);ui.pointer('pointermove',ui.w,343,300);assert.equal(ui.css('--nav-w'),'340px');
    assert.equal(ui.stored(),null,'nothing is written until the drag ends');ui.pointer('pointerup',ui.w,343,300);assert.equal(ui.stored().nav,340);
    ui.pointer('pointerdown',ui.$('[data-splitter="insp"]'),1000,300);ui.pointer('pointermove',ui.w,900,300);assert.equal(ui.css('--insp-w'),'377px');ui.pointer('pointerup',ui.w,900,300);
    ui.pointer('pointerdown',ui.$('[data-splitter="film"]'),500,700);ui.pointer('pointermove',ui.w,500,600);assert.equal(ui.css('--film-h'),'197px');ui.pointer('pointermove',ui.w,500,-4000);assert.equal(ui.css('--film-h'),String(Math.min(420,800-346-6))+'px');ui.pointer('pointerup',ui.w,500,0);
    ui.click('[data-action="add-intro"]');assert.equal(ui.css('--nav-w'),'340px','sizes survive a re-render');assert.equal(ui.$('[data-splitter="nav"]').getAttribute('aria-valuenow'),'340');
    ui.pointer('pointermove',ui.w,10,10);assert.equal(ui.css('--nav-w'),'340px','listeners are removed after the drag');
  }finally{ui.dom.window.close();}
});

test('workspace preferences load clamped, ignore corrupt data, reset cleanly and never enter exports',async()=>{
  const ui=await editor({prefs:{v:1,nav:9999,insp:50,film:300,zoom:150},width:900,height:700});try{
    await ui.create();
    assert.equal(ui.css('--nav-w'),'480px'.replace('480',String(Math.min(480,900-360-12-220))),'stored widths are clamped to the current window');
    assert.equal(ui.css('--insp-w'),'220px');assert.equal(ui.css('--film-h'),String(Math.min(300,700-346-6))+'px');
    assert.equal(ui.$('#stage-wrap').style.width,'150%');assert.equal(ui.$('#zoom-label').textContent,'150%');
    ui.click('[data-action="preview"]');const html=ui.$('#preview-frame').srcdoc;ui.click('#close-modal');
    for(const needle of ['quizzard-wall.workspace','--nav-w','--film-h','"zoom":150','splitter'])assert(!html.includes(needle),'export must not contain '+needle);
    assert.equal(ui.$('[data-action="undo"]').disabled,true,'stored preferences are not project history');
    ui.click('[data-workspace="reset"]');
    assert.equal(ui.stored(),null);assert.equal(ui.css('--nav-w'),'');assert.equal(ui.css('--insp-w'),'');assert.equal(ui.css('--film-h'),'');assert.equal(ui.$('#stage-wrap').style.width,'100%');assert.equal(ui.$('#zoom-label').textContent,'100%');
  }finally{ui.dom.window.close();}
  const corrupt=await editor({prefs:'{broken'});try{await corrupt.create();assert.equal(corrupt.$('#stage-wrap').style.width,'100%');assert.equal(corrupt.css('--nav-w'),'');}finally{corrupt.dom.window.close();}
});

test('zoom: buttons, Fit to area and Ctrl+wheel respect bounds and persist; plain wheel is left to the browser',async()=>{
  const ui=await editor();try{
    await ui.create();
    ui.click('[data-action="zoom-in"]');assert.equal(ui.$('#stage-wrap').style.width,'110%');ui.click('[data-action="zoom-out"]');ui.click('[data-action="zoom-out"]');assert.equal(ui.$('#zoom-label').textContent,'90%');
    for(let i=0;i<40;i++)ui.click('[data-action="zoom-in"]');assert.equal(ui.$('#stage-wrap').style.width,'300%');
    for(let i=0;i<60;i++)ui.click('[data-action="zoom-out"]');assert.equal(ui.$('#stage-wrap').style.width,'25%');
    await tick(250);assert.equal(ui.stored().zoom,25);
    ui.fakeLayout();
    const plain=new ui.w.WheelEvent('wheel',{deltaY:-100,bubbles:true,cancelable:true,clientX:300,clientY:200});ui.$('.canvas-area').dispatchEvent(plain);assert.equal(plain.defaultPrevented,false);assert.equal(ui.$('#stage-wrap').style.width,'25%');
    const pinch=new ui.w.WheelEvent('wheel',{deltaY:-100,ctrlKey:true,bubbles:true,cancelable:true,clientX:300,clientY:200});ui.$('.canvas-area').dispatchEvent(pinch);assert.equal(pinch.defaultPrevented,true);assert.equal(ui.$('#stage-wrap').style.width,'27.5%');
    for(let i=0;i<200;i++)ui.$('.canvas-area').dispatchEvent(new ui.w.WheelEvent('wheel',{deltaY:-500,ctrlKey:true,bubbles:true,cancelable:true,clientX:300,clientY:200}));assert.equal(ui.$('#stage-wrap').style.width,'300%');
    for(let i=0;i<200;i++)ui.$('.canvas-area').dispatchEvent(new ui.w.WheelEvent('wheel',{deltaY:500,ctrlKey:true,bubbles:true,cancelable:true,clientX:300,clientY:200}));assert.equal(ui.$('#stage-wrap').style.width,'25%');
    // Fit: 1060x600 area with 35/30px padding (set via computed style) → available 1000x530.
    const style=ui.w.document.createElement('style');style.textContent='.canvas-area{padding:35px 30px}';ui.w.document.head.append(style);
    ui.click('[data-workspace="fit"]');assert.equal(ui.$('#stage-wrap').style.width,String(Math.round(1600*530/(9*1000)*10)/10)+'%');assert.equal(ui.$('.canvas-area').scrollLeft,0);
    await tick(250);assert.equal(ui.stored().zoom,94.2);
  }finally{ui.dom.window.close();}
});

test('wheel zoom keeps the page point under the pointer fixed (focal point)',async()=>{
  const ui=await editor();try{
    await ui.create();const {area,wrap,rect}=ui.fakeLayout();
    ui.click('[data-action="zoom-in"]');ui.click('[data-action="zoom-in"]');ui.click('[data-action="zoom-in"]');ui.click('[data-action="zoom-in"]');ui.click('[data-action="zoom-in"]');// 150%: overflows the 1000px area
    ui.fakeLayout();area.scrollLeft=120;area.scrollTop=40;
    const focal={x:420,y:260},frac=()=>{const r=rect();return {fx:(focal.x-r.left)/r.width,fy:(focal.y-r.top)/r.height};};
    const f0=frac();
    ui.$('.canvas-area').dispatchEvent(new ui.w.WheelEvent('wheel',{deltaY:-50,ctrlKey:true,bubbles:true,cancelable:true,clientX:focal.x,clientY:focal.y}));
    assert(parseFloat(wrap.style.width)>150);const f1=frac();assert.ok(Math.abs(f1.fx-f0.fx)<1e-6&&Math.abs(f1.fy-f0.fy)<1e-6,'same page point stays under the cursor after zooming in');
    ui.$('.canvas-area').dispatchEvent(new ui.w.WheelEvent('wheel',{deltaY:80,ctrlKey:true,bubbles:true,cancelable:true,clientX:focal.x,clientY:focal.y}));
    const f2=frac();assert.ok(Math.abs(f2.fx-f0.fx)<1e-6&&Math.abs(f2.fy-f0.fy)<1e-6,'and after zooming out');
    // scroll position is restored after an unrelated re-render of the same page
    const left=area.scrollLeft,top=area.scrollTop;ui.click('[data-add="shape"]');assert.equal(ui.$('.canvas-area').scrollLeft,left);assert.equal(ui.$('.canvas-area').scrollTop,top);
  }finally{ui.dom.window.close();}
});

test('touch: two-finger pinch zooms around the midpoint, cancels any element drag, and one finger pans empty canvas',async()=>{
  const ui=await editor();try{
    await ui.create();ui.click('[data-add="shape"]');
    const {area,wrap,rect}=ui.fakeLayout();const el=ui.$('#stage-wrap .selected'),shapeBefore={x:ui.$('[data-prop="x"]').value,y:ui.$('[data-prop="y"]').value,w:ui.$('[data-prop="w"]').value};
    const touch=(type,target,id,x,y,primary)=>ui.pointer(type,target,x,y,{pointerType:'touch',pointerId:id,isPrimary:primary});
    const undoBefore=ui.$('[data-action="undo"]').disabled;
    // finger 1 lands on the shape and starts dragging it
    touch('pointerdown',el,1,400,250,true);touch('pointermove',ui.w,1,430,270,true);
    // finger 2 lands elsewhere: the drag is rolled back and a pinch begins
    touch('pointerdown',ui.$('#stage-wrap .slide-canvas'),2,600,250,false);
    const f0=(()=>{const r=rect(),m={x:500,y:250};return {fx:(m.x-r.left)/r.width,fy:(m.y-r.top)/r.height};})();
    touch('pointermove',ui.w,2,800,250,false);// distance 200 -> 370/…: initial distance was |430-600|=170 (finger 1 had moved)
    const z=parseFloat(ui.$('#stage-wrap').style.width);assert.ok(Math.abs(z-100*(Math.hypot(800-430,250-270)/Math.hypot(600-430,250-270)))<.2,'zoom follows the finger distance ratio');
    const r1=rect(),mid={x:(430+800)/2,y:(270+250)/2},fr=((mid.x-r1.left)/r1.width);assert.ok(fr>0,'midpoint stays over the page');
    for(const k of ['x','y','w'])assert.equal(ui.$('[data-prop="'+k+'"]').value,shapeBefore[k],'the element did not move during the gesture ('+k+')');
    touch('pointerup',ui.w,2,800,250,false);touch('pointerup',ui.w,1,430,270,true);
    assert.equal(ui.$('[data-action="undo"]').disabled,undoBefore,'the cancelled drag left no undo entry');
    await tick(250);assert.equal(ui.stored().zoom,z);
    // a stray pointermove after the gesture does nothing
    touch('pointermove',ui.w,1,100,100,true);for(const k of ['x','y','w'])assert.equal(ui.$('[data-prop="'+k+'"]').value,shapeBefore[k]);
    // pinch bounds
    touch('pointerdown',ui.$('#stage-wrap .slide-canvas'),5,300,300,true);touch('pointerdown',ui.$('#stage-wrap .slide-canvas'),6,301,300,false);touch('pointermove',ui.w,6,1301,300,false);assert.equal(ui.$('#stage-wrap').style.width,'300%');
    touch('pointermove',ui.w,6,300.001,300,false);assert.equal(ui.$('#stage-wrap').style.width,'25%');touch('pointerup',ui.w,6,0,0,false);touch('pointerup',ui.w,5,0,0,true);
    // one-finger pan on empty canvas scrolls instead of selecting or moving anything
    ui.click('[data-action="zoom-in"]');for(let i=0;i<8;i++)ui.click('[data-action="zoom-in"]');
    const a2=ui.$('.canvas-area');a2.scrollLeft=200;a2.scrollTop=100;
    touch('pointerdown',ui.$('#stage-wrap .slide-canvas'),9,500,500,true);touch('pointermove',ui.w,9,450,470,true);assert.equal(a2.scrollLeft,250);assert.equal(a2.scrollTop,130);touch('pointerup',ui.w,9,450,470,true);
    // mouse input is untouched by the gesture layer
    ui.pointer('pointermove',ui.w,0,0);assert.equal(a2.scrollLeft,250);
  }finally{ui.dom.window.close();}
});

test('element drag and resize use the live canvas rectangle at non-default zoom and after panel changes',async()=>{
  const ui=await editor();try{
    await ui.create();ui.click('[data-add="shape"]');
    const canvas=()=>ui.$('#stage-wrap .slide-canvas'),mock=(w)=>{canvas().getBoundingClientRect=()=>({width:w,height:w*9/16,left:0,top:0});};
    ui.click('[data-action="zoom-in"]');ui.click('[data-action="zoom-in"]');ui.click('[data-action="zoom-in"]');ui.click('[data-action="zoom-in"]');ui.click('[data-action="zoom-in"]');// 150%
    assert.equal(ui.$('#stage-wrap').style.width,'150%');
    const x0=+ui.$('[data-prop="x"]').value,y0=+ui.$('[data-prop="y"]').value;
    mock(1500);ui.pointer('pointerdown',ui.$('#stage-wrap .selected'),500,300);ui.pointer('pointermove',ui.w,650,300+84.375);ui.pointer('pointerup',ui.w,650,384.375);
    assert.equal(+ui.$('[data-prop="x"]').value,x0+10,'150px on a 1500px canvas is 10%');assert.equal(+ui.$('[data-prop="y"]').value,y0+10);
    // the divider moves during a drag (canvas narrows to 750px): remaining movement is measured against the new width
    mock(1500);ui.pointer('pointerdown',ui.$('#stage-wrap .selected'),500,300);ui.pointer('pointermove',ui.w,575,300);const c=canvas();c.getBoundingClientRect=()=>({width:750,height:421.875,left:0,top:0});ui.pointer('pointermove',ui.w,575,300);
    ui.pointer('pointerup',ui.w,575,300);assert.equal(+ui.$('[data-prop="x"]').value,x0+10+10,'drag is recomputed from the current rectangle');
    // resize handle at 50% zoom
    for(let i=0;i<10;i++)ui.click('[data-action="zoom-out"]');assert.equal(ui.$('#stage-wrap').style.width,'50%');
    mock(500);const w0=+ui.$('[data-prop="w"]').value;ui.pointer('pointerdown',ui.$('#stage-wrap .resize-handle'),0,0);ui.pointer('pointermove',ui.w,50,0);ui.pointer('pointerup',ui.w,50,0);assert.equal(+ui.$('[data-prop="w"]').value,w0+10);
    ui.click('[data-action="undo"]');ui.pointer('pointerdown',[...ui.w.document.querySelectorAll('#stage-wrap [data-element]')].at(-1),0,0);ui.pointer('pointerup',ui.w,0,0);assert.equal(+ui.$('[data-prop="w"]').value,w0,'each drag is one undoable change');
    assert.equal(ui.errors.length,0,ui.errors.map(e=>e.message).join('\n'));
  }finally{ui.dom.window.close();}
});
