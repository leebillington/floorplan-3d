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
  #astra .change{display:block;background:#f0f4ef;border-radius:10px;padding:12px;margin:8px 0;cursor:pointer}
  #astra .change small{display:block;margin:4px 0 0 24px;color:#515c56}
  #astra .change i{display:inline-block;width:16px;height:16px;border-radius:50%;vertical-align:middle;margin:0 6px}
  #astra img{max-height:240px;width:100%;object-fit:contain;background:#eceee8;border-radius:9px;margin-top:8px}
  #astra #choose{width:100%;border:1px dashed #71998c;color:#20595a;background:#edf4f0;margin:0 0 8px;padding:16px;font-weight:600}
  #astra #clips [aria-pressed=true]{background:#20595a;color:white}
  #astra figure{margin:6px 0 12px}
  #astra #changes{margin:14px 0} #astra #wallCheck{background:#f2eee5;padding:12px;border-radius:10px;margin:12px 0} #astra #wallCheck button{background:white} #astra img{cursor:crosshair}
  </style>
  <div class="row"><h2 id="astraTitle">Ask Astra</h2><button id="dismiss" aria-label="Close">Close</button></div>
  <p id="connection" role="status"></p>
  <div class="row"><button id="connect">Sign in with ChatGPT</button><button id="retry">Refresh</button>
  <button id="usage">Manage usage</button><button id="disconnect" hidden>Sign out</button></div>
  <p class="note">Uses your ChatGPT plan and its limits. No API key or automatic paid API fallback.</p>
  <section>
  <input type="file" hidden multiple id="photos" accept="image/jpeg,image/png,image/webp,image/heic,video/mp4,video/quicktime,video/webm">
  <button id="choose">＋ Add photos or walkthroughs</button>
  <div class="note">Choose up to 6 videos together, or up to 6 photos. Each video contributes up to 12 views to one model. Audio and filenames stay local.</div>
  <figure id="reference" hidden><div id="coverage" class="note"></div><div id="clips" class="row"></div><img id="preview" alt="Images to send"><button id="remove">Remove reference</button></figure>
  <div id="wallCheck" hidden class="note"><b>Check wall height</b><p id="measured"></p>
  <label>Known wall height <input type="number" min="1" step="any" id="heightInput" style="width:80px"> <span id="hUnits"></span></label>
  <button id="correct">Adjust height only</button></div>
  <label for="question"><b>What should change?</b></label>
  <textarea id="question" rows="3" maxlength="4000" placeholder="Try mid-century modern in the living room. Keep my piano and the windows."></textarea>
  <label><input type="checkbox" id="include" checked> Include scene summary</label>
  <div id="compare" hidden><label><input type="checkbox" id="sendview"> Send model view to Astra</label><img hidden id="current" alt="Local model preview"></div>
  <div id="sample" hidden class="note">Click the reference image to sample a color and the 3D preview to choose a part. This works locally.
    <div class="row"><input type="color" id="tone" aria-label="Sampled color"><select aria-label="Surface finish" id="sheen"><option>matte</option><option>satin</option><option>wood</option><option>metal</option><option>fabric</option></select>
    <button id="paintPart" disabled>Choose a surface</button></div>
  </div>
  <details><summary>Review scene data</summary><pre id="summary"></pre></details>
  <p class="note">Create new model applies supported edits to a separate copy. Open Models to switch back. Either action sends your question, attached images and checked scene details to OpenAI. The full model and video stay local. Review for personal details before sending.</p>
  <div class="row"><button class="action" id="createModel" disabled>Create new model</button><button id="ask" disabled>Ask only</button><button id="cancel" hidden>Cancel</button></div>
  <p id="progress" role="status"></p>
  <output id="reply"></output>
  <div id="changes"></div><button class="action" id="apply" hidden>Apply selected changes</button>
  </section>`;
  document.body.append(panel);
  const el=id=>panel.querySelector('#'+id);
  let busy=false,session={},snapshot,items;
  let media=null,view=null,parts=[],serial=0,reading=false,base,planned=[];
  const catalog=LIB.flatMap(g=>g.items);
  let originals=[],sources=[],failed=false;
  const defaults='Match the real room in these references. Include furniture, wall finishes, flooring, rugs, curtains and art. Leave out clutter.';
  const canvas=(w,h)=>Object.assign(document.createElement('canvas'),{width:w,height:h});
  function raster(src,limit){
    const w=src.videoWidth||src.naturalWidth||src.width,h=src.videoHeight||src.naturalHeight||src.height;
    if(!w||!h)throw Error('Cannot decode this image.');
    const k=Math.min(1,limit/Math.max(w,h)),c=canvas(Math.max(1,Math.round(w*k)),Math.max(1,Math.round(h*k)));
    const ctx=c.getContext('2d');ctx.fillStyle='#f3f2ef';ctx.fillRect(0,0,c.width,c.height);
    ctx.drawImage(src,0,0,c.width,c.height);return c;
  }
  function waitFor(node,event){
    return new Promise((resolve,reject)=>{
      const end=ok=>{clearTimeout(timer);node['on'+event]=node.onerror=null;ok?resolve():reject(Error('Unsupported media. Try JPEG, PNG or H.264 MP4.'))};
      const timer=setTimeout(()=>end(false),15000);
      node['on'+event]=()=>end(true);node.onerror=()=>end(false);
    });
  }
  async function frames(files,token,start=0,prefix=""){
    const result=[];
    if(!files.length||files.length>6)throw Error('Select 1–6 photos or one video.');
    for(const file of files){
      const video=file.type.startsWith('video/')||/\.(mov|mp4|webm|m4v)$/i.test(file.name);
      if(video&&files.length>1)throw Error('Choose one video by itself.');
      if(!video&&file.size>40*1024*1024)throw Error('Use photos under 40 MB.');
      const url=URL.createObjectURL(file),src=video?document.createElement('video'):new Image();
      try{
        if(!video){
          if(!/^image\/(jpeg|png|webp|heic|heif)$/i.test(file.type))throw Error('Choose a JPEG, PNG, WebP or supported HEIC photo.');
          src.src=url;await src.decode();result.push(raster(src,files.length===1?1800:980));
        }else{
          src.muted=true;src.preload='auto';
          const ready=waitFor(src,'loadeddata');src.src=url;await ready;
          if(!Number.isFinite(src.duration)||src.duration<=0)throw Error('Video duration unavailable.');
          // Keep one clear, distinct view per time window. Compare low-res
          // signatures to avoid wasting the image budget on stationary footage.
          let last;
          const windows=Math.min(12,Math.max(2,Math.ceil(src.duration/1.8)));
          for(let i=0;i<windows;i++){
            let best=null;
            for(let j=0;j<3;j++){
              if(token!==serial)return;
              el('progress').textContent=prefix+'Scanning video · '+(i+1)+' of '+windows;
              const t=src.duration*(i+(j+.5)/3)/windows;
              if(Math.abs(t-src.currentTime)>.002){const seek=waitFor(src,'seeked');src.currentTime=t;await seek;if(token!==serial)return}
              const ctx=canvas(32,24).getContext('2d');ctx.drawImage(src,0,0,32,24);
              const bytes=ctx.getImageData(0,0,32,24).data;
              let sharp=0,diff=0,light=0;
              for(let k=0;k<bytes.length;k+=4){
                const y=bytes[k+1];light+=y;
                if(k%128)sharp+=Math.abs(y-bytes[k-3]);
                if(last)diff+=Math.abs(y-last[k+1]);
              }
              const score=sharp/768+Math.min(diff/768,60)*.35-Math.abs(light/768-123)*.045;
              if(!best||score>best.score)best={score,diff:diff/768,bytes,frame:raster(src,prefix?900:1200)};
            }
            if(!last||best.diff>9){result.push(best.frame);last=best.bytes}
          }
        }
      }finally{if(video){src.removeAttribute('src');src.load()}URL.revokeObjectURL(url)}
    }
    if(token!==serial)return;
    originals.push(...result);
    if(!prefix&&result.length===1)return result[0];
    const cols=result.length>9?4:result.length>4?3:2,rows=Math.ceil(result.length/cols),w=cols===4?690:cols===3?810:920,h=720;
    const page=canvas(cols*w,rows*h),ctx=page.getContext('2d');
    ctx.fillStyle='#252728';ctx.fillRect(0,0,page.width,page.height);
    result.forEach((c,i)=>{
      const x=i%cols*w,y=Math.floor(i/cols)*h,k=Math.min((w-8)/c.width,(h-8)/c.height);
      ctx.drawImage(c,x+(w-c.width*k)/2,y+(h-c.height*k)/2,c.width*k,c.height*k);
      ctx.fillStyle='#112c2b';ctx.fillRect(x+12,y+12,46,44);
      ctx.fillStyle='white';ctx.font='bold 26px system-ui';ctx.fillText(String(start+i+1),x+18,y+43);
    });
    return page;
  }
  function clearReview(){
    planned=[];el('changes').replaceChildren();el('apply').hidden=true;el('reply').textContent='';
  }
  function remove(){
    ++serial;failed=false;reading=false;media=null;originals=[];sources=[];
    el('clips').replaceChildren();el('coverage').textContent='';
    if(el('question').value===defaults)el('question').value='';clearReview();
    el('photos').value='';el('preview').removeAttribute('src');el('reference').hidden=true;
    el('progress').textContent='';update();
  }
  async function attach(files){
    if(busy||!files.length)return;
    const list=Array.from(files);remove();const token=serial;reading=true;update();
    el('progress').textContent='Preparing images on this Mac…';
    try{
      if(list.length>6)throw Error('Choose up to six videos or six photos together.');
      const videos=list.filter(f=>f.type.startsWith('video/')||/\.(mov|mp4|webm|m4v)$/i.test(f.name));
      if(videos.length&&videos.length!==list.length)throw Error('Choose videos or photos separately.');
      const groups=videos.length?list.map(f=>[f]):[list],pages=[],records=[];
      for(const [i,group] of groups.entries()){
        const start=originals.length,prefix=videos.length?'Clip '+(i+1)+' of '+groups.length+' · ':'';
        try{
          const sheet=await frames(group,token,start,prefix);
          if(token!==serial)return;
          if(!sheet||originals.length===start)throw Error('No readable frames.');
          const max=groups.length>1?1650000:4500000;
          let url=sheet.toDataURL('image/jpeg',.84);
          if(url.length>max)url=raster(sheet,1700).toDataURL('image/jpeg',.75);
          if(url.length>max)url=raster(sheet,1152).toDataURL('image/jpeg',.65);
          if(url.length>max)throw Error('Image too large.');
          pages.push(url);
          if(videos.length)records.push({name:group[0].name,start:start+1,end:originals.length});
        }catch(err){throw Error(prefix+(videos.length?group[0].name+' · ':'')+err.message)}
      }
      sources=records;
      media=videos.length?pages:pages[0];
      el('coverage').textContent=videos.length?records.length+' of '+list.length+' videos ready · '+originals.length+' views · One model':'';
      const select=i=>{
        el('preview').src=pages[i];
        for(const [j,b] of Array.from(el('clips').children).entries())b.setAttribute('aria-pressed',String(i===j));
        el('preview').alt=records[i]?.name||'Reference photos';
      };
      records.forEach((r,i)=>{
        const b=document.createElement('button');
        b.textContent=(i+1)+' · '+r.name+' · '+(r.end-r.start+1)+' views';
        b.style.cssText='max-width:100%;overflow-wrap:anywhere;font-size:12px';
        b.onclick=()=>select(i);el('clips').append(b);
      });
      select(0);el('reference').hidden=false;
      if(!el('question').value.trim())el('question').value=defaults;
      el('progress').textContent='Review the images before sending.';
    }catch(e){if(token===serial){originals=[];media=null;sources=[];failed=true;el('progress').textContent='No references attached. '+e.message}}
    finally{if(token===serial){reading=false;update()}}
  }
  el('photos').onchange=e=>attach(e.target.files);
  el('choose').onclick=()=>{el('photos').value='';el('photos').click()};
  el('remove').onclick=remove;
  panel.ondragover=e=>{e.stopPropagation();e.preventDefault()};
  panel.ondrop=e=>{e.stopPropagation();e.preventDefault();attach(e.dataTransfer.files)};
  panel.onpaste=e=>{if(e.clipboardData.files.length){e.stopPropagation();e.preventDefault();attach(e.clipboardData.files)}};
  async function currentImage(){
    const img=new Image();img.src=view.url;await img.decode();
    return raster(img,1600).toDataURL('image/jpeg',.85);
  }
  let targetPart=null,wallHeight=0;
  function point(e){
    const img=e.currentTarget,r=img.getBoundingClientRect();
    const k=Math.min(r.width/img.naturalWidth,r.height/img.naturalHeight);
    const x=(e.clientX-r.left-r.width/2)/(k*img.naturalWidth)+.5,y=(e.clientY-r.top-r.height/2)/(k*img.naturalHeight)+.5;
    return x>=0&&x<1&&y>=0&&y<1?[x,y]:null;
  }
  el('preview').onclick=e=>{
    const xy=point(e);if(!xy)return;
    const img=e.currentTarget,ctx=canvas(1,1).getContext('2d');
    ctx.drawImage(img,xy[0]*img.naturalWidth,xy[1]*img.naturalHeight,1,1,0,0,1,1);
    el('tone').value='#'+Array.from(ctx.getImageData(0,0,1,1).data.slice(0,3),v=>v.toString(16).padStart(2,'0')).join('');
  };
  el('current').onclick=e=>{
    const xy=point(e);
    targetPart=xy&&view?.pick?.(...xy);
    if(!parts.some(p=>p.id===targetPart?.part))targetPart=null;
    el('paintPart').textContent=targetPart?'Apply to '+targetPart.name+' · P'+targetPart.part:'Choose a surface';
    update();
  };
  el('paintPart').onclick=()=>{
    if(!base||busy||!targetPart||snap()!==snapshot)return;
    mutate(()=>{(base.finishes??={})[targetPart.part]={color:el('tone').value,kind:el('sheen').value}});
    panel.close();toast('Finish applied to the full part · Undo to restore');
  };
  el('correct').onclick=()=>{
    const mm=Number(el('heightInput').value)*(imperial?25.4:1);
    if(!base||busy||!wallHeight||snap()!==snapshot)return;
    if(mm<1500||mm>6000){el('measured').textContent='Enter a wall height between '+lengthText(1500)+' and '+lengthText(6000);return}
    mutate(()=>{base.height*=mm/wallHeight});
    panel.close();toast('Wall height adjusted · Width and depth unchanged');
  };
  function summarize(){
    snapshot=snap();base=state.roomBox?.open&&mainModel();
    parts=base?window.importStudio?.inspectParts(base)||[]:[];
    targetPart=null;el('paintPart').textContent='Choose a surface';
    const walls=parts.filter(p=>/^wall([_. -]?\d+)?$/i.test(p.name)&&p.h>1000).map(p=>p.h).sort((a,b)=>a-b);
    wallHeight=walls[Math.floor(walls.length/2)];
    el('wallCheck').hidden=!wallHeight;
    if(wallHeight){
      el('hUnits').textContent=imperial?'in':'mm';
      el('heightInput').value=imperial?'96':'2438.4';
      el('measured').textContent='Median of '+walls.length+' wall parts · '+lengthText(wallHeight)+' · Overall height '+lengthText(base.height)+'. Confirm the wall measurement before scaling vertically. This also scales furniture and doors inside the model. Width and depth stay fixed.';
    }
    items=state.furniture.filter(f=>f!==base).slice(0,80);
    const lines=['All coordinates in mm, x right, y down. Answer in '+(imperial?'feet and inches':'metric units')+'.'];
    if(state.variant?.history?.length)lines.push('Prior requests for context only: '+state.variant.history.join(' / ').slice(-850));
    if(base)lines.push('Import bounds including annotations W/D/H '+[base.w,base.d,base.height].map(Math.round).join('/')+' mm. Part dimensions are axis-aligned bounding boxes, not exact room sizes.');
    else ROOMS.forEach((r,i)=>lines.push('Room R'+(i+1)+' '+String(state.rooms[r.id]?.name||'').slice(0,60)+' polygon '+JSON.stringify(r.poly)));
    lines.push('Available add types: '+[...new Set(catalog.map(a=>a[0]))].join(', '));
    lines.push('ID type x y width depth height color finish room. * movable');
    items.forEach((f,i)=>lines.push(['F'+(i+1)+'*',f.type,Math.round(f.cx),Math.round(f.cy),Math.round(f.w),Math.round(f.d),f.height||'?',f.color].join(' ')));
    for(const p of parts)lines.push(['P'+p.id+(p.movable?'*':''),p.name,p.x,p.y,p.w,p.d,p.h,p.color,p.kind,p.room].join(' '));
    el('summary').textContent=lines.join('\n').slice(0,19000);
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
    for(const id of ['choose','photos','remove','sendview'])el(id).disabled=busy;
    el('apply').disabled=busy||!planned.some(c=>c.check.checked);
    el('ask').textContent='Ask only';
    el('createModel').textContent=sources.length>1?'Match '+sources.length+' videos in one model':media?'Match room in new model':'Create new model';
    el('sample').hidden=!media||!view?.pick;
    el('paintPart').disabled=!targetPart||busy;
    el('correct').disabled=busy;
    el('current').hidden=!el('sendview').checked&&!view?.pick;
    el('ask').disabled=busy||reading||failed||!session.model||!el('question').value.trim();
    el('createModel').disabled=el('ask').disabled||!el('include').checked;
    el('cancel').hidden=!busy;
  }
  function validateChange(a){
    if(!a||typeof a!=='object')return;
    const p=parts.find(o=>'P'+o.id===a.target),f=items.find((o,i)=>'F'+(i+1)===a.target);
    const target=p||f,label=target&&target.name+' · '+(p?.room||a.target);
    if(a.op==='finish'){
      if(!target||f?.asset||!/^#[0-9a-f]{6}$/i.test(String(a.color))||typeof a.color!=='string'||!['matte','wood','satin','fabric','metal'].includes(a.kind))return;
      return {key:a.op+a.target,title:label+' → '+(p?a.kind+' ':'')+a.color,color:a.color,apply(){
        if(p)(base.finishes??={})[p.id]={color:a.color,kind:a.kind};
        else f.color=a.color;
      }};
    }
    const {x,y}=a;
    if(!Number.isFinite(x)||!Number.isFinite(y))return;
    const add=a.op==='add',it=add&&catalog.find(c=>c[0]===a.type);
    if(add?(!it||![0,90,180,270].includes(a.rot??0)):(a.op!=='move'||!target||(p&&!p.movable)))return;
    const size=add?aabb({w:it[2],d:it[3],rot:a.rot||0}):f?aabb(f):{hw:p.w/2,hh:p.d/2};
    const poly=ROOMS.flatMap(r=>r.poly),xs=poly.map(p=>p[0]),ys=poly.map(p=>p[1]);
    if(x-size.hw<Math.min(...xs)||x+size.hw>Math.max(...xs)||y-size.hh<Math.min(...ys)||y+size.hh>Math.max(...ys))return;
    const dx=add?x:x-(p?p.x:f.cx),dy=add?y:y-(p?p.y:f.cy);
    const title=add?'Add '+it[1]+' at '+lengthText(x)+', '+lengthText(y):'Move '+label+' · '+lengthText(Math.abs(dx))+(dx<0?' left':' right')+', '+lengthText(Math.abs(dy))+(dy<0?' up':' down');
    const blocks=parts.filter(o=>o!==p&&(o.movable||/^(wall|doorleaf|opening)/i.test(o.name))&&o.h>60)
      .map(o=>({x:o.x,y:o.y,hw:o.w/2,hh:o.d/2,name:o.name}));
    for(const o of items)if(o!==f)blocks.push({...aabb(o),x:o.cx,y:o.cy,name:o.name});
    const hit=blocks.find(o=>Math.abs(o.x-x)<size.hw+o.hw-15&&Math.abs(o.y-y)<size.hh+o.hh-15);
    return {title,key:add?[a.type,x,y].join('/'):a.op+a.target,warning:hit?'Possible overlap with '+hit.name:'',
      apply(){
        if(add){
          const obj=F(it[0],it[1],x,y,it[2],it[3],a.rot||0,it[4]);
          if(obj.type==='rug')state.furniture.unshift(obj);else state.furniture.push(obj);
        }else if(p){
          const offsets=base.offsets??={},[ox,oy]=offsets[p.id]||[0,0];
          offsets[p.id]=[ox+dx,oy+dy];
        }else Object.assign(f,{cx:x,cy:y});
      }};
  }
  function proposal(text){
    const response=[],seen=new Set();let skipped=0;
    for(const line of text.split('\n')){
      if(!line.trim().startsWith('CHANGE ')){response.push(line);continue}
      if(!el('include').checked||planned.length>=12)continue;
      try{
        const a=JSON.parse(line.trim().slice(7)),change=validateChange(a);
        if(!change||seen.has(change.key)){skipped++;continue}
        seen.add(change.key);
        const row=document.createElement('label'),check=document.createElement('input');
        check.type='checkbox';check.onchange=update;
        row.className='change';row.append(check);
        if(change.color){const dot=document.createElement('i');dot.style.background=change.color;row.append(dot)}
        row.append(document.createTextNode(change.title));
        const why=document.createElement('small');
        why.textContent=[String(a.reason||'').slice(0,240),change.warning].filter(Boolean).join(' · ');
        row.append(why);el('changes').append(row);planned.push({...change,check});
      }catch{skipped++}
    }
    el('reply').textContent=response.join('\n').trim();
    if(skipped)el('progress').textContent=skipped+' unsupported or duplicate changes left out.';
    el('apply').hidden=!planned.length;
    if(planned.length)el('changes').prepend('Select changes to apply. Check dimensions and clearance. Finishes affect the entire named part.');
  }
  el('apply').onclick=()=>{
    if(!planned.some(c=>c.check.checked)||busy)return;
    if(snap()!==snapshot||(base&&base!==mainModel())||items.some(f=>getF(f.id)!==f)){
      el('progress').textContent='Scene changed. Reopen Astra to review the current model.';return;
    }
    mutate(()=>planned.filter(c=>c.check.checked).forEach(c=>c.apply()));
    panel.close();toast('Room updated · Undo restores the previous scene');
  };
  async function run(action){
    if(busy||((action==='ask'||action==='design')&&(reading||failed)))return;
    const creating=action==='design',asking=creating||action==='ask',token=serial;
    busy=true;clearReview();
    el('apply').hidden=true;
    el('reply').textContent='';
    el('progress').textContent=creating?'Building a separate model…':action==='ask'?'Thinking…':action==='signin'?'Continue in your browser…':'Checking connection…';
    update();
    try{
      const question=el('question').value;
      const allowWalls=!media&&/\b(?:move|shift|relocate|reposition|rethink|reconfigure)\b[^.!?]{0,48}\b(?:walls?|partitions?)\b/i.test(question)&&!/(?:don't|do not|never|without|no |avoid|keep)[^.!?]{0,65}(?:wall|partition)/i.test(question);
      const input=asking?question+(creating?'\nConcept wall offsets '+(allowWalls?'enabled':'disabled'):'')+(el('include').checked?'\n\nScene data\n'+el('summary').textContent:''):undefined;
      const data=asking&&(media||el('sendview').checked)
        ?{text:input,photo:media,ranges:sources.map(r=>[r.start,r.end]),view:el('sendview').checked?await currentImage():null}:input;
      if(!panel.open&&asking)return;
      const result=await call(action,data);
      if(asking&&(!panel.open||token!==serial))return;
      if(result.status)session=result;
      else if(result.error&&action!=='ask')session={};
      el('progress').textContent=result.error||'';
      if(result.text&&creating){
        if(snapshot!==snap()){el('progress').textContent='Scene changed. Reopen Astra.';return}
        const made=await window.models.design(result.text,JSON.parse(snapshot),parts,catalog,ROOMS,originals,allowWalls,window.importStudio);
        if(!panel.open||token!==serial)return;
        if(!made.count){el('reply').textContent=made.report;el('progress').textContent='No supported changes found. Your model is unchanged.';return}
        const title=made.title||(media?'Video match':question.slice(0,36));
        if(sources.length)made.report='References sent · '+sources.length+' videos · '+originals.length+' views\n'+sources.map((r,i)=>'Clip '+(i+1)+' · frames '+r.start+'–'+r.end).join('\n')+'\n\n'+made.report;
        await window.models.branch(made.next,{title,question,report:made.report,count:made.count},snapshot);
        panel.close();
        if(!is3D())await setView('3d');
        toast(title+' · '+made.count+' changes · See Models for details');
      }else if(result.text){el('reply').textContent=result.text;proposal(result.text)}
    }catch(err){el('progress').textContent=err.name==='QuotaExceededError'?'Local model storage full. Export your scene before continuing.':creating?'Could not complete this model. '+err.message:'Connection interrupted. Try Refresh.'}
    finally{busy=false;update()}
  }
  launcher.onclick=()=>{
    if(busy||switching)return;
    view=window.View3D?.designView();
    el('compare').hidden=!view?.url;
    el('sendview').checked=false;
    el('current').hidden=true;el('current').src=view?.url||'';
    if(window.View3D?.walking())window.View3D.stopWalk();
    summarize();panel.showModal();run('status');
  };
  panel.onkeydown=e=>e.stopPropagation();
  panel.onclose=()=>{if(busy)call('cancel');remove();view=null;el('current').removeAttribute('src')};
  el('dismiss').onclick=()=>panel.close();
  el('cancel').onclick=()=>call('cancel');
  el('usage').onclick=()=>call('usage');
  el('question').oninput=el('include').onchange=el('sendview').onchange=()=>{
    el('current').hidden=!el('sendview').checked;clearReview();update()
  };
  for(const [id,action] of Object.entries({retry:'status',connect:'signin',disconnect:'disconnect',ask:'ask',createModel:'design'}))
    el(id).onclick=()=>run(action);
}
