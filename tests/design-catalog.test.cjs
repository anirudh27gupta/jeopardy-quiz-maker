const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const {JSDOM,VirtualConsole}=require('jsdom');
const {IDBFactory}=require('fake-indexeddb');

const root=path.resolve(__dirname,'..');
const read=f=>fs.readFileSync(path.join(root,f),'utf8');

function loadFontData(){
  const fontsDir=path.join(root,'src/fonts');
  const manifest=JSON.parse(fs.readFileSync(path.join(fontsDir,'manifest.json'),'utf8'));
  const data={};
  for(const entry of manifest){
    for(const file of Object.values(entry.files)){
      data[file]=fs.readFileSync(path.join(fontsDir,file)).toString('base64');
    }
  }
  return {manifest,data,fontsDir};
}

function sandbox(fontData){
  const rootEl={innerHTML:'',style:{}},memory={};
  const ctx={
    structuredClone,Date,Math,console,
    STUDIO_FONT_DATA:fontData,
    document:{getElementById:()=>rootEl,documentElement:{}},
    localStorage:{getItem:k=>memory[k]||null,setItem:(k,v)=>memory[k]=v},
    confirm:()=>true
  };
  vm.createContext(ctx);
  vm.runInContext(read('src/model.js')+'\n'+read('src/player.js')+'\nglobalThis.api={Studio,runQuiz,exportQuiz};',ctx);
  return {...ctx.api,ctx,rootEl,memory};
}

function luminance(hex){
  const rgb=[1,3,5].map(i=>parseInt(hex.slice(i,i+2),16)/255).map(c=>c<=0.03928?c/12.92:Math.pow((c+0.055)/1.055,2.4));
  return 0.2126*rgb[0]+0.7152*rgb[1]+0.0722*rgb[2];
}
function contrast(a,b){
  const la=luminance(a),lb=luminance(b);
  return (Math.max(la,lb)+0.05)/(Math.min(la,lb)+0.05);
}

test('branding uses Quizzard\'z Wall while preserving storage keys and quiz titles',()=>{
  const html=read('src/index.html');
  assert.match(html,/<title>Quizzard'z Wall/);
  const app=read('src/app.js');
  assert.match(app,/Quizzard\\'z Wall/);
  assert.match(app,/quiz-studio-library/);
  assert.match(read('src/player.js'),/quiz-studio-play-v3-/);
  assert.match(read('scripts/server.cjs'),/Quizzard'z Wall/);
  assert.match(read('README.md'),/^# Quizzard'z Wall/);
  const {Studio}=sandbox();
  assert.equal(Studio.create({}).title,'Untitled quiz');
});

test('bundled fonts have valid WOFF2 files, SIL OFL licenses, and catalog parity',()=>{
  const {manifest,fontsDir}=loadFontData();
  const {Studio}=sandbox();
  assert.ok(manifest.length>=8,'expected at least 8 bundled font families');
  assert.equal(manifest.length,Studio.fontCatalog.length);
  const categories=new Set(manifest.map(m=>m.category));
  for(const required of ['serif','sans','display','mono'])assert.ok(categories.has(required),`missing font category ${required}`);
  for(const entry of manifest){
    const meta=Studio.fontCatalog.find(f=>f.family===entry.family);
    assert.ok(meta,`Studio.fontCatalog missing ${entry.family}`);
    assert.ok(Studio.fonts.includes(entry.family),`Studio.fonts missing ${entry.family}`);
    assert.deepEqual([...meta.weights],entry.weights);
    for(const [w,file] of Object.entries(entry.files)){
      const buf=fs.readFileSync(path.join(fontsDir,file));
      assert.equal(buf.subarray(0,4).toString('ascii'),'wOF2',`${file} is not valid WOFF2`);
      assert.equal(meta.files[w],file);
    }
    const licPath=path.join(fontsDir,entry.licenseFile);
    assert.ok(fs.existsSync(licPath),`missing license file ${entry.licenseFile}`);
    const lic=fs.readFileSync(licPath,'utf8');
    assert.match(lic,/SIL Open Font License/i);
  }
  for(const legacy of ['Arial','Georgia','Verdana','Trebuchet MS','Times New Roman','Courier New','Impact','Palatino Linotype','Tahoma','Lucida Console']){
    assert.ok(Studio.fonts.includes(legacy),`legacy font missing: ${legacy}`);
  }
});

test('normalize retains bundled fonts and falls back cleanly for unknown fonts',()=>{
  const {Studio}=sandbox();
  const p=Studio.create({n:1,x:1,themeId:'botanical'});
  p.wall.font='JetBrains Mono';
  p.cats[0].qs[0].q[0].elements.find(e=>e.type==='text').font='Playfair Display';
  p.cats[0].qs[0].a[0].elements.find(e=>e.type==='text').font='Not A Real Font';
  const norm=Studio.normalize(p);
  assert.equal(norm.wall.font,'JetBrains Mono');
  assert.equal(norm.cats[0].qs[0].q[0].elements.find(e=>e.type==='text').font,'Playfair Display');
  assert.equal(norm.cats[0].qs[0].a[0].elements.find(e=>e.type==='text').font,'Arial');
  assert.match(Studio.fontFamilyCSS('Playfair Display'),/Georgia,serif/);
  assert.match(Studio.fontFamilyCSS('JetBrains Mono'),/monospace/);
  assert.match(Studio.fontFamilyCSS('Bebas Neue'),/Impact,Arial,sans-serif/);
});

test('themes catalog provides 16+ distinct coordinated themes with legible contrast',()=>{
  const {Studio}=sandbox();
  assert.ok(Studio.themes.length>=16,`expected >=16 themes, got ${Studio.themes.length}`);
  const oldIds=['afterhours','electric','editorial','ocean','pop','mono','terracotta','arcade'];
  for(const id of oldIds)assert.ok(Studio.themes.some(t=>t.id===id),`missing legacy theme ${id}`);
  assert.equal(new Set(Studio.themes.map(t=>t.id)).size,Studio.themes.length,'duplicate theme ids');
  const seenPalettes=new Set();
  for(const t of Studio.themes){
    const key=[t.bg,t.surface,t.accent,t.ink].join('|');
    assert.ok(!seenPalettes.has(key),`duplicate palette for ${t.id}`);
    seenPalettes.add(key);
    assert.ok(contrast(t.ink,t.bg)>=4.5,`low ink/bg contrast on ${t.id}: ${contrast(t.ink,t.bg).toFixed(2)}`);
    assert.ok(contrast(t.accent,t.bg)>=4.5,`low accent/bg contrast on ${t.id}: ${contrast(t.accent,t.bg).toFixed(2)}`);
    const p=Studio.create({title:'Night Quiz',n:2,x:2,themeId:t.id});
    assert.equal(p.intro.length,2);
    assert.ok(p.safety.elements.some(e=>e.role==='title'&&/reveal/i.test(e.text)));
    assert.ok(p.cats[0].qs[0].q[0].elements.some(e=>e.type==='text'));
    assert.ok(p.cats[0].qs[0].a[0].elements.some(e=>e.type==='text'));
    assert.equal(p.wall.background,t.bg);
    assert.equal(p.wall.font,t.font);
    assert.ok(Studio.fonts.includes(t.font));
  }
});

test('all 12 layouts create editable elements and preserve coordinated safety wording',()=>{
  const {Studio}=sandbox();
  assert.ok(Studio.layouts.length>=12,`expected >=12 layouts, got ${Studio.layouts.length}`);
  for(const id of ['spotlight','split','editorial','cards','image','blank']){
    assert.ok(Studio.layouts.some(l=>l.id===id),`missing legacy layout ${id}`);
  }
  const t=Studio.theme('sunburst');
  for(const layout of Studio.layouts){
    for(const kind of ['intro','rules','question','answer','safety']){
      const s=Studio.slide(t,kind,layout.id);
      if(layout.id==='blank'){
        assert.equal(s.elements.length,0);
        continue;
      }
      assert.ok(s.elements.some(e=>e.role==='eyebrow'||e.role==='on-accent'),`${layout.id}/${kind} missing eyebrow`);
      const titleEl=s.elements.find(e=>e.role==='title');
      assert.ok(titleEl,`${layout.id}/${kind} missing title`);
      if(kind==='safety')assert.match(titleEl.text,/reveal/i);
      for(const e of s.elements)assert.ok(['text','shape','image','audio','video'].includes(e.type));
    }
  }
});

test('applyTheme preserves content and geometry across new themes including on-accent roles',()=>{
  const {Studio}=sandbox();
  const p=Studio.create({n:1,x:1,themeId:'sunburst'}); // uses poster layout with on-accent text
  const custom='Keep this exact question';
  p.cats[0].qs[0].q[0].elements.find(e=>e.role==='title').text=custom;
  p.safety.elements.find(e=>e.role==='title').text='Hold for discussion before reveal';
  const before=Studio.allSlides(p).map(s=>s.elements.map(e=>[e.x,e.y,e.w,e.h,e.text]));
  Studio.applyTheme(p,'cobalt');
  const after=Studio.allSlides(p).map(s=>s.elements.map(e=>[e.x,e.y,e.w,e.h,e.text]));
  assert.deepEqual(after,before);
  assert.equal(p.cats[0].qs[0].q[0].elements.find(e=>e.role==='title').text,custom);
  assert.equal(p.themeId,'cobalt');
  assert.equal(p.wall.font,'Bebas Neue');
  const onAccent=p.intro[0].elements.find(e=>e.role==='on-accent');
  assert.ok(onAccent);
  assert.equal(onAccent.color,Studio.theme('cobalt').bg);
});

test('offline export embeds only used bundled fonts and weights with no external requests',()=>{
  const {data}=loadFontData();
  const {Studio,exportQuiz}=sandbox(data);

  // Legacy system-font-only quiz should embed zero font-face blocks
  const sysQuiz=Studio.create({n:1,x:1,themeId:'afterhours'});
  assert.equal(Studio.embeddedFontCSS(sysQuiz,data),'');
  const sysHtml=exportQuiz(sysQuiz,false,data);
  assert.ok(!/@font-face/.test(sysHtml));

  // Bundled font quiz with specific weight usage:
  // wall uses DM Sans (400 & 700), one slide uses Fraunces bold ONLY (700), one uses Bebas Neue (400 only)
  const p=Studio.create({n:1,x:1,themeId:'afterhours'});
  p.wall.font='DM Sans';
  for(const s of Studio.allSlides(p))for(const e of s.elements)if(e.type==='text'){e.font='Arial';e.bold=false;}
  p.intro[0].elements.find(e=>e.role==='title').font='Fraunces';
  p.intro[0].elements.find(e=>e.role==='title').bold=true;
  p.cats[0].qs[0].q[0].elements.find(e=>e.role==='title').font='Bebas Neue';
  p.cats[0].qs[0].q[0].elements.find(e=>e.role==='title').bold=true; // single-weight font maps to 400

  assert.deepEqual(JSON.parse(JSON.stringify(Studio.collectUsedFonts(p))),{
    'Bebas Neue':[400],
    'DM Sans':[400,700],
    'Fraunces':[700]
  });

  const html=exportQuiz(p,false,data);
  assert.ok(!/<link|@import|https?:\/\/fonts\./i.test(html));
  const faces=[...html.matchAll(/@font-face\{([^}]+)\}/g)].map(m=>m[1]);
  assert.equal(faces.length,4,'expected exactly 4 @font-face rules');
  assert.ok(faces.some(f=>/Fraunces/.test(f)&&/font-weight:700/.test(f)&&/data:font\/woff2;base64,/.test(f)));
  assert.ok(!faces.some(f=>/Fraunces/.test(f)&&/font-weight:400/.test(f)),'unused Fraunces 400 must not be embedded');
  assert.ok(faces.some(f=>/Bebas Neue/.test(f)&&/font-weight:400/.test(f)));
  assert.ok(faces.some(f=>/DM Sans/.test(f)&&/font-weight:400/.test(f)));
  assert.ok(faces.some(f=>/DM Sans/.test(f)&&/font-weight:700/.test(f)));
  assert.ok(!faces.some(f=>/Playfair|Lora|Space Grotesk|Bricolage|Righteous|JetBrains|Plus Jakarta/.test(f)),'unused fonts must not be embedded');
  // Fallback stacks remain present in rendered HTML/player script
  assert.match(html,/Impact,Arial,sans-serif/);
  assert.match(html,/Georgia,serif/);
  const script=html.match(/<script>([\s\S]*)<\/script>/)[1];
  const rootNode={style:{},innerHTML:''};
  vm.runInNewContext(script,{document:{getElementById:()=>rootNode},localStorage:{getItem:()=>null},confirm:()=>true});
  assert.match(rootNode.innerHTML,/Fraunces/);
});

test('editor UI displays Quizzard\'z Wall, all themes, catalog-driven layouts and all fonts',async()=>{
  const code=['model.js','player.js','app.js'].map(f=>read('src/'+f)).join('\n');
  const errors=[],virtualConsole=new VirtualConsole();virtualConsole.on('jsdomError',e=>errors.push(e));
  const dom=new JSDOM('<div id="app"></div><div id="toast"></div><input id="file-input" type="file">',{url:'http://studio.test',runScripts:'outside-only',pretendToBeVisual:true,virtualConsole});
  const w=dom.window;w.structuredClone=structuredClone;w.indexedDB=new IDBFactory();w.confirm=()=>true;
  w.HTMLDialogElement.prototype.showModal=function(){this.setAttribute('open','');};
  w.HTMLDialogElement.prototype.close=function(){this.removeAttribute('open');this.dispatchEvent(new w.Event('close'));};
  try{
    w.eval(code);
    for(let i=0;i<150&&!w.document.querySelector('[data-action="create"]');i++)await new Promise(r=>setTimeout(r,20));
    assert.match(w.document.querySelector('.brand').textContent,/Quizzard'z Wall/);
    assert.equal(w.document.querySelectorAll('[data-start-theme]').length,18);
    assert.match(w.document.body.textContent,/18 complete presentation themes/);
    w.document.querySelector('[data-action="create"]').click();
    w.document.querySelector('#setup-form').dispatchEvent(new w.Event('submit',{bubbles:true,cancelable:true}));
    for(let i=0;i<150&&!w.document.querySelector('[data-action="layouts"]');i++)await new Promise(r=>setTimeout(r,20));
    w.document.querySelector('[data-action="layouts"]').click();
    assert.equal(w.document.querySelectorAll('[data-layout]').length,12);
    w.document.querySelector('#close-modal').click();
    w.document.querySelector('[data-action="wall"]').click();
    const fontOptions=[...w.document.querySelectorAll('[data-prop="font"] option')].map(o=>o.value);
    assert.ok(fontOptions.includes('Fraunces'));
    assert.ok(fontOptions.includes('JetBrains Mono'));
    assert.ok(fontOptions.includes('Bebas Neue'));
    assert.equal(fontOptions.length,20);
    assert.equal(errors.length,0,errors.map(e=>e.message).join('\n'));
  }finally{w.close();}
});

test('old v1/v2 projects still render and export with new renderer',()=>{
  const {data}=loadFontData();
  const {Studio,exportQuiz}=sandbox(data);
  const legacy={title:'Retro Night',scores:[10],cats:[{name:'History',qs:[{q:[{type:'text',text:'Legacy Q',theme:0}],a:[{type:'text',text:'Legacy A',theme:1}]}]}]};
  const p=Studio.normalize(legacy);
  const html=exportQuiz(p,false,data);
  assert.match(html,/Legacy Q/);
  assert.match(html,/Legacy A/);
  assert.ok(!/@font-face/.test(html));
});
