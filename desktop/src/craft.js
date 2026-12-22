// Furniture in local metres, front facing positive Z. The editor stores mm.
import * as T from 'three';
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js';
const maps=new Map();
function map(id,x=1,y=1){
  const key=[id,x,y].join('/');
  if(!maps.has(key)){
    const tex=new T.TextureLoader().load('./surfaces/'+id+'.jpg');
    tex.wrapS=tex.wrapT=T.RepeatWrapping;tex.repeat.set(x,y);tex.anisotropy=8;
    tex.colorSpace=T.SRGBColorSpace;maps.set(key,tex);
  }
  return maps.get(key);
}
export function craft(f){
  const root=new T.Group(),w=f.w/1000,d=f.d/1000,h=f.height/1000,c=f.color;
  const S=[-1,1],pi=Math.PI,V=T.Vector3;
  function mat(color,roughness=.78,metalness=0,props={}){
    const m=new T.MeshStandardMaterial({color,roughness,metalness,...props});
    m.userData.planPaint=true;return m;
  }
  function part(geo,m,x,y,z){
    const o=new T.Mesh(geo,m);o.position.set(x,y,z);o.castShadow=o.receiveShadow=true;
    root.add(o);return o
  }
  function box(a,b,l,m,x,y,z,r=0){
    return part(r?new RoundedBoxGeometry(a,b,l,3,r):new T.BoxGeometry(a,b,l),m,x,y,z);
  }
  function cyl(r,s,len,m,x,y,z,n=36){return part(new T.CylinderGeometry(r,s,len,n),m,x,y,z)}
  function line(points,r,m,closed=false){
    const path=new T.CatmullRomCurve3(points.map(p=>new V(...p)),closed);
    return part(new T.TubeGeometry(path,Math.max(8,points.length*3),r,7,closed),m,0,0,0)
  }
  function rail(a,b,r,m,s=r){
    const start=new V(...a),end=new V(...b),v=end.clone().sub(start);
    const o=cyl(s,r,v.length(),m,...start.lerp(end,.5).toArray(),12);
    o.quaternion.setFromUnitVectors(new V(0,1,0),v.normalize());return o
  }
  function oval(a,b,l,m,x,y,z){
    const o=part(new T.SphereGeometry(1,28,18),m,x,y,z);o.scale.set(a,b,l);return o
  }
  function fabric(color){return mat(color,.93,0,{bumpMap:map('linen',5,5),bumpScale:.0015})}
  const brass=mat('#bc904f',.32,.69),dark=mat('#281c19',.44),cream=mat('#f3ead9'),ink=mat('#201e1e');
  const walnut=mat('#ab8266',.4,0,{map:map('timber')});
  function piping(x,y,z,W,D,m){
    const pts=[],r=.05;
    for(let i=0;i<4;i++)for(let j=0;j<=4;j++){
      const a=(i+j/4)*pi/2;
      pts.push([x+(i===0||i===3?1:-1)*(W/2-r)+r*Math.cos(a),y,z+(i<2?1:-1)*(D/2-r)+r*Math.sin(a)])
    }
    line(pts,.0034,m,true);
  }
  function picture(tex,W,H,x,y,z){
    const frame=mat('#382820',.39);
    box(W,H,.032,frame,x,y,z,.006);
    const panel=mat('#ffffff',.85,0,{map:map(tex)});
    part(new T.PlaneGeometry(W-.022,H-.022),panel,x,y,z+.017);
  }
  // Upholstered pieces have a crowned centre, a stitched channel near
  // the perimeter and shallow gathering at the seams. Distances in metres.
  function padded(W,H,D,m,x,y,z,r,side=false){
    const geo=new RoundedBoxGeometry(W,H,D,10,r);
    const p=geo.attributes.position;
    const u=new V();
    for(let i=0;i<p.count;i++){
      u.fromBufferAttribute(p,i);
      const a=u.x*2/W,b=side?u.y*2/H:u.z*2/D,t=side?u.z*2/D:u.y*2/H;
      const edge=Math.min((1-Math.abs(a))*W,(1-Math.abs(b))*(side?H:D))*.5;
      const roll=.037*Math.max(0,1-a*a)*Math.max(0,1-b*b);
      const wrinkle=Math.sin(42*a+5*b+1.5*Math.sin(12*b))*Math.sin(19*b+a)*.006*Math.exp(-6*edge);
      const welt=.006*Math.exp(-Math.pow((edge-.048)/.012,2));
      const pull=side?.014*Math.exp(-Math.pow((Math.abs(a)-.47)*8,2)-Math.pow((b+.12)*6,2)):0;
      const delta=t*(roll+wrinkle-welt-pull);
      if(side)u.z+=delta;else u.y+=delta;
      u.x+=.003*a*Math.sin(9*b+2*t);
      p.setXYZ(i,u.x,u.y,u.z);
    }
    geo.computeVertexNormals();
    return part(geo,m,x,y,z)
  }
  function throwPillow(x,y,z,angle,m){
    // Continuous soft perimeter around two bulging panels.
    const shape=new T.SphereGeometry(1,62,44),p=shape.attributes.position;
    const signPow=(v,k)=>Math.sign(v)*Math.abs(v)**k;
    for(let i=0;i<p.count;i++){
      const a=signPow(p.getX(i),.55),b=signPow(p.getY(i),.55),t=signPow(p.getZ(i),.78);
      const fold=.009*Math.sin(a*23+b*4)*Math.pow(Math.abs(b),5)+.006*Math.sin(b*32)*Math.abs(a);
      p.setXYZ(i,.214*a*(1+.23*b*b),.207*b*(1+.23*a*a),.126*t+fold);
    }
    shape.computeVertexNormals();
    const o=part(shape,m,x,y,z);o.rotation.set(-.32,-angle*.67,angle);
  }
  switch(f.craft){
    case 'ottoman':{
      box(w-.066,.31,d-.06,fabric('#3c544e'),0,.25,0,.07);
      const mesh=new T.PlaneGeometry(1,1,92,82),p=mesh.attributes.position;
      // Distribute extra cloth length over the edges of the seat.
      for(let i=0;i<p.count;i++){
        const a=p.getX(i)*2,b=p.getY(i)*2,q=Math.max(Math.abs(a),Math.abs(b));
        const drop=Math.max(0,q-.5)*2,fade=1/(1+Math.exp(-38*(q-.55)));
        const angle=Math.atan2(b,a),v=Math.sin(24*angle+.8*Math.sin(13*angle)+drop)+.42*Math.sin(47*angle);
        const k=(1.06/(1+Math.pow(2*q,12))**(1/12))*(1+fade*(.045*v+.065*drop));
        p.setXYZ(i,w*a*k,.481-.425*drop+.016*v*(fade+.16)+.009*Math.cos(23*a+Math.sin(10*b))*Math.cos(16*b),d*b*k);
      }
      mesh.computeVertexNormals();
      const m=fabric('#e6dac7');m.side=T.DoubleSide;part(mesh,m,0,0,0);
      break;
    }
    case 'arcLamp':{
      cyl(.152,.175,.04,brass,0,.024,0);
      for(let i=0;i<3;i++){
        const t=i*.52-.29,r=.35+i*.078,H=1.48+i*.177;
        const X=Math.sin(t),Z=Math.cos(t);
        line([[.03*i,.028,0],[.03*i,H-.46,.025],[X*r*.22,H-.13,Z*r*.22],[X*r*.63,H+.006,Z*r*.63],[X*r,H-.04,Z*r]],.009,brass);
        const bowl=new T.SphereGeometry(.123,36,20,0,2*pi,0,pi*.52);
        const shade=part(bowl,brass,X*r,H-.141,Z*r);
        shade.rotation.x=-.29;
        const rim=part(new T.TorusGeometry(.123,.003,8,40),brass,X*r,H-.148,Z*r);rim.rotation.x=pi*.5-.29;
        oval(.074,.042,.074,cream,X*r,H-.137,Z*r);
      }
      break;
    }

    case 'kilim':{
      const m=mat(c,.98,0,{map:map('kilim'),bumpMap:map('linen',12,9),bumpScale:.0018});
      box(w,.009,d,m,0,.006,0,.003);
      const edge=mat('#703b31');
      for(const s of S){
        box(.016,.009,d,edge,s*(w/2-.008),.006,0);
        box(w,.009,.018,edge,0,.006,s*(d/2-.009));
        const p=[];for(let i=0;i<240;i++){
          const z=d*(i/240-.5);p.push(s*w/2,.004,z,s*(w/2+.021+.009*Math.sin(23*i)),.002,z+.004*Math.sin(i))
        }
        const geo=new T.BufferGeometry();geo.setAttribute('position',new T.Float32BufferAttribute(p,3));
        const thread=new T.LineBasicMaterial({color:'#d9c6a8'});thread.userData.planPaint=true;root.add(new T.LineSegments(geo,thread));
      }
      break;
    }
    case 'lounge':{
      const velvet=fabric(c),seam=fabric('#354b44'),n=3,sw=(w-.27)/n;
      for(const s of S)for(const j of S)cyl(.032,.024,.103,dark,s*(w/2-.095),.052,j*(d/2-.115));
      box(w,.225,d-.04,velvet,0,.2,0,.054);
      box(w-.09,.53,.16,velvet,0,.52,-d/2+.085,.065);
      for(const s of S)box(.144,.49,d,velvet,s*(w/2-.072),.4,0,.055);
      for(let i=0;i<n;i++){
        const x=(i-1)*sw;
        padded(sw-.006,.183,d-.173,velvet,x,.38,.082,.067);piping(x,.427,.082,sw-.017,d-.19,seam);
        const back=padded(sw-.006,.503,.202,velvet,x,.664,-d/2+.239,.092,true);back.rotation.x=-.165;
        for(const j of S)oval(.013,.013,.007,seam,x+j*sw*.25,.681,-d/2+.339)
      }
      for(const s of S){
        throwPillow(s*(w/2-.37),.667,.065,s*.26,mat('#eee2d0',.96,0,{map:map('ikat')}));
      }
      break;
    }
    case 'parlor':{
      const check=mat(c,.91,0,{map:map('check',1.9,1.9),bumpMap:map('linen',3,3),bumpScale:.0018});
      const W=w*.85;
      for(const s of S){
        for(const j of S){
          const x=s*w*.38,z=j*d*.36;
          rail([x*1.13,0,z*1.15],[x,.348,z],.018,walnut,.038);
          cyl(.023,.021,.029,brass,x*1.13,.016,z*1.15)
        }
        const x=s*w*.46;
        line([[x,.31,d*.32],[x,.525,d*.36],[x,.615,d*.38],[x,.62,.02],[x,.635,-d*.33]],.024,walnut);
        box(.073,.069,d*.56,check,x,.635,.029,.032);
        rail([x,.3,-d*.33],[x,.85,-d*.456],.03,walnut);
      }
      box(W,.1,d*.84,walnut,0,.309,.01,.032);
      padded(W,.136,d*.87,check,0,.414,.034,.052);piping(0,.45,.034,W-.013,d*.87-.015,brass);
      padded(W,.59,.112,check,0,.667,-d*.36,.053,true).rotation.x=-.18;
      const crest=[[-.51,.4],[-.51,.82],[-.46,.942],[-.26,.975],[0,1.02],[.26,.975],[.46,.942],[.51,.82],[.51,.4]];
      line(crest.map(([x,y])=>[x*W,y,-d*.36-(y-.67)*.18]),.023,walnut);
      if(f.detail==='gold')throwPillow(.04,.655,-.08,.23,fabric('#d1a542'));
      break;
    }
    case 'marble':{
      const r=w/2;
      if(w>.6){
        cyl(.139,.139,.02,mat('#314235'),0,h+.016,0);
        cyl(.142,.141,.008,brass,0,h+.024,0);
        cyl(.136,.136,.007,mat('#374334'),0,h+.027,0);
        cyl(.051,.044,.071,cream,.036,h+.065,-.034);
        cyl(.032,.044,.036,mat('#89634c'),-.061,h+.051,.012);
      }
      cyl(r,r,.025,brass,0,h-.021,0,80);
      cyl(r-.008,r-.008,.018,mat(c,.19),0,h-.008,0,80);
      for(const s of S)for(const t of S)rail([s*r*.68,.01,t*r*.62],[-s*r*.66,h-.035,t*r*.62],.009,brass);
      for(const s of S)rail([s*r*.68,.01,-r*.62],[s*r*.68,.01,r*.62],.009,brass);
      break;
    }
    case 'hearth':{
      const brick=mat(c,.9,0,{bumpMap:map('linen',3,2),bumpScale:.001});
      box(w,1.15,.32,mat('#d9d1c5'),0,.575,-.012);
      box(.91,.68,.03,mat('#685b50'),0,.364,.135);
      for(let j=0;j<15;j++)for(let i=-5;i<=5;i++){
        const x=i*.204+(j%2)*.102,L=Math.max(-w/2,x-.099),R=Math.min(w/2,x+.099);
        if(R-L<.01||j<9&&Math.abs(x)<.5)continue;
        const o=box(R-L+.002,.073,.038,brick,(L+R)/2,.046+j*.076,.14+.002*Math.cos(7*i+j),.004);
        o.rotation.z=.009*Math.cos(14*i+j);
      }
      box(w+.07,.069,.535,cream,0,.035,.048,.01);
      for(const s of S){
        box(.152,1.08,.11,cream,s*(w/2-.078),.566,.18,.006);
        box(.19,.145,.18,cream,s*(w/2-.078),1.066,.19,.014)
      }
      box(w+.11,.143,.452,cream,0,1.185,.011,.007);
      box(w+.18,.052,.51,cream,0,1.28,.03,.008);
      // Pleated brass fan with individual raised ribs and scalloped rim.
      const fan=mat('#947139',.49,.56);
      for(let i=-5;i<=5;i++){
        const a=i*.269;
        const leaf=oval(.071,.29,.012,fan,Math.sin(a)*.255,.133+Math.cos(a)*.255,.218);
        leaf.rotation.z=-a;
        rail([0,.133,.243],[Math.sin(a)*.54,.133+Math.cos(a)*.54,.243],.005,brass);
        for(const s of S)rail([0,.133,.23],[Math.sin(a+s*.115)*.48,.133+Math.cos(a+s*.115)*.48,.232],.0025,brass);
      }
      for(const y of [.117,.525])oval(.053,.054,.034,brass,0,y,.246);
      cyl(.083,.123,.053,brass,0,.092,.215);
      break;
    }
    case 'display':{
      box(w,h,.048,ink,0,h/2,0,.014);
      box(w-.014,h-.014,.008,mat('#070b16',.105,.21),0,h/2,.026);
      break;
    }
    case 'glass':{
      const lead=mat('#4b3829',.4,.45);
      cyl(.007,.007,.395,lead,0,.467,0);
      cyl(.08,.112,.036,brass,0,.302,0);
      const colors=['#ead89a','#c4602f','#928d3b','#ecbe55','#385e50'].map(k=>mat(k,.35,.09,{side:T.DoubleSide,emissive:k,emissiveIntensity:.38}));
      function pt(u,t){
        const a=u*pi/6,r=.065+.26*Math.sin(t*1.44),y=.291-.24*t+.037*Math.cos(2*pi*u)*t*t;
        return [r*Math.cos(a),y,r*Math.sin(a)]
      }
      for(let i=0;i<12;i++){
        for(let j=0;j<3;j++)for(let k=0;k<4;k++){
          const pts=[],tri=[];
          for(let l=0;l<=5;l++)for(let n=0;n<=3;n++){
            const u=i+(k+n/3)/4,t=(j+l/5)/3;
            pts.push(...pt(u,t));const a=l*4+n;
            if(l&&n)tri.push(a-5,a-1,a,a-5,a,a-4);
          }
          const geo=new T.BufferGeometry();geo.setAttribute('position',new T.Float32BufferAttribute(pts,3));
          geo.setIndex(tri);geo.computeVertexNormals();part(geo,colors[j<2?0:[2,1,3,4][k]],0,0,0);
        }
        line(Array.from({length:9},(_,k)=>pt(i,k/8)),.004,lead);
        for(let j=1;j<4;j++)line(Array.from({length:8},(_,k)=>pt(i+j/4,.666+k/21)),.0028,lead);
        for(const s of S)line(Array.from({length:13},(_,k)=>pt(i+.5+s*.47*Math.sin(k*pi/12),.14+.043*k)),.0026,lead);
        for(const t of [1,.667])line(Array.from({length:9},(_,k)=>pt(i+k/8,t)),.004,lead);
      }
      oval(.142,.116,.142,mat('#fff7db',.33,0,{emissive:'#ffefc8',emissiveIntensity:.77}),0,.08,0);
      root.traverse(o=>o.castShadow=false);
      const bulb=new T.PointLight(0xffdeb2,1.35,3.6,2);bulb.position.y=-.055;root.add(bulb);
      break;
    }
    case 'console':{
      box(w,.63,d,walnut,0,.485,0,.009);
      for(const s of S){
        for(const t of S)rail([s*w*.45,0,t*.162],[s*w*.43,.19,t*.158],.014,dark,.029);
        for(let i=-3;i<=3;i++)box(.031,.565,.042,walnut,s*w*.338+i*.061,.49,d/2+.018,.003).rotation.y=.24;
      }
      for(let j=0;j<3;j++){
        box(w*.33,.177,.022,walnut,0,.304+.19*j,d/2+.014,.004);
        box(.186,.013,.032,brass,0,.331+.19*j,d/2+.035,.004);
      }
      box(w+.02,.036,d+.03,walnut,0,.814,0,.005);
      box(.411,.063,.32,ink,.42,.866,0,.007);
      cyl(.138,.138,.02,dark,.409,.904,0,64);cyl(.045,.045,.022,brass,.409,.905,0);
      oval(.094,.096,.094,mat('#d9c49b'),-.51,1.006,0);
      cyl(.026,.102,.082,brass,-.51,.87,0);
      break;
    }
    case 'gallery':picture(['labels','poster'].includes(f.detail)?f.detail:'prints',w,h,0,h/2,0);break;
    case 'drape':{
      rail([-w*.54,h,0],[w*.54,h,0],.013,brass);
      for(const s of S){
        oval(.03,.03,.03,brass,s*w*.55,h,0);
        const geom=new T.PlaneGeometry(1,1,88,22),p=geom.attributes.position;
        for(let i=0;i<p.count;i++){
          const u=p.getX(i)+.5,v=p.getY(i)+.5;
          p.setXYZ(i,s*(w*.455-(1-u)*w*(.226+.082*(1-v))),v*h+.025+.009*Math.cos(35*u),.048*Math.sin(38*u+v*.65)+.013*Math.sin(7*v+u*5));
        }
        geom.computeVertexNormals();const cloth=fabric(c);cloth.side=T.DoubleSide;
        part(geom,cloth,0,0,.008)
      }
      const voile=mat('#fffcf6',.97,0,{transparent:true,opacity:.77,side:T.DoubleSide,emissive:'#fff8ea',emissiveIntensity:.58});
      const veil=new T.PlaneGeometry(w*.82,h-.07,100,16),v=veil.attributes.position;
      for(let i=0;i<v.count;i++)v.setZ(i,.027*Math.sin(65*v.getX(i)+.26*Math.sin(3*v.getY(i))));
      veil.computeVertexNormals();part(veil,voile,0,h/2,-.055).castShadow=false;
      break;
    }
    case 'millwork':{
      for(let i=0;i<3;i++){
        box(3.49,.048,.055+i*.035,cream,0,2.189+i*.047,-.146);
        for(const side of S)box(.055+i*.035,.048,4.46,cream,side*1.71,2.189+i*.047,2.031);
      }
      const ceiling=part(new T.PlaneGeometry(3.48,4.49),mat('#f6f1eb'),0,2.325,2.053);
      ceiling.rotation.x=Math.PI/2;ceiling.castShadow=false;
      for(const s of S){
        const x=s*1.323;
        const bookColors=['#5c4440','#c7aa7f','#5b6a59','#813b2d','#27333b'];
        for(let i=0;i<8;i++){
          const h=.169+.055*Math.cos(i*13.5),x1=x+s*(.088+i*.031);
          box(.029,h,.132,mat(bookColors[i%5]),x1,.51+h/2,.084);
          box(.026,.005,.002,brass,x1,.51+h*.78,.151)
        }
        const a=x-s*.165;
        cyl(.071,.054,.137,mat('#b98259'),a,1.307,.046);
        const leafColors=[mat('#3a5834'),mat('#54723e'),mat('#607b46')];
        for(let i=0;i<12;i++){
          const ang=i*2.3999,dx=.134*Math.sin(ang),dz=.104*Math.cos(ang),dy=.107+.088*Math.sin(i*1.31);
          rail([a,1.351,.046],[a+dx,1.35+dy,.046+dz],.0016,leafColors[0]);
          const leaf=oval(.031,.074,.008,leafColors[i%3],a+dx,1.35+dy,.046+dz);
          leaf.rotation.set(.61,ang,.8*Math.cos(i*1.81))
        }
        box(.784,.447,.354,cream,x,.225,0);
        for(const y of [.49,.841,1.213])box(.802,.038,.385,cream,x,y,0,.004);
        for(const j of S){
          box(.36,.37,.036,walnut,x+j*.191,.234,.181,.006);
          oval(.012,.012,.012,brass,x+j*.036,.27,.211)
        }
        box(.714,.694,.014,mat('#fff5db',.53,0,{emissive:'#fff6e0',emissiveIntensity:1.4}),x,1.713,-.16);
        for(const a of [-.37,0,.37])box(.036,.76,.062,cream,x+a,1.716,-.14);
        for(const a of [-.36,0,.36])box(.769,.033,.062,cream,x,1.716+a,-.14);
      }
      break;
    }
    case 'oak':{
      const m=mat(c,.58,0,{map:map('oak',2,2),bumpMap:map('oak',2,2),bumpScale:.0018});
      box(w,.004,d,m,0,.002,0);break;
    }
    default:return null;
  }
  root.position.set((f.cx-6000)/1000,(f.lift||0)/1000,(f.cy-5300)/1000);
  root.rotation.y=-f.rot*pi/180;root.userData.fid=f.id;
  return root;
}
