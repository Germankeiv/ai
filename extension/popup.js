const $=s=>document.querySelector(s);
async function activeTab(){const [tab]=await chrome.tabs.query({active:true,lastFocusedWindow:true});return tab}
async function refresh(){
  const tab=await activeTab();
  const ok=/^https:\/\/(?:[^/]+\.)?rosettastone\.com\//i.test(tab?.url||"");
  $("#status").textContent=ok?"Rosetta Stone tab detected.":"Open a Rosetta Stone lesson in this tab.";
  $("#start").disabled=!ok;$("#pause").disabled=!ok;
  const s=await chrome.storage.local.get(["gkEnabled","gkSpeech","gkReview","gkModelState","gkSessionLimit"]);
  $("#speech").checked=s.gkSpeech!==false;$("#review").checked=s.gkReview===true;$("#lessonCount").value=String(Math.min(18,Math.max(1,Number(s.gkSessionLimit)||1)));
  $("#model").textContent=s.gkModelState||"AI model: not loaded yet. The first start downloads the model once (large download).";
  $("#start").textContent=s.gkEnabled?"Assistant is running":"Start automatic practice";
}
$("#start").addEventListener("click",async()=>{await chrome.storage.local.set({gkEnabled:true,gkSpeech:$("#speech").checked,gkReview:$("#review").checked,gkSessionLimit:Number($("#lessonCount").value),gkSessionCompleted:0,gkSessionActive:true,gkLastCompletedSnapshot:""});await refresh()});
$("#pause").addEventListener("click",async()=>{await chrome.storage.local.set({gkEnabled:false});await refresh()});
$("#speech").addEventListener("change",()=>chrome.storage.local.set({gkSpeech:$("#speech").checked}));
$("#review").addEventListener("change",()=>chrome.storage.local.set({gkReview:$("#review").checked}));
$("#lessonCount").addEventListener("change",()=>chrome.storage.local.set({gkSessionLimit:Number($("#lessonCount").value)}));
chrome.storage.onChanged.addListener(refresh);refresh();