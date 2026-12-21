/* Shared project schema, templates and rendering. No network dependencies. */
const Studio = (() => {
  const clone = value => structuredClone(value);
  const id = () => 'q'+Date.now().toString(36)+Math.random().toString(36).slice(2,9);
  const esc = value => String(value ?? '').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const num=(v,f,min=-10000,max=10000)=>Number.isFinite(+v)?Math.min(max,Math.max(min,+v)):f;
  const color=(v,f='#ffffff')=>/^#[0-9a-f]{6}$/i.test(v)?v:f;
  const systemFonts=['Arial','Georgia','Verdana','Trebuchet MS','Times New Roman','Courier New','Impact','Palatino Linotype','Tahoma','Lucida Console'];
  const fontCatalog=[
    {id:'fraunces',family:'Fraunces',category:'serif',weights:[400,700],fallback:'Georgia,serif',files:{400:'fraunces-400.woff2',700:'fraunces-700.woff2'},license:'OFL-1.1',licenseFile:'licenses/fraunces-LICENSE.txt'},
    {id:'playfair-display',family:'Playfair Display',category:'serif',weights:[400,700],fallback:'Georgia,serif',files:{400:'playfair-display-400.woff2',700:'playfair-display-700.woff2'},license:'OFL-1.1',licenseFile:'licenses/playfair-display-LICENSE.txt'},
    {id:'lora',family:'Lora',category:'serif',weights:[400,700],fallback:'Georgia,serif',files:{400:'lora-400.woff2',700:'lora-700.woff2'},license:'OFL-1.1',licenseFile:'licenses/lora-LICENSE.txt'},
    {id:'dm-sans',family:'DM Sans',category:'sans',weights:[400,700],fallback:'Arial,sans-serif',files:{400:'dm-sans-400.woff2',700:'dm-sans-700.woff2'},license:'OFL-1.1',licenseFile:'licenses/dm-sans-LICENSE.txt'},
    {id:'plus-jakarta-sans',family:'Plus Jakarta Sans',category:'sans',weights:[400,700],fallback:'Arial,sans-serif',files:{400:'plus-jakarta-sans-400.woff2',700:'plus-jakarta-sans-700.woff2'},license:'OFL-1.1',licenseFile:'licenses/plus-jakarta-sans-LICENSE.txt'},
    {id:'space-grotesk',family:'Space Grotesk',category:'display',weights:[400,700],fallback:'Arial,sans-serif',files:{400:'space-grotesk-400.woff2',700:'space-grotesk-700.woff2'},license:'OFL-1.1',licenseFile:'licenses/space-grotesk-LICENSE.txt'},
    {id:'bricolage-grotesque',family:'Bricolage Grotesque',category:'display',weights:[400,700],fallback:'Arial,sans-serif',files:{400:'bricolage-grotesque-400.woff2',700:'bricolage-grotesque-700.woff2'},license:'OFL-1.1',licenseFile:'licenses/bricolage-grotesque-LICENSE.txt'},
    {id:'bebas-neue',family:'Bebas Neue',category:'display',weights:[400],fallback:'Impact,Arial,sans-serif',files:{400:'bebas-neue-400.woff2'},license:'OFL-1.1',licenseFile:'licenses/bebas-neue-LICENSE.txt'},
    {id:'righteous',family:'Righteous',category:'display',weights:[400],fallback:'Arial,sans-serif',files:{400:'righteous-400.woff2'},license:'OFL-1.1',licenseFile:'licenses/righteous-LICENSE.txt'},
    {id:'jetbrains-mono',family:'JetBrains Mono',category:'mono',weights:[400,700],fallback:"'Courier New',monospace",files:{400:'jetbrains-mono-400.woff2',700:'jetbrains-mono-700.woff2'},license:'OFL-1.1',licenseFile:'licenses/jetbrains-mono-LICENSE.txt'}
  ];
  const fonts=[...systemFonts,...fontCatalog.map(f=>f.family)];
  const systemFallbacks={Georgia:'serif','Times New Roman':'serif','Palatino Linotype':'serif','Courier New':'monospace','Lucida Console':'monospace'};
  const fontFallback=name=>{const meta=fontCatalog.find(f=>f.family===name);return meta?meta.fallback:(systemFallbacks[name]||'sans-serif');};
  const fontFamilyCSS=name=>`'${esc(name)}',${fontFallback(name)}`;
  const layouts=[
    {id:'spotlight',name:'Spotlight'},
    {id:'split',name:'Split'},
    {id:'editorial',name:'Editorial'},
    {id:'cards',name:'Cards'},
    {id:'image',name:'Image + text'},
    {id:'blank',name:'Blank'},
    {id:'poster',name:'Poster'},
    {id:'frame',name:'Gallery frame'},
    {id:'duotone',name:'Duotone'},
    {id:'quote',name:'Statement'},
    {id:'ribbon',name:'Ribbon'},
    {id:'ticker',name:'Broadcast'}
  ];
  const themes=[
    {id:'afterhours',name:'After Hours',tag:'Cinematic · warm gold',bg:'#151c2e',surface:'#242f48',accent:'#e8bd79',ink:'#f6f2e9',font:'Georgia',layout:'spotlight'},
    {id:'electric',name:'Electric Violet',tag:'Bold · game night',bg:'#21133f',surface:'#3c245c',accent:'#b6fb62',ink:'#ffffff',font:'Arial',layout:'split'},
    {id:'editorial',name:'The Editorial',tag:'Refined · paper & ink',bg:'#f1eade',surface:'#e2d8c8',accent:'#9e422b',ink:'#29291f',font:'Georgia',layout:'editorial'},
    {id:'ocean',name:'Deep Dive',tag:'Calm · blue & aqua',bg:'#062d3c',surface:'#104758',accent:'#73e5cf',ink:'#effdfc',font:'Trebuchet MS',layout:'spotlight'},
    {id:'pop',name:'Pop Quiz',tag:'Playful · pink & plum',bg:'#f6dce6',surface:'#ecc0d2',accent:'#872b57',ink:'#461b36',font:'Arial',layout:'cards'},
    {id:'mono',name:'Monochrome',tag:'Minimal · high contrast',bg:'#151515',surface:'#303030',accent:'#ffffff',ink:'#f0f0f0',font:'Arial',layout:'editorial'},
    {id:'terracotta',name:'Golden Hour',tag:'Warm · desert tones',bg:'#f2dfc6',surface:'#e6c7a5',accent:'#93462e',ink:'#3c2b22',font:'Palatino Linotype',layout:'split'},
    {id:'arcade',name:'Arcade Club',tag:'Retro · midnight neon',bg:'#101a24',surface:'#1b3040',accent:'#ffbc50',ink:'#d8f6ff',font:'Courier New',layout:'cards'},
    {id:'cinema',name:'Velvet Cinema',tag:'Cinematic · crimson & gold',bg:'#140b0e',surface:'#28141a',accent:'#f2c14e',ink:'#fbf5ee',font:'Playfair Display',layout:'ticker',wallStyle:'cards',wallRadius:10},
    {id:'botanical',name:'Botanical Press',tag:'Editorial · sage & ink',bg:'#eff3ec',surface:'#dae3d4',accent:'#23533a',ink:'#16241b',font:'Fraunces',layout:'frame',wallStyle:'outline',wallRadius:8},
    {id:'sunburst',name:'Sunburst Club',tag:'Playful · tangerine & cream',bg:'#fff6e8',surface:'#ffe2b8',accent:'#c43d0e',ink:'#23150e',font:'Bricolage Grotesque',layout:'poster',wallStyle:'cards',wallRadius:26},
    {id:'terminal',name:'Signal Terminal',tag:'High contrast · phosphor',bg:'#090d0b',surface:'#131f19',accent:'#52ff9b',ink:'#ebfff2',font:'JetBrains Mono',layout:'ticker',wallStyle:'outline',wallRadius:4},
    {id:'chalkboard',name:'Lecture Hall',tag:'Editorial · ivory & cobalt',bg:'#f7f9fc',surface:'#e2e8f0',accent:'#1d4ed8',ink:'#0f172a',font:'Lora',layout:'quote',wallStyle:'minimal',wallRadius:4},
    {id:'cobalt',name:'Midnight Stage',tag:'Cinematic · navy & coral',bg:'#0b1630',surface:'#162850',accent:'#ff7b61',ink:'#f4f7ff',font:'Bebas Neue',layout:'duotone',wallStyle:'cards',wallRadius:12},
    {id:'matcha',name:'Paper Mint',tag:'Playful · mint & forest',bg:'#e9f7f2',surface:'#c9ebe0',accent:'#0d5c4d',ink:'#102a24',font:'Plus Jakarta Sans',layout:'ribbon',wallStyle:'cards',wallRadius:20},
    {id:'voltage',name:'High Voltage',tag:'High contrast · canary',bg:'#0a0a0a',surface:'#1e1e1e',accent:'#ffdf00',ink:'#ffffff',font:'Space Grotesk',layout:'poster',wallStyle:'outline',wallRadius:6},
    {id:'studio',name:'Swiss Grid',tag:'Light · vermilion & white',bg:'#f7f7f5',surface:'#e7e7e2',accent:'#c92a2a',ink:'#111111',font:'DM Sans',layout:'editorial',wallStyle:'outline',wallRadius:0},
    {id:'jukebox',name:'Jukebox Retro',tag:'Playful · plum & aqua',bg:'#1e102e',surface:'#341d4d',accent:'#48e5d0',ink:'#fff7fb',font:'Righteous',layout:'ribbon',wallStyle:'cards',wallRadius:22}
  ];
  const theme = key => themes.find(t=>t.id===key)||themes[0];
  const text=(value,x,y,w,h,size,t,role='body')=>({id:id(),type:'text',text:value,x,y,w,h,font:t.font,size,color:role==='eyebrow'||role==='decoration'?t.accent:role==='on-accent'?t.bg:t.ink,bold:role!=='body',align:'left',lineHeight:1.15,spacing:0,role});
  const shape=(x,y,w,h,fill,extra={})=>({id:id(),type:'shape',x,y,w,h,fill,radius:0,...extra});
  function slide(t,kind='question',layout=t.layout,title){
    const label={intro:'WELCOME TO QUIZ NIGHT',rules:'HOW TO PLAY',question:'THE QUESTION',answer:'THE ANSWER',safety:'ANSWER UP NEXT'}[kind]||'YOUR SLIDE';
    const headline=title||{intro:'A little curiosity.\nA great evening.',rules:'Choose a category.\nMake your answer count.',question:'Write your question here.',answer:'Reveal something brilliant.',safety:'Ready for the reveal?'}[kind];
    const subtitle=kind==='safety'?'Pause here. The quizmaster reveals the answer when ready.':kind==='intro'?'Gather your team. Let the good questions begin.':kind==='rules'?'Pick a category and score. Answer the question, then return to the wall.':'';
    const badge={intro:'✦',rules:'01',question:'?',answer:'!',safety:'II'}[kind]||'✦';
    let elements;let subX=7;
    if(layout==='split')elements=[shape(0,0,3,100,t.accent,{role:'accent'}),shape(73,0,27,100,t.surface),text(label,8,14,60,8,19,t,'eyebrow'),text(headline,8,31,61,43,58,t,'title'),text('?',79,28,18,43,170,t,'decoration')];
    else if(layout==='editorial')elements=[shape(7,12,86,.5,t.accent,{role:'accent'}),text(label,7,18,85,7,18,t,'eyebrow'),text(headline,7,34,84,40,63,t,'title')];
    else if(layout==='cards'){subX=12;elements=[shape(6,10,88,80,t.surface,{radius:4}),shape(84,6,10,18,t.accent,{radius:50,role:'accent'}),text(label,12,20,75,8,19,t,'eyebrow'),text(headline,12,36,76,39,59,t,'title')];}
    else if(layout==='image')elements=[shape(55,12,38,76,t.surface,{radius:3}),text('Add an image',59,43,30,12,25,t),text(label,7,16,43,8,18,t,'eyebrow'),text(headline,7,32,43,50,47,t,'title')];
    else if(layout==='poster'){subX=8;elements=[shape(0,0,100,15,t.accent,{role:'accent'}),shape(0,80,100,20,t.surface),shape(8,72,22,1,t.accent,{role:'accent'}),{...text(label,8,4.5,72,7,19,t,'on-accent'),spacing:2},text(headline,8,24,84,45,66,t,'title'),{...text(badge,83,2,10,11,36,t,'on-accent'),align:'right'}];}
    else if(layout==='frame'){subX=12;elements=[shape(5,7,90,86,t.surface,{radius:2,stroke:t.accent,strokeWidth:2}),shape(8,12,84,.4,t.accent,{role:'accent'}),shape(8,87.6,84,.4,t.accent,{role:'accent'}),{...text(label,12,18,76,7,18,t,'eyebrow'),align:'center',spacing:2},{...text(headline,12,32,76,42,58,t,'title'),align:'center'}];}
    else if(layout==='duotone'){subX=44;elements=[shape(0,0,38,100,t.surface),shape(38,0,1.2,100,t.accent,{role:'accent'}),{...text(badge,5,25,28,46,165,t,'decoration'),align:'center'},text(label,44,18,50,8,19,t,'eyebrow'),text(headline,44,34,50,44,54,t,'title')];}
    else if(layout==='quote'){subX=12;elements=[{...text(kind==='safety'?'II':'“',8,8,18,22,120,t,'decoration'),align:'left'},{...text(label,12,17,76,7,18,t,'eyebrow'),align:'center',spacing:2},{...text(headline,10,30,80,44,62,t,'title'),align:'center'},shape(42,76,16,.8,t.accent,{role:'accent'})];}
    else if(layout==='ribbon'){subX=11;elements=[shape(6,9,88,82,t.surface,{radius:5}),shape(10,16,32,7.5,t.accent,{radius:50,role:'accent'}),shape(85,72,11,20,t.accent,{radius:50,role:'accent'}),{...text(label,12,17.2,28,6,14,t,'on-accent'),align:'center',spacing:1},text(headline,11,31,74,44,58,t,'title')];}
    else if(layout==='ticker'){subX=8;elements=[shape(0,0,100,2.5,t.accent,{role:'accent'}),shape(0,75,100,25,t.surface),shape(76,75,24,25,t.accent,{role:'accent'}),text(label,8,14,72,8,19,t,'eyebrow'),text(headline,8,28,84,41,60,t,'title'),{...text(badge,76,79,24,18,56,t,'on-accent'),align:'center'}];}
    else if(layout==='blank')elements=[];
    else {subX=12;elements=[shape(7,16,.6,67,t.accent,{role:'accent'}),text(label,12,18,78,8,19,t,'eyebrow'),text(headline,12,35,78,39,62,t,'title')];}
    if(subtitle&&layout!=='blank')elements.push({...text(subtitle,subX,81,layout==='ticker'?64:layout==='duotone'?50:76,10,19,t),align:layout==='frame'||layout==='quote'?'center':'left'});
    return {id:id(),background:t.bg,gradient:'',elements};
  }
  const questionLabel=(q,index)=>{const name=typeof q?.name==='string'?q.name.trim():'';return name||'Question '+(index+1);};
  const openingLabel=(s,index)=>{const name=typeof s?.name==='string'?s.name.trim():'';if(name)return name;return s?.pageRole==='title'||(!s?.pageRole&&index===0)?'Title page':'Opening page '+(index||1);};
  function create({title='Untitled quiz',n=9,x=3,scores,themeId='afterhours'}){
    const t=theme(themeId);
    return {version:3,id:id(),title,updated:Date.now(),themeId,intro:[{...slide(t,'intro',t.layout,title),pageRole:'title'},{...slide(t,'rules'),pageRole:'opening'}],safety:slide(t,'safety'),scores:scores||Array.from({length:x},(_,i)=>(i+1)*10),wall:{title:'Choose your curiosity.',subtitle:'Pick a category. The next discovery is yours.',background:t.bg,tile:t.surface,accent:t.accent,text:t.ink,font:t.font,columns:3,radius:t.wallRadius??18,style:t.wallStyle||'cards'},cats:Array.from({length:n},(_,i)=>({name:'Category '+(i+1),qs:Array.from({length:x},()=>({q:[slide(t,'question')],a:[slide(t,'answer')]}))}))};
  }
  function allSlides(p){return [...p.intro,p.safety,...p.cats.flatMap(c=>c.qs.flatMap(q=>[...q.q,...q.a]))];}
  function applyTheme(p,key){const old=theme(p.themeId),next=theme(key);for(const s of allSlides(p)){s.background=next.bg;if(s.gradient)s.gradient=next.surface;for(const e of s.elements){if(e.type==='text'){e.font=next.font;e.color=e.role==='eyebrow'||e.role==='decoration'?next.accent:e.role==='on-accent'?next.bg:next.ink;}else if(e.type==='shape'){e.fill=e.role==='accent'||e.fill===old.accent?next.accent:e.role==='bg'?next.bg:next.surface;if(e.strokeWidth)e.stroke=next.accent;}}}p.themeId=next.id;Object.assign(p.wall,{background:next.bg,tile:next.surface,accent:next.accent,text:next.ink,font:next.font});}
  function collectUsedFonts(p){
    const used=new Map(),add=(family,w)=>{const meta=fontCatalog.find(f=>f.family===family);if(!meta)return;const weight=meta.weights.includes(w)?w:meta.weights[0];if(!used.has(family))used.set(family,new Set());used.get(family).add(weight);};
    if(p.wall?.font){add(p.wall.font,400);add(p.wall.font,700);}
    for(const s of allSlides(p)){for(const e of s.elements||[]){if(e.type==='text')add(e.font,e.bold?700:400);}}
    const out={};for(const family of [...used.keys()].sort())out[family]=[...used.get(family)].sort((a,b)=>a-b);return out;
  }
  function embeddedFontCSS(p,fontData=globalThis.STUDIO_FONT_DATA){
    if(!fontData)return '';const used=collectUsedFonts(p),rules=[];
    for(const [family,weights] of Object.entries(used)){const meta=fontCatalog.find(f=>f.family===family);for(const w of weights){const file=meta.files[w],b64=fontData[file];if(!b64)continue;rules.push(`@font-face{font-family:'${esc(family)}';font-style:normal;font-weight:${w};font-display:swap;src:url(data:font/woff2;base64,${b64}) format('woff2');}`);}}
    return rules.join('');
  }
  function builderFontCSS(fontData=globalThis.STUDIO_FONT_DATA,base='fonts/'){
    const rules=[];
    for(const meta of fontCatalog){for(const w of meta.weights){const file=meta.files[w];if(base){rules.push(`@font-face{font-family:'${esc(meta.family)}';font-style:normal;font-weight:${w};font-display:swap;src:url('${esc(base+file)}') format('woff2');}`);}else if(fontData?.[file]){rules.push(`@font-face{font-family:'${esc(meta.family)}';font-style:normal;font-weight:${w};font-display:swap;src:url(data:font/woff2;base64,${fontData[file]}) format('woff2');}`);}}}
    return rules.join('');
  }
  function normalize(input){
    if(!input||!Array.isArray(input.cats)||input.cats.length<1||input.cats.length>20||!Array.isArray(input.scores)||input.scores.length<1||input.scores.length>10||!input.scores.every(s=>Number.isFinite(s)))throw Error('This is not a valid quiz project.');
    const p=create({title:String(input.title||'Untitled quiz'),n:input.cats.length,x:input.scores.length,themeId:input.themeId});p.id=String(input.id||id());p.scores=[...input.scores];
    const sanitizeSlide=s=>{
      if(!s||typeof s!=='object')throw Error('A slide is missing.');
      if(!Array.isArray(s.elements)){const bg=['#0b2a6b','#ffffff','#111111','#f4a259'];s={background:bg[s.theme||0],elements:[...(s.data?[{type:s.type,src:s.data,x:15,y:10,w:70,h:60}]:[]),...(s.text?[{type:'text',text:s.text,x:10,y:s.data?73:30,w:80,h:30,font:'Arial',size:4,color:s.theme===1?'#111111':'#ffffff'}]:[])]};}
      return {id:String(s.id||id()),background:color(s.background),gradient:s.gradient?color(s.gradient):'',elements:s.elements.map(e=>{
        if(!['text','shape','image','audio','video'].includes(e.type))throw Error('Unsupported element type.');
        if(['image','audio','video'].includes(e.type)&&!(new RegExp('^data:'+e.type+'/[a-z0-9.+-]+;base64,','i')).test(e.src||''))throw Error('Media must be embedded in the project.');
        const base={id:String(e.id||id()),type:e.type,x:num(e.x,10,0,100),y:num(e.y,10,0,100),w:num(e.w,60,.3,100),h:num(e.h,30,.3,100),rotation:num(e.rotation,0,-180,180),opacity:num(e.opacity,1,0,1),radius:num(e.radius,0,0,50),locked:!!e.locked,shadow:!!e.shadow,stroke:color(e.stroke,'#ffffff'),strokeWidth:num(e.strokeWidth,0,0,20),role:String(e.role||'body')};
        if(e.type==='text')Object.assign(base,{text:String(e.text||''),font:fonts.includes(e.font)?e.font:'Arial',size:num(input.version===3?e.size:(e.size||4)*12.8,48,8,240),color:color(e.color,'#111111'),bold:!!e.bold,italic:!!e.italic,underline:!!e.underline,align:['left','center','right'].includes(e.align)?e.align:'left',lineHeight:num(e.lineHeight,1.15,.8,3),spacing:num(e.spacing,0,-3,20)});
        if(e.type==='shape')base.fill=color(e.fill,'#7158ef');
        if(e.src)Object.assign(base,{src:e.src,fit:e.fit==='cover'?'cover':'contain',alt:String(e.alt||'Quiz media')});return base;
      })};
    };
    if(Array.isArray(input.intro)){const t=theme(p.themeId);if(!input.intro.length){p.intro=[{...slide(t,'intro',t.layout,p.title),pageRole:'title'}];}else{const intro=input.intro.map(raw=>{const s=sanitizeSlide(raw);const name=typeof raw?.name==='string'?raw.name.trim():'';if(name)s.name=name;s.pageRole=raw?.pageRole==='title'?'title':'opening';return s;});const ti=intro.findIndex(s=>s.pageRole==='title');if(ti>0){const [titleSlide]=intro.splice(ti,1);intro.unshift(titleSlide);}intro.forEach((s,i)=>{s.pageRole=i===0?'title':'opening';});p.intro=intro;}}p.safety=input.safety?sanitizeSlide(input.safety):p.safety;
    p.cats=input.cats.map(c=>{if(!Array.isArray(c.qs)||c.qs.length!==p.scores.length)throw Error('Every category must have the same question count.');return {name:String(c.name||'Category'),qs:c.qs.map(q=>{if(!Array.isArray(q.q)||!q.q.length||!Array.isArray(q.a)||!q.a.length)throw Error('Each question needs question and answer slides.');const out={q:q.q.map(sanitizeSlide),a:q.a.map(sanitizeSlide)};const name=typeof q.name==='string'?q.name.trim():'';if(name)out.name=name;return out;})};});
    if(input.wall){for(const k of ['title','subtitle'])p.wall[k]=String(input.wall[k]??p.wall[k]);for(const k of ['background','tile','accent','text'])p.wall[k]=color(input.wall[k],p.wall[k]);p.wall.columns=num(input.wall.columns,3,1,5);p.wall.radius=num(input.wall.radius,18,0,40);p.wall.font=fonts.includes(input.wall.font)?input.wall.font:p.wall.font;p.wall.style=['cards','outline','minimal'].includes(input.wall.style)?input.wall.style:'cards';}return p;
  }
  // This renderer is serialized into offline exports; keep it self-contained.
  function renderSlide(s){
    const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
    const fb={'Fraunces':'Georgia,serif','Playfair Display':'Georgia,serif','Lora':'Georgia,serif','DM Sans':'Arial,sans-serif','Plus Jakarta Sans':'Arial,sans-serif','Space Grotesk':'Arial,sans-serif','Bricolage Grotesque':'Arial,sans-serif','Bebas Neue':'Impact,Arial,sans-serif','Righteous':'Arial,sans-serif','JetBrains Mono':"'Courier New',monospace",'Georgia':'serif','Times New Roman':'serif','Palatino Linotype':'serif','Courier New':'monospace','Lucida Console':'monospace'};
    const content=s.elements.map((e,i)=>{
      const box=`left:${e.x}%;top:${e.y}%;width:${e.w}%;height:${e.h}%;transform:rotate(${e.rotation||0}deg);opacity:${e.opacity??1};border-radius:${e.radius||0}%;border:${e.strokeWidth||0}px solid ${esc(e.stroke||'transparent')};${e.shadow?'filter:drop-shadow(0 8px 10px #0005);':''}`;
      let inside='';
      if(e.type==='text')inside=`<div class="text-content" style="color:${esc(e.color)};font-family:'${esc(e.font)}',${fb[e.font]||'sans-serif'};font-size:${e.size/12.8}cqw;font-weight:${e.bold?700:400};font-style:${e.italic?'italic':'normal'};text-decoration:${e.underline?'underline':'none'};text-align:${esc(e.align||'left')};line-height:${e.lineHeight||1.15};letter-spacing:${(e.spacing||0)/12.8}cqw">${esc(e.text)}</div>`;
      if(e.type==='shape')inside=`<div class="shape-content" style="background:${esc(e.fill)}"></div>`;
      if(e.type==='image')inside=`<img draggable="false" alt="${esc(e.alt||'Quiz image')}" src="${esc(e.src)}" style="object-fit:${e.fit||'contain'}">`;
      if(e.type==='audio'||e.type==='video')inside=`<${e.type} controls preload="metadata" src="${esc(e.src)}" style="object-fit:${e.fit||'contain'}"></${e.type}>`;
      return `<div class="slide-element" data-element="${i}" style="${box}">${inside}</div>`;
    }).join('');
    return `<div class="slide-canvas" style="background:${s.gradient?'linear-gradient(135deg,'+esc(s.background)+','+esc(s.gradient)+')':esc(s.background)}">${content}</div>`;
  }
  const slideCSS=`.slide-canvas{position:relative;aspect-ratio:16/9;container-type:inline-size;overflow:hidden;width:100%;isolation:isolate}.slide-element{position:absolute;box-sizing:border-box;overflow:hidden}.text-content{white-space:pre-wrap;overflow-wrap:anywhere;width:100%;height:100%}.shape-content{width:100%;height:100%;border-radius:inherit}.slide-element img,.slide-element video{width:100%;height:100%;object-fit:contain}.slide-element audio{width:100%;height:100%;min-height:32px}`;
  return {clone,id,esc,num,color,fonts,fontCatalog,fontFallback,fontFamilyCSS,layouts,themes,theme,text,shape,slide,questionLabel,openingLabel,create,normalize,applyTheme,allSlides,collectUsedFonts,embeddedFontCSS,builderFontCSS,renderSlide,slideCSS};
})();

/* Workspace preferences and canvas-gesture math (editor only; never serialized into exports or projects). */
Studio.workspace=(()=>{
  const KEY='quizzard-wall.workspace.v1';
  const LIMITS={nav:[160,480],insp:[220,520],film:[72,420]};
  const ZOOM=[25,300],MIN_CENTER=360,MIN_CENTER_STACKED=300,GUTTER=6,STACK_AT=850,TOP_CHROME=0,CANVAS_CHROME=346;
  const clampNum=(v,min,max)=>Math.min(max,Math.max(min,v));
  const clampZoom=z=>Number.isFinite(+z)?Math.round(clampNum(+z,ZOOM[0],ZOOM[1])*10)/10:100;
  const defaults=()=>({v:1,nav:null,insp:null,film:null,zoom:100});
  function sanitize(raw){
    const out=defaults();let data=raw;
    if(typeof raw==='string'){try{data=JSON.parse(raw);}catch{return out;}}
    if(!data||typeof data!=='object'||Array.isArray(data))return out;
    for(const k of ['nav','insp','film'])if(data[k]!=null&&Number.isFinite(+data[k]))out[k]=Math.round(clampNum(+data[k],LIMITS[k][0],LIMITS[k][1]));
    if(data.zoom!=null&&Number.isFinite(+data.zoom))out.zoom=clampZoom(data.zoom);
    return out;
  }
  const stacked=vp=>vp.width<=STACK_AT;
  // The inspector drops below the editor on narrow windows, so only the navigation width competes with the canvas.
  function limits(kind,sizes,vp){
    const [lo,hi]=LIMITS[kind];
    if(kind==='film')return {min:lo,max:Math.max(lo,Math.min(hi,vp.height-TOP_CHROME-CANVAS_CHROME-GUTTER))};
    if(stacked(vp))return {min:lo,max:Math.max(lo,Math.min(hi,kind==='nav'?vp.width-MIN_CENTER_STACKED:hi))};
    const other=kind==='nav'?'insp':'nav',room=vp.width-MIN_CENTER-GUTTER*2-(sizes[other]??LIMITS[other][0]);
    return {min:lo,max:Math.max(lo,Math.min(hi,room))};
  }
  function clamp(kind,value,sizes,vp){const {min,max}=limits(kind,sizes,vp);return Math.round(clampNum(Number.isFinite(+value)?+value:min,min,max));}
  // Fit a 16:9 page inside the canvas area (stage width is a percentage of the area's content width).
  function fitZoom(width,height){if(!(width>0)||!(height>0))return 100;return clampZoom(Math.min(100,1600*height/(9*width)));}
  function wheelFactor(deltaY,deltaMode=0){const dy=(+deltaY||0)*(deltaMode===1?16:deltaMode===2?400:1);return clampNum(Math.exp(-dy*0.01),0.9,1.1);}
  const pinchZoom=(zoom0,d0,d)=>d0>0&&d>0?clampZoom(zoom0*d/d0):clampZoom(zoom0);
  // Where inside the page (0..1) a client point sits, and how far the scroller must move to put that spot back under a target point.
  const anchorFraction=(rect,pt)=>({fx:rect.width?(pt.x-rect.left)/rect.width:.5,fy:rect.height?(pt.y-rect.top)/rect.height:.5});
  const anchorShift=(fr,rect,target)=>({dx:rect.left+fr.fx*rect.width-target.x,dy:rect.top+fr.fy*rect.height-target.y});
  return {KEY,LIMITS,ZOOM,defaults,sanitize,limits,clamp,clampZoom,fitZoom,wheelFactor,pinchZoom,anchorFraction,anchorShift};
})();
