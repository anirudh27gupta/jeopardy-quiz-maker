/* Shared project schema, templates and rendering. No network dependencies. */
const Studio = (() => {
  const clone = value => structuredClone(value);
  const id = () => 'q'+Date.now().toString(36)+Math.random().toString(36).slice(2,9);
  const esc = value => String(value ?? '').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const num=(v,f,min=-10000,max=10000)=>Number.isFinite(+v)?Math.min(max,Math.max(min,+v)):f;
  const color=(v,f='#ffffff')=>/^#[0-9a-f]{6}$/i.test(v)?v:f;
  const fonts=['Arial','Georgia','Verdana','Trebuchet MS','Times New Roman','Courier New','Impact','Palatino Linotype','Tahoma','Lucida Console'];
  const themes=[
    {id:'afterhours',name:'After Hours',tag:'Cinematic · warm gold',bg:'#151c2e',surface:'#242f48',accent:'#e8bd79',ink:'#f6f2e9',font:'Georgia',layout:'spotlight'},
    {id:'electric',name:'Electric Violet',tag:'Bold · game night',bg:'#21133f',surface:'#3c245c',accent:'#b6fb62',ink:'#ffffff',font:'Arial',layout:'split'},
    {id:'editorial',name:'The Editorial',tag:'Refined · paper & ink',bg:'#f1eade',surface:'#e2d8c8',accent:'#9e422b',ink:'#29291f',font:'Georgia',layout:'editorial'},
    {id:'ocean',name:'Deep Dive',tag:'Calm · blue & aqua',bg:'#062d3c',surface:'#104758',accent:'#73e5cf',ink:'#effdfc',font:'Trebuchet MS',layout:'spotlight'},
    {id:'pop',name:'Pop Quiz',tag:'Playful · pink & plum',bg:'#f6dce6',surface:'#ecc0d2',accent:'#872b57',ink:'#461b36',font:'Arial',layout:'cards'},
    {id:'mono',name:'Monochrome',tag:'Minimal · high contrast',bg:'#151515',surface:'#303030',accent:'#ffffff',ink:'#f0f0f0',font:'Arial',layout:'editorial'},
    {id:'terracotta',name:'Golden Hour',tag:'Warm · desert tones',bg:'#f2dfc6',surface:'#e6c7a5',accent:'#93462e',ink:'#3c2b22',font:'Palatino Linotype',layout:'split'},
    {id:'arcade',name:'Arcade Club',tag:'Retro · midnight neon',bg:'#101a24',surface:'#1b3040',accent:'#ffbc50',ink:'#d8f6ff',font:'Courier New',layout:'cards'}
  ];
  const theme = key => themes.find(t=>t.id===key)||themes[0];
  const text=(value,x,y,w,h,size,t,role='body')=>({id:id(),type:'text',text:value,x,y,w,h,font:t.font,size,color:role==='eyebrow'?t.accent:t.ink,bold:role!=='body',align:'left',lineHeight:1.15,spacing:0,role});
  const shape=(x,y,w,h,fill,extra={})=>({id:id(),type:'shape',x,y,w,h,fill,radius:0,...extra});
  function slide(t,kind='question',layout=t.layout,title){
    const label={intro:'WELCOME TO QUIZ NIGHT',rules:'HOW TO PLAY',question:'THE QUESTION',answer:'THE ANSWER',safety:'ANSWER UP NEXT'}[kind]||'YOUR SLIDE';
    const headline=title||{intro:'A little curiosity.\nA great evening.',rules:'Choose a category.\nMake your answer count.',question:'Write your question here.',answer:'Reveal something brilliant.',safety:'Ready for the reveal?'}[kind];
    const subtitle=kind==='safety'?'Pause here. The quizmaster reveals the answer when ready.':kind==='intro'?'Gather your team. Let the good questions begin.':kind==='rules'?'Pick a category and score. Answer the question, then return to the wall.':'';
    let elements;
    if(layout==='split')elements=[shape(0,0,3,100,t.accent),shape(73,0,27,100,t.surface),text(label,8,14,60,8,19,t,'eyebrow'),text(headline,8,31,61,43,58,t,'title'),text('?',79,28,18,43,170,{...t,ink:t.accent},'decoration')];
    else if(layout==='editorial')elements=[shape(7,12,86,.5,t.accent),text(label,7,18,85,7,18,t,'eyebrow'),text(headline,7,34,84,40,63,t,'title')];
    else if(layout==='cards')elements=[shape(6,10,88,80,t.surface,{radius:4}),shape(84,6,10,18,t.accent,{radius:50}),text(label,12,20,75,8,19,t,'eyebrow'),text(headline,12,36,76,39,59,t,'title')];
    else if(layout==='image')elements=[shape(55,12,38,76,t.surface,{radius:3}),text('Add an image',59,43,30,12,25,t),text(label,7,16,43,8,18,t,'eyebrow'),text(headline,7,32,43,50,47,t,'title')];
    else if(layout==='blank')elements=[];
    else elements=[shape(7,16,.6,67,t.accent),text(label,12,18,78,8,19,t,'eyebrow'),text(headline,12,35,78,39,62,t,'title')];
    if(subtitle)elements.push(text(subtitle,layout==='cards'?12:layout==='spotlight'?12:7,81,78,10,19,t));
    return {id:id(),background:t.bg,gradient:'',elements};
  }
  function create({title='Untitled quiz',n=9,x=3,scores,themeId='afterhours'}){
    const t=theme(themeId);
    return {version:3,id:id(),title,updated:Date.now(),themeId,intro:[slide(t,'intro',t.layout,title),slide(t,'rules')],safety:slide(t,'safety'),scores:scores||Array.from({length:x},(_,i)=>(i+1)*10),wall:{title:'Choose your curiosity.',subtitle:'Pick a category. The next discovery is yours.',background:t.bg,tile:t.surface,accent:t.accent,text:t.ink,font:t.font,columns:3,radius:18,style:'cards'},cats:Array.from({length:n},(_,i)=>({name:'Category '+(i+1),qs:Array.from({length:x},()=>({q:[slide(t,'question')],a:[slide(t,'answer')]}))}))};
  }
  function allSlides(p){return [...p.intro,p.safety,...p.cats.flatMap(c=>c.qs.flatMap(q=>[...q.q,...q.a]))];}
  function applyTheme(p,key){const old=theme(p.themeId),next=theme(key);for(const s of allSlides(p)){const prev=s.background;s.background=next.bg;if(s.gradient)s.gradient=next.surface;for(const e of s.elements){if(e.type==='text'){e.font=next.font;e.color=e.role==='eyebrow'?next.accent:next.ink;}else if(e.type==='shape')e.fill=e.fill===old.accent?next.accent:next.surface;}}p.themeId=next.id;Object.assign(p.wall,{background:next.bg,tile:next.surface,accent:next.accent,text:next.ink,font:next.font});}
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
    p.intro=Array.isArray(input.intro)?input.intro.map(sanitizeSlide):p.intro;p.safety=input.safety?sanitizeSlide(input.safety):p.safety;
    p.cats=input.cats.map(c=>{if(!Array.isArray(c.qs)||c.qs.length!==p.scores.length)throw Error('Every category must have the same question count.');return {name:String(c.name||'Category'),qs:c.qs.map(q=>{if(!Array.isArray(q.q)||!q.q.length||!Array.isArray(q.a)||!q.a.length)throw Error('Each question needs question and answer slides.');return {q:q.q.map(sanitizeSlide),a:q.a.map(sanitizeSlide)};})};});
    if(input.wall){for(const k of ['title','subtitle'])p.wall[k]=String(input.wall[k]??p.wall[k]);for(const k of ['background','tile','accent','text'])p.wall[k]=color(input.wall[k],p.wall[k]);p.wall.columns=num(input.wall.columns,3,1,5);p.wall.radius=num(input.wall.radius,18,0,40);p.wall.font=fonts.includes(input.wall.font)?input.wall.font:p.wall.font;p.wall.style=['cards','outline','minimal'].includes(input.wall.style)?input.wall.style:'cards';}return p;
  }
  // This renderer is serialized into offline exports; keep it self-contained.
  function renderSlide(s){
    const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
    const content=s.elements.map((e,i)=>{
      const box=`left:${e.x}%;top:${e.y}%;width:${e.w}%;height:${e.h}%;transform:rotate(${e.rotation||0}deg);opacity:${e.opacity??1};border-radius:${e.radius||0}%;border:${e.strokeWidth||0}px solid ${esc(e.stroke||'transparent')};${e.shadow?'filter:drop-shadow(0 8px 10px #0005);':''}`;
      let inside='';
      if(e.type==='text')inside=`<div class="text-content" style="color:${esc(e.color)};font-family:'${esc(e.font)}',sans-serif;font-size:${e.size/12.8}cqw;font-weight:${e.bold?700:400};font-style:${e.italic?'italic':'normal'};text-decoration:${e.underline?'underline':'none'};text-align:${esc(e.align||'left')};line-height:${e.lineHeight||1.15};letter-spacing:${(e.spacing||0)/12.8}cqw">${esc(e.text)}</div>`;
      if(e.type==='shape')inside=`<div class="shape-content" style="background:${esc(e.fill)}"></div>`;
      if(e.type==='image')inside=`<img draggable="false" alt="${esc(e.alt||'Quiz image')}" src="${esc(e.src)}" style="object-fit:${e.fit||'contain'}">`;
      if(e.type==='audio'||e.type==='video')inside=`<${e.type} controls preload="metadata" src="${esc(e.src)}" style="object-fit:${e.fit||'contain'}"></${e.type}>`;
      return `<div class="slide-element" data-element="${i}" style="${box}">${inside}</div>`;
    }).join('');
    return `<div class="slide-canvas" style="background:${s.gradient?'linear-gradient(135deg,'+esc(s.background)+','+esc(s.gradient)+')':esc(s.background)}">${content}</div>`;
  }
  const slideCSS=`.slide-canvas{position:relative;aspect-ratio:16/9;container-type:inline-size;overflow:hidden;width:100%;isolation:isolate}.slide-element{position:absolute;box-sizing:border-box;overflow:hidden}.text-content{white-space:pre-wrap;overflow-wrap:anywhere;width:100%;height:100%}.shape-content{width:100%;height:100%;border-radius:inherit}.slide-element img,.slide-element video{width:100%;height:100%;object-fit:contain}.slide-element audio{width:100%;height:100%;min-height:32px}`;
  return {clone,id,esc,num,color,fonts,themes,theme,text,shape,slide,create,normalize,applyTheme,allSlides,renderSlide,slideCSS};
})();
