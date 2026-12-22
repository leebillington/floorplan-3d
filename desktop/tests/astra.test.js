const {test}=require('node:test');
const assert=require('node:assert/strict');
const {service,register}=require('../src/astra.js');
function fixture(){
  const calls=[];
  const client={
    getSession:async()=>({status:'connected',sharing:true,secret:'hidden'}),
    listModels:async()=>[{slug:'other'},{slug:'gpt-6.3-astra'}],
    streamResponse:async opts=>{calls.push(opts);return {text:'Astra reply',secret:'hidden'}}
  };
  return {client,calls,run:service(client)};
}
test('only explicit questions use the discovered Astra model',async()=>{
  const {run,calls}=fixture();
  assert.deepEqual(await run('status'),{status:'connected',sharing:true,model:'gpt-6.3-astra'});
  assert.equal(calls.length,0);
  assert.deepEqual(await run('ask','hello'),{text:'Astra reply'});
  assert.equal(calls[0].model,'gpt-6.3-astra');
  assert.equal(calls[0].input,'hello');
});
test('no permission, no model, or oversized prompt never sends',async()=>{
  const {run,calls,client}=fixture();
  assert.ok((await run('ask','x'.repeat(24001))).error);
  client.listModels=async()=>[{slug:'other'}];
  assert.ok((await run('ask','hello')).error);
  client.getSession=async()=>({status:'connected',sharing:false});
  client.listModels=async()=>{throw Error('not allowed')};
  assert.equal((await run('ask','hello')).sharing,false);
  assert.equal(calls.length,0);
});
test('usage limits stop without retry or exposing private errors',async()=>{
  const {run,client}=fixture();
  let hits=0;
  client.streamResponse=async()=>{hits++;throw Object.assign(Error('secret'),{status:429})};
  const result=await run('ask','hello');
  assert.match(result.error,/limit/);
  assert.equal(hits,1);
  assert.ok(!result.error.includes('secret'));
});
test('cancel active request and block concurrent calls',async()=>{
  const {run,client}=fixture();
  let started;
  const ready=new Promise(resolve=>started=resolve);
  client.streamResponse=({signal})=>new Promise((_,reject)=>{
    signal.addEventListener('abort',()=>reject(Error('cancel')));started();
  });
  const pending=run('ask','one');
  await ready;
  assert.match((await run('ask','two')).error,/progress/);
  await run('cancel');
  assert.equal((await pending).error,'Cancelled.');
});
test('reject unknown frame even with matching URL',async()=>{
  let handler;
  register({ipcMain:{handle:(_,fn)=>handler=fn}},()=>({webContents:{mainFrame:{}}}));
  assert.ok((await handler({senderFrame:{url:'app://local/index.html'}},'ask','hello')).error);
});

test('photo, video montage and model view are labeled and bounded',async()=>{
  const {run,calls}=fixture();
  const photo='data:image/jpeg;base64,/9j/QQ==';
  await run('ask',{text:'compare',photo,view:photo});
  const parts=calls[0].input[0].content;
  assert.equal(parts.length,3);
  assert.match(parts[0].text,/Image 2 — Current model view/);
  assert.equal(parts[1].type,'input_image');
  assert.equal(parts[2].image_url,photo);
  for(const bad of ['https://example.com/a.jpg','file:///test','data:image/png;base64,abc',photo+'a'.repeat(4500000)])
    assert.ok((await run('ask',{text:'compare',photo:bad})).error);
  assert.equal(calls.length,1);
});

// Exercise the review flow with no browser, login or external requests.
test('room review requires selection, blocks structural moves and applies one undoable batch',async()=>{
  const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
  const elements={},make=()=>({value:'',checked:false,children:[],style:{},
    append(...a){this.children.push(...a)},prepend(){},removeAttribute(){},replaceChildren(){this.children=[]}});
  const el=id=>elements[id]??=make();
  el('#include').checked=true;
  const panel={...make(),setAttribute(){},querySelector:el,showModal(){this.open=true},close(){this.open=false}};
  let launcher,count=0;
  const base={id:'house',cx:0,cy:0,w:5000,d:4000,height:2438,asset:'local'};
  const state={roomBox:{open:true},furniture:[base]};
  const parts=[{id:1,name:'Wall',movable:false,x:500,y:500,w:100,d:3000,h:2324},
    {id:2,name:'chair',movable:true,x:1500,y:500,w:500,d:500,h:900}];
  const txt=['A missing table',...[
    {op:'finish',target:'P1',kind:'satin',color:'#123456'},
    {op:'move',target:'P1',x:1000,y:1500},
    {op:'move',target:'P2',x:2200,y:1500},
    {op:'add',type:'table',x:3000,y:3000,rot:0},
    {op:'add',type:'table',x:30000,y:30000,rot:0}
  ].map(a=>'CHANGE '+JSON.stringify(a))].join('\n');
  const ctx={window:{floorplanDesktop:{astra:async a=>a==='ask'?{text:txt}:{sharing:true,model:'gpt-6.3-astra'}},
      importStudio:{inspectParts:()=>parts}},state,switching:false,imperial:true,mainModel:()=>base,
    ROOMS:[{poly:[[0,0],[5000,5000]]}],snap:()=>JSON.stringify(state),getF:()=>base,
    LIB:[{items:[['table','Table',500,500,'#fefefe']]}],F:(type)=>({type}),lengthText:String,
    aabb:o=>({hw:o.w/2,hh:o.d/2}),mutate:fn=>{count++;fn()},toast(){},
    $:()=>({after:b=>launcher=b}),document:{createElement:t=>t==='dialog'?panel:make(),createTextNode:String,body:make()}};
  vm.runInNewContext(fs.readFileSync(path.join(__dirname,'../src/assistant.js'),'utf8'),ctx);
  launcher.onclick();await new Promise(resolve=>setImmediate(resolve));
  el('#question').value='Compare';await el('#ask').onclick();
  assert.equal(el('#changes').children.length,3);
  assert.equal(el('#apply').disabled,true);
  assert.equal(count,0);
  for(const row of el('#changes').children)row.children[0].checked=true;
  el('#apply').onclick();
  assert.equal(count,1);assert.equal(base.finishes[1].color,'#123456');
  assert.equal(base.offsets[1],undefined);assert.equal(base.offsets[2][0],700);
  assert.equal(state.furniture[1].type,'table');
});

function shelfFixture(){
  const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
  const node=()=>({style:{},append(){},querySelector:()=>({})});
  const store=new Map();
  const ctx={STORE:'trial',crypto:require('node:crypto'),structuredClone,window:{floorplanDesktop:{astra:true},importStudio:{restore:async()=>{}}},
    document:{createElement:node,body:node()},$:()=>({before(){}}),state:{roomBox:{open:true},rooms:{},furniture:[{asset:'a',type:'model'}]},
    switching:false,ui:{},undoStack:[],redoStack:[],renderAll(){},fitView(){},is3D:()=>false,
    localStorage:{getItem:k=>store.get(k),setItem:(k,v)=>store.set(k,v)},
    snap:()=>JSON.stringify(ctx.state),F:(type,name,cx,cy,w,d,rot,color)=>({type,name,cx,cy,w,d,rot,color}),
    aabb:f=>({hw:f.w/2,hh:f.d/2})};
  vm.runInNewContext(fs.readFileSync(path.join(__dirname,'../src/models.js'),'utf8'),ctx);
  return {ctx,store,api:ctx.window.models};
}
test('one-click reconstruction, coherent scene branches and switching',async()=>{
  const {ctx,api,store}=shelfFixture();
  const before=ctx.snap();
  const parts=[{id:1,name:'Wall',w:100,d:2000,x:500,y:2000},{id:2,name:'chair',movable:true,x:1200,y:2000,w:600,d:500}];
  const commands=[{op:'finish',targets:['P1'],color:'#112233',kind:'matte'},{op:'move',target:'P2',x:1600,y:1400},
    {op:'add',type:'rug',x:2500,y:2500,w:1300,d:2100},{op:'add',type:'curtains',x:2500,y:400},
    {op:'add',type:'art',x:2500,y:80},{op:'wall',target:'P1',shift:300},{op:'add',type:'unknown',x:500,y:500}];
  const out=await api.design(commands.map(c=>'CHANGE '+JSON.stringify(c)).join('\n'),JSON.parse(before),parts,[['rug','Rug',900,900,'#663311']],[{poly:[[0,0],[6000,6000]]}],[],false,{});
  assert.equal(out.count,5);assert.equal(ctx.snap(),before);
  await api.branch(out.next,{title:'Match',question:'Recreate this room',count:out.count,report:out.report},before);
  const first=JSON.parse(store.get('trial-versions'));
  assert.equal(first.length,2);assert.equal(first[0].furniture.length,1);
  assert.equal(ctx.state.furniture.length,4);assert.equal(ctx.state.furniture[1].offsets[1],undefined);
  await api.switchTo(first[0],ctx.snap());
  assert.equal(ctx.state.furniture.length,1);
  await api.switchTo(first[1],ctx.snap());
  assert.equal(ctx.state.variant.name,'Match');
  assert.equal(ctx.state.furniture[1].finishes[1].color,'#112233');
});
test('storage and stale response failures leave original untouched',async()=>{
  const {ctx,api}=shelfFixture(),start=ctx.snap(),meta={title:'New',question:'Test',report:'',count:1};
  await assert.rejects(api.branch(JSON.parse(start),meta,'stale'),/changed/);
  ctx.localStorage.setItem=()=>{throw Error('quota')};
  await assert.rejects(api.branch(JSON.parse(start),meta,start),/quota/);
  assert.equal(ctx.snap(),start);
});

test('desktop Create new model sends a design request and opens a branch',async()=>{
  const calls=[],nodes={};let launcher,branched=false;
  const panel={setAttribute(){},showModal(){this.open=true},close(){this.open=false},
    querySelector(id){return nodes[id]??={value:'',replaceChildren(){}}}};
  const window={floorplanDesktop:{astra:async(action)=>{
    calls.push(action);
    return action==='status'?{status:'connected',model:true}:{text:'spec'};
  }},models:{design:async()=>({count:1,next:{}}),branch:async()=>{branched=true}}};
  require('node:vm').runInNewContext(require('node:fs').readFileSync(require.resolve('../src/assistant.js'),'utf8'),{
    window,document:{createElement:t=>t==='dialog'?panel:{},body:{append(){}}},
    $:()=>({after:b=>{launcher=b}}),LIB:[],switching:false,state:{furniture:[]},ROOMS:[],
    imperial:false,snap:()=>'{}',is3D:()=>true,toast(){}
  });
  nodes['#include'].checked=true;
  nodes['#question'].value='Try art deco';
  launcher.onclick();
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(nodes['#createModel'].disabled,false);
  await nodes['#createModel'].onclick();
  assert.deepEqual(calls,['status','design']);
  assert.ok(branched,nodes['#progress'].textContent);
  assert.equal(panel.open,false);
});

test('six video sheets and optional preview share one bounded request',async()=>{
  const {run,calls}=fixture(),img='data:image/jpeg;base64,/9j/QQ==';
  const input={text:'house',photo:Array(6).fill(img),view:img,ranges:Array.from({length:6},(_,i)=>[12*i+1,12*i+12])};
  await run('design',input);
  const parts=calls[0].input[0].content;
  assert.equal(parts.length,8);
  assert.match(parts[0].text,/Video 6 of 6, frames 61–72/);
  assert.match(parts[0].text,/Image 7 — Current model view/);
  for(const bad of [{photo:[...input.photo,img]},{ranges:input.ranges.slice(1)},{photo:[...input.photo.slice(1),null]}])
    assert.ok((await run('design',{...input,...bad})).error);
  assert.equal(calls.length,1);
});
test('walkthrough picker blocks partial imports, then branches once with all six clips',async()=>{
  const calls=[],nodes={},frames=[];let launcher,branches=0,clip=0;
  const panel={setAttribute(){},showModal(){this.open=true},close(){this.open=false},
    querySelector(id){return nodes[id]??={value:'',children:[],append(b){this.children.push(b)},replaceChildren(){this.children=[]},removeAttribute(){}}}};
  function createElement(tag){
    if(tag==='dialog')return panel;
    if(tag==='video')return {duration:36,videoWidth:1280,videoHeight:720,currentTime:0,
      set src(s){if(s==='bad')this.onerror();else{clip=Number(s);this.onloadeddata()}},
      set currentTime(t){this.t=t;this.onseeked()},get currentTime(){return this.t||0},load(){},removeAttribute(){}};
    if(tag==='canvas')return {toDataURL:()=>String(clip),getContext:()=>({drawImage(s){if(s.videoWidth)this.t=s.t},
      getImageData(){return {data:new Uint8Array(3072).fill(Math.floor(this.t/3)*18)}},
      fillRect(){},fillText(s){frames.push(Number(s))}})};
    return {style:{},setAttribute(){}};
  }
  const window={floorplanDesktop:{astra:async(action,input)=>{
    calls.push({action,input});return action==='status'?{status:'connected',model:true}:{text:'spec'};
  }},models:{design:async()=>({count:1,next:{}}),branch:async()=>{branches++}}};
  require('node:vm').runInNewContext(require('node:fs').readFileSync(require.resolve('../src/assistant.js'),'utf8'),{
    window,document:{createElement,body:{append(){}}},URL:{createObjectURL:f=>f.name,revokeObjectURL(){}},
    setTimeout,clearTimeout,$:()=>({after:b=>{launcher=b}}),LIB:[],switching:false,state:{furniture:[]},ROOMS:[],
    imperial:false,snap:()=>'{}',is3D:()=>true,toast(){}
  });
  nodes['#include'].checked=true;
  launcher.onclick();await new Promise(resolve=>setImmediate(resolve));
  const pick=names=>nodes['#photos'].onchange({target:{files:names.map(name=>({name,type:'video/mp4'}))}});
  await pick(['1','2','bad','4','5','6']);
  assert.match(nodes['#progress'].textContent,/Clip 3 of 6/);
  assert.equal(nodes['#createModel'].disabled,true);
  frames.length=0;
  await pick(['1','2','3','4','5','6']);
  assert.equal(nodes['#createModel'].disabled,false,nodes['#progress'].textContent);
  assert.deepEqual(frames,Array.from({length:72},(_,i)=>i+1));
  await nodes['#createModel'].onclick();
  assert.equal(calls.length,2);
  assert.equal(calls[1].action,'design');
  assert.equal(calls[1].input.photo.join(''),'123456');
  assert.equal(branches,1);
});

test('room study replaces only the calibrated zone in a copy',async()=>{
  const {fitStudy}=await import('../src/fit-study.mjs');
  const dimensions={w:9200,d:5100,cx:6000,cy:5300,height:2438,rot:0};
  const home={name:'demo.glb',type:'model',asset:'demo',...dimensions};
  const scene={furniture:[home,{type:'chair',cx:201,cy:300},{type:'bed',cx:801,cy:405}]};
  const spec={id:'living-v2',dimensions,bounds:[100,200,500,600],match:'demo',hidden:[12],furniture:[
    ['parlor','armchair','Chair',244,375,760,850,0,'#f3eee5',120,870]
  ]};
  const result=fitStudy(scene,spec);
  assert.equal(result.study,'living-v2');
  assert.equal(home.hiddenParts,undefined);
  assert.equal(scene.furniture[1].type,'chair');
  assert.equal(result.furniture[0].hiddenParts[12],true);
  assert.equal(result.furniture[1].type,'bed');
  assert.equal(result.furniture[2].craft,'parlor');
  home.rot=90;
  assert.throws(()=>fitStudy(scene,spec),/calibrated/);
});
