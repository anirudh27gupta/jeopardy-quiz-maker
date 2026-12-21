const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const {JSDOM,VirtualConsole}=require('jsdom');
const {IDBFactory}=require('fake-indexeddb');
const read=f=>fs.readFileSync(path.join(__dirname,'../src',f),'utf8');
const KEY=p=>'quiz-studio-play-v3-'+p.id;
function sandbox(memory={}){
  const root={innerHTML:'',style:{}},ctx={structuredClone,Date,Math,console,document:{getElementById:()=>root,documentElement:{}},localStorage:{getItem:k=>memory[k]??null,setItem:(k,v)=>{memory[k]=v;}},confirm:()=>true};
  vm.createContext(ctx);vm.runInContext(read('model.js')+read('player.js')+'\nglobalThis.api={Studio,runQuiz,exportQuiz,scoreSummary,presentationData};',ctx);
  const api=ctx.api,click=dataset=>root.onclick({target:{closest:()=>({dataset,disabled:false})}});
  const key=(e,target)=>{let prevented=false;ctx.document.onkeydown({target:target||{closest:()=>null,tagName:'BODY'},preventDefault(){prevented=true;},...e});return prevented;};
  const play=(p,preview=false)=>api.runQuiz(p,api.Studio.renderSlide,preview);
  return {...api,ctx,root,memory,click,key,play};
}
const plain=v=>JSON.parse(JSON.stringify(v));
const tile=(html,i)=>{const a=html.indexOf('data-category="'+i+'"'),b=html.indexOf('</button>',a);return html.slice(a,b);};
const chips=(html,i)=>[...tile(html,i).matchAll(/<i>([^<]*)<\/i>/g)].map(m=>m[1]);
const counter=html=>+/(\d+) \/ \d+<small>/.exec(html)[1];
const buttonOf=(html,action)=>new RegExp('<button data-action="'+action+'"([^>]*)>').exec(html);
const enabled=(html,action)=>{const m=buttonOf(html,action);return !!m&&!/disabled/.test(m[1]);};
function quiz(S,{n=2,scores,intro=false}={}){const p=S.Studio.create({n,x:scores.length,scores});if(!intro)p.intro=[];return p;}

test('wall tiles show unplayed scores, aggregate repeats and mark finished categories; every progress change updates them',()=>{
  const S=sandbox(),p=quiz(S,{scores:[10,10,20]});S.play(p);
  assert.deepEqual(chips(S.root.innerHTML,0),['10 × 2','20 × 1']);assert.deepEqual(chips(S.root.innerHTML,1),['10 × 2','20 × 1']);
  assert.match(S.root.innerHTML,/Unplayed scores: /);
  S.click({category:'0'});S.click({score:'0'});S.click({action:'wall'});
  assert.deepEqual(chips(S.root.innerHTML,0),['10','20'],'with no repeats left the scores are listed plainly');assert.deepEqual(chips(S.root.innerHTML,1),['10 × 2','20 × 1'],'other categories are unaffected');
  S.click({category:'0'});S.click({score:'1'});S.click({action:'wall'});S.click({category:'0'});S.click({score:'2'});S.click({action:'wall'});
  assert.deepEqual(chips(S.root.innerHTML,0),['No questions remaining']);assert.match(tile(S.root.innerHTML,0),/tile-scores done/);assert.match(tile(S.root.innerHTML,0),/Complete · reopen/);
  S.click({action:'undo'});assert.deepEqual(chips(S.root.innerHTML,0),['20']);S.click({action:'redo'});assert.deepEqual(chips(S.root.innerHTML,0),['No questions remaining']);
  S.click({action:'undo'});S.click({action:'undo'});assert.deepEqual(chips(S.root.innerHTML,0),['10','20']);
  S.click({action:'redo'});S.click({action:'redo'});S.click({category:'0'});S.click({score:'0'});S.click({action:'wall'});
  assert.deepEqual(chips(S.root.innerHTML,0),['No questions remaining'],'reopening a played question keeps it played');
  S.click({action:'reset'});assert.deepEqual(chips(S.root.innerHTML,0),['10 × 2','20 × 1']);assert.equal(counter(S.root.innerHTML),0);
  S.click({action:'undo'});assert.deepEqual(chips(S.root.innerHTML,0),['No questions remaining'],'reset can be undone');
});

test('badges cover equal scores and 1, 3 and 10 questions per category',()=>{
  const S=sandbox();
  let p=quiz(S,{n:1,scores:[10,10,10]});S.play(p);assert.deepEqual(chips(S.root.innerHTML,0),['10 × 3']);
  p=quiz(S,{n:1,scores:[40]});S.play(p);assert.deepEqual(chips(S.root.innerHTML,0),['40']);
  const ten=[...Array(10)].map((_,i)=>(i+1)*100);p=quiz(S,{n:1,scores:ten});S.play(p);assert.deepEqual(chips(S.root.innerHTML,0),ten.map(String));
  const dupes=[5,5,5,5,5,5,5,5,5,7];p=quiz(S,{n:1,scores:dupes});S.play(p);assert.deepEqual(chips(S.root.innerHTML,0),['5 × 9','7 × 1']);
  const s=S.scoreSummary([1,2,2],[true,false,false]);assert.deepEqual(plain(s.tally),[{value:2,count:2}]);assert.equal(s.text,'2 × 2');assert.equal(s.empty,false);
  assert.equal(S.scoreSummary([1,2],[true,true]).empty,true);assert.equal(S.scoreSummary([]).empty,true);
  assert.match(S.scoreSummary(['<b>'],[]).html,/&lt;b&gt;/,'values are escaped');
});

test('score selection fills the screen with an adaptive grid for 3 and 10 questions; a single score skips selection',()=>{
  const S=sandbox(),vars=html=>{const m=/data-count="(\d+)" style="--cols:(\d+);--rows:(\d+);--cols-s:(\d+);--rows-s:(\d+)"/.exec(html);return m&&m.slice(1).map(Number);};
  const check=(scores,expected)=>{const p=quiz(S,{n:1,scores});S.play(p);S.click({category:'0'});const html=S.root.innerHTML;assert.match(html,/CHOOSE YOUR CHALLENGE/);assert.equal((html.match(/data-score="/g)||[]).length,scores.length);assert.deepEqual(vars(html),expected);const [,cols,rows]=vars(html);assert(cols*rows>=scores.length&&(rows-1)*cols<scores.length,'no empty trailing rows');};
  check([10,20,30],[3,3,1,1,3]);check([...Array(10)].map((_,i)=>i+1),[10,5,2,2,5]);check([1,2,3,4],[4,2,2,2,2]);check([...Array(7)].map((_,i)=>i+1),[7,4,2,2,4]);
  const one=quiz(S,{n:1,scores:[25]});S.play(one);S.click({category:'0'});assert.match(S.root.innerHTML,/THE QUESTION/,'a single score opens the question directly');
  const html=S.exportQuiz(quiz(S,{scores:[1,2,3]}));
  assert.match(html,/\.score-grid\{[^}]*flex:1[^}]*grid-template-columns:repeat\(var\(--c\),minmax\(0,1fr\)\)[^}]*min-height:max\(260px,calc\(100dvh - 300px\)\)/);
  assert.match(html,/@media\(max-width:650px\),\(max-aspect-ratio:1\/1\)\{\.score-grid\{--c:var\(--cols-s\);--r:var\(--rows-s\)\}\}/,'small and portrait screens switch to fewer columns');
  assert.match(html,/\.score-tile strong\{font-size:clamp\(34px/);assert(!/\.score-tile\{padding:60px/.test(html));
  assert.match(html,/\.play-header\{/,'header styles remain');
});

test('redo mirrors undo; a new change clears redo; reset joins the same history',()=>{
  const S=sandbox(),p=quiz(S,{n:1,scores:[10,20,30]});S.play(p);
  assert.equal(enabled(S.root.innerHTML,'undo'),false);assert.equal(enabled(S.root.innerHTML,'redo'),false);
  for(const i of [0,1]){S.click({category:'0'});S.click({score:String(i)});S.click({action:'wall'});}
  assert.equal(counter(S.root.innerHTML),2);S.click({action:'undo'});assert.equal(counter(S.root.innerHTML),1);assert.equal(enabled(S.root.innerHTML,'redo'),true);
  S.click({action:'redo'});assert.equal(counter(S.root.innerHTML),2);assert.equal(enabled(S.root.innerHTML,'redo'),false);
  S.click({action:'undo'});S.click({action:'undo'});assert.equal(counter(S.root.innerHTML),0);assert.equal(enabled(S.root.innerHTML,'undo'),false);
  S.click({category:'0'});S.click({score:'2'});S.click({action:'wall'});assert.equal(enabled(S.root.innerHTML,'redo'),false,'opening a question discards redo');assert.equal(counter(S.root.innerHTML),1);
  S.click({action:'reset'});assert.equal(counter(S.root.innerHTML),0);assert.equal(enabled(S.root.innerHTML,'undo'),true);
  S.click({action:'undo'});assert.equal(counter(S.root.innerHTML),1);assert.equal(enabled(S.root.innerHTML,'redo'),true);
  S.click({action:'redo'});assert.equal(counter(S.root.innerHTML),0);S.click({action:'undo'});S.click({action:'undo'});assert.equal(counter(S.root.innerHTML),0,'undo after restoring a reset continues down the older history');
  S.click({action:'reset'});assert.equal(enabled(S.root.innerHTML,'undo'),false,'resetting an empty board records nothing');
  const declined=sandbox();declined.ctx.confirm=()=>false;declined.play(quiz(declined,{n:1,scores:[1,2]}));declined.click({category:'0'});declined.click({score:'0'});declined.click({action:'wall'});declined.click({action:'reset'});assert.equal(counter(declined.root.innerHTML),1,'declining the confirmation changes nothing');
});

test('keyboard: Ctrl/Cmd+Z undoes, Ctrl/Cmd+Y and Ctrl/Cmd+Shift+Z redo; never in controls or on slides',()=>{
  const S=sandbox(),p=quiz(S,{n:1,scores:[10,20]});S.play(p);
  for(const i of [0,1]){S.click({category:'0'});S.click({score:String(i)});S.click({action:'wall'});}
  assert.equal(S.key({key:'z',ctrlKey:true}),true);assert.equal(counter(S.root.innerHTML),1);
  assert.equal(S.key({key:'y',ctrlKey:true}),true);assert.equal(counter(S.root.innerHTML),2);
  assert.equal(S.key({key:'Z',metaKey:true}),true);assert.equal(counter(S.root.innerHTML),1);
  assert.equal(S.key({key:'Z',metaKey:true,shiftKey:true}),true);assert.equal(counter(S.root.innerHTML),2);
  assert.equal(S.key({key:'z',ctrlKey:true,shiftKey:true}),true,'Ctrl+Shift+Z is redo');S.key({key:'z',ctrlKey:true});assert.equal(counter(S.root.innerHTML),1);S.key({key:'y',ctrlKey:true,shiftKey:true});assert.equal(counter(S.root.innerHTML),1,'Ctrl+Shift+Y is not a binding');
  S.key({key:'y',ctrlKey:true});
  for(const tag of ['input','textarea','audio','video','select']){const target={tagName:tag.toUpperCase(),closest:sel=>sel.includes(tag)?{}:null};assert.equal(S.key({key:'z',ctrlKey:true},target),false,'ignored inside '+tag);}
  assert.equal(S.key({key:'z',ctrlKey:true},{tagName:'DIV',closest:sel=>sel.includes('contenteditable')?{}:null}),false,'ignored in editable content');
  assert.equal(counter(S.root.innerHTML),2);
  assert.equal(S.key({key:'ArrowRight',ctrlKey:true}),false);assert.equal(S.key({key:'z',altKey:true,ctrlKey:true}),false);
  // On slide pages (including the safety slide) the shortcuts do nothing and are left to the browser.
  S.click({category:'0'});S.click({score:'1'});S.click({action:'next'});assert.match(S.root.innerHTML,/PAUSE BEFORE ANSWER/);
  const before=S.memory[KEY(p)];
  assert.equal(S.key({key:'z',ctrlKey:true}),false);assert.equal(S.key({key:'y',ctrlKey:true}),false);assert.match(S.root.innerHTML,/PAUSE BEFORE ANSWER/);assert.equal(S.memory[KEY(p)],before);
  assert.equal(S.key({key:'ArrowRight'}),true);assert.match(S.root.innerHTML,/PAUSE BEFORE ANSWER/,'arrow keys still cannot skip the safety slide');
  S.click({action:'next'});assert.match(S.root.innerHTML,/PAUSE BEFORE ANSWER/);S.click({action:'reveal'});assert.match(S.root.innerHTML,/THE ANSWER/);
  // Score screen allows the shortcuts (the tiles are the progress display there).
  S.click({action:'wall'});const q=quiz(S,{n:1,scores:[10,20]});S.play(q);S.click({category:'0'});S.click({score:'0'});S.click({action:'wall'});S.click({category:'0'});assert.match(S.root.innerHTML,/Played · reopen/);S.key({key:'z',ctrlKey:true});assert(!/Played · reopen/.test(S.root.innerHTML));S.key({key:'y',ctrlKey:true});assert.match(S.root.innerHTML,/Played · reopen/);
  // Space and arrows keep working as before.
  const T={tagName:'BUTTON',closest:()=>null};assert.equal(S.key({key:' '},T),false);
});

test('history persists across reload and older or damaged progress records are handled',()=>{
  const memory={},S=sandbox(memory),p=quiz(S,{n:2,scores:[10,20]});S.play(p);
  S.click({category:'0'});S.click({score:'0'});S.click({action:'wall'});S.click({category:'1'});S.click({score:'1'});S.click({action:'wall'});S.click({action:'undo'});S.click({action:'reset'});S.click({action:'undo'});
  const saved=JSON.parse(memory[KEY(p)]);assert.equal(saved.v,2);assert.deepEqual(Object.keys(saved.used).sort(),['0-0']);assert.deepEqual(saved.history,['0-0']);assert.deepEqual(saved.future,[{reset:{used:{'0-0':true},history:['0-0']}}]);
  const again=sandbox(memory);again.play(p);assert.equal(counter(again.root.innerHTML),1);assert.equal(enabled(again.root.innerHTML,'undo'),true);assert.equal(enabled(again.root.innerHTML,'redo'),true,'redo survives a reload');
  again.click({action:'redo'});assert.equal(counter(again.root.innerHTML),0);again.click({action:'undo'});assert.equal(counter(again.root.innerHTML),1);
  const old=sandbox({[KEY(p)]:JSON.stringify({used:{'0-1':true},history:['0-1']})});old.play(p);assert.equal(counter(old.root.innerHTML),1);assert.equal(enabled(old.root.innerHTML,'redo'),false);old.click({action:'undo'});assert.equal(counter(old.root.innerHTML),0);old.click({action:'redo'});assert.equal(counter(old.root.innerHTML),1);
  const noHistory=sandbox({[KEY(p)]:JSON.stringify({used:{'1-0':true}})});noHistory.play(p);assert.equal(counter(noHistory.root.innerHTML),1);assert.equal(enabled(noHistory.root.innerHTML,'undo'),true,'used questions missing from history stay undoable');
  const junk=sandbox({[KEY(p)]:JSON.stringify({used:{'9-9':true,'0-0':true,'x':true,'1-7':true},history:['9-9','0-1','0-0',7,null,{reset:'no'},{reset:{used:{'0-0':true,'5-5':true},history:['0-0','bad']}}],future:['0-0','3-3','1-1',{reset:{}},42]})});junk.play(p);
  assert.equal(counter(junk.root.innerHTML),1);const clean=()=>JSON.parse(junk.memory[KEY(p)]);junk.click({action:'undo'});let rec=clean();assert.deepEqual(rec.used,{'0-0':true},'invalid keys never count as played');
  junk.click({action:'undo'});rec=clean();assert.equal(counter(junk.root.innerHTML),0);assert(rec.future.every(e=>typeof e==='string'?/^[01]-[01]$/.test(e):typeof e.reset.used==='object'));
  for(const bad of ['{','null','[]','"x"','{"used":5,"history":"no"}'])assert.doesNotThrow(()=>{const s=sandbox({[KEY(p)]:bad});s.play(p);});
  const preview=sandbox(),pp=quiz(preview,{n:1,scores:[1,2]});preview.play(pp,true);preview.click({category:'0'});preview.click({score:'0'});preview.click({action:'wall'});preview.click({action:'undo'});preview.click({action:'redo'});assert.equal(Object.keys(preview.memory).length,0,'preview never writes progress');
});

test('presentation data and exports omit private question names, opening names and page roles without mutating the project',()=>{
  const S=sandbox(),p=S.Studio.create({n:2,x:2,scores:[10,20]});
  const SECRET='ZQX-private-question-label',OPEN='ZQX-private-opening-name';
  p.cats[0].qs[0].name=SECRET;p.cats[1].qs[1].name=SECRET+'-2';p.intro[0].name=OPEN;p.intro[0].pageRole='title';p.intro[1].name=OPEN+'-2';p.intro[1].pageRole='opening';p.cats[0].qs[1].q[0].name=SECRET+'-slide';p.safety.name=SECRET+'-safety';
  p.cats[0].name='Visible category';
  const before=JSON.stringify(p),snapshot=plain(p);
  const html=S.exportQuiz(p),preview=S.exportQuiz(p,true);
  assert.equal(JSON.stringify(p),before,'project is not mutated');assert.deepEqual(plain(p),snapshot);
  for(const h of [html,preview]){assert(!h.includes('ZQX'),'no private label anywhere in the payload');assert(!h.includes('pageRole'));assert(!h.includes('"name":"'+OPEN));assert(h.includes('Visible category'),'category names stay');}
  const data=plain(S.presentationData(p));assert.equal(data.intro.length,p.intro.length);assert(data.intro.every(s=>!('name' in s)&&!('pageRole' in s)));assert(data.cats.every(c=>c.qs.every(q=>!('name' in q)&&q.q.every(s=>!('name' in s))&&q.a.every(s=>!('name' in s)))));assert(!('name' in data.safety));
  assert.equal(data.cats[0].name,'Visible category');assert.equal(data.cats[0].qs[0].q[0].elements.length,p.cats[0].qs[0].q[0].elements.length);assert.equal(data.title,p.title);assert.equal(data.id,p.id);
  // Text the QM typed into a visible slide is content, not a label, and is kept even when it equals a private name.
  const q=S.Studio.create({n:1,x:1,scores:[5]});q.cats[0].qs[0].name='Trophy';q.cats[0].qs[0].q[0].elements.find(e=>e.type==='text').text='Trophy';
  const shown=S.exportQuiz(q);assert.equal((shown.match(/Trophy/g)||[]).length,1,'only the visible slide text is present');
  // The projects without any private fields export exactly as before.
  const plainProject=S.Studio.create({n:1,x:1,scores:[1]});for(const s of plainProject.intro)delete s.pageRole;
  assert.deepEqual(plain(S.presentationData(plainProject)),plain(plainProject));
});

async function runExport(html,storage){
  const errors=[],vc=new VirtualConsole();vc.on('jsdomError',e=>errors.push(e));
  const dom=new JSDOM(html,{runScripts:'dangerously',url:'http://play.test/',pretendToBeVisual:true,virtualConsole:vc,beforeParse(w){w.confirm=()=>true;for(const [k,v] of Object.entries(storage||{}))w.localStorage.setItem(k,v);}});
  const d=dom.window.document,click=sel=>{const b=d.querySelector(sel);assert(b,'Missing '+sel);b.click();};
  return {dom,w:dom.window,d,click,errors};
}
test('exported HTML plays end to end in a DOM: private labels never appear, progress, redo and the reveal gate work, and progress reloads',async()=>{
  const S=sandbox(),p=S.Studio.create({n:2,x:3,scores:[10,10,20]});
  p.cats[0].qs[0].name='ZQX-LABEL-ONE';p.intro[0].name='ZQX-OPEN-NAME';p.intro[0].pageRole='title';
  const html=S.exportQuiz(p);assert(!html.includes('ZQX'));
  const a=await runExport(html);try{
    const text=()=>a.d.documentElement.outerHTML;
    assert(!text().includes('ZQX'));a.click('[data-action="next"]');a.click('[data-action="next"]');assert.match(a.d.body.textContent,/THE CATEGORY WALL/);
    assert.equal([...a.d.querySelectorAll('[data-category="0"] .tile-scores i')].map(i=>i.textContent).join('|'),'10 × 2|20 × 1');
    a.click('[data-category="0"]');a.click('[data-score="2"]');assert.match(a.d.body.textContent,/THE QUESTION/);
    a.click('[data-action="next"]');assert.match(a.d.body.textContent,/PAUSE BEFORE ANSWER/);assert.equal(a.d.querySelector('[data-action="next"]'),null,'the safety slide offers only Reveal, not Next');
    a.d.dispatchEvent(new a.w.KeyboardEvent('keydown',{key:'ArrowRight',bubbles:true}));assert.match(a.d.body.textContent,/PAUSE BEFORE ANSWER/);
    a.d.dispatchEvent(new a.w.KeyboardEvent('keydown',{key:'z',ctrlKey:true,bubbles:true,cancelable:true}));assert.match(a.d.body.textContent,/PAUSE BEFORE ANSWER/,'undo cannot be used to leave the safety slide');
    a.click('[data-action="reveal"]');assert.match(a.d.body.textContent,/THE ANSWER/);a.click('[data-action="wall"]');
    assert.equal([...a.d.querySelectorAll('[data-category="0"] .tile-scores i')].map(i=>i.textContent).join('|'),'10 × 2');
    a.d.dispatchEvent(new a.w.KeyboardEvent('keydown',{key:'z',ctrlKey:true,bubbles:true,cancelable:true}));assert.equal([...a.d.querySelectorAll('[data-category="0"] .tile-scores i')].map(i=>i.textContent).join('|'),'10 × 2|20 × 1');
    a.d.dispatchEvent(new a.w.KeyboardEvent('keydown',{key:'y',ctrlKey:true,bubbles:true,cancelable:true}));assert.match(a.d.body.textContent,/1 \/ 6/);
    assert(!text().includes('ZQX'));assert(!a.w.localStorage.getItem('quiz-studio-play-v3-'+p.id).includes('ZQX'));
    a.d.dispatchEvent(new a.w.KeyboardEvent('keydown',{key:'z',ctrlKey:true,bubbles:true,cancelable:true}));
    const saved=a.w.localStorage.getItem('quiz-studio-play-v3-'+p.id);
    const b=await runExport(html,{['quiz-studio-play-v3-'+p.id]:saved});try{
      b.click('[data-action="next"]');b.click('[data-action="next"]');assert.match(b.d.body.textContent,/0 \/ 6/);assert.equal(b.d.querySelector('[data-action="redo"]').disabled,false,'redo history reloads');b.click('[data-action="redo"]');assert.match(b.d.body.textContent,/1 \/ 6/);
      assert.equal(b.errors.filter(e=>!/stylesheet|CSS|parse/i.test(e.message)).length,0,b.errors.map(e=>e.message).join('\n'));
    }finally{b.w.close();}
  }finally{a.w.close();}
});

test('builder wall preview shows the same unplayed-score badges',async()=>{
  const errors=[],vc=new VirtualConsole();vc.on('jsdomError',e=>errors.push(e));
  const dom=new JSDOM('<div id="app"></div><div id="toast"></div><input id="file-input" type="file">',{url:'http://studio.test',runScripts:'outside-only',pretendToBeVisual:true,virtualConsole:vc}),w=dom.window;
  w.structuredClone=structuredClone;w.indexedDB=new IDBFactory();w.confirm=()=>true;w.eval(['model.js','player.js','app.js'].map(read).join('\n'));
  const wait=async c=>{for(let i=0;i<150;i++){if(c())return;await new Promise(r=>setTimeout(r,20));}throw Error('timeout');},$=s=>w.document.querySelector(s);
  try{await wait(()=>$('[data-action="create"]'));$('[data-action="create"]').click();
    const f=$('#setup-form');f.elements.namedItem('n').value=2;f.elements.namedItem('x').value=3;f.elements.namedItem('x').dispatchEvent(new w.Event('change'));
    [...w.document.querySelectorAll('[data-score]')].forEach((i,k)=>{i.value=[10,10,30][k];});
    f.dispatchEvent(new w.Event('submit',{bubbles:true,cancelable:true}));await wait(()=>$('#stage-wrap'));
    $('[data-action="wall"]').click();
    const tiles=[...w.document.querySelectorAll('.wall-preview section')];assert.equal(tiles.length,2);
    for(const t of tiles)assert.equal([...t.querySelectorAll('.tile-scores i')].map(i=>i.textContent).join(' · '),'10 × 2 · 30 × 1');
    assert.match($('.wall-preview').getAttribute('style'),/--accent:#/);assert.equal(errors.length,0,errors.map(e=>e.message).join('\n'));
  }finally{w.close();}
});
