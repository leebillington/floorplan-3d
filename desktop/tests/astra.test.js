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
