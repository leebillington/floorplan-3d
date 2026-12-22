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
