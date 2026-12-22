export function fitStudy(state,spec){
  const next=structuredClone(state);
  const base=next.furniture.find(f=>f.type==='model'&&f.asset);
  if(!base||!base.name?.startsWith(spec.match)||Object.entries(spec.dimensions).some(([prop,val])=>!Number.isFinite(base[prop])||Math.abs(base[prop]-val)>(prop==='rot'?0:3)))
    throw Error('Open the calibrated walkthrough or its original in Models first.');
  const [x0,y0,x1,y1]=spec.bounds;
  next.furniture=next.furniture.filter(f=>f===base||f.cx<x0||f.cx>x1||f.cy<y0||f.cy>y1);
  base.hiddenParts={...base.hiddenParts};
  for(const id of spec.hidden)base.hiddenParts[id]=true;
  base.cleanView=true;
  for(const [kind,type,name,cx,cy,w,d,rot,color,lift,height,detail] of spec.furniture){
    next.furniture.push({id:crypto.randomUUID(),type,name,cx,cy,w,d,rot,color,lift,height,detail,craft:kind});
  }
  next.study=spec.id||'living-v1';
  return next;
}
