// A study is an optional local pack. Home-specific metadata and textures stay in that build.
import {craft} from './craft.js';
import {fitStudy} from './fit-study.mjs';
const spec=window.localStudy;
const version=spec?.id||'living-v1';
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
    const active=state.study===version;
    bar.querySelector('small').textContent=active?state.variant?.name?.slice(0,30)||spec.name:'Current · '+(state.variant?.name||'Original').slice(0,24);
    buttons[0].textContent=active?'Fireplace':version==='living-v2'?'Open Study 02':'Open living room study';
    for(const b of buttons.slice(1,4))b.hidden=!active;
    if(last!==state.variant?.id){last=state.variant?.id;photo.hidden=true;buttons.forEach(b=>b.classList.remove('chosen'))}
  }
  const compare=document.createElement('button');
  compare.textContent='Compare renders';
  compare.hidden=!spec.comparison;
  bar.insertBefore(compare,buttons[4]);
  const panel=document.createElement('dialog');
  panel.style.cssText='background:#17201c;color:#faf7ed;border:none;border-radius:18px;padding:18px;width:min(92vw,1240px);max-height:94vh;margin:auto;font:14px system-ui';
  panel.innerHTML=`<style>
    #studyFrames{position:relative;overflow:hidden;aspect-ratio:3/2;max-height:71vh;margin:15px auto;border-radius:10px}
    #studyFrames img{position:absolute;inset:0;width:100%;height:100%;object-fit:contain}
    #studyFrames img:last-child{opacity:0}
    #studyFrames.old img:last-child{opacity:1}
    .studyRow{display:flex;align-items:center;gap:9px;flex-wrap:wrap}
    .studyRow button{padding:9px 16px;color:white;background:#384941;border:0;border-radius:12px;cursor:pointer;font:inherit}
    .studyRow button[aria-pressed=true]{color:#19251e;background:#f3ead6}
  </style><div class="studyRow"><b style="margin-right:auto">Living room · Saved renders</b><button aria-pressed="false">Study 01</button><button aria-pressed="true">Study 02</button><button>Close</button></div>
  <div id="studyFrames"><img alt="Study 02 · indirect light"><img alt="Study 01 · original lighting"></div>
  <div>Offline renders of the saved designs. Changes made in the editor appear in the live 3D view.</div>`;
  document.body.append(panel);
  const tabs=panel.querySelectorAll('button'),frames=panel.querySelector('#studyFrames');
  tabs[2].onclick=()=>panel.close();
  for(const i of [0,1])tabs[i].onclick=()=>{
    frames.classList.toggle('old',i===0);
    for(const j of [0,1])tabs[j].setAttribute('aria-pressed',String(i===j));
  };
  panel.onkeydown=e=>e.stopPropagation();
  compare.onclick=()=>{
    frames.firstElementChild.src='./surfaces/02.png';
    frames.lastElementChild.src='./surfaces/01.png';
    panel.showModal();
  };
  const refresh=window.models.refresh;
  window.models.refresh=()=>{refresh();update()};
  async function focus(i){
    if(busy||switching)return;
    busy=true;
    try{
      if(state.study!==version){
        const before=snap();
        const existing=JSON.parse(localStorage.getItem(STORE+'-versions')||'[]').find(s=>s.study===version&&s.variant.name===spec.name);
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
