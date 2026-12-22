// A study is an optional local pack. Home-specific metadata and textures stay in that build.
import {craft} from './craft.js';
import {fitStudy} from './fit-study.mjs';
const spec=window.localStudy;
if(spec&&window.models){
  window.studyBuilder=craft;
  const bar=document.createElement('div');
  bar.id='studyNav';
  bar.innerHTML=`<style>
  #studyNav{display:flex;flex-wrap:wrap;gap:6px;align-items:center;position:fixed;left:50%;bottom:62px;transform:translateX(-50%);padding:8px 10px;border-radius:16px;background:#162620ef;color:white;box-shadow:0 6px 30px #122b2238;z-index:15;font:13px system-ui;width:max-content;max-width:95vw}
  #studyNav button{background:#374740;border:none;color:white;border-radius:9px;padding:9px 13px;font-weight:600;cursor:pointer}
  #studyNav button:hover,#studyNav button.chosen{background:#efe6cf;color:#1c3529}
  #studyNav small{padding:0 6px} #studyNav [hidden]{display:none}
  </style><small></small><button id="openStudy">Living room study</button><button id="secondStudy">Console</button><button id="thirdStudy">Window</button><button id="studyRef">Reference</button><button id="hideStudy" aria-label="Hide study controls">×</button>`;
  document.body.append(bar);
  const photo=document.createElement('img');
  photo.alt='Living room walkthrough reference';
  photo.style.cssText='position:fixed;right:16px;top:18%;height:56vh;max-width:32vw;object-fit:contain;z-index:16;border-radius:12px;box-shadow:0 5px 23px #0004;cursor:pointer';
  photo.hidden=true;document.body.append(photo);
  let busy=false,angle=0,last;
  const buttons=[...bar.querySelectorAll('button')];
  function update(){
    const active=state.study==='living-v1';
    bar.querySelector('small').textContent=active?state.variant?.name?.slice(0,30)||spec.name:'Current · '+(state.variant?.name||'Original').slice(0,24);
    buttons[0].textContent=active?'Fireplace':'Open living room study';
    for(const b of buttons.slice(1,4))b.hidden=!active;
    if(last!==state.variant?.id){last=state.variant?.id;photo.hidden=true;buttons.forEach(b=>b.classList.remove('chosen'))}
  }
  const refresh=window.models.refresh;
  window.models.refresh=()=>{refresh();update()};
  async function focus(i){
    if(busy||switching)return;
    busy=true;
    try{
      if(state.study!=='living-v1'){
        const before=snap();
        const existing=JSON.parse(localStorage.getItem(STORE+'-versions')||'[]').find(s=>s.study==='living-v1'&&s.variant.name===spec.name);
        if(existing)await window.models.switchTo(existing,before);
        else{
          const next=fitStudy(state,spec);
          await window.models.branch(next,{title:spec.name,question:'Living room reference study',count:spec.furniture.length,
            report:'Living room only. Dimensions follow the imported plan. Furniture, light and details are approximations. Printed art and upholstery use locally sampled textures. The rest of the house stays as it was in the parent model.'},before);
        }
      }
      if(!is3D())await setView('3d');
      if(window.View3D.walking())window.View3D.stopWalk();
      window.View3D.studyPose(spec.poses[i]);
      angle=i;update();buttons.slice(0,3).forEach((b,k)=>b.classList.toggle('chosen',k===i));
      photo.src='./surfaces/ref'+angle+'.jpg';
    }catch(e){toast(e.message)}
    finally{busy=false}
  }
  buttons.slice(0,3).forEach((b,i)=>b.onclick=()=>focus(i));
  buttons[3].onclick=()=>{photo.src='./surfaces/ref'+angle+'.jpg';photo.hidden=!photo.hidden};
  photo.onclick=()=>photo.hidden=true;
  buttons[4].onclick=()=>{bar.style.display='none';photo.hidden=true};
  document.querySelector('#stOpen').addEventListener('click',()=>photo.hidden=true);
  document.querySelector('#models').addEventListener('close',()=>{bar.style.display='flex';update()});
  update();
}
