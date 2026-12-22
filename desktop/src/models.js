// Model shelf. Each new branch checkpoints the active scene before publication.
(function(){
if(!window.floorplanDesktop?.astra)return;
const shelf=STORE+'-versions';
let working=false;
// Apply allowlisted scene operations to a detached copy, never to the active scene.
async function design(text,source,parts,catalog,rooms,frames,allowWalls,tools){
  const next=structuredClone(source),base=next.roomBox?.open&&next.furniture.find(f=>f.type==='model'&&f.asset);
  const items=next.furniture.filter(f=>f!==base).slice(0,80);
  const byId=new Map(parts.map(p=>['P'+p.id,p])),objects=new Map(items.map((f,i)=>['F'+(i+1),f]));
  const pos=rooms.flatMap(r=>r.poly),xs=pos.map(q=>q[0]),ys=pos.map(q=>q[1]);
  const left=Math.min(...xs),right=Math.max(...xs),top=Math.min(...ys),bottom=Math.max(...ys);
  const fits=(x,y,w,d)=>Number.isFinite(x)&&Number.isFinite(y)&&x-w/2>=left&&x+w/2<=right&&y-d/2>=top&&y+d/2<=bottom;
  const color=c=>typeof c==='string'&&/^#[\da-f]{6}$/i.test(c);
  const size=(n,fallback,min,max)=>Number.isFinite(n)?Math.min(max,Math.max(min,n)):fallback;
  const floor=parts.filter(p=>/^floor/i.test(p.name)&&p.top>=0&&p.top<600).map(p=>p.top);
  const ground=floor.length?Math.max(...floor):0;
  const finishes=['matte','satin','metal','wood','fabric','leather','plank','tile','stone','carpet'];
  const types={art:['art','Framed art',850,45,'#a65a3d'],curtains:['curtains','Curtains',1800,160,'#c1af96'],floorZone:['floorZone','Floor finish',3000,3000,'#b69372']};
  const counts={},notes=[],warnings=[],placed=[];
  let title='',skipped=0,count=0,read=0;
  function record(k){counts[k]=(counts[k]||0)+1;count++}
  function hide(id){
    const p=byId.get(id),f=objects.get(id);
    if(p?.movable&&base){(base.hiddenParts??={})[p.id]=true;return true}
    if(f&&next.furniture.includes(f)){next.furniture.splice(next.furniture.indexOf(f),1);return true}
    return false;
  }
  function offset(p,dx,dy){
    const loc=base.offsets??={},[x,y]=loc[p.id]||[0,0];
    loc[p.id]=[x+dx,y+dy];
  }
  function finish(id,a){
    if(!color(a.color)||!finishes.includes(a.kind))return false;
    const p=byId.get(id),f=objects.get(id);
    if(p&&base)(base.finishes??={})[p.id]={kind:a.kind,color:a.color};
    else if(f&&!f.asset)f.color=a.color;
    else if(!base&&id==='Walls')next.wallColor=a.color;
    else if(!base&&/^R[1-9]\d*$/.test(id)&&rooms[Number(id.slice(1))-1]){
      const room=next.rooms[rooms[Number(id.slice(1))-1].id];
      room.mat=({tile:'tile600',stone:'marble',carpet:'carpet'})[a.kind]||'wood';
      delete room.surface;room.tint=a.color;
    }else return false;
    return true;
  }
  for(const raw of text.split('\n')){
    const line=raw.trim().replace(/^[-*] +/,'').replace(/^`+|`+$/g,'');
    if(line.startsWith('TITLE ')){title=line.slice(6).trim().slice(0,45);continue}
    if(!line.startsWith('CHANGE ')&&!line.startsWith('{"op"')){if(line)notes.push(line.slice(0,650));continue}
    if(++read>100||count>=320){skipped++;continue}
    let a;try{a=JSON.parse(line.replace(/^CHANGE +/,''))}catch{skipped++;continue}
    if(!a||typeof a!=='object'){skipped++;continue}
    const p=byId.get(a.target),f=objects.get(a.target),x=a.x,y=a.y;
    if(a.op==='finish'){
      for(const id of new Set(Array.isArray(a.targets)?a.targets.slice(0,100):[a.target])){
        if(finish(id,a))record('finishes');else skipped++;
      }
    }else if(a.op==='move'&&(p?.movable||f)){
      const dim=p?{hw:p.w/2,hh:p.d/2}:aabb(f);
      if(!fits(x,y,dim.hw*2,dim.hh*2)){skipped++;continue}
      if(p)offset(p,x-p.x,y-p.y);else Object.assign(f,{cx:x,cy:y});
      placed.push({id:a.target,x,y,w:dim.hw*2,d:dim.hh*2,name:(p||f).name});record('moves');
    }else if(a.op==='wall'&&allowWalls&&base&&p&&/^wall([_. -]?\d+)?$/i.test(p.name)&&Number.isFinite(a.shift)&&Math.abs(a.shift)<=1500){
      const vertical=p.d>p.w,dx=vertical?a.shift:0,dy=vertical?0:a.shift;
      const walls=parts.filter(q=>/^wall/i.test(q.name));
      const interior=walls.some(q=>vertical?q.x<p.x-400:q.y<p.y-400)&&walls.some(q=>vertical?q.x>p.x+400:q.y>p.y+400);
      if(!interior||!fits(p.x+dx,p.y+dy,p.w,p.d)){skipped++;continue}
      offset(p,dx,dy);
      for(const q of parts)if(/^(skirting|opening|doorleaf|window)/i.test(q.name)&&Math.abs(q.x-p.x)<p.w/2+120&&Math.abs(q.y-p.y)<p.d/2+120)offset(q,dx,dy);
      warnings.push('Concept partition '+a.target+' shifted. Verify wall joins, trim, openings and structure.');record('partitions');
    }else if(a.op==='hide'&&hide(a.target))record('hidden');
    else if(a.op==='add'){
      const item=Object.hasOwn(types,a.type)?types[a.type]:catalog.find(c=>c[0]===a.type);
      if(!item||!Number.isFinite(x)||!Number.isFinite(y)){skipped++;continue}
      const [t,name,w0,d0,c]=item,rot=[0,90,180,270].includes(a.rot)?a.rot:0;
      const decorative=['art','rug','floorZone','curtains'].includes(t);
      const w=size(a.w,w0,decorative?300:w0*.55,decorative?14000:w0*1.7);
      const d=['art','curtains'].includes(t)?d0:size(a.d,d0,decorative?300:d0*.55,decorative?14000:d0*1.7);
      const obj=F(t,name,x,y,w,d,rot,color(a.color)?a.color:c),{hw,hh}=aabb(obj);
      if(!fits(x,y,2*hw,2*hh)||next.furniture.some(o=>o.type===t&&o!==objects.get(a.replace)&&Math.hypot(o.cx-x,o.cy-y)<120)){skipped++;continue}
      obj.lift=ground+5;
      if(t==='art'){
        obj.height=size(a.h,650,160,2400);obj.lift=ground+size(a.lift,1150,0,3500);
        const ref=Number.isInteger(a.frame)&&frames[a.frame-1],r=a.crop;
        if(ref&&Array.isArray(r)&&r.length===4&&r.every(v=>Number.isFinite(v)&&v>=0&&v<=1)&&r[2]-r[0]>.05&&r[3]-r[1]>.05){
          try{
            const cv=document.createElement('canvas');
            cv.width=Math.round((r[2]-r[0])*ref.width);cv.height=Math.round((r[3]-r[1])*ref.height);
            cv.getContext('2d').drawImage(ref,-r[0]*ref.width,-r[1]*ref.height);
            obj.asset=await tools.saveCrop(cv);obj.type='print';
          }catch{warnings.push('Used a representative print because the crop was unavailable.')}
        }
      }
      if(t==='curtains')obj.height=size(a.h,2200,350,5000);
      if(t==='floorZone'){obj.kind=['plank','tile','stone','carpet'].includes(a.kind)?a.kind:'plank';obj.lift=ground+1}
      if(t==='rug'||t==='art'){obj.accent=color(a.accent)?a.accent:'#dfceb5';obj.motif=a.motif==='geometric'?'geometric':'border'}
      if(a.replace&&!hide(a.replace)){skipped++;continue}
      if(t==='rug'||t==='floorZone')next.furniture.unshift(obj);else next.furniture.push(obj);
      if(!decorative)placed.push({x,y,w:2*hw,d:2*hh,name});
      record(t);
    }else skipped++;
  }
  if(base&&count)base.cleanView=true;
  const obstacles=parts.filter(p=>/^(wall|doorleaf|opening)/i.test(p.name)||p.movable)
    .filter(p=>!base?.hiddenParts?.[p.id]&&!placed.some(o=>o.id==='P'+p.id));
  for(let i=0;i<items.length;i++){
    const f=items[i],id='F'+(i+1);
    if(next.furniture.includes(f)&&!['rug','floorZone','print','art','curtains'].includes(f.type)&&!placed.some(o=>o.id===id)){
      const b=aabb(f);obstacles.push({name:f.name,x:f.cx,y:f.cy,w:b.hw*2,d:b.hh*2});
    }
  }
  for(const a of placed){
    const b=obstacles.find(o=>Math.abs(o.x-a.x)<(a.w+o.w)/2-40&&Math.abs(o.y-a.y)<(a.d+o.d)/2-40);
    if(b)warnings.push('Check clearance between '+a.name+' and '+b.name+'.');
    obstacles.push(a);
  }
  if(skipped)warnings.push(skipped+' unsupported or out-of-bounds edits omitted.');
  const report=[Object.entries(counts).map(([k,n])=>n+' '+k).join(' · '),...new Set(warnings),...notes].join('\n');
  return {next,title,count,report};
}
function entries(){return JSON.parse(localStorage.getItem(shelf)||'[]')}
function checkpoint(current,next){
  const list=entries();
  for(const scene of [current,next]){
    const i=list.findIndex(s=>s.variant.id===scene.variant.id);
    if(i<0)list.push(scene);else list[i]=scene;
  }
  // If storage is full the write throws before the visible model changes.
  localStorage.setItem(shelf,JSON.stringify(list));
}
function named(s){
  const copy=structuredClone(s);
  if(!copy.variant)copy.variant={id:crypto.randomUUID(),name:'Original · '+new Date().toLocaleString(),history:[]};
  return copy;
}
async function switchTo(next,expected){
  if(working||switching)throw Error('Finish switching models first.');
  working=true;
  try{
    await window.importStudio.restore(next);
    if(snap()!==expected)throw Error('Scene changed. Try again from the current model.');
    const current=named(state);
    checkpoint(current,next);
    localStorage.setItem(STORE,JSON.stringify(next));
    try{
      if(window.View3D?.walking())window.View3D.stopWalk();
      state=next;ui.sel=null;ui.mA=ui.mCur=null;undoStack.length=redoStack.length=0;
      renderAll();fitView();
      if(is3D())window.View3D.assetsReady();
      refresh();
    }catch(e){state=current;save();renderAll();throw e}
  }finally{working=false}
}
const button=document.createElement('button');
button.className='btn';button.style.cssText='max-width:155px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;background:#e4ede9;color:#184b46';
$('#stOpen').before(button);
const dialog=document.createElement('dialog');
dialog.id='models';
dialog.innerHTML=`<style>
#models{border:none;background:#faf9f5;color:#253633;border-radius:20px;width:min(460px,92vw);max-height:82vh;margin:auto;padding:24px;font:14px/1.45 system-ui}
#models::backdrop{background:#16292577;backdrop-filter:blur(4px)}
#models button{font:inherit;border:0;cursor:pointer;padding:10px 13px;border-radius:9px;background:#e6eee9}
#models h2{margin:0 auto 0 0;font-size:22px}
#models .shelfHead{display:flex;align-items:center;gap:10px}
#models .option{display:block;text-align:left;color:inherit;background:white;width:100%;margin:8px 0;padding:16px;border:1px solid #dde1db;overflow-wrap:anywhere}
#models small{display:block;color:#68716e;margin-top:4px}
#models .active{border-color:#28605b;background:#ebf5ef}
#models pre{white-space:pre-wrap;overflow-wrap:anywhere;font:inherit}
</style><div class="shelfHead"><h2>Your models</h2><button>Close</button></div>
<p>Switch between locally saved versions. Export a model to keep a portable copy.</p>
<div id="modelRows"></div><pre></pre>`;
document.body.append(dialog);
const note=dialog.querySelector('pre');
dialog.querySelector('button').onclick=()=>dialog.close();
dialog.onkeydown=e=>e.stopPropagation();
function refresh(){
  const name=state.variant?.name;
  button.textContent=name?'Models · '+name:'Models';
  button.title=name||'Your saved versions';
}
button.onclick=()=>{
  if(switching||working)return;
  const rows=dialog.querySelector('#modelRows');rows.replaceChildren();
  const current=named(state);
  note.textContent=current.variant.report||'';
  for(const s of [current,...entries().reverse().filter(x=>x.variant.id!==current.variant.id)]){
    const v=s.variant,active=s===current,b=document.createElement('button');
    b.className='option'+(active?' active':'');
    const title=document.createElement('b'),detail=document.createElement('small');
    title.textContent=v.name;detail.textContent=[active?'Current':'Open',v.parentName?'From '+v.parentName:'',v.count?v.count+' changes':''].filter(Boolean).join(' · ');
    b.append(title,detail);rows.append(b);
    b.onclick=async()=>{
      if(active)return;
      try{await switchTo(s,snap());dialog.close();toast(v.name)}
      catch(e){note.textContent=e.message}
    };
  }
  dialog.showModal();
};
refresh();
window.models={design,refresh,switchTo,async branch(next,{title,question,report,count},expected){
  const parent=named(state);
  next.variant={id:crypto.randomUUID(),name:title.slice(0,56),parentName:state.variant?.name||'Original',
    history:[...(parent.variant.history||[]),question.slice(0,450)].slice(-4),report:report.slice(0,4000),count};
  await switchTo(next,expected);
}};
})();