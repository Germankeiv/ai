const $=s=>document.querySelector(s);
$("#version").textContent=chrome.runtime.getManifest().version;
async function activeTab(){try{const tabs=await chrome.tabs.query({active:true,lastFocusedWindow:true});return Array.isArray(tabs)?tabs[0]:undefined}catch(_){return undefined}}
function paintProgress(s){
  const limit=Math.min(18,Math.max(0,Number(s.gkSessionLimit)||0));
  const completed=Math.max(0,Number(s.gkSessionCompleted)||0);
  $("#taskProgress").max=limit||18;
  $("#taskProgress").value=Math.min(limit||18,completed);
  $("#progressText").textContent=limit===0?completed+" completed":Math.min(completed,limit)+" / "+limit;
  $("#doingText").textContent=s.gkTaskStatus||"Waiting for you to start.";
}
async function refresh(){
  const tab=await activeTab();
  const ok=/^https:\/\/(?:[^/]+\.)?rosettastone\.com\//i.test(tab?.url||"");
  $("#status").textContent=ok?"Rosetta Stone tab detected.":"Open a Rosetta Stone lesson in this tab.";
  $("#start").disabled=!ok;$("#pause").disabled=!ok;
  const s=await chrome.storage.local.get(["gkEnabled","gkSpeech","gkReview","gkModelState","gkSessionLimit","gkSessionCompleted","gkTaskStatus","gkSessionModeVersion"]);
  if(!s.gkSessionModeVersion){await chrome.storage.local.set({gkSessionLimit:0,gkSessionModeVersion:"continuous-default-v1"});s.gkSessionLimit=0;}
  $("#speech").checked=s.gkSpeech!==false;$("#review").checked=s.gkReview===true;$("#lessonCount").value=String(Math.min(18,Math.max(0,Number(s.gkSessionLimit)||0)));
  $("#model").textContent=s.gkModelState||"AI model: Qwen3.5 0.8B visual model, with Qwen2.5 1.5B text-only fallback. First start downloads the visual model.";
  $("#start").textContent=s.gkEnabled?"Assistant is running":"Start automatic practice";
  paintProgress(s);
}
$("#start").addEventListener("click",async()=>{await chrome.storage.local.set({gkEnabled:true,gkSpeech:$("#speech").checked,gkReview:$("#review").checked,gkSessionLimit:Number($("#lessonCount").value),gkSessionCompleted:0,gkSessionActive:true,gkLastCompletedSnapshot:"",gkTaskStatus:"Starting assistant…"});await refresh()});
$("#pause").addEventListener("click",async()=>{await chrome.storage.local.set({gkEnabled:false,gkTaskStatus:"Paused by you."});await refresh()});
$("#speech").addEventListener("change",()=>chrome.storage.local.set({gkSpeech:$("#speech").checked}));
$("#review").addEventListener("change",()=>chrome.storage.local.set({gkReview:$("#review").checked}));
$("#lessonCount").addEventListener("change",()=>chrome.storage.local.set({gkSessionLimit:Number($("#lessonCount").value)}));
chrome.storage.onChanged.addListener((changes,area)=>{
 if(area!=="local")return;
 if(["gkSessionLimit","gkSessionCompleted","gkTaskStatus"].some(k=>changes[k])){
  chrome.storage.local.get(["gkSessionLimit","gkSessionCompleted","gkTaskStatus"]).then(paintProgress);
 }
 if(changes.gkEnabled)$("#start").textContent=changes.gkEnabled.newValue?"Assistant is running":"Start automatic practice";
});
refresh();