/* TaskForge: local-first Kanban app with optional Supabase cloud sync. */
const STORAGE_KEY="taskforge.tasks.v2", THEME_KEY="taskforge.theme";
const $=s=>document.querySelector(s), statusNames={todo:"To do",progress:"In progress",done:"Done"};
let tasks=[], editingId=null, supabase=null, currentUser=null, cloudReady=false, draggedId=null, localDB=null, localDatabasePath="";
const config=window.TASKFORGE_SUPABASE||{};
const configured=Boolean(config.url&&config.anonKey&&!config.url.includes("YOUR_")&&!config.anonKey.includes("YOUR_"));
async function loadCloudLibrary(){
 if(window.taskforge||!configured)return;
 if(!window.supabase?.createClient){
  await new Promise(resolve=>{const script=document.createElement("script");script.src="https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2";script.onload=resolve;script.onerror=resolve;document.head.appendChild(script);});
 }
 if(window.supabase?.createClient){supabase=window.supabase.createClient(config.url,config.anonKey);cloudReady=true;}
 else setStatus("Cloud library unavailable; local tasks remain available",true);
}
function openLocalDB(){
 return new Promise((resolve,reject)=>{
  if(!("indexedDB" in window)){reject(new Error("IndexedDB is not supported"));return;}
  const request=indexedDB.open("TaskForgeDatabase",1);
  request.onupgradeneeded=()=>{const db=request.result;if(!db.objectStoreNames.contains("tasks"))db.createObjectStore("tasks",{keyPath:"id"});};
  request.onsuccess=()=>resolve(request.result);request.onerror=()=>reject(request.error);
 });
}
function readLocalTasks(){
 return new Promise((resolve,reject)=>{const tx=localDB.transaction("tasks","readonly"),req=tx.objectStore("tasks").getAll();req.onsuccess=()=>resolve(req.result||[]);req.onerror=()=>reject(req.error);});
}
function saveLocal(){
 if(window.taskforge?.db)return window.taskforge.db.replaceAll(tasks);
 if(!localDB)return Promise.resolve();
 return new Promise((resolve,reject)=>{
  const tx=localDB.transaction("tasks","readwrite"),store=tx.objectStore("tasks");
  store.clear();tasks.forEach(task=>store.put(task));
  tx.oncomplete=()=>resolve();tx.onerror=()=>reject(tx.error);tx.onabort=()=>reject(tx.error);
 });
}
async function initLocalDB(){
 if(window.taskforge?.db){
  try{
   tasks=await window.taskforge.db.getAll();
   localDatabasePath=await window.taskforge.db.getPath();
   if(!tasks.length){
    try{
     localDB=await openLocalDB();
     const legacy=await readLocalTasks();
     if(legacy.length){tasks=legacy;await window.taskforge.db.replaceAll(tasks);}
    }catch{
     if(!tasks.length)setStatus("Could not migrate old browser tasks; use JSON import if needed",true);
    }finally{
     localDB?.close();localDB=null;
    }
    if(!tasks.length){
     try{const legacy=JSON.parse(localStorage.getItem(STORAGE_KEY)||"[]");if(Array.isArray(legacy)&&legacy.length){tasks=legacy;await window.taskforge.db.replaceAll(tasks);}}
     catch{}
    }
   }
   setStatus("Saved in local SQLite database");
   $("#storageMode").textContent="Local SQLite database";
   $("#footerStorage").textContent="Stored on this computer · SQLite";
  }catch(error){setStatus("SQLite database error: "+error.message,true);}
  return;
 }
 try{
  localDB=await openLocalDB();
  tasks=await readLocalTasks();
  if(!tasks.length){
   try{const legacy=JSON.parse(localStorage.getItem(STORAGE_KEY)||"[]");if(Array.isArray(legacy)&&legacy.length){tasks=legacy;await saveLocal();localStorage.removeItem(STORAGE_KEY);}}
   catch{}
  }
  setStatus("Saved in this browser's local database");
 }catch(error){
  try{const legacy=JSON.parse(localStorage.getItem(STORAGE_KEY)||"[]");tasks=Array.isArray(legacy)?legacy:[];}catch{tasks=[];}
  setStatus("Local database unavailable; using browser storage",true);
 }
}
function setStatus(message,error=false){$("#syncStatus").textContent=message;$("#syncStatus").classList.toggle("error",error);}
function escapeHTML(v=""){return String(v).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));}
function dateLabel(d){if(!d)return"";return new Date(d+"T00:00:00").toLocaleDateString(undefined,{month:"short",day:"numeric"});}
function localDateKey(){const d=new Date();return [d.getFullYear(),String(d.getMonth()+1).padStart(2,"0"),String(d.getDate()).padStart(2,"0")].join("-");}
function overdue(d,s){return d&&s!=="done"&&d<localDateKey();}
function render(){
 const q=$("#searchInput").value.trim().toLowerCase(),p=$("#priorityFilter").value;
 const visible=tasks.filter(t=>(t.title+" "+(t.description||"")).toLowerCase().includes(q)&&(p==="all"||t.priority===p));
 ["todo","progress","done"].forEach(s=>{const arr=visible.filter(t=>t.status===s),list=$("#"+s+"List");
  $("#"+(s==="todo"?"todoCount":s==="progress"?"progressColumnCount":"doneColumnCount")).textContent=arr.length;
  list.innerHTML=arr.length?arr.map(cardHTML).join(""):'<div class="empty-state">Nothing here yet.</div>';});
 const total=tasks.length,done=tasks.filter(t=>t.status==="done").length,progress=tasks.filter(t=>t.status==="progress").length,rate=total?Math.round(done/total*100):0;
 $("#totalCount").textContent=total;$("#progressCount").textContent=progress;$("#doneCount").textContent=done;$("#completionRate").textContent=rate+"%";$("#completionBar").style.width=rate+"%";
}
function cardHTML(t){const due=t.due?'<span class="due-date '+(overdue(t.due,t.status)?"overdue":"")+'">'+(overdue(t.due,t.status)?"Overdue · ":"Due ")+dateLabel(t.due)+'</span>':"";
 const next=t.status==="todo"?"progress":t.status==="progress"?"done":"todo",label=t.status==="todo"?"Start":t.status==="progress"?"Complete":"Reopen";
 return '<article class="task-card" draggable="true" data-id="'+escapeHTML(t.id)+'"><h4>'+escapeHTML(t.title)+'</h4>'+(t.description?'<p>'+escapeHTML(t.description)+'</p>':"")+
 '<div class="task-meta"><span class="priority '+escapeHTML(t.priority)+'">'+escapeHTML(t.priority)+'</span>'+due+'</div><div class="card-actions"><button data-action="move" data-status="'+next+'">'+label+' →</button><button data-action="edit">Edit</button><button class="delete-task" data-action="delete">Delete</button></div></article>';}
function openTask(t=null,s="todo"){editingId=t?.id||null;$("#dialogTitle").textContent=t?"Edit task":"Create a task";$("#taskTitle").value=t?.title||"";$("#taskDescription").value=t?.description||"";$("#taskPriority").value=t?.priority||"medium";$("#taskDue").value=t?.due||"";$("#taskStatus").value=t?.status||s;$("#taskDialog").showModal();$("#taskTitle").focus();}
function closeTask(){$("#taskDialog").close();$("#taskForm").reset();editingId=null;}
async function persist(task,operation="upsert"){
 if(window.taskforge?.db){setStatus("Saved in local SQLite database");return;}
  if(!currentUser||!cloudReady){try{await saveLocal();setStatus("Saved on this device");}catch(error){setStatus("Local save failed: "+error.message,true);}return;}
 setStatus("Syncing…");
 const payload={id:task.id,user_id:currentUser.id,title:task.title,description:task.description||"",priority:task.priority,due_date:task.due||null,status:task.status,updated_at:new Date().toISOString()};
 let result;
 if(operation==="delete")result=await supabase.from("tasks").delete().eq("id",task.id).eq("user_id",currentUser.id);
 else result=await supabase.from("tasks").upsert(payload,{onConflict:"id"});
 if(result.error){setStatus("Cloud sync failed: "+result.error.message,true);try{await saveLocal();}catch(localError){setStatus("Cloud sync and local save failed: "+localError.message,true);}return;}
 setStatus("Synced to cloud");
}
async function refreshCloud(){if(!currentUser)return;setStatus("Loading cloud tasks…");const {data,error}=await supabase.from("tasks").select("*").order("created_at",{ascending:false});
 if(error){setStatus("Could not load cloud tasks: "+error.message,true);return;}
 tasks=(data||[]).map(r=>({id:r.id,title:r.title,description:r.description||"",priority:r.priority,due:r.due_date||"",status:r.status,createdAt:r.created_at,updatedAt:r.updated_at}));
 try{await saveLocal();}catch(error){setStatus("Could not cache cloud tasks locally: "+error.message,true);return;}render();setStatus("Synced to cloud");}
async function handleSubmit(e){
 e.preventDefault();const title=$("#taskTitle").value.trim();if(!title)return;
 const data={title,description:$("#taskDescription").value.trim(),priority:$("#taskPriority").value,due:$("#taskDue").value,status:$("#taskStatus").value};
 let item,previous;
 if(editingId){item=tasks.find(t=>t.id===editingId);if(!item)return;previous={...item};Object.assign(item,data,{updatedAt:new Date().toISOString()});}
 else{item={id:crypto.randomUUID?crypto.randomUUID():String(Date.now()),...data,createdAt:new Date().toISOString()};tasks.unshift(item);}
 try{await saveLocal();}catch(error){if(previous)Object.assign(item,previous);else tasks=tasks.filter(t=>t.id!==item.id);render();setStatus("Could not save task: "+error.message,true);return;}
 closeTask();render();await persist(item);
}
async function moveTask(id,status){const t=tasks.find(x=>x.id===id);if(!t)return;const previous=t.status;t.status=status;t.updatedAt=new Date().toISOString();try{await saveLocal();}catch(error){t.status=previous;render();setStatus("Could not save task: "+error.message,true);return;}render();await persist(t);}
async function deleteTask(id){const t=tasks.find(x=>x.id===id);if(!t||!confirm("Delete this task?"))return;const previous=tasks;tasks=tasks.filter(x=>x.id!==id);try{await saveLocal();}catch(error){tasks=previous;render();setStatus("Could not delete task: "+error.message,true);return;}render();await persist(t,"delete");}
function exportTasks(){const blob=new Blob([JSON.stringify({app:"TaskForge",version:1,exportedAt:new Date().toISOString(),tasks},null,2)],{type:"application/json"});const url=URL.createObjectURL(blob),a=document.createElement("a");a.href=url;a.download="taskforge-backup-"+localDateKey()+".json";document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);}
async function importTasks(file){try{const parsed=JSON.parse(await file.text()),incoming=Array.isArray(parsed)?parsed:parsed.tasks;if(!Array.isArray(incoming))throw Error("This file does not contain a TaskForge task list.");
 const valid=incoming.filter(t=>t&&typeof t.title==="string"&&["todo","progress","done"].includes(t.status)&&["high","medium","low"].includes(t.priority)).map(t=>({id:crypto.randomUUID?crypto.randomUUID():String(Date.now()+Math.random()),title:t.title.slice(0,90),description:String(t.description||"").slice(0,300),priority:t.priority,due:t.due||t.due_date||"",status:t.status,createdAt:new Date().toISOString()}));
 if(!valid.length)throw Error("No valid tasks found.");if(!confirm("Import "+valid.length+" tasks? They will be added to your current board."))return;
 const previous=tasks;tasks=[...valid,...tasks];try{await saveLocal();}catch(error){tasks=previous;render();throw error;}render();for(const t of valid)await persist(t);alert("Imported "+valid.length+" tasks.");}catch(e){alert("Import failed: "+e.message);}}
async function updateAccount(){if(!cloudReady){$("#accountTitle").textContent=window.taskforge?"Private desktop workspace":"Local mode";$("#accountDescription").textContent=window.taskforge?"Your tasks live in a SQLite database on this PC. Database file: "+(localDatabasePath||"opening…")+". The integrated browser keeps its own local session. No account or internet connection is needed for task management.":"Your tasks are stored in a local database on this device. No account or internet connection is required.";$("#accountBtn").textContent=window.taskforge?"Cloud sync is off in desktop edition":"Cloud setup required";$("#accountBtn").disabled=true;$("#storageMode").textContent=window.taskforge?"Local SQLite":"On-device database";$("#footerStorage").textContent=window.taskforge?"Stored on this computer in a SQLite database.":"Stored on this device in this browser.";return;}
 $("#accountBtn").disabled=false;if(currentUser){$("#accountTitle").textContent="Cloud workspace connected";$("#accountDescription").textContent="Signed in as "+currentUser.email+". Your tasks sync with your Supabase database.";$("#profileName").textContent=currentUser.email;$("#storageMode").textContent="Cloud synced";$("#accountBtn").hidden=true;$("#signOutBtn").hidden=false;$("#footerStorage").textContent="Your tasks are synced to your cloud account.";}
 else{$("#accountTitle").textContent="Cloud sync available";$("#accountDescription").textContent="Sign in or create an account to sync tasks across devices.";$("#accountBtn").textContent="Sign in / Create account";$("#accountBtn").hidden=false;$("#signOutBtn").hidden=true;$("#storageMode").textContent="On-device database";}}
async function initAuth(){if(!cloudReady){await updateAccount();return;}
 const {data}=await supabase.auth.getSession();currentUser=data.session?.user||null;await updateAccount();if(currentUser)await refreshCloud();
 supabase.auth.onAuthStateChange(async(_event,session)=>{currentUser=session?.user||null;await updateAccount();if(currentUser)await refreshCloud();else{tasks=[];localStorage.removeItem(STORAGE_KEY);render();setStatus("Signed out · cloud data cleared from this browser");}});
}
$("#taskForm").addEventListener("submit",handleSubmit);$("#addTaskTop").addEventListener("click",()=>openTask());$("#closeDialog").addEventListener("click",closeTask);$("#cancelDialog").addEventListener("click",closeTask);
$("#searchInput").addEventListener("input",render);$("#priorityFilter").addEventListener("change",render);document.querySelectorAll("[data-add]").forEach(b=>b.addEventListener("click",()=>openTask(null,b.dataset.add)));
$(".kanban-board").addEventListener("click",e=>{const b=e.target.closest("button[data-action]");if(!b)return;const card=b.closest(".task-card"),id=card?.dataset.id,t=tasks.find(x=>x.id===id);if(!t)return;if(b.dataset.action==="edit")openTask(t);if(b.dataset.action==="move")moveTask(id,b.dataset.status);if(b.dataset.action==="delete")deleteTask(id);});
$(".kanban-board").addEventListener("dragstart",e=>{const c=e.target.closest(".task-card");if(!c)return;draggedId=c.dataset.id;e.dataTransfer.effectAllowed="move";e.dataTransfer.setData("text/plain",draggedId);});
$(".kanban-board").addEventListener("dragover",e=>{const list=e.target.closest(".task-list");if(list){e.preventDefault();list.classList.add("drag-over");}});
$(".kanban-board").addEventListener("dragleave",e=>{const list=e.target.closest(".task-list");if(list&&!list.contains(e.relatedTarget))list.classList.remove("drag-over");});
$(".kanban-board").addEventListener("drop",e=>{const list=e.target.closest(".task-list");if(!list)return;e.preventDefault();document.querySelectorAll(".task-list").forEach(x=>x.classList.remove("drag-over"));const id=e.dataTransfer.getData("text/plain")||draggedId;if(id)moveTask(id,list.dataset.dropStatus);draggedId=null;});
$("#themeToggle").addEventListener("click",()=>{document.body.classList.toggle("dark");const d=document.body.classList.contains("dark");localStorage.setItem(THEME_KEY,d?"dark":"light");$("#themeToggle").textContent=d?"☀":"☾";});
if(localStorage.getItem(THEME_KEY)==="dark"){document.body.classList.add("dark");$("#themeToggle").textContent="☀";}
$("#exportBtn").addEventListener("click",exportTasks);$("#importBtn").addEventListener("click",()=>$("#importFile").click());$("#importFile").addEventListener("change",e=>{if(e.target.files[0])importTasks(e.target.files[0]);e.target.value="";});
$("#accountBtn").addEventListener("click",()=>{if(!cloudReady)return;$("#authMessage").textContent="";$("#authDialog").showModal();});$("#closeAuth").addEventListener("click",()=>$("#authDialog").close());
$("#authForm").addEventListener("submit",async e=>{e.preventDefault();if(!supabase)return;$("#authMessage").textContent="Signing in…";const {error}=await supabase.auth.signInWithPassword({email:$("#authEmail").value.trim(),password:$("#authPassword").value});$("#authMessage").textContent=error?error.message:"Signed in successfully.";});
$("#signUpBtn").addEventListener("click",async()=>{if(!supabase)return;$("#authMessage").textContent="Creating account…";const {data,error}=await supabase.auth.signUp({email:$("#authEmail").value.trim(),password:$("#authPassword").value});$("#authMessage").textContent=error?error.message:(data.session?"Account created and signed in.":"Account created. Check your email to confirm, then sign in.");});
$("#signOutBtn").addEventListener("click",async()=>{if(!supabase)return;const {error}=await supabase.auth.signOut();if(error)setStatus(error.message,true);});
// Integrated browser controls (desktop WebContentsView).
const browserView=$("#browserView");
function setBrowserStatus(message){const label=$("#browserStatus");if(label)label.textContent=message;}
function navigateBrowser(value){
 if(!window.taskforge?.browser)return;
 let target=value.trim();if(!target)return;
 if(!/^https?:\/\//i.test(target)){
  const looksLikeAddress=/^(localhost|127\.0\.0\.1|[a-z0-9-]+(?:\.[a-z0-9-]+)+(?:\:\d+)?)(?:\/.*)?$/i.test(target);
  target=looksLikeAddress?"https://"+target:"https://www.google.com/search?q="+encodeURIComponent(target);
 }
 try{const url=new URL(target);if(!["http:","https:"].includes(url.protocol))throw new Error("Only web addresses are supported.");$("#browserAddress").value=url.href;setBrowserStatus("Loading…");window.taskforge.browser.navigate(url.href).catch(error=>setBrowserStatus("Could not open address: "+error.message));}
 catch(error){setBrowserStatus("Could not open address: "+error.message);}
}
if(browserView&&window.taskforge?.browser){
 $("#browserForm").addEventListener("submit",e=>{e.preventDefault();navigateBrowser($("#browserAddress").value);});
 $("#browserBack").addEventListener("click",()=>window.taskforge.browser.back());
 $("#browserForward").addEventListener("click",()=>window.taskforge.browser.forward());
 $("#browserReload").addEventListener("click",()=>window.taskforge.browser.reload());
 window.taskforge.browser.onNavigate(url=>{$("#browserAddress").value=url;setBrowserStatus("Page loaded");});
 window.taskforge.browser.onError(error=>setBrowserStatus("Could not load page: "+(error.description||"network error")));
 const updateBrowserBounds=()=>{
  const rect=browserView.getBoundingClientRect();
  const left=Math.max(0,rect.left),top=Math.max(0,rect.top),right=Math.min(window.innerWidth,rect.right),bottom=Math.min(window.innerHeight,rect.bottom);
  const width=Math.max(0,right-left),height=Math.max(0,bottom-top);
  window.taskforge.browser.setBounds({x:left,y:top,width,height,visible:width>1&&height>1&&document.visibilityState==="visible"});
 };
 window.taskforge.browser.onReady(()=>{updateBrowserBounds();setBrowserStatus("Browser ready");});
 const browserResizeObserver=new ResizeObserver(updateBrowserBounds);browserResizeObserver.observe(browserView);
 window.addEventListener("scroll",updateBrowserBounds,{passive:true});window.addEventListener("resize",updateBrowserBounds);document.addEventListener("visibilitychange",updateBrowserBounds);
 requestAnimationFrame(updateBrowserBounds);
}else{
 $("#browser").hidden=true;document.querySelector('a[href="#browser"]')?.setAttribute("hidden","");
}
if(window.taskforge?.db){
 $("#backupDbBtn").hidden=false;$("#restoreDbBtn").hidden=false;$("#openDataFolderBtn").hidden=false;
 window.taskforge.db.onBackupError(error=>setStatus("Automatic backup failed: "+(error.description||"unknown error"),true));
 $("#backupDbBtn").addEventListener("click",async()=>{try{const path=await window.taskforge.db.backup();setStatus("Database backup saved: "+path);}catch(error){setStatus("Backup failed: "+error.message,true);}});
 $("#restoreDbBtn").addEventListener("click",async()=>{try{const incoming=await window.taskforge.db.restore();if(!incoming)return;if(!confirm("Restore "+incoming.length+" tasks from this backup? Your current database will first be backed up."))return;await window.taskforge.db.backup();await window.taskforge.db.replaceAll(incoming);tasks=incoming;render();setStatus("Database restored successfully");}catch(error){setStatus("Restore failed: "+error.message,true);}});
 $("#openDataFolderBtn").addEventListener("click",async()=>{try{const error=await window.taskforge.db.openDataFolder();if(error)setStatus("Could not open data folder: "+error,true);}catch(error){setStatus("Could not open data folder: "+error.message,true);}});
}else{
 $("#browser").hidden=true;
 document.querySelector('a[href="#browser"]')?.setAttribute("hidden","");
}
$("#todayLabel").textContent=new Date().toLocaleDateString(undefined,{weekday:"short",month:"short",day:"numeric"});initLocalDB().then(async()=>{render();await loadCloudLibrary();initAuth();});
