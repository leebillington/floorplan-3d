import * as THREE from 'three';
import {OrbitControls} from 'three/addons/controls/OrbitControls.js';

const dialog=$('#studio'), box=$('#stPreview'), mode=$('#stUse'), fields=$('#stFields'), ok=$('#stApply'), status=$('#stStatus');
let pending, drop, viewer, points=[], serial=0, editRef=false;
const cache=new Map(), refs=s=>[...new Set([s.reference?.key,...s.furniture.map(f=>f.asset),...Object.values(s.rooms||{}).map(r=>r.surface)].filter(Boolean))];
const allowed=['glb','obj','stl','jpg','jpeg','webp','png'];
const key=()=>crypto.randomUUID();
const dbOp=(id,record)=>new Promise((resolve,reject)=>{
  const req=indexedDB.open('floorplan-files-v1',1);
  req.onupgradeneeded=()=>req.result.createObjectStore('files');
  req.onerror=()=>reject(Error('Browser storage unavailable.'));
  req.onsuccess=()=>{
    const db=req.result, tx=db.transaction('files',record?'readwrite':'readonly'), table=tx.objectStore('files');
    const job=record?table.put(record,id):table.get(id);
    tx.oncomplete=()=>{db.close();resolve(job.result)};
    tx.onabort=()=>{db.close();reject(Error('Storage full. Free some browser space and retry.'))};
  };
});
function fail(msg){throw Error(msg)}
async function parse(record){
  const {file,ext}=record;
  if(!allowed.includes(ext)||!file.size||file.size>40*1024*1024) fail('Use a supported, non-empty file under 40 MB.');
  if(['jpg','jpeg','png','webp'].includes(ext)){
    const image=await createImageBitmap(file);
    const c=document.createElement('canvas'), ratio=Math.min(1,2560/Math.max(image.width,image.height));
    c.width=Math.max(1,Math.round(image.width*ratio)); c.height=Math.max(1,Math.round(image.height*ratio));
    c.getContext('2d').drawImage(image,0,0,c.width,c.height); image.close();
    return {record,c,w:c.width,h:c.height,url:c.toDataURL('image/webp',.94)};
  }
  let root;
  if(ext==='glb'){
    const {GLTFLoader}=await import('./vendor/import/loaders/GLTFLoader.js');
    const manager=new THREE.LoadingManager();
    manager.setURLModifier(url=>/^(blob:|data:image\/(jpeg|png|webp);base64,)/i.test(url)?url:fail('Embed all images and buffers in the GLB first.'));
    const buf=await file.arrayBuffer(), v=new DataView(buf);
    if(v.getUint32(0,true)!==0x46546c67) fail('This is not a GLB file.');
    const info=JSON.parse(new TextDecoder().decode(new Uint8Array(buf,20,v.getUint32(12,true))));
    for(const i of [...info.buffers||[],...info.images||[]]) if(i.uri&&!/^data:image\/(jpeg|png|webp);base64,/i.test(i.uri))fail('Use a self-contained GLB with embedded textures.');
    if(info.skins?.length)fail('Export a static mesh without a skeleton.');
    root=(await new GLTFLoader(manager).parseAsync(buf,'')).scene;
  } else if(ext==='obj'){
    const {OBJLoader}=await import('./vendor/import/loaders/OBJLoader.js');
    root=new OBJLoader().parse(await file.text());
  } else {
    const {STLLoader}=await import('./vendor/import/loaders/STLLoader.js');
    root=new THREE.Mesh(new STLLoader().parse(await file.arrayBuffer()),new THREE.MeshStandardMaterial({color:0xc4b49f,roughness:.65}));
  }
  let tris=0;const remove=[];
  root.traverse(o=>{
    if(o.isLight||o.isCamera) remove.push(o);
    if(o.isMesh){
      const geo=o.geometry;
      tris+=(geo.index||geo.attributes.position).count/3;
      if(!geo.attributes.normal)geo.computeVertexNormals();
      o.castShadow=o.receiveShadow=true;
      o.userData.studioShared=true;
    }
  });
  remove.forEach(o=>o.removeFromParent());
  if(!tris||tris>750000)fail('Use a model with faces and fewer than 750,000 triangles.');
  const source=new THREE.Group();source.add(root);
  return {record,source,tris:Math.round(tris)};
}
function oriented(a,axis){
  const obj=a.source.clone(true);
  obj.rotation.x=axis==='z'?-Math.PI/2:axis==='flip'?Math.PI:0;
  const bounds=new THREE.Box3().setFromObject(obj,true);
  const size=bounds.getSize(new THREE.Vector3()),center=bounds.getCenter(new THREE.Vector3());
  if(![size.x,size.y,size.z].every(n=>Number.isFinite(n)&&n>0))fail('The model must have width, height and depth. Check the up axis or re-export the mesh.');
  obj.position.set(-center.x,-bounds.min.y,-center.z);
  const group=new THREE.Group(); group.add(obj);
  return {group,size};
}
function texture(a){
  if(!a.tex){a.tex=new THREE.CanvasTexture(a.c);a.tex.colorSpace=THREE.SRGBColorSpace;a.tex.wrapS=a.tex.wrapT=THREE.RepeatWrapping}
  return a.tex;
}
// Tiled surface patterns for imported and native objects.
const patternCache=new Map();
function pattern(kind){
  if(patternCache.has(kind))return patternCache.get(kind);
  const canvas=document.createElement('canvas');canvas.width=canvas.height=512;
  const ctx=canvas.getContext('2d');let seed=183;
  const rand=()=>((seed=seed*16807%2147483647)/2147483647);
  const gray=v=>'rgb('+v+','+v+','+v+')';
  ctx.fillStyle='#eee';ctx.fillRect(0,0,512,512);
  if(kind==='wood'||kind==='plank'){
    for(let row=0;row<12;row++){
      const h=512/12,y=h*row,offset=-(row%3)*128;
      for(let x=offset;x<512;x+=512){
        ctx.fillStyle=gray(216+Math.floor(rand()*35));ctx.fillRect(x,y,512,h);
        ctx.strokeStyle='#999';ctx.lineWidth=1.2;ctx.strokeRect(x,y,512,h);
        ctx.strokeStyle='rgba(74,55,39,.14)';ctx.lineWidth=.8;
        for(let i=0;i<24;i++){
          let b=y+3+rand()*(h-6);ctx.beginPath();ctx.moveTo(x,b);ctx.bezierCurveTo(x+130,b+rand()*7-4,x+320,b+rand()*8-4,x+511,b);ctx.stroke()
        }
      }
    }
  }else if(kind==='tile'||kind==='stone'){
    ctx.fillStyle='#a49e92';ctx.fillRect(0,0,512,512);
    for(let x=0;x<512;x+=128)for(let y=0;y<512;y+=128){
      ctx.fillStyle=gray(227+Math.floor(rand()*26));ctx.fillRect(x+1,y+1,126,126);
    }
    if(kind==='stone')for(let i=0;i<35;i++){
      const x=rand()*512;ctx.strokeStyle='rgba(90,90,85,.13)';ctx.beginPath();ctx.moveTo(x,0);
      ctx.bezierCurveTo(x-100,210,x+160,350,x+45,512);ctx.stroke();
    }
  }else{
    for(let i=0;i<512;i+=3){
      ctx.fillStyle='rgba(45,45,45,.1)';ctx.fillRect(0,i,512,1);ctx.fillRect(i,0,1,512);
    }
  }
  const pixels=ctx.getImageData(0,0,512,512);
  for(let i=0;i<pixels.data.length;i+=4){
    const d=(rand()-.5)*(kind==='carpet'?90:16);for(let j=0;j<3;j++)pixels.data[i+j]+=d;
  }
  ctx.putImageData(pixels,0,0);
  const map=new THREE.CanvasTexture(canvas);map.colorSpace=THREE.SRGBColorSpace;
  map.wrapS=map.wrapT=THREE.RepeatWrapping;map.anisotropy=4;
  patternCache.set(kind,map);return map;
}
function dressMesh(mesh,finish){
  if(!['plank','tile','stone','carpet','fabric','wood','leather'].includes(finish.kind))return;
  const geo=mesh.geometry.clone(),attr=geo.attributes.position,uv=new Float32Array(attr.count*2);
  const p=new THREE.Vector3(),scale=finish.kind==='fabric'?.65:2.4;
  geo.computeBoundingBox();
  const size=geo.boundingBox.getSize(new THREE.Vector3()).multiply(mesh.getWorldScale(new THREE.Vector3()));
  const floor=['tile','stone','carpet','plank'].includes(finish.kind)||size.y<Math.min(size.x,size.z);
  for(let i=0;i<attr.count;i++){
    p.fromBufferAttribute(attr,i).applyMatrix4(mesh.matrixWorld);
    uv[i*2]=(floor||size.x>size.z?p.x:p.z)/scale;uv[i*2+1]=(floor?p.z:p.y)/scale;
  }
  geo.setAttribute('uv',new THREE.BufferAttribute(uv,2));mesh.geometry=geo;
  mesh.userData.studioShared=false;
  for(const m of [].concat(mesh.material))if(m?.userData.planPaint){m.map=pattern(finish.kind);m.needsUpdate=true}
}
async function saveCrop(canvas){
  const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/png'));
  if(!blob)throw Error('Artwork crop unavailable');
  const id=key(),record={file:new File([blob],'artwork.png',{type:'image/png'}),ext:'png'};
  const a=await parse(record);await dbOp(id,record);cache.set(id,a);return id;
}
function instance(f,inspect=false){
  const a=cache.get(f.asset);
  if(!a)return null;
  const g=new THREE.Group();
  if(a.source){
    const {group,size}=oriented(a,f.axis);
    group.scale.set(f.w/1000/size.x,f.height/1000/size.y,f.d/1000/size.z);
    // Stable traversal indexes keep finish changes local to this instance.
    let index=0;
    group.traverse(mesh=>{
      if(!mesh.isMesh)return;
      // GLTFLoader splits one object with several materials into sibling meshes.
      const parent=mesh.parent;
      const unit=parent.isGroup&&parent.userData.name&&parent.children.every(o=>o.isMesh&&!o.userData.name)?parent:mesh;
      if(unit.userData.planUnit===undefined)unit.userData.planUnit=index++;
      const id=unit.userData.planUnit;
      mesh.userData.planPart=id;
      if(f.hiddenParts?.[id]===true || (f.cleanView&&/^(overlay|roomname|dimension|label)/i.test(unit.userData.name||unit.name)))mesh.visible=false;
      const finish=f.finishes?.[id],hex=finish?.color;
      if(typeof hex!=='string'||!/^#[0-9a-f]{6}$/i.test(hex))return;
      const paint=material=>{
        if(!material?.color)return material;
        const m=material.clone();
        m.color.set(hex);
        m.map=null;
        m.vertexColors=false;
        if('roughness' in m){
          const kind=finish.kind;
          m.roughness=kind==='metal'?.29:kind==='satin'||kind==='leather'||kind==='tile'?.45:kind==='wood'||kind==='plank'||kind==='stone'?.62:.92;
          m.metalness=kind==='metal'?.83:0;
        }
        m.userData.planPaint=true;
        return m;
      };
      mesh.material=Array.isArray(mesh.material)?mesh.material.map(paint):paint(mesh.material);
    });
    g.add(group);
  }else{
    const w=f.w/1000,h=f.height/1000,d=f.d/1000;
    a.frame ||= new THREE.MeshStandardMaterial({color:0x583f2d});
    a.print ||= new THREE.MeshBasicMaterial({map:texture(a),toneMapped:false});
    const panel=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),a.frame); panel.position.y=h/2;
    const print=new THREE.Mesh(new THREE.PlaneGeometry(w*.958,h*.958),a.print); print.position.set(0,h/2,d/2+.001);
    g.add(panel,print);
  }
  g.position.set((f.cx-6000)/1000,(f.lift||0)/1000,(f.cy-5300)/1000);
  g.rotation.y=-f.rot*Math.PI/180;g.userData.fid=f.id;
  if(f.offsets&&a.source){
    g.updateMatrixWorld(true);
    g.traverse(o=>{
      const delta=f.offsets[o.userData.planUnit];
      if(!Number.isInteger(o.userData.planUnit)||!Array.isArray(delta)||delta.length!==2||!delta.every(x=>Number.isFinite(x)&&Math.abs(x)<150000))return;
      const p=o.getWorldPosition(new THREE.Vector3());
      p.x+=delta[0]/1000;p.z+=delta[1]/1000;
      o.position.copy(o.parent.worldToLocal(p));
    });
  }
  if(a.source&&f.finishes&&!inspect){
    g.updateMatrixWorld(true);
    g.traverse(o=>{const style=f.finishes[o.userData.planPart];if(o.isMesh&&style&&o.visible)dressMesh(o,style)});
  }
  return g;
}
function inspectParts(f){
  const root=instance(f,true),parts=[];
  if(!root)return parts;
  root.updateMatrixWorld(true);
  root.traverse(o=>{
    if(parts.length>=350||!Number.isInteger(o.userData.planUnit))return;
    const id=o.userData.planUnit;
    if(f.hiddenParts?.[id]===true)return;
    const name=String(o.userData.name||o.name||'Surface').slice(0,42);
    if(/overlay|roomname|dimension|label/i.test(name))return;
    const bounds=new THREE.Box3().setFromObject(o,true),p=bounds.getCenter(new THREE.Vector3()),size=bounds.getSize(new THREE.Vector3());
    const mat=[].concat((o.isMesh?o:o.children[0]).material)[0];
    const room=String(o.userData.room||'').slice(0,38);
    const movable=(!o.isMesh||!o.children.length)&&/^(table|chair|sofa|bed|stool|storage|desk|armchair|couch|shelf|cabinet|rug|lamp|tv|bench|dresser|nightstand)([_ .-]?\d+)?$/i.test(name);
    parts.push({id,name,room,movable,top:Math.round(bounds.max.y*1000),x:Math.round(p.x*1000+6000),y:Math.round(p.z*1000+5300),
      w:Math.round(size.x*1000),d:Math.round(size.z*1000),h:Math.round(size.y*1000),
      color:mat?.color?'#'+mat.color.getHexString():'',kind:f.finishes?.[id]?.kind||mat?.name?.slice(0,18)||''});
    for(const m of [].concat(o.material))if(m?.userData.planPaint)m.dispose();
  });
  return parts;
}
function floor(id,original){
  const r=state.rooms[id],a=cache.get(r.surface);
  if(!a?.c)return original;
  a.surfaces ||=new Map();
  const k=r.repeat;
  if(!a.surfaces.has(k)){
    const map=texture(a).clone(); map.repeat.set(1000/k,1000*a.w/(k*a.h));map.needsUpdate=true;
    a.surfaces.set(k,new THREE.MeshStandardMaterial({map,roughness:.72,aoMap:original.aoMap,lightMap:original.lightMap}));
  }
  const m=a.surfaces.get(k);m.lightMapIntensity=original.lightMapIntensity;return m;
}
function overlay(){
  const ref=state.reference,a=cache.get(ref?.key),layer=$('#gReference');
  layer.replaceChildren();$('#stBar').hidden=!ref;
  if(!ref||!a?.url)return;
  const img=document.createElementNS('http://www.w3.org/2000/svg','image');
  for(const [attr,val] of Object.entries({href:a.url,x:ref.x,y:ref.y,width:ref.w,height:ref.h,opacity:ref.opacity,preserveAspectRatio:'none'}))img.setAttribute(attr,val);
  layer.append(img);$('#stOpacity').value=Math.round(100*ref.opacity);
}
function stopPreview(){
  if(viewer){viewer.controls.dispose();viewer.renderer.dispose();viewer.observer.disconnect();viewer=null}
  box.replaceChildren();
}
function previewModel(){
  stopPreview();
  const {group,size}=oriented(pending,$('#stAxis').value);
  pending.size=size;
  const renderer=new THREE.WebGLRenderer({antialias:true,alpha:true}), scene=new THREE.Scene(),cam=new THREE.PerspectiveCamera(34,1,.01,100);
  renderer.setPixelRatio(Math.min(2,devicePixelRatio));
  box.append(renderer.domElement);
  renderer.toneMapping=THREE.ACESFilmicToneMapping; renderer.toneMappingExposure=.83;
  const controls=new OrbitControls(cam,renderer.domElement);
  controls.enablePan=false;controls.minDistance=.65;controls.maxDistance=9;
  group.rotation.y=-(+val('Rot')||0)*Math.PI/180;
  const scale=1/size.length();group.scale.setScalar(scale);group.position.y=-size.y*scale/2;
  const sun=new THREE.DirectionalLight(0xfff0d9,1.65);sun.position.set(3,4,2);
  scene.add(group,new THREE.HemisphereLight(0xffffff,0xb5babc,1.3),sun);
  const draw=()=>renderer.render(scene,cam);
  const observer=new ResizeObserver(()=>{
    if(viewer?.renderer!==renderer)return;
    cam.aspect=box.clientWidth/Math.max(1,box.clientHeight);cam.updateProjectionMatrix();
    renderer.setSize(box.clientWidth,box.clientHeight);draw();
  });
  viewer={controls,renderer,observer};observer.observe(box);
  cam.position.set(1.22,.83,1.65);controls.addEventListener('change',draw);controls.update();
}
function photoPreview(){
  stopPreview();
  const c=document.createElement('canvas'),a=pending;
  c.width=a.w;c.height=a.h;
  box.append(c);
  const calibrate=['room','ref'].includes(mode.value);
  function paint(){
    const ctx=c.getContext('2d');ctx.clearRect(0,0,c.width,c.height);ctx.drawImage(a.c,0,0);
    const radius=Math.max(c.width,c.height)*.013;
    if(calibrate){
      ctx.lineWidth=radius*.4;ctx.strokeStyle='#00665c';ctx.fillStyle='#27bf9940';
      if(points.length===2){
        const [p,q]=points;ctx.fillRect(p.x,p.y,q.x-p.x,q.y-p.y);ctx.strokeRect(p.x,p.y,q.x-p.x,q.y-p.y);
      }
      for(const p of points){ctx.beginPath();ctx.arc(p.x,p.y,radius,0,Math.PI*2);ctx.fillStyle='white';ctx.fill();ctx.stroke()}
    }
  }
  paint();
  if(calibrate||mode.value==='paint'){
    c.style.cursor='crosshair';
    c.onclick=e=>{
      const r=c.getBoundingClientRect(),k=Math.min(r.width/a.w,r.height/a.h);
      const x=a.w/2+(e.clientX-r.left-r.width/2)/k,y=a.h/2+(e.clientY-r.top-r.height/2)/k;
      if(x<0||x>a.w||y<0||y>a.h)return;
      if(mode.value==='paint'){
        const pixel=c.getContext('2d').getImageData(Math.floor(x),Math.floor(y),1,1).data;
        const field=$('#stPaint');
        field.value='#'+Array.from(pixel.slice(0,3)).map(n=>n.toString(16).padStart(2,'0')).join('');field.oninput();
        paint();const ctx=c.getContext('2d');ctx.beginPath();ctx.arc(x,y,Math.max(c.width,c.height)*.02,0,Math.PI*2);
        ctx.strokeStyle='#fff';ctx.lineWidth=c.width*.009;ctx.stroke();ctx.strokeStyle='#252525';ctx.lineWidth=c.width*.003;ctx.stroke();return;
      }
      if(points.length===2)points=[];
      points.push({x,y});paint();sizeChanged();
    }
  }
}


const option=(value,name)=>`<option value="${esc(value)}">${esc(name)}</option>`;
const input=(id,label,value,type='number')=>`<label>${label}<input id="st${id}" type="${type}" ${type==='number'?'step="any"':''} value="${esc(value)}"></label>`;
const selectField=(id,label,opts)=>`<label>${label}<select id="st${id}">${opts}</select></label>`;
const pair=(a,b)=>`<div class="stPair">${a+b}</div>`;
const val=id=>$('#st'+id)?.value;
const mm=id=>Math.round(+val(id)*+(val('Units')||1));
const units=()=>selectField('Units','Display units',option(1,'mm')+option(25.4,'inches')+option(304.8,'feet')+option(1000,'meters'));
const selected=()=>ui.sel?.kind==='furn'&&getF(ui.sel.id);
const target=()=>ROOMS.find(r=>r.id===val('Room'))||ROOMS[0];
const dims=()=>{
  const a=pending,w=mm('Width');
  if(a.source){
    const factor=+val('Width')*+val('Units')/a.size[val('Basis')];
    const v=axis=>+(a.size[axis]*factor).toFixed(3);
    return {w:v('x'),d:v('z'),h:v('y')};
  }
  const [p,q]=points.length===2?points:[{x:0,y:0},{x:a.w,y:a.h}];
  const dx=Math.abs(p.x-q.x),dy=Math.abs(p.y-q.y),k=w/dx;
  return {w,d:Math.round(k*dy),h:Math.round(w*a.h/a.w),k,x:(p.x+q.x)/2,y:(p.y+q.y)/2};
};
function sizeChanged(){
  const t=mode.value;
  if(t==='json'||t==='paint')return;
  const {w,d,h,k}=dims(), ref=t==='room'||t==='ref';
  let warning='';
  if(pending.source&&![w,d,h].every(n=>n>0&&n<=100000))warning='Check file units or enter one known length. Each dimension must be under 100 m.';
  else if(!pending.source&&!(w>=10&&w<=30000))warning='Enter a width between 10 mm and 30 m.';
  else if(ref&&points.length===1)warning='Select the opposite corner.';
  else if(ref&&(!Number.isFinite(k)||d<50||d>30000))warning='Choose two opposite corners with a measurable width and depth.';

  else if(t==='room'&&(w<600||d<600||w>15000||d>15000))warning='Room sides must be between 600 mm and 15 m.';
  else if(t==='art'&&!(h<=30000))warning='Check the up axis and model scale.';
  else if(t==='art'&&!(mm('Lift')>=0&&mm('Lift')<30000))warning='Enter a valid height above the floor.';
  ok.disabled=!!warning;
  const info=pending.source?`${[w,d,h].map(n=>+(n/+val('Units')).toFixed(3)).join(' × ')} ${$('#stUnits').selectedOptions[0].text} · W × D × H`:ref?`${w} × ${d} mm · ${points.length?'Selected area':'Full image'}`:t==='art'?`${w} × ${h} mm · W × H`:`Repeats every ${w} mm`;
  $('#stMeasure').textContent=warning||info;
  $('#stMeasure').style.color=warning?'#a24326':'#215955';
  if(ref)$('#stCaption').textContent=points.length===1?'Now choose the opposite corner':points.length===2?'Click to start the selection again':'Mark two opposite corners or use the full image';
}

function sceneBox(f){
  const rad=f.rot*Math.PI/180,c=Math.abs(Math.cos(rad)),s=Math.abs(Math.sin(rad));
  return {w:Math.max(2400,Math.ceil(f.w*c+f.d*s)+1000),d:Math.max(2400,Math.ceil(f.w*s+f.d*c)+1000),open:true};
}
function scaleModel(f){
  if(!f)return;
  const a=cache.get(f.asset);
  if(!a?.source)return toast('Model is still loading. Try again in a moment.');
  if(window.View3D?.walking())window.View3D.stopWalk();
  if(!openStudio())return;
  review({...a,adjust:f});
  $('#studioTitle').textContent='Scale model';
}
function modelFields(a,t,old,room,name,measure){
  const adjusting=t==='scale', existing=adjusting?a.adjust:t==='replace'?old:null;
  const axis=selectField('Axis','Up axis',option('y','Y up')+option('z','Z up')+option('flip','Y down'));
  const rot=selectField('Rot','Rotation', [0,90,180,270].map(n=>option(n,n+'°')).join(''));
  const basis=selectField('Basis','Known dimension',option('x','Width')+option('z','Depth')+option('y','Height'));
  const sourceUnits=selectField('Source','File units',option(1000,'Meters')+option(10,'Centimeters')+option(1,'Millimeters')+option(25.4,'Inches')+option(304.8,'Feet'));
  fields.innerHTML=(adjusting?'':name)+pair(axis,adjusting?sourceUnits:rot)+(adjusting?'':sourceUnits)+
    '<div id="stNative" style="font-size:12px;margin:6px 0;color:#575a52"></div>'+
    pair(basis,units())+input('Width','Actual length',1)+
    '<button type="button" id="stEight" style="margin-top:8px;padding:6px 9px;font-size:12px">Use 96″ model height</button>'+measure+
    (t==='add'?room:'');
  $('#stAxis').value=adjusting?existing.axis||'y':a.record.ext==='stl'?'z':'y';
  $('#stSource').value=a.record.ext==='stl'?'1':'1000';
  $('#stUnits').value=imperial?'25.4':'1';
  const showNative=()=>{
    const v=a.size;
    $('#stNative').textContent='Source W × D × H · '+[v.x,v.z,v.y].map(n=>+n.toPrecision(6)).join(' × ')+' '+$('#stSource').selectedOptions[0].text.toLowerCase();
  };
  const readNative=()=>{
    showNative();$('#stWidth').value=+(a.size[val('Basis')]*+val('Source')/+val('Units')).toFixed(5);
    sizeChanged();
  };
  previewModel();showNative();
  if(existing)$('#stWidth').value=+(existing.w/+val('Units')).toFixed(5);
  else readNative();
  $('#stSource').onchange=readNative;
  $('#stBasis').onchange=readNative;
  $('#stAxis').onchange=()=>{previewModel();readNative()};
  if($('#stRot'))$('#stRot').onchange=()=>previewModel();
  $('#stEight').onclick=()=>{
    $('#stBasis').value='y';
    $('#stUnits').value='25.4';$('#stUnits').onchange();
    $('#stWidth').value=96;sizeChanged();
  };
}

function configure(){
  const a=pending,t=mode.value, old=selected();
  ok.disabled=false;status.textContent='';points=[];
  const title=(label)=>$('#stCaption').textContent=label;
  const room=selectField('Room','Place in',(drop&&t!=='surface'?option('drop','Drop location'):'')+ROOMS.filter(r=>r.at&&r.counted!==false).map(r=>option(r.id,state.rooms[r.id].name)).join(''));
  const name=input('Name','Name',a.record.file.name.replace(/\.[^.]+$/,'').slice(0,100),'text');
  const width=w=>pair(input('Width',t==='surface'?'Repeat width':'Width',w),units());
  const measure='<div id="stMeasure" style="font-size:13px;margin-top:10px;font-weight:600"></div>';
  let info='';
  if(t==='json'){
    stopPreview();const p=document.createElement('strong');p.textContent=`${a.project.furniture.length} item${a.project.furniture.length===1?'':'s'} · ${refs(a.project).length} files`;box.append(p);
    title('Saved project');fields.replaceChildren();info='Opens this layout in place of the current one. Undo restores the previous project.';ok.textContent='Open project';
  }else if(a.source){
    modelFields(a,t,old,room,name,measure);
    title('Drag to orbit · Scroll to zoom');
    info=t==='replace'?`Replaces ${old.name} at its current position. Rotation is relative to the original.`:a.record.ext==='glb'?'Embedded materials retained. Confirm the width before placing.':'Confirm the width and up axis. Single-file geometry only. Use GLB for textures.';
    if(t==='scene')info='Creates an empty floor around this model and replaces your current layout. Undo restores it. The mesh stays a single object.';
    if(t==='scale')info='Scales all axes together. Use 96″ only when the full model height matches the wall height. Undo restores the original.';
    ok.textContent=t==='scale'?'Apply scale':t==='scene'?'Start new scene':t==='replace'?'Replace item':'Place model';
  }else{
    title('Image preview');
    if(t==='paint'){
      title('Click the photo to pick a wall color');
      fields.innerHTML='<label>All walls in 3D<input id="stPaint" style="padding:4px;height:46px" type="color"></label><strong id="stHex"></strong>';
      const field=$('#stPaint');field.value=state.wallColor||'#f4f1eb';
      field.oninput=()=>$('#stHex').textContent=field.value.toUpperCase();
      field.oninput();info='Choose a point in the photo or fine-tune the swatch. Only the color is saved. Lighting in your photo affects the result.';
      ok.textContent='Paint walls';
    }else if(t==='art'){
      fields.innerHTML=name+room+width(900)+input('Lift','Bottom above floor (same units)',1100)+measure;
      info='Adds a framed print. Drag and rotate it against a wall in the plan.';ok.textContent='Add framed photo';
    }else if(t==='surface'){
      fields.innerHTML=room+width(1000)+measure;info='Uses the photo as a repeating 3D floor finish. For best results, use a straight-on texture. Choose a standard floor to remove it.';ok.textContent='Apply finish';
    }else{
      fields.innerHTML=(t==='room'?input('Name','Room name','My room','text'):'')+width(t==='room'?4000:editRef?state.reference.w:12000)+measure+
        (t==='ref'?pair(input('X','Center X (mm)',editRef?state.reference.x+state.reference.w/2:Math.round(drop?.x??6000)),input('Y','Center Y (mm)',editRef?state.reference.y+state.reference.h/2:Math.round(drop?.y??5300))):'')+
        '<label>Overlay opacity<input id="stAlpha" type="range" min="0" max="100" value="'+(editRef?Math.round(state.reference.opacity*100):55)+'"></label>';
      info=t==='room'?'Use a top-down plan. Mark the inside corners of one rectangle and enter its actual width. Creates four walls and a floor, replacing this layout. Undo restores it.':'Enter the width of the highlighted rectangle or entire image. The image stays behind furniture in 2D.';
      ok.textContent=t==='room'?'Create room':'Apply overlay';
    }
    photoPreview();
  }
  if($('#stRoom')&&ui.sel?.kind==='room'&&!drop&&[...$('#stRoom').options].some(o=>o.value===ui.sel.id))$('#stRoom').value=ui.sel.id;
  if($('#stUnits')){
    let factor=+val('Units');
    $('#stUnits').onchange=()=>{
      const next=+val('Units');
      for(const id of ['Width','Lift'])if($('#st'+id))$('#st'+id).value=+(+val(id)*factor/next).toFixed(5);
      factor=next;sizeChanged();
    };
    if(!a.source&&imperial){$('#stUnits').value='25.4';$('#stUnits').onchange()}
  }
  $('#stInfo').textContent=info;fields.oninput=sizeChanged;sizeChanged();
}
function openStudio(point=null){
  if(switching||window.View3D?.walking())return toast('Finish switching views or exit Walk first.');
  serial++;stopPreview();pending=null;drop=point;editRef=false;
  $('#stHome').hidden=false;$('#stWork').hidden=ok.hidden=$('#stBack').hidden=true;
  status.textContent='';$('#studioTitle').textContent='Bring your space in';
  if(!dialog.open)dialog.showModal();
  return true;
}
function review(a){
  pending=a;
  $('#stHome').hidden=true;$('#stWork').hidden=ok.hidden=$('#stBack').hidden=false;
  $('#studioTitle').textContent=a.project?'Open a project':a.source?'Place a 3D model':'Use an image';
  $('#stFile').textContent=a.record.file.name;
  $('#stMeta').textContent=a.record.ext.toUpperCase()+' · '+(a.source?a.tris.toLocaleString()+' triangles':a.project?'Project':a.w+' × '+a.h+' px')+' · '+(a.record.file.size/1048576).toFixed(2)+' MB';
  mode.innerHTML=a.adjust?option('scale','Resize existing model'):a.project?option('json','Open saved plan'):a.source?option('add','New object')+option('scene','Start a scene with this model')+(selected()?option('replace','Replace selected item'):''):option('ref','2D plan overlay')+option('room','New room from plan')+option('art','Framed photo')+option('surface','3D floor finish')+option('paint','Sample wall paint');
  if(!a.adjust&&a.source&&selected()&&!drop)mode.value='replace';
  configure();
}
async function readFile(file){
  const token=++serial;
  status.textContent='Preparing preview…';
  try{
    const ext=file.name.split('.').pop().toLowerCase(),record={ext,file};
    if(file.size>120*1024*1024)fail('This file is too large for the browser editor.');
    const a=ext==='json'?{record,project:validate(JSON.parse(await file.text()))}:await parse(record);
    if(token!==serial)return;
    review(a);
  }catch(e){if(token===serial){openStudio();status.textContent='Could not preview this file. '+e.message}}
}


function validate(s){
  const validKey=id=>typeof id==='string'&&/^[a-zA-Z0-9_-]{1,90}$/.test(id);
  const numeric=n=>Number.isFinite(n)&&Math.abs(n)<1e7;
  if(s?.wallColor&&!/^#[\da-f]{6}$/i.test(s.wallColor))fail('Invalid wall finish.');
  if(!s||!Array.isArray(s.furniture)||s.furniture.length>3000)fail('Choose a Floor Plan 3D project.');
  for(const f of s.furniture){
    if(!validKey(f.id)||!validKey(f.type)||![f.cx,f.cy,f.w,f.d,f.rot].every(numeric)||!/^#[\da-f]{3,8}$/i.test(f.color)||typeof f.name!=='string'||(f.asset&&(!numeric(f.height)||!numeric(f.lift||0))))fail('Invalid furniture in this plan.');
  }
  if(s.roomBox&&![s.roomBox.w,s.roomBox.d].every(n=>numeric(n)&&n>=600&&n<=(s.roomBox.open?145000:15000)))fail('Invalid room size.');
  for(const [id,r] of Object.entries(s.rooms||{}))if(!validKey(id)||id==='__proto__'||!Object.hasOwn(MATS,r.mat)||typeof r.name!=='string'||(r.surface&&!(numeric(r.repeat)&&r.repeat>0)))fail('Invalid room finish.');
  if(s.roomBox&&!s.rooms?.studio)fail('Missing custom room.');
  if(s.reference&&(!validKey(s.reference.key)||!['x','y','w','h','opacity'].every(k=>numeric(s.reference[k]))))fail('Invalid plan overlay.');
  if((s.demolished||[]).some(k=>!/^w\d+$/.test(k)||+k.slice(1)>=(s.roomBox?4:sampleLayout.walls.length)))fail('Invalid walls.');
  for(const m of s.measures||[])if(![m.a.x,m.a.y,m.b.x,m.b.y].every(numeric))fail('Invalid measurements.');
  if(!refs(s).every(validKey))fail('Invalid file references.');
  return s;
}
async function restore(s,portable=false){
  const remap=new Map();
  for(const id of refs(s)){
    if(!portable&&cache.has(id))continue;
    let record;
    const item=s.embedded?.[id];
    if(portable&&item){
      if(!allowed.includes(item.ext)||typeof item.bytes!=='string'||item.bytes.length>57000000)fail('Invalid embedded file.');
      const bytes=Uint8Array.from(atob(item.bytes),c=>c.charCodeAt(0));
      record={file:new File([bytes],String(item.name)),ext:item.ext};
    }else record=await dbOp(id);
    if(!record)fail('A linked asset is missing. Open an exported project with embedded files.');
    const dest=portable?key():id;
    const a=await parse(record);
    if(a.source)oriented(a,'y');a.savedKey=dest;
    if(portable)await dbOp(dest,record);
    cache.set(dest,a);remap.set(id,dest);
  }
  if(portable){
    for(const f of s.furniture)if(f.asset)f.asset=remap.get(f.asset);
    for(const r of Object.values(s.rooms||{}))if(r.surface)r.surface=remap.get(r.surface);
    if(s.reference)s.reference.key=remap.get(s.reference.key);
    delete s.embedded;
  }
}
async function exportPlan(){
  try{
    const s=JSON.parse(snap()), ids=refs(s);
    let bytes=0;
    if(ids.length)s.embedded={};
    for(const id of ids){
      const r=cache.get(id)?.record||await dbOp(id);
      if(!r)fail('Missing asset. Restore the original project before exporting.');
      bytes+=r.file.size;
      if(bytes>88*1024*1024)fail('Project exceeds 88 MB of assets. Remove large models first.');
      s.embedded[id]={name:r.file.name,ext:r.ext,bytes:(await blobToDataURL(r.file)).split(',')[1]};
    }
    download('floor-plan-design.json',new Blob([JSON.stringify(s)],{type:'application/json'}));
  }catch(e){toast(e.message)}
}
async function apply(){
  if(ok.disabled||!pending)return;
  ok.disabled=true;$('#stBack').disabled=$('#stClose').disabled=true;
  status.textContent='Saving locally…';
  try{
    const a=pending,t=mode.value;
    if(t==='scale'){
      const f=a.adjust,{w,d,h}=dims();
      mutate(()=>{
        Object.assign(f,{w,d,height:h,axis:val('Axis')});
        if(state.roomBox?.open && f===mainModel())state.roomBox=sceneBox(f);
      });
      delete a.adjust;
      if(is3D())window.View3D.frame();else fitView();
    }else if(t==='paint'){
      mutate(()=>state.wallColor=val('Paint'));
    }else if(t==='json'){
      const s=a.project;delete s.variant;await restore(s,true);
      mutate(()=>{state=fixState(s);ui.sel=null});
    }else{
      const id=a.savedKey||key();
      const {w,d,h,k,x,y}=dims(),r=target(),old=selected();
      if(!a.savedKey){
        const record={...a.record};
        // Strip embedded EXIF and location metadata from photos before saving.
        if(a.c)record.file=new File([await new Promise(resolve=>a.c.toBlob(resolve,'image/png'))],record.file.name.replace(/\.[^.]+$/,'.png'),{type:'image/png'});
        if(a.c)record.ext='png';
        await dbOp(id,record);a.record=record;a.savedKey=id;cache.set(id,a);
      }
      mutate(()=>{
        if(t==='room'||t==='ref'){
          const room=t==='room',cx=room?6000:+val('X'),cy=room?5300:+val('Y');
          if(room)state={rooms:{studio:{name:val('Name').trim()||'My room',mat:'wood'}},roomBox:{w,d},furniture:[],measures:[],demolished:[]};
          state.reference={key:id,w:a.w*k,h:a.h*k,x:cx-x*k,y:cy-y*k,opacity:+val('Alpha')/100};
          ui.sel=null;
        }else if(t==='surface'){
          Object.assign(state.rooms[r.id],{surface:id,repeat:w});ui.sel={kind:'room',id:r.id};
        }else{
          const replace=t==='replace';
          const [cx,cy]=t==='scene'?[6000,5300]:replace?[old.cx,old.cy]:val('Room')==='drop'?[drop.x,drop.y]:r.at;
          const f=F(a.source?'model':'print',val('Name').trim()||'Imported item',Math.round(cx),Math.round(cy),w,a.source?d:32,norm((replace?old.rot:0)+(+val('Rot')||0)),'#a9cfc4');
          Object.assign(f,{asset:id,height:h,lift:t==='art'?mm('Lift'):replace?old.lift||0:0,axis:val('Axis')||'y'});
          if(t==='scene'){
            const angle=f.rot*Math.PI/180,cs=Math.abs(Math.cos(angle)),sn=Math.abs(Math.sin(angle));
            state={rooms:{studio:{name:'Model studio',mat:'tile600'}},roomBox:sceneBox(f),furniture:[f],measures:[],demolished:[]};
          }else if(replace){f.id=old.id;state.furniture[state.furniture.indexOf(old)]=f}
          else {pushOut(f);state.furniture.push(f)}
          ui.sel={kind:'furn',id:f.id};ui.layers.furn=true;
          document.querySelector('[data-layer="furn"]')?.classList.add('on');
        }
      });
    }
    dialog.close();closeDrawers();
    if(t==='room'||t==='ref'||t==='json'){if(is3D())await setView('2d');fitView()}
    else if(t==='scale'){} 
    else if(t==='scene'){
      if(is3D())await setView('2d');
      fitView();await setView('3d');
    }
    else if(t==='paint'||t==='surface'){if(!is3D())await setView('3d')}
    else if(is3D()&&val('Room')!=='drop'&&t!=='replace')window.View3D.flyToRoom(target().id);
    toast('Applied · Undo to revert');
  }catch(e){status.textContent='Could not apply. '+e.message}
  finally{ok.disabled=false;$('#stBack').disabled=$('#stClose').disabled=false}
}
function picked(files){
  if(files.length!==1){status.textContent='Choose one file at a time. For a textured model, use a self-contained GLB.';return}
  readFile(files[0]);
}
$('#stOpen').onclick=()=>openStudio();
$('#stClose').onclick=()=>dialog.close();
$('#stBack').onclick=()=>openStudio(drop);
$('#stBrowse').onclick=()=>$('#stPick').click();
$('#stPick').onchange=e=>{picked(e.target.files);e.target.value=''};
mode.onchange=configure;ok.onclick=apply;
dialog.oncancel=e=>{if($('#stClose').disabled)e.preventDefault()};
dialog.onclose=()=>{serial++;stopPreview();pending=null};
document.addEventListener('keydown',e=>{if(dialog.open)e.stopImmediatePropagation()},true);
document.addEventListener('paste',e=>{
  if(!e.clipboardData.files.length||e.target.matches('input,textarea'))return;
  if(!$('#stClose').disabled&&openStudio())picked(e.clipboardData.files);
});
document.addEventListener('dragover',e=>{
  if(!e.dataTransfer.types.includes('Files'))return;
  e.preventDefault();if(!dialog.open)$('#stDrop').hidden=false;
});
document.addEventListener('dragleave',e=>{if(!e.relatedTarget)$('#stDrop').hidden=true});
document.addEventListener('drop',e=>{
  if(!e.dataTransfer.files.length)return;
  e.preventDefault();$('#stDrop').hidden=true;
  if(!$('#stClose').disabled&&openStudio(dialog.open?null:dropPoint(e.clientX,e.clientY)))picked(e.dataTransfer.files);
});
$('#stOpacity').oninput=e=>$('#gReference image')?.setAttribute('opacity',e.target.value/100);
$('#stOpacity').onchange=e=>mutate(()=>state.reference.opacity=e.target.value/100);
$('#stRemove').onclick=()=>mutate(()=>delete state.reference);
$('#stAlign').onclick=()=>{
  const a=cache.get(state.reference.key);
  if(a&&openStudio()){editRef=true;a.savedKey=state.reference.key;review(a)}
};
$('#exportJson').onclick=exportPlan;
window.importStudio={pattern,restore,saveCrop,inspectParts,scaleModel,instance,floor,overlay,openStudio,readFile};
if(refs(state).length)restore(state).then(()=>{overlay();window.View3D?.assetsReady()}).catch(e=>toast(e.message));


$('#stDemoPlan').onclick=()=>{
  const c=document.createElement('canvas');c.width=1000;c.height=750;
  const ctx=c.getContext('2d');ctx.fillStyle='#fffcf5';ctx.fillRect(0,0,1000,750);
  ctx.strokeStyle='#e1e1d6';ctx.lineWidth=1;
  for(let i=0;i<1000;i+=50){ctx.beginPath();ctx.moveTo(i,0);ctx.lineTo(i,750);ctx.moveTo(0,i);ctx.lineTo(1000,i);ctx.stroke()}
  ctx.strokeStyle='#344744';ctx.lineWidth=12;ctx.strokeRect(94,94,812,562);
  ctx.strokeStyle='#89918e';ctx.lineWidth=3;ctx.strokeRect(150,100,320,380);ctx.strokeRect(150,177,320,40);
  ctx.strokeRect(685,100,215,115);ctx.strokeRect(650,550,250,100);
  ctx.fillStyle='#235650';ctx.font='bold 26px system-ui';ctx.fillText('4,000 mm',423,58);ctx.fillText('STUDIO',470,390);
  c.toBlob(async b=>{await readFile(new File([b],'Studio plan.png'));if(!pending?.c)return;mode.value='room';configure()},'image/png');
};
$('#stDemoModel').onclick=()=>{
  let obj='',n=1;
  function block(x,y,z,w,h,d){
    for(const a of [-1,1])for(const b of [-1,1])for(const c of [-1,1])obj+=`v ${x+a*w/2} ${y+b*h/2} ${z+c*d/2}\n`;
    for(const face of [[0,1,3,2],[4,6,7,5],[0,4,5,1],[2,3,7,6],[0,2,6,4],[1,5,7,3]])obj+='f '+face.map(i=>i+n).join(' ')+'\n';
    n+=8;
  }
  block(0,.43,0,.42,.04,.42);
  for(const i of [-1,1]){
    for(const j of [-1,1])block(i*.16,.205,j*.16,.035,.41,.035);
    block(i*.16,.18,0,.025,.03,.32);block(0,.14,i*.16,.32,.03,.025);
  }
  readFile(new File([obj],'Studio stool.obj'));
};
