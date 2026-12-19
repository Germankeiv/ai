const $=s=>document.querySelector(s);
const TYPE_BOXES=Array.from(document.querySelectorAll("[data-speaking-type]"));
$("#version").textContent=chrome.runtime.getManifest().version;
async function activeTab(){try{const tabs=await chrome.tabs.query({active:true,lastFocusedWindow:true});return Array.isArray(tabs)?tabs[0]:undefined}catch(_){return undefined}}
function selectedTypes(){return TYPE_BOXES.filter(box=>box.checked).map(box=>box.dataset.speakingType)}
function paint(s){
 $("#doingText").textContent=s.gkTaskStatus||"Waiting for you to start.";
 $("#model").textContent=s.gkModelState||"Spanish voice and speech analysis run locally in this browser. First use downloads the required models.";
 $("#start").textContent=s.gkEnabled?"Speaking assistant is running":"Start speaking assistant";
}
async function refresh(){
 const tab=await activeTab();
 const ok=/^https:\/\/(?:[^/]+\.)?rosettastone\.com\//i.test(tab?.url||"");
 $("#status").textContent=ok?"Rosetta Stone tab detected.":"Open a Rosetta Stone lesson in this tab.";
 $("#start").disabled=!ok;$("#pause").disabled=!ok;
 const s=await chrome.storage.local.get(["gkEnabled","gkSpeakingTypes","gkModelState","gkTaskStatus"]);
 const selected=Array.isArray(s.gkSpeakingTypes)?s.gkSpeakingTypes:["listen_repeat","read_speak","picture_speak","question_answer"];
 TYPE_BOXES.forEach(box=>box.checked=selected.includes(box.dataset.speakingType));paint(s);
}
$("#start").addEventListener("click",async()=>{
 const types=selectedTypes();
 if(!types.length){$("#status").textContent="Select at least one speaking exercise type.";return;}
 await chrome.storage.local.set({gkEnabled:true,gkSpeech:true,gkSpeakingTypes:types,gkReview:false,gkSessionLimit:0,gkSessionCompleted:0,gkSessionActive:true,gkLastCompletedSnapshot:"",gkTaskStatus:"Starting speaking assistant…"});
 await refresh();
});
$("#pause").addEventListener("click",async()=>{await chrome.storage.local.set({gkEnabled:false,gkTaskStatus:"Assistant stopped."});await refresh()});
TYPE_BOXES.forEach(box=>box.addEventListener("change",()=>chrome.storage.local.set({gkSpeakingTypes:selectedTypes()})));
chrome.storage.onChanged.addListener((changes,area)=>{if(area!=="local")return;if(changes.gkTaskStatus||changes.gkModelState||changes.gkEnabled)chrome.storage.local.get(["gkEnabled","gkModelState","gkTaskStatus"]).then(paint)});
refresh();