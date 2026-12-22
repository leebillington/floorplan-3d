// Desktop only. This module never handles credentials or file contents.
const call=window.floorplanDesktop?.astra;
if(call)mountAstra();

function mountAstra(){
  const launcher=document.createElement('button');
  launcher.className='btn primary';
  launcher.textContent='Ask Astra';
  $('#stOpen').after(launcher);
  const panel=document.createElement('dialog');
  panel.id='astra';
  panel.setAttribute('aria-labelledby','astraTitle');
  panel.innerHTML=`
  <style>
  #astra{width:min(540px,92vw);margin:auto;border:0;border-radius:18px;padding:24px;color:#272e2e;background:#fffdf9;box-shadow:0 22px 80px #17282633;font:14px/1.5 system-ui;max-height:88vh}
  #astra::backdrop{background:#13272477;backdrop-filter:blur(4px)}
  #astra [hidden]{display:none!important}
  #astra h2{font-size:24px;letter-spacing:-.7px;margin:0 auto 0 0}
  #astra .row{display:flex;align-items:center;gap:10px;flex-wrap:wrap}
  #astra button{font:inherit;cursor:pointer;border:0;border-radius:9px;padding:8px 13px;background:#eeeae2;color:inherit}
  #astra button:disabled{opacity:.48;cursor:default}
  #astra .action{background:#20595a;color:white;font-weight:600}
  #astra #connect{background:#181818;color:white}
  #astra textarea{display:block;box-sizing:border-box;width:100%;resize:vertical;font:inherit;border:1px solid #c7ccc6;padding:12px;border-radius:10px;margin:6px 0 12px}
  #astra pre{white-space:pre-wrap;overflow-wrap:anywhere;margin:8px 0;max-height:160px;overflow:auto;font-size:12px}
  #astra summary{cursor:pointer;color:#20595a}
  #astra section{border-top:1px solid #dedfd8;margin-top:18px;padding-top:18px}
  #astra output{display:block;white-space:pre-wrap;overflow-wrap:anywhere}
  #astra .note{font-size:13px;color:#526360}
  </style>
  <div class="row"><h2 id="astraTitle">Ask Astra</h2><button id="dismiss" aria-label="Close">Close</button></div>
  <p id="connection" role="status"></p>
  <div class="row"><button id="connect">Sign in with ChatGPT</button><button id="retry">Refresh</button>
  <button id="usage">Manage usage</button><button id="disconnect" hidden>Sign out</button></div>
  <p class="note">Uses your ChatGPT plan and its limits. No API key or automatic paid API fallback.</p>
  <section>
  <label for="question"><b>Design question</b></label>
  <textarea id="question" rows="3" maxlength="4000" placeholder="What measurements would help me plan a guest room and gym?"></textarea>
  <label><input type="checkbox" id="include" checked> Include scene summary</label>
  <details><summary>Review scene data</summary><pre id="summary"></pre></details>
  <p class="note">Only your question and the selected text summary go to OpenAI. Photos, files and embedded room details stay on this device.</p>
  <div class="row"><button class="action" id="ask" disabled>Ask Astra</button><button id="cancel" hidden>Cancel</button></div>
  <p id="progress" role="status"></p>
  <output id="reply"></output>
  <button class="action" id="apply" hidden></button>
  </section>`;
  document.body.append(panel);
  const el=id=>panel.querySelector('#'+id);
  let busy=false,session={},snapshot,items;
  function summarize(){
    snapshot=snap();
    const base=state.roomBox?.open&&mainModel();
    items=state.furniture.filter(f=>f!==base).slice(0,80);
    const lines=['All coordinates in mm, x right, y down. Answer in '+(imperial?'feet and inches':'metric units')+'.'];
    if(base)lines.push('Single fixed import, including any annotation margins. Internal layout unknown. W/D/H '+[base.w,base.d,base.height].map(Math.round).join('/')+' mm. Center '+[base.cx,base.cy]+', rotation '+base.rot+'°.');
    else ROOMS.forEach((r,i)=>lines.push('Room '+(i+1)+' '+String(state.rooms[r.id]?.name||'').slice(0,60)+' polygon '+JSON.stringify(r.poly)));
    lines.push('Movable objects (up to 80). Number, type, center x/y, width/depth, clockwise degrees.');
    items.forEach((f,i)=>lines.push([i+1,f.type,Math.round(f.cx),Math.round(f.cy),Math.round(f.w),Math.round(f.d),f.rot].join(' ')));
    el('summary').textContent=lines.join('\n');
  }
  function update(){
    const connected=session.status==='connected';
    el('connection').textContent=session.model?'Using ChatGPT plan · GPT-6.3 Astra':
      session.discoveryFailed?'Could not check model access. Try Refresh.':
      session.sharing?'GPT-6.3 Astra is unavailable on this connection.':
      connected?'Reconnect to allow ChatGPT plan usage.':'Connect your ChatGPT account to get started.';
    el('connect').hidden=!!session.sharing;
    el('connect').textContent=connected?'Reconnect ChatGPT':'Sign in with ChatGPT';
    el('disconnect').hidden=!connected;
    for(const id of ['connect','retry','disconnect','question','include','apply'])el(id).disabled=busy;
    el('ask').disabled=busy||!session.model||!el('question').value.trim();
    el('cancel').hidden=!busy;
  }
  function proposal(text){
    const match=text.match(/(?:^|\n)EDIT (\{[^\n]*\})\s*$/);
    if(!match||!el('include').checked)return;
    let edit;
    try{edit=JSON.parse(match[1])}catch{return}
    const {item,x,y,rot}=edit;
    if(!Number.isInteger(item)||![x,y,rot].every(Number.isFinite)||Math.abs(rot)>360)return;
    const f=items[item-1];
    if(!f||f===mainModel()&&state.roomBox?.open)return;
    const {hw,hh}=aabb({...f,rot:norm(rot)});
    const pts=ROOMS.flatMap(r=>r.poly),xs=pts.map(p=>p[0]),ys=pts.map(p=>p[1]);
    if(x-hw<Math.min(...xs)||x+hw>Math.max(...xs)||y-hh<Math.min(...ys)||y+hh>Math.max(...ys)){
      el('progress').textContent='This placement falls outside the project bounds.';return;
    }
    el('reply').textContent=text.slice(0,match.index).trim()+'\n\n'+f.name+' · move right '+lengthText(x-f.cx)+', down '+lengthText(y-f.cy)+' · set rotation to '+norm(rot)+'°. Check clearance after applying. Undo is available.';
    el('apply').textContent='Apply placement';
    el('apply').hidden=false;
    el('apply').onclick=()=>{
      if(snap()!==snapshot||getF(f.id)!==f){el('progress').textContent='Scene changed. Reopen Astra and ask again.';return}
      mutate(()=>Object.assign(f,{cx:x,cy:y,rot:norm(rot)}));
      panel.close();
    };
  }
  async function run(action){
    if(busy)return;
    busy=true;
    el('apply').hidden=true;
    el('reply').textContent='';
    el('progress').textContent=action==='ask'?'Thinking…':action==='signin'?'Continue in your browser…':'Checking connection…';
    update();
    try{
      const input=action==='ask'?el('question').value+(el('include').checked?'\n\nScene data\n'+el('summary').textContent:''):undefined;
      const result=await call(action,input);
      if(result.status)session=result;
      else if(result.error)session={};
      el('progress').textContent=result.error||'';
      if(result.text){el('reply').textContent=result.text;proposal(result.text)}
    }catch{session={};el('progress').textContent='Connection interrupted. Try Refresh.'}
    finally{busy=false;update()}
  }
  launcher.onclick=()=>{
    if(busy||switching)return;
    if(window.View3D?.walking())window.View3D.stopWalk();
    summarize();panel.showModal();run('status');
  };
  panel.onkeydown=e=>e.stopPropagation();
  panel.onclose=()=>{if(busy)call('cancel')};
  el('dismiss').onclick=()=>panel.close();
  el('cancel').onclick=()=>call('cancel');
  el('usage').onclick=()=>call('usage');
  el('question').oninput=el('include').onchange=()=>{el('apply').hidden=true;update()};
  for(const [id,action] of Object.entries({retry:'status',connect:'signin',disconnect:'disconnect',ask:'ask'}))
    el(id).onclick=()=>run(action);
}
