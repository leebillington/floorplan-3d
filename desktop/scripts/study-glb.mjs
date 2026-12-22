// Write a self-contained GLB from the calibrated Three.js scene.
// Geometry is baked in world coordinates and grouped by editable furniture item.
import fs from 'node:fs';
import * as T from 'three';
export function saveGLB(world,file,poses){
const doc={asset:{version:"2.0",generator:"Floor Plan 3D / Room studies"},scene:0,scenes:[{nodes:[]}],nodes:[],meshes:[],materials:[],textures:[],images:[],accessors:[],bufferViews:[],buffers:[],cameras:[]};
const chunks=[],textures=new Map(),mats=new Map();
let length=0;
function view(buf){
 const index=doc.bufferViews.length;
 doc.bufferViews.push({buffer:0,byteOffset:length,byteLength:buf.length});
 chunks.push(buf);length+=buf.length;
 const pad=(4-length%4)%4;if(pad){chunks.push(Buffer.alloc(pad));length+=pad}
 return index;
}
function accessor(data,num,kind,bounds=false){
 const typed=kind===5125?new Uint32Array(data):new Float32Array(data);
 if(!typed.every(Number.isFinite))throw Error('Invalid vertex');
 const obj={componentType:kind,type:['','SCALAR','VEC2','VEC3'][num],count:data.length/num,bufferView:view(Buffer.from(typed.buffer))};
 if(bounds){
 obj.min=[Infinity,Infinity,Infinity];obj.max=[-Infinity,-Infinity,-Infinity];
 typed.forEach((v,i)=>{const k=i%3;obj.min[k]=Math.min(obj.min[k],v);obj.max[k]=Math.max(obj.max[k],v)});
 }
 return doc.accessors.push(obj)-1;
}
function material(m){
 const key=m.uuid;if(mats.has(key))return mats.get(key);
 const alpha=m.transparent?m.opacity:1;
 const pbr={baseColorFactor:[...m.color.toArray(),alpha],roughnessFactor:m.roughness??.8,metallicFactor:m.metalness??0};
 const name=m.map?.name;
 if(name&&/^\.\/surfaces\/[a-zA-Z0-9_-]+\.jpg$/.test(name)){
 if(!textures.has(name)){
 const source=doc.images.push({bufferView:view(fs.readFileSync(name)),mimeType:'image/jpeg'})-1;
 textures.set(name,doc.textures.push({source})-1);
 }
 pbr.baseColorTexture={index:textures.get(name)};
 }
 const obj={name:m.name||name||m.color.getHexString(),pbrMetallicRoughness:pbr,doubleSided:true,alphaMode:alpha<1?'BLEND':'OPAQUE'};
 if(m.emissive)obj.emissiveFactor=m.emissive.toArray().map(v=>Math.min(1,v*m.emissiveIntensity));
 const id=doc.materials.push(obj)-1;mats.set(key,id);return id;
}
function add(obj){doc.scenes[0].nodes.push(doc.nodes.push(obj)-1)}
world.updateMatrixWorld(true);
for(const item of world.children){
 const primitives=[];
 item.traverseVisible(o=>{
 if(!o.isMesh)return;
 const g=o.geometry,m=o.material,uv=g.attributes.uv,pos=g.attributes.position,n=g.attributes.normal;
 const v=new T.Vector3(),nm=new T.Matrix3().getNormalMatrix(o.matrixWorld),P=[],N=[],U=[];
 for(let i=0;i<pos.count;i++){
 v.fromBufferAttribute(pos,i).applyMatrix4(o.matrixWorld);P.push(v.x,v.y,v.z);
 v.fromBufferAttribute(n,i).applyMatrix3(nm).normalize();if(v.lengthSq()<.5)v.set(0,1,0);N.push(v.x,v.y,v.z);
 if(uv&&m.map)U.push(uv.getX(i)*m.map.repeat.x,1-uv.getY(i)*m.map.repeat.y);
 }
 const attrs={POSITION:accessor(P,3,5126,true),NORMAL:accessor(N,3,5126)};
 if(U.length)attrs.TEXCOORD_0=accessor(U,2,5126);
 const prim={attributes:attrs,material:material(m)};
 if(g.index)prim.indices=accessor(g.index.array,1,5125);
 primitives.push(prim)
 });
 if(primitives.length)add({name:item.name||'Architectural shell',mesh:doc.meshes.push({primitives})-1});
}
for(const [i,[x,z,y,tx,tz,ty]] of poses.entries()){
 const cam=new T.PerspectiveCamera(57,1.5,.025,100);
 cam.position.set(x/1000-6,y/1000,z/1000-5.3);cam.lookAt(tx/1000-6,ty/1000,tz/1000-5.3);
 const name=['Fireplace','Console','Window'][i];
 add({name,translation:cam.position.toArray(),rotation:cam.quaternion.toArray(),camera:doc.cameras.push({name,type:'perspective',perspective:{yfov:57*Math.PI/180,aspectRatio:1.5,znear:.025,zfar:100}})-1});
}
doc.buffers.push({byteLength:length});
const json=Buffer.from(JSON.stringify(doc)),size=(json.length+3)&~3,head=Buffer.alloc(20+size+8,32);
head.write('glTF');head.writeUInt32LE(2,4);head.writeUInt32LE(head.length+length,8);
head.writeUInt32LE(size,12);head.write('JSON',16);json.copy(head,20);
head.writeUInt32LE(length,20+size);head.write('BIN\0',24+size);
fs.writeFileSync(file,Buffer.concat([head,...chunks]));
console.log('Saved',doc.meshes.length,'groups',doc.images.length,'embedded textures',length,'bytes');
}
