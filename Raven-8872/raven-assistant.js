(() => {
'use strict';
if (typeof trackedProposals === 'undefined' || !Array.isArray(TASK_OWNERS) || document.querySelector('#acmei-assistant')) return;
const bar=document.querySelector('.topright');
if(!isLocalWorkbench8872||sandboxTest||!bar)return;

const key=s=>String(s??'').toLowerCase().replace(/[^a-z0-9]/g,'');
const el=(tag,label)=>{const n=document.createElement(tag);if(label)n.textContent=label;return n;};
const btn=(label,cls)=>{const b=el('button',label);b.type='button';if(cls)b.className=cls;return b;};
const launch=btn('Raven'), dialog=el('dialog'), header=el('h2','Raven');
dialog.id='acmei-assistant'; dialog.setAttribute('aria-labelledby','acmei-ai-title');header.id='acmei-ai-title';
const form=el('form'), label=el('label','What would you like to do?'), input=el('textarea'), close=btn('Close'), run=el('button','Ask Assistant'), result=el('div');
label.htmlFor='acmei-ai-input';input.id='acmei-ai-input';input.rows=3;input.required=true;input.maxLength=1600;input.placeholder='Ask about a project or say what you want done...';
run.type='submit';run.className='primary';result.setAttribute('aria-live','polite');
const controls=el('div');controls.className='actions';const voice=btn('Voice');voice.id='raven-voice';voice.setAttribute('aria-expanded','false');
const hint=el('small','Enter to send · Shift+Enter for a new line');hint.id='acmei-ai-key-hint';hint.className='assistant-key-hint';input.setAttribute('aria-describedby',hint.id);input.setAttribute('enterkeyhint','send');
form.append(label,input,hint,controls);
input.addEventListener('keydown',e=>{if(e.key!=='Enter'||e.shiftKey||e.ctrlKey||e.metaKey||e.altKey||e.isComposing||e.keyCode===229)return;e.preventDefault();if(!e.repeat&&!run.disabled)form.requestSubmit(run);});
document.body.append(dialog);const theme=bar.querySelector('#workbenchTheme');if(theme)theme.before(launch);else bar.append(launch);
let reviewVersion=0;
/* Separate local conversations. Only the live review can confirm a change. */
const threadKey='acmei.assistant.chats.v1:'+companyKey;
const sidebar=el('aside'), thread=el('section'), transcript=el('div'), chatList=el('nav');
const top=el('div'), intro=el('p');intro.hidden=true;
const newChat=btn('New chat'), historyToggle=btn('Chats'), storageNotice=el('small');
sidebar.className='assistant-history'; sidebar.setAttribute('aria-label','Chat history');
chatList.id='assistant-chat-list'; chatList.setAttribute('aria-label','Saved chats');
sidebar.append(newChat,chatList);
historyToggle.className='assistant-history-toggle'; historyToggle.setAttribute('aria-controls',chatList.id);
historyToggle.setAttribute('aria-expanded','false');
thread.className='assistant-thread'; transcript.className='assistant-transcript';
transcript.setAttribute('role','log'); transcript.setAttribute('aria-label','Conversation');
top.className='assistant-thread-header'; top.append(historyToggle,header,close);
storageNotice.className='assistant-storage-notice'; storageNotice.hidden=true;
thread.append(top,intro,transcript,form,storageNotice); dialog.append(sidebar,thread);
result.className='assistant-active-result'; result.hidden=true;
controls.replaceChildren(voice,run); run.textContent='Send';
hint.textContent='Shift+Enter for a new line';
label.textContent='Message Raven'; input.rows=2;
let chatState={active:null,chats:[]};
try{
  const saved=JSON.parse(localStorage.getItem(threadKey)||'null');
  if(Array.isArray(saved?.chats))chatState={active:saved.active,chats:saved.chats.filter(c=>typeof c?.id==='string'&&typeof c.title==='string'&&Array.isArray(c.messages))};
}catch{}
let pendingTurn=null;
const closeHistory=()=>{dialog.classList.remove('assistant-history-open');historyToggle.setAttribute('aria-expanded','false');};
historyToggle.onclick=()=>{
  const open=dialog.classList.toggle('assistant-history-open');
  historyToggle.setAttribute('aria-expanded',String(open));
  if(open)newChat.focus();
};
const saveChats=()=>{
  try{localStorage.setItem(threadKey,JSON.stringify(chatState));storageNotice.hidden=true;}
  catch{storageNotice.textContent='Chat history could not be saved on this browser. This conversation is still available while this page is open.';storageNotice.hidden=false;}
};
const chat=()=>chatState.chats.find(c=>c.id===chatState.active);
function makeChat(){
  const c={id:crypto.randomUUID(),title:'New chat',messages:[],draft:''};
  chatState.chats.unshift(c);chatState.active=c.id;return c;
}
if(!chat())makeChat();
function paintHistory(){
  chatList.replaceChildren();
  for(const c of chatState.chats){
    const b=btn(c.title,'assistant-chat-link');b.title=c.title;
    if(c.id===chatState.active)b.setAttribute('aria-current','true');
    b.onclick=()=>switchChat(c.id);chatList.append(b);
  }
}
function bubble(role,value){
  const card=el('article');card.className='assistant-message assistant-message-'+role;
  if(role==='user')card.append(el('strong','You'));card.append(el('p',value));return card;
}
const toLatest=()=>{transcript.scrollTop=transcript.scrollHeight;};

function proposalSubject(p){return p?.opp?{type:'proposal',number:p.opp,customer:p.customer||'',id:p.id}:null;}
function projectSubject(number,customer=''){return number?{type:'project',number:String(number),customer:String(customer||'')}:null;}
function subjectLabel(s){return [s.type==='project'?'Project '+s.number:s.number,s.customer].filter(Boolean).join(' / ');}
function sameSubject(a,b){return a?.type===b?.type&&key(a?.number)===key(b?.number);}
function setChatSubject(s){
  const c=chat();
  if(!c||!s?.number)return;
  if(c.subject&&!sameSubject(c.subject,s))delete c.lastLocalProject;
  c.subject=s;if(!c.customTitle)c.title=subjectLabel(s);
  paintChatTitle();paintHistory();saveChats();
}
function restoreLegacySubject(c){
  if(!c||c.subject||c.customTitle)return;
  const ids=new Set();
  for(const m of c.messages||[]){
    if(m.role!=='assistant'||typeof m.text!=='string'||!/\breview before saving\b/i.test(m.text))continue;
    for(const match of m.text.matchAll(/\/\s*((?:OPP\s*|P)\d+)\s*\//gi))ids.add(key(match[1]));
  }
  const found=ids.size===1?trackedProposals.filter(p=>p.opp&&ids.has(key(p.opp))):[];
  if(found.length===1){c.subject=proposalSubject(found[0]);c.title=subjectLabel(c.subject);}
}
function nameTaskSubject(items){
  const subjects=items.map(item=>item.target?.subject).filter(Boolean);
  if(subjects.length&&subjects.every(s=>sameSubject(s,subjects[0])))setChatSubject(subjects[0]);
}
const titleArea=el('div'), subjectNote=el('small'), titleButtons=el('div'), editor=el('div'), titleInput=el('input');
const rename=btn('Rename'), removeChat=btn('Delete chat'), saveTitle=btn('Save'), cancelTitle=btn('Cancel');
const deleteBox=el('div'), confirmDelete=btn('Delete chat'), cancelDelete=btn('Cancel');
titleArea.className='assistant-chat-title';subjectNote.className='assistant-subject-note';subjectNote.hidden=true;
titleButtons.className='assistant-title-buttons';titleButtons.append(rename,removeChat);
titleInput.type='text';titleInput.maxLength=100;titleInput.setAttribute('aria-label','Chat name');
editor.className='assistant-title-editor';editor.hidden=true;editor.append(titleInput,saveTitle,cancelTitle);
deleteBox.className='assistant-delete-confirm';deleteBox.hidden=true;
deleteBox.append(el('span','Delete this conversation from this browser? Saved Workbench changes stay.'),confirmDelete,cancelDelete);
titleArea.append(header,subjectNote,editor,deleteBox);top.insertBefore(titleArea,close);top.insertBefore(titleButtons,close);
function paintChatTitle(){
  const c=chat();header.textContent=c?.messages.length||c?.customTitle||c?.subject?c.title:'Raven';
  subjectNote.hidden=!c?.subject||!c?.customTitle;
  subjectNote.textContent=c?.subject?'Linked to '+subjectLabel(c.subject):'';
}
function closeTitleTools(){editor.hidden=true;deleteBox.hidden=true;header.hidden=false;}
function commitTitle(){
  const t=titleInput.value.trim();
  if(!t){titleInput.setCustomValidity('Enter a chat name.');titleInput.reportValidity();return;}
  const c=chat();c.title=t;c.customTitle=true;closeTitleTools();saveChats();paintChatTitle();paintHistory();rename.focus();
}
rename.onclick=()=>{closeTitleTools();titleInput.value=chat().title;titleInput.setCustomValidity('');header.hidden=true;editor.hidden=false;titleInput.focus();titleInput.select();};
titleInput.addEventListener('input',()=>titleInput.setCustomValidity(''));
titleInput.addEventListener('keydown',e=>{
  if(e.isComposing)return;
  if(e.key==='Enter'){e.preventDefault();commitTitle();}
  if(e.key==='Escape'){e.preventDefault();e.stopPropagation();closeTitleTools();rename.focus();}
});
saveTitle.onclick=commitTitle;cancelTitle.onclick=()=>{closeTitleTools();rename.focus();};
removeChat.onclick=()=>{closeTitleTools();deleteBox.hidden=false;cancelDelete.focus();};
cancelDelete.onclick=()=>{closeTitleTools();removeChat.focus();};
confirmDelete.onclick=()=>{
  if(deleteBox.hidden)return;
  invalidate();
  const doomed=chatState.active;
  chatState.chats=chatState.chats.filter(c=>c.id!==doomed);
  if(chatState.chats.length)chatState.active=chatState.chats[0].id;else makeChat();
  saveChats();paintThread();input.focus();
};
function showProposalSubject(value,command){
  const literal=command.match(/\b(?:opp[\s-]*x?|p)[\s-]*\d+\b/i)?.[0], id=key(value);
  if(literal&&key(literal)!==id)return message('Which proposal number did you mean?');
  const found=trackedProposals.filter(p=>p.opp&&key(p.opp)===id);
  if(found.length!==1)return message(found.length?'More than one proposal uses that number. Check the Sales Register.':'I could not find that proposal in this Workbench.');
  const p=found[0], subject=proposalSubject(p);
  setChatSubject(subject);
  // Exact proposal navigation is local; plain lookups still only summarize.
  if(/^(?:please\s+)?(?:open|show|go to|take me to|find)\b/i.test(command)){
    const route=proposalRoute(p);
    if(!/^proposal-detail-[a-z0-9_-]+$/i.test(route)||!Object.hasOwn(pageMeta,route))return message('I found '+subjectLabel(subject)+', but its detail page is unavailable.');
    
    if(location.hash!=='#'+route)location.hash='#'+route;
    if(matchMedia('(max-width:899px)').matches)dialog.close();
    return message('Opened '+subjectLabel(subject)+'. '+[p.description,p.status,p.revision].filter(Boolean).join(' · '));
  }
  return present(el('strong',subjectLabel(subject)),el('p',[p.location,p.status,p.description].filter(Boolean).join(' · ')||'No further details are recorded.'));
}

function paintThread(){
  const c=chat();
  closeTitleTools();restoreLegacySubject(c);paintChatTitle();
  transcript.replaceChildren();
  for(const m of c?.messages||[])if((m.role==='user'||m.role==='assistant')&&typeof m.text==='string')transcript.append(bubble(m.role,m.text));
  if(!c?.messages.length){
    const welcome=el('div');welcome.className='raven-start';
    welcome.append(el('strong','How can I help, Sai?'));
    for(const q of ['Show the FY overview','Which tasks are overdue?','Open sales pipeline','Show my saved scenarios']){
     const option=btn(q,'secondary');option.onclick=()=>submit(q);welcome.append(option);
    }
    transcript.append(welcome);
  }
  result.replaceChildren();result.hidden=true;transcript.append(result);
  input.value=c?.draft||'';paintHistory();toLatest();
}
function finishActiveTurn(){
  if(pendingTurn?.status==='review'){
    pendingTurn.entry.text+='\n\nThis review is no longer active. Ask again to get a fresh preview.';
  }else if(pendingTurn?.status==='loading'){
    pendingTurn.chat.messages.push({role:'assistant',text:'I stopped before replying. No changes were made.'});
  }
  pendingTurn=null;
}
function invalidate(){
  reviewVersion++;window.ravenSpeech?.reset();run.disabled=false;
  finishActiveTurn();
}
function switchChat(id){
  invalidate();
  const c=chat();
  if(!id&&c&&!c.messages.length&&!c.draft) chatState.chats=chatState.chats.filter(x=>x!==c);
  if(id) chatState.active=id;else makeChat();
  closeHistory();saveChats();paintThread();input.focus();
}
newChat.onclick=()=>switchChat(null);
function addUser(command){
  const c=chat();


  if(!c.messages.length&&!c.customTitle&&!c.subject)c.title=command.replace(/\s+/g,' ').slice(0,52);
  c.messages.push({role:'user',text:command});
  c.draft='';paintThread();saveChats();
  pendingTurn={chat:c,status:'loading',entry:null};

}
function snapshot(node){
  if(node.matches('select'))return node.selectedIndex>0?node.selectedOptions[0].textContent:'';
  if(node.matches('button'))return '';
  if(node.matches('ul,ol'))return Array.from(node.children,n=>'- '+snapshot(n)).join('\n');
  if(node.matches('li,div,label'))return Array.from(node.childNodes,n=>n.nodeType===1?
    (n.matches('div,select,label')?' · ':'')+snapshot(n):n.textContent).join('').trim();
  return node.textContent.trim();
}
function present(...nodes){
  
  result.hidden=false;result.replaceChildren(...nodes);
  if(pendingTurn){
    const isReview=!!result.querySelector('[data-raven-task-save],[data-raven-edit]');
    const txt=nodes.map(snapshot).filter(Boolean).join('\n').trim()+(isReview?'\n\nNot saved. Review and confirm in Workbench.':'');
    if(!pendingTurn.entry){
      pendingTurn.entry={role:'assistant',text:txt};
      pendingTurn.chat.messages.push(pendingTurn.entry);
    }else pendingTurn.entry.text=txt;
    pendingTurn.status=isReview?'review':'answered';
    saveChats();
  }
  toLatest();window.ravenSpeech?.answer(result.textContent,!!result.querySelector('[data-raven-task-save]'));
}
function openAssistant(){
  if(!dialog.open){
    document.body.classList.add('brain-dock-open');
    dialog.show();
    launch.setAttribute('aria-expanded','true');
    paintThread();
  }
  input.focus({preventScroll:true});
}
launch.title='Open Raven (Shift+A)';
launch.setAttribute('aria-keyshortcuts','Shift+A');
launch.setAttribute('aria-controls',dialog.id);
launch.setAttribute('aria-expanded','false');
launch.onclick=openAssistant;
close.onclick=()=>dialog.close();
dialog.addEventListener('close',()=>{document.body.classList.remove('brain-dock-open');launch.setAttribute('aria-expanded','false');invalidate();closeHistory();saveChats();launch.focus({preventScroll:true});});
dialog.addEventListener('keydown',e=>{if(e.key==='Escape'&&!e.defaultPrevented){e.preventDefault();dialog.close();}});
input.addEventListener('input',()=>{chat().draft=input.value;saveChats();});
document.addEventListener('keydown',e=>{
  if(e.defaultPrevented||!e.shiftKey||e.ctrlKey||e.altKey||e.metaKey||e.repeat||e.isComposing||e.key.toLowerCase()!=='a')return;
  if(e.target instanceof Element && (e.target.closest('input,textarea,select,[role="textbox"]')||e.target.isContentEditable))return;
  if(!dialog.open&&document.querySelector('dialog[open],[aria-modal="true"]'))return;
  e.preventDefault();openAssistant();
});
const message=t=>present(el('p',t));
paintThread();



function installApiSettings(){
 if(document.getElementById('raven-api-settings-launch'))return true;
 const trash=document.querySelector('.workbench-rail-tools button[aria-label="Proposal trash"]');
 if(!trash)return false;
 const ribbon=trash.parentElement, open=btn('',trash.className);
 open.id='raven-api-settings-launch';open.title='API Settings';open.setAttribute('aria-label','API Settings');open.setAttribute('aria-haspopup','dialog');
 open.innerHTML='<svg aria-hidden="true" width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M9.5 3h5l.6 2.6 2 .9 2.4-.9 2.5 4.3-1.9 1.8v2.2l1.9 1.8-2.5 4.3-2.4-.9-2 .9-.6 2.6h-5l-.6-2.6-2-.9-2.4.9L2 15.7l1.9-1.8v-2.2L2 9.9l2.5-4.3 2.4.9 2-.9z"/><circle cx="12" cy="12.8" r="3"/></svg>';
 open.style.marginInlineStart='.4rem';
 const title=el('h2','API Settings');title.id='raven-api-settings-title';
 const panel=el('dialog');panel.id='raven-api-settings';panel.setAttribute('aria-labelledby',title.id);panel.style.width='min(34rem, calc(100vw - 2rem))';
 const desc=el('p');
 const data=el('div');data.setAttribute('aria-live','polite');
 const refresh=btn('Refresh usage'),close=btn('Close API Settings'),actions=el('div');actions.className='actions';actions.append(refresh,close);

 const connections=el('section');connections.append(el('h3','Provider connections'),el('p','Test & Connect sends one short sample using the entered key and may use credits. No Workbench data or recordings are sent.'));
 const fields=[];
 for(const [id,name] of [['openai','OpenAI'],['sarvam','Sarvam']]){
  const area=el('fieldset');area.append(el('legend',name));
  const caption=el('label',name+' API key');caption.htmlFor='raven-key-'+id;
  const field=el('input');field.id=caption.htmlFor;field.type='password';field.autocomplete='off';field.spellcheck=false;field.maxLength=512;field.setAttribute('autocapitalize','none');
  fields.push(field);const rememberBox=el('input');rememberBox.type='checkbox';
  const rememberLabel=el('label');rememberLabel.append(rememberBox,document.createTextNode(' Remember on this Windows account'));
  const connect=btn('Test & Connect '+name,'primary');const state=el('p');state.setAttribute('role','status');
  area.append(caption,field,rememberLabel,connect,state);connections.append(area);
  connect.onclick=async()=>{
   if(connect.disabled)return;
   const key=field.value.trim();
   if(!key){state.textContent='Paste your key in this field first.';return;}
   const remember=rememberBox.checked;
   if(!confirm('Send one fixed test to '+name+'? This uses provider credits.'+(remember?' This key will be stored for your Windows account if the test succeeds.':'')))return;
   field.value='';connect.disabled=true;state.textContent='Testing '+name+' with a fixed sample…';
   try{
    const res=await fetch('/raven/provider-connect',{method:'POST',credentials:'omit',cache:'no-store',redirect:'error',
     headers:{'Content-Type':'application/json','X-Workbench-Settings':'connect-v1','X-Approve':'connect-once'},body:JSON.stringify({provider:id,key,remember})});
    const info=await res.json();
    if(!res.ok||info.connected!==true){state.textContent=typeof info.error==='string'?info.error:'Connection was not verified.';return;}
    state.textContent=name+' connected. '+(info.remembered?'Remembered by this Windows account.':'Loaded for this run. Any previously remembered key was not changed.');
    void show();document.dispatchEvent(new Event('raven-provider-connected'));
   }catch{state.textContent='Connection could not be verified. If it is unclear, refresh usage before retrying.';}
   finally{connect.disabled=false;}
  };
 }
 panel.addEventListener('close',()=>fields.forEach(f=>{f.value='';}));


 const style=el('style');
 style.textContent='#raven-api-settings{width:min(56rem,calc(100vw - 1.25rem));max-width:calc(100vw - 1.25rem);max-height:calc(100dvh - 1.25rem);padding:0;overflow:auto;border:1px solid var(--line);border-radius:1rem;background:var(--paper,var(--surface,Canvas));color:var(--ink,CanvasText);box-shadow:0 18px 60px #0003}#raven-api-settings::backdrop{background:#101b3690}#raven-api-settings [hidden]{display:none!important}#raven-api-settings .api-head,#raven-api-settings .api-main,#raven-api-settings .api-tabs{padding:.9rem 1.15rem}#raven-api-settings .api-head{display:flex;align-items:center;justify-content:space-between;gap:1rem;border-bottom:1px solid var(--line);background:var(--panel,var(--paper,Canvas))}#raven-api-settings .api-head h2,#raven-api-settings .api-head p{margin:.12rem 0}#raven-api-settings .api-head p,#raven-api-settings .api-note{color:var(--sub,var(--muted,GrayText));font-size:.85rem}#raven-api-settings .api-tabs{display:flex;flex-wrap:wrap;gap:.4rem;padding-block:.6rem;border-bottom:1px solid var(--line)}#raven-api-settings .api-tabs button[aria-selected=true]{font-weight:700;border-color:var(--accent,#5369ae);box-shadow:inset 0 -2px var(--accent,#5369ae)}#raven-api-settings .api-section{margin:0}#raven-api-settings .api-subhead{display:flex;align-items:center;justify-content:space-between;gap:.65rem;flex-wrap:wrap;margin:.1rem 0 .6rem}#raven-api-settings h3{margin:.2rem 0;font-size:1.05rem}#raven-api-settings .api-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,13rem),1fr));gap:.7rem}#raven-api-settings .api-card{background:var(--panel,var(--surface,Canvas));border:1px solid var(--line);border-radius:.7rem;padding:.7rem .8rem;min-width:0}#raven-api-settings .api-card dt{font-size:.81rem;color:var(--sub,var(--muted,GrayText));margin:0}#raven-api-settings .api-card dd{font-size:1.3rem;font-weight:720;margin:.1rem 0 .35rem;font-variant-numeric:tabular-nums}#raven-api-settings .api-card h4{margin:.1rem 0 .5rem}#raven-api-settings .api-card dl{margin:0}#raven-api-settings .api-caption{font-size:.8rem;color:var(--sub,var(--muted,GrayText))}#raven-api-settings .api-table-wrap{overflow:auto;margin-top:.8rem}#raven-api-settings table{font-variant-numeric:tabular-nums;margin:.25rem 0}#raven-api-settings th,#raven-api-settings td{padding:.4rem .5rem}#raven-api-settings .api-credit-links{display:flex;flex-wrap:wrap;gap:.7rem;font-size:.85rem;margin:.5rem 0}#raven-api-settings .api-credit-form label{display:grid;gap:.2rem;margin:.45rem 0}#raven-api-settings .api-credit-form input{width:100%;box-sizing:border-box}#raven-api-settings fieldset{min-width:0}#raven-api-settings .api-main p{margin:.4rem 0 .7rem}';
 document.head.append(style);
 panel.style.removeProperty('width');panel.style.removeProperty('max-height');panel.style.removeProperty('overflow-y');
 const head=el('header');head.className='api-head';const heading=el('div');
 const context=el('p','ACMEI Workbench / local');heading.append(title,context);head.append(heading,close);
 const tabs=el('div');tabs.className='api-tabs';tabs.setAttribute('role','tablist');tabs.setAttribute('aria-label','API settings views');
 const main=el('div');main.className='api-main';
 const usage=el('section'),billing=el('section');
 const usageHeading=el('div');usageHeading.className='api-subhead';usageHeading.append(el('h3','Workbench requests'),refresh);
 desc.textContent='This run · refreshes every 5 seconds while open. Cost estimates below cover this Workbench on this account across restarts.';
 desc.className='api-note';usage.append(usageHeading,desc,data);
 billing.append(el('h3','Credit snapshots'),el('p','Live provider balance and confirmed spend are unavailable. Record a dated reference from your dashboard if useful. It may become stale as your account changes.'));
 const billingGrid=el('div');billingGrid.className='api-grid';billing.append(billingGrid);
 const money=(value,id,kind)=>{
  if(value===null||!Number.isFinite(value))return 'Not recorded';
  if(id==='openai'||kind==='spend')return new Intl.NumberFormat(id==='openai'?'en-US':'en-IN',{style:'currency',currency:id==='openai'?'USD':'INR',minimumFractionDigits:2,maximumFractionDigits:8}).format(value);
  return new Intl.NumberFormat('en-IN',{maximumFractionDigits:6}).format(value)+' credits';
 };

 const estimates=new Map();let meterEpoch=0;
 async function refreshMeter(){
  const my=++meterEpoch;

  try{
   const r=await fetch('/raven/cost-usage',{credentials:'omit',cache:'no-store',redirect:'error'});
   if(!r.ok)throw Error('Unavailable');
   const d=await r.json();if(my!==meterEpoch||!panel.open)return;
   if(d.scope!=='workbench-estimated-local-usage')throw Error('Unexpected response');
   for(const [id,b] of estimates){
    const x=d.providers?.[id];
    if(!x||!Number.isFinite(x.amount)||!Number.isFinite(x.since_amount))throw Error('Invalid meter');
    const metrics=id==='openai'?(x.input_tokens.toLocaleString()+' input / '+x.output_tokens.toLocaleString()+' output tokens'):(x.seconds.toFixed(2)+' audio seconds / '+x.characters.toLocaleString()+' characters');
    const cost=x.measured?money(x.amount,id,'spend'):'No priced calls recorded';
    const detail=el('p',metrics+' · '+x.unpriced+' unpriced attempt(s) excluded.');
    detail.className='api-caption';
    const since=x.tracking_from?new Date(x.tracking_from*1000).toLocaleString():'No measured period';
    b.replaceChildren(el('strong',id==='openai'?'OpenAI':'Sarvam'),el('p','Estimated spend · '+cost),detail,el('small',since+' · Rate reference '+d.tariff_date));
   }
  }catch{if(my===meterEpoch)for(const [,b] of estimates)b.textContent='Local cost estimate unavailable.';}
 }

 const providers=[
  {id:'openai',name:'OpenAI',usage:'https://platform.openai.com/analytics/spend',balance:'https://platform.openai.com/settings/organization/billing/overview',usedLabel:'Reported API spend (USD)',balanceLabel:'Remaining prepaid balance (USD)'},
  {id:'sarvam',name:'Sarvam',usage:'https://indus.sarvam.ai/usage',balance:'https://indus.sarvam.ai/billing',usedLabel:'Reported API spend (INR)',balanceLabel:'Credits left'}
 ];
 const snapshotKey='acmei.raven.billing-snapshot.v1:'+companyKey;
 function getSnapshots(){try{const v=JSON.parse(localStorage.getItem(snapshotKey)||'{}');return v&&typeof v==='object'&&!Array.isArray(v)?v:{};}catch{return {};}}
 function creditCard(p){
  const card=el('article');card.className='api-card';const live=el('section');live.className='api-live';live.setAttribute('aria-live','polite');estimates.set(p.id,live);const tally=el('dl'), used=el('dd'),balance=el('dd'), stamp=el('p');stamp.className='api-caption';
  tally.append(el('dt',p.usedLabel),used,el('dt',p.balanceLabel),balance);
  const links=el('div');links.className='api-credit-links';
  for(const [label,href] of [['Provider usage',p.usage],['Provider billing',p.balance]]){const a=el('a',label);a.href=href;a.target='_blank';a.rel='noopener noreferrer';links.append(a);}
  const editor=el('details');editor.className='api-credit-form';editor.append(el('summary','Record '+p.name+' figures'));
  const entry=(caption,numeric)=>{
   const wrap=el('label',caption), box=el('input');
   box.type=numeric?'number':'text';if(numeric){box.inputMode='decimal';box.step='0.0001';}else{box.placeholder='For example, Dec 1–13';box.maxLength=32;}
   wrap.append(box);editor.append(wrap);return box;
  };
  const u=entry(p.usedLabel,true), b=entry(p.balanceLabel,true), period=entry('Usage period (required for spend)',false);
  const save=btn('Save '+p.name+' snapshot','primary'), result=el('p');result.setAttribute('role','status');
  const meter=el('article');meter.className='api-card';meter.append(live);usageMeters.append(meter);
  editor.append(save,result);card.append(el('h4',p.name),tally,stamp,links,editor);
  const update=()=>{
   const x=getSnapshots()[p.id];
   used.textContent=money(x?.used??null,p.id,'spend');balance.textContent=money(x?.balance??null,p.id,'balance');
   const d=new Date(x?.asOf||'');stamp.textContent=Number.isNaN(d.getTime())?'No provider figures recorded.':'Recorded '+d.toLocaleString()+(x.period?' · Usage period: '+x.period:'')+' · Manual snapshot';
   u.value=Number.isFinite(x?.used)?String(x.used):'';b.value=Number.isFinite(x?.balance)?String(x.balance):'';period.value=typeof x?.period==='string'?x.period:'';
  };
  save.onclick=()=>{
   const v=box=>box.value.trim()===''?null:Number(box.value);
   const a=v(u),z=v(b),t=period.value.trim();
   if(u.validity.badInput||b.validity.badInput||(a!==null&&(!Number.isFinite(a)||a<0||a>1e10))||(z!==null&&(!Number.isFinite(z)||Math.abs(z)>1e10||(p.id==='sarvam'&&z<0)))||t.length>32||(a!==null&&!t)){result.textContent='Check the amounts and add a usage period if you entered spend.';return;}
   const all=getSnapshots();if(a===null&&z===null){if(!Object.hasOwn(all,p.id)){result.textContent='Enter at least one amount.';return;}delete all[p.id];}
   else all[p.id]={used:a,balance:z,period:t,asOf:new Date().toISOString()};
   try{localStorage.setItem(snapshotKey,JSON.stringify(all));update();void refreshMeter();result.textContent=a===null&&z===null?'Snapshot cleared.':'Saved on this browser.';}catch{result.textContent='This browser could not save the snapshot.';}
  };
  update();return card;
 }
 const usageMeters=el('div');usageMeters.className='api-grid';usage.append(el('h3','Tracked usage · local estimates'),usageMeters);
 for(const p of providers)billingGrid.append(creditCard(p));
 connections.className='api-section';usage.className='api-section';billing.className='api-section';
 connections.append(el('p','Remembered keys are encrypted for this Windows account outside the Workbench source.'));
 const views=[['Usage',usage],['Credits & balance',billing],['Connections',connections]];
 const tabButtons=views.map(([name,node],i)=>{
  const b=btn(name);b.id='raven-api-tab-'+i;node.id='raven-api-view-'+i;
  b.setAttribute('role','tab');b.setAttribute('aria-controls',node.id);
  node.setAttribute('role','tabpanel');node.setAttribute('aria-labelledby',b.id);tabs.append(b);main.append(node);return b;
 });
 function activate(i,focus=false){tabButtons.forEach((b,n)=>{b.setAttribute('aria-selected',String(i===n));b.tabIndex=i===n?0:-1;views[n][1].hidden=i!==n;});if(focus)tabButtons[i].focus();}
 tabButtons.forEach((b,i)=>{
  b.onclick=()=>{activate(i);if(i===1)void refreshMeter();};
  b.onkeydown=e=>{const target=e.key==='ArrowRight'?(i+1)%views.length:e.key==='ArrowLeft'?(i+views.length-1)%views.length:e.key==='Home'?0:e.key==='End'?views.length-1:-1;if(target>=0){e.preventDefault();activate(target,true);if(target===1)void refreshMeter();}};
 });
 activate(0);panel.append(head,tabs,main);

 document.body.append(panel);ribbon.style.display='flex';ribbon.style.alignItems='center';ribbon.style.flexWrap='wrap';trash.after(open);
 const show=async()=>{
  if(refresh.disabled)return;
  refresh.disabled=true;if(!data.childNodes.length)data.append(el('p','Reading local usage…'));
  try{
   const r=await fetch('/raven/api-usage',{credentials:'omit',cache:'no-store',redirect:'error'});
   if(!r.ok)throw Error('Unavailable');

   const v=await r.json();
   const names=[['OpenAI requests','openai'],['Sarvam listening','sarvam_listen'],['Sarvam speaking','sarvam_speak'],['OpenAI connection tests','openai_connect'],['Sarvam connection tests','sarvam_connect']];
   const safe=q=>q&&['attempted','completed','failed'].every(k=>Number.isSafeInteger(q[k])&&q[k]>=0)&&q.completed+q.failed<=q.attempted;
   const rows=names.map(([name,k])=>[name,safe(v.counts?.[k])?v.counts[k]:null]);
   if(rows.some(([,r],i)=>i<3&&!r))throw Error('Invalid response');
   const totals=rows.reduce((t,[,r])=>{if(r)for(const k of Object.keys(t))t[k]+=r[k];return t;},{attempted:0,completed:0,failed:0});
   const grid=el('div');grid.className='api-grid';
   for(const [name,value] of [['Attempts',totals.attempted],['Completed',totals.completed],['Failed',totals.failed]]){
    const card=el('dl');card.className='api-card';card.append(el('dt',name),el('dd',new Intl.NumberFormat('en-IN').format(value)));grid.append(card);
   }
   const table=el('table');table.setAttribute('aria-label','Request breakdown');
   const hdr=el('tr'),thead=el('thead'),tbody=el('tbody');for(const h of ['Feature','Attempts','Completed','Failed']){const th=el('th',h);th.scope='col';hdr.append(th);}thead.append(hdr);
   for(const [name,r] of rows){const row=el('tr'),th=el('th',name);th.scope='row';row.append(th);for(const k of ['attempted','completed','failed'])row.append(el('td',r?String(r[k]):'–'));tbody.append(row);}
   table.append(thead,tbody);const wrap=el('div');wrap.className='api-table-wrap';wrap.append(table);
   const since=new Date(v.since);
   const health=el('p','OpenAI: '+(v.openai_configured?'key loaded':'not connected')+' · Sarvam: '+(v.sarvam_configured?'key loaded':'not connected'));
   health.className='api-note';
   data.replaceChildren(grid,wrap,health);
   if(!Number.isNaN(since.getTime())){const stamp=el('p','Tracked since '+since.toLocaleString()+'.');stamp.className='api-note';data.append(stamp);}

  }catch{data.replaceChildren(el('p','Usage is unavailable. Check that the local server is running.'));}
  finally{refresh.disabled=false;}
 };
 open.onclick=()=>{if(!panel.open){panel.showModal();void show();void refreshMeter();}};refresh.onclick=()=>{void show();void refreshMeter();};close.onclick=()=>panel.close();
 const usageTimer=setInterval(()=>{if(panel.open&&!document.hidden){void refreshMeter();void show();}},5000);
 window.addEventListener('pagehide',()=>clearInterval(usageTimer),{once:true});
 return true;
}
if(!installApiSettings()){
 const watch=new MutationObserver(()=>{if(installApiSettings())watch.disconnect();});
 watch.observe(document.querySelector('.wb-main-rail')||document.body,{childList:true,subtree:true});
 setTimeout(()=>watch.disconnect(),5000);
}
const todayIST=()=>new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Kolkata',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
const isoDate=v=>/^\d{4}-\d{2}-\d{2}$/.test(v)&&!Number.isNaN(Date.parse(v))&&new Date(v).toISOString().slice(0,10)===v;
const taskText=(v,n)=>typeof v==='string'&&v.trim().length<=n?v.trim():null;
function taskTarget(t){
  if(t.proposal&&t.project)return null;
  if(t.proposal){
    const ref=t.proposal.replace(/^op(?=[\s-]*\d)/i,'OPP');
    const matches=trackedProposals.filter(p=>p.opp&&key(p.opp)===key(ref));
    if(matches.length!==1)return null;
    const p=matches[0];
    return {id:proposalTaskRecord(p),subject:proposalSubject(p),label:[proposalLabel(p),p.customer,p.location].filter(Boolean).join(' / '),make:()=>({s:companyBlank({scopeType:'proposal',proposalId:p.id,opp:p.opp,trackerProject:p.opp,customer:p.customer,description:p.description}),demo:extras()})};
  }
  if(t.project){
    const matches=companyLedger().filter(([,r])=>r.s.step>=2&&projectKey(r.s.project)===spokenProject(t.project));
    if(matches.length!==1)return null;
    const [id,r]=matches[0];
    return {id,subject:projectSubject(r.s.project,r.s.customer),label:['Project '+r.s.project,r.s.customer].filter(Boolean).join(' / ')};
  }
  return {id:'inbox',label:'Team Action Queue (no linked record)',make:()=>({s:companyBlank({scopeType:'tracker'}),demo:extras()})};
}
// Only the trailing date can set the deadline. Keep a separate visit date in the title.
function taskDeadline(action,compound=false){
 const text=action.trim().replace(/[.!?]$/,'').trim();
 const missing={question:'What is the exact task due date, including the year? Nothing saved.'};
 const date=text.match(/(?:\s+|,\s*)(?:(\d{4}-\d{2}-\d{2})|(?:([a-z]+)\.?\s+(\d{1,2})(?:st|nd|rd|th)?|(\d{1,2})(?:st|nd|rd|th)?\s+([a-z]+)\.?)(?:,\s*|\s+)(\d{4}))$/i);
 if(!date)return missing;
 let due=date[1];
 if(!due){
  const month=(date[2]||date[5]).toLowerCase().replace(/^sept$/,'sep');
  const n='january february march april may june july august september october november december'.split(' ').findIndex(x=>x===month||x.slice(0,3)===month)+1;
  if(!n)return missing;
  due=date[6]+'-'+String(n).padStart(2,'0')+'-'+(date[3]||date[4]).padStart(2,'0');
 }
 if(!isoDate(due))return missing;
 const prefix=text.slice(0,date.index);
 const marker=prefix.match(/(?:\s+|[,;]\s*)(?:and\s+)?(?:the\s+)?(due(?:\s+date(?:\s+for\s+this\s+task)?(?:\s+(?:is|of))?)?(?:\s+on)?|on|by|before)\s*:?$/i);
 if(!marker||(!compound&&/^before$/i.test(marker[1])))return missing;
 const title=prefix.slice(0,marker.index).replace(/[.,;]\s*$/,'').trim();
 if(!title)return {question:'What should the task say? Nothing saved.'};
 const onOnly=/^on$/i.test(marker[1]);
 const earlierDeadline=/\b(?:due(?:\s+date(?:\s+for\s+this\s+task)?(?:\s+(?:is|of))?)?(?:\s+on)?|by|before)\s*:?\s*(?:\d|[a-z]+\.?\s+\d|today\b|tomorrow\b|next\b|this\b)/i.test(title);
 if(earlierDeadline||(onOnly&&/\b(?:\d{4}-\d\d-\d\d|\d{1,2}(?:st|nd|rd|th)?\s+[a-z]+\.?,?\s+\d{4}|[a-z]+\.?\s+\d{1,2}(?:st|nd|rd|th)?,?\s+\d{4})\b/i.test(title)))
  return {question:'I found more than one possible date. Which is the task deadline? Nothing saved.'};
 if(onOnly&&/\b(?:arrange|schedule|reschedule|organise|organize|coordinate|set up|book|plan|confirm|request|prepare for)\b.*\b(?:visit|meeting|appointment|inspection|call|event|trip|delivery|demo|session)\b/i.test(title))
  return {question:'Is '+due+' the event date or the task deadline? Use “due” for the deadline. Nothing saved.'};
 return {title,due};
}
function ravenCompoundProposal(command,current){
 const m=command.match(/^(?:(?:open|go to)\s+(?:the\s+)?tracker\s+(?:and|then)\s+)?open\s+(?:proposal\s+)?((?:opp[\s-]*x?|p)[\s-]*\d+)\s+(?:and|then)\s+assign\s+(?:the\s+)?owner\s+(.+?)\s+(?:and|then)\s+(?:add|create|draft)\s+(?:a\s+)?task\s+to\s+(.+)$/i);
 if(!m)return false;
 const found=trackedProposals.filter(p=>p.opp&&key(p.opp)===key(m[1]));
 if(found.length!==1){message('Which exact proposal did you mean? Nothing saved.');return true;}
 const p=found[0], dest=proposalRoute(p);
 if(!/^proposal-detail-[a-z0-9_-]+$/i.test(dest)||!Object.hasOwn(pageMeta,dest)){message('I could not open that proposal. Nothing saved.');return true;}
 if(location.hash!=='#'+dest)location.hash='#'+dest;
 if(trackerProposalClosed(p)){message('Opened '+p.opp+'. It is closed, so I did not prepare an owner change.');return true;}
 const {title,due,question}=taskDeadline(m[3],true);
 if(question){message(question);return true;}
 const ownerName=m[2].replace(/^(?:as|to)\s+/i,'').replace(/\s+as$/i,'').trim(), prior=trackerProposalOwners()[p.id]||'';
 const show=owner=>{
   if(!dialog.open||current!==reviewVersion)return;
   reviewTasks({tasks:[{title,owner,proposal:p.opp,due,proposalOwnerChange:{id:p.id,before:prior}}]},command,current);
 };
 const owner=TASK_OWNERS.find(name=>key(name)===key(ownerName));
 if(owner){show(owner);return true;}
 const label=el('label','Who should own the proposal and task? '),picker=el('select'),blank=el('option','Choose the owner');
 blank.value='';picker.append(blank);
 for(const name of TASK_OWNERS){const opt=el('option',name);opt.value=name;picker.append(opt);}
 label.append(picker);picker.onchange=()=>{if(TASK_OWNERS.includes(picker.value))show(picker.value);};
 present(el('p','Opened '+p.opp+'. I couldn’t match "'+ownerName+'" to a Workbench owner. Nothing saved.'),el('p',title+' / Due '+due),label);
 return true;
}

function proposalTaskDraft(command,current){
  const m=command.match(/^(?:please\s+)?(?:assign|create|add|draft|make)\s+(?:a\s+)?task\s+(?:in|for|on|under)\s+(?:the\s+)?(?:proposal\s+)?((?:opp[\s-]*x?|p)[\s-]*\d+)(?:,\s*|\s+)to\s+(.+)$/i);
  if(!m)return false;
  const p=trackedProposals.filter(p=>p.opp&&key(p.opp)===key(m[1]));
  if(p.length!==1){message('I could not match one exact proposal. Nothing saved.');return true;}
  const {title,due:date,question:clarify}=taskDeadline(m[2]);
  if(clarify){message(clarify);return true;}
  const found=p[0];
  const stored=()=>trackerProposalOwners()[found.id]||'';
  const draft=(owner,useDefault=false)=>reviewTasks({tasks:[{title,owner,proposal:found.opp,due:date,notes:'',requireProposalOwner:useDefault}]},command,current);
  const owner=TASK_OWNERS.find(o=>key(o)===key(stored()));
  if(owner){draft(owner,true);return true;}
  const question=el('label','Who should own this task? '), picker=el('select'), empty=el('option','Select a person');
  empty.value='';picker.append(empty);
  for(const name of TASK_OWNERS){const option=el('option',name);option.value=name;picker.append(option);}
  question.append(picker);
  present(el('p',found.opp+' has no recognized proposal owner. Nothing saved.'),el('p',title+' / Due '+date),question);
  picker.onchange=()=>{if(dialog.open&&current===reviewVersion&&TASK_OWNERS.includes(picker.value))draft(picker.value);};
  return true;
}

function reviewTasks(plan,command,current){
  if(!Array.isArray(plan.tasks)||!plan.tasks.length||plan.tasks.length>8)return message('Describe up to eight tasks and name who should handle them. Nothing saved.');
  const proposals=[...command.matchAll(/\b(?:opp?|p)[\s-]*\d+\b/gi)].map(x=>key(x[0].replace(/^op(?=[\s-]*\d)/i,'OPP')));
  const projects=[...command.matchAll(/\bproject\s*(?:(?:no\.?|number)\s*)?[#:\-]?\s*(\d+)\b/gi)].map(x=>x[1]);
  const proposed=[];
  for(const row of plan.tasks){
    if(!row||typeof row!=='object')return message('I could not read all tasks. Nothing saved.');
    const t={}; for(const [k,n] of Object.entries({title:240,owner:80,proposal:40,project:40,due:10,notes:600,lookup:100}))t[k]=taskText(row[k]??'',n);

    if(Object.values(t).includes(null)||!t.title||(t.due&&!isoDate(t.due)))return message('I could not read the action or deadline. Please clarify it. Nothing saved.');
    const owner=TASK_OWNERS.find(o=>key(o)===key(t.owner));
    if(!owner)return message('Who should handle "'+t.title+'"? Use a team member’s name. Nothing saved.');
    const target=taskTarget(t);
    if(!target)return message('I could not match '+(t.proposal||t.project||'the record')+' exactly. Check the proposal or project number. Nothing saved.');
    proposed.push({t,target,owner,requireProposalOwner:row.requireProposalOwner===true,ownerChange:row.proposalOwnerChange||null});
  }
  if(proposals.some(p=>!proposed.some(({t})=>key(t.proposal.replace(/^op(?=[\s-]*\d)/i,'OPP'))===p))||
     projects.some(p=>!proposed.some(({t})=>spokenProject(t.project)===p)))
    return message('A proposal or project number from your message didn’t match the preview. Please clarify it. Nothing saved.');
  const list=el('ol');
  const confirm=btn(proposed.some(x=>x.ownerChange)?'Save owner and task':proposed.length===1?'Save task':'Confirm and create '+proposed.length+' tasks','primary');
  confirm.dataset.ravenTaskSave='true';
  const updateConfirm=()=>{confirm.disabled=proposed.some(item=>!item.target);};
  for(const item of proposed) {
    const {t,target,owner}=item;
    const li=el('li');li.append(el('strong',t.title),el('div',[owner,target?.label,t.due?'Due '+t.due:'No deadline'].filter(Boolean).join(' / ')));
    if(item.ownerChange)li.append(el('div','Proposal owner: '+(item.ownerChange.before||'Unassigned')+' to '+owner));
    if(t.notes)li.append(el('div',t.notes));
    list.append(li);
  }
  updateConfirm();
  const snapshotAtPreview=localStorage.getItem(companyKey);
  const priorState=JSON.stringify(records);
  nameTaskSubject(proposed);present(el('p','Review before saving to Team Action Queue.'),list,confirm);
  confirm.onclick=()=>{
    if(confirm.disabled||current!==reviewVersion||!dialog.open||sandboxTest||!confirm.isConnected)return;
    if(snapshotAtPreview!==localStorage.getItem(companyKey)||priorState!==JSON.stringify(records))return message('Workbench changed. Please review a new draft. Nothing saved.');
    for(const {t,target,owner} of proposed){
      const p=target.subject?.type==='proposal'&&trackedProposals.find(p=>p.id===target.subject.id);
      if(p&&(trackerProposalClosed(p)||records.inbox?.s?.proposalTrash?.[p.id]))return message('This proposal is closed. Nothing saved.');
      if(records[target.id]?.s.tasks.some(x=>key(x.owner)===key(owner)&&x.title.trim().toLowerCase()===t.title.toLowerCase()&&x.due===t.due))
        return message('This task already exists with that owner and due date. No duplicate added.');
    }
    for(const {t,target} of proposed)if(taskTarget(t)?.id!==target.id)return message('A linked record changed. Review your request again. Nothing saved.');
    for(const {t,owner,requireProposalOwner} of proposed)if(requireProposalOwner){const matches=trackedProposals.filter(p=>p.opp&&key(p.opp)===key(t.proposal));if(matches.length!==1||key(trackerProposalOwners()[matches[0].id])!==key(owner))return message('Proposal owner changed. Review the task again. Nothing saved.');}
    for(const {t,ownerChange} of proposed)if(ownerChange){const p=trackedProposals.find(x=>x.id===ownerChange.id&&key(x.opp)===key(t.proposal));if(!p||trackerProposalClosed(p)||(trackerProposalOwners()[p.id]||'')!==ownerChange.before)return message('The proposal owner or status changed. Review again. Nothing saved.');}
    confirm.disabled=true;
    const ownerChangeItem=proposed.find(x=>x.ownerChange), inbox=records.inbox?.s;
    if(ownerChangeItem&&!inbox)return message('Owner data is unavailable. Nothing saved.');
    const oldOwners=inbox?.proposalOwners;
    const touched=new Map();
    try{
      if(ownerChangeItem)inbox.proposalOwners={...(oldOwners||{}),[ownerChangeItem.ownerChange.id]:ownerChangeItem.owner};
      for(const {t,target,owner} of proposed){
        const {id}=target;
        if(!touched.has(id))touched.set(id,records[id]?{record:records[id],length:records[id].s.tasks.length}:null);
        const r=records[id]??(records[id]=target.make());
        r.s.tasks.push(workbenchLocalTask({kind:'Action',title:t.title,owner,due:t.due,notes:t.notes,requirement:t.notes||t.title,createdOn:todayIST(),done:false}));
      }
      persist();
      const stored=JSON.parse(localStorage.getItem(companyKey)||'{}');
      for(const {target} of proposed)if(stored.records?.[target.id]?.s?.tasks?.at(-1)?.localTaskId!==records[target.id].s.tasks.at(-1).localTaskId)throw Error('Task not saved');
    }catch{
      if(ownerChangeItem){if(oldOwners===undefined)delete inbox.proposalOwners;else inbox.proposalOwners=oldOwners;}
      for(const [id,before] of touched)if(before)before.record.s.tasks.length=before.length;else delete records[id];
      return message('Could not save the tasks. Nothing was added.');
    }
    draw(route);document.dispatchEvent(new Event('raven-tasks-updated'));
    if(ownerChangeItem)return message('Saved the proposal owner and linked task in Workbench.');
    message('Saved '+proposed.length+(proposed.length===1?' task':' tasks')+' in Team Action Queue.');
  };
}

const projectKey=x=>String(x??'').trim().toLowerCase().replace(/^(?:project\s*(?:(?:no\.?|number)\s*)?[#:\-]?\s*)/,'').trim();
const spokenProject=x=>{
  const words=projectKey(x).split(/[\s-]+/), digits=['zero','one','two','three','four','five','six','seven','eight','nine'];
  let out='';
  for(let i=0;i<words.length;i++){
    let repeat=1, token=words[i];
    if(token==='double'||token==='triple'){repeat=token==='double'?2:3;token=words[++i];}
    const digit=token==='oh'?0:digits.indexOf(token);
    if(digit>=0)out+=String(digit).repeat(repeat);
    else if(/^[0-9]+$/.test(token||'')&&(repeat===1||token.length===1))out+=token.repeat(repeat);
    else return projectKey(x);
  }
  return out;
};
const ravenNavigation=Object.freeze({
 'overview':'home','home':'home','sales register':'sales-register','project references':'refs','alerts':'alerts','sales':'sales','tracker':'tracker','projects':'projects','sales pipeline':'sales','engineering':'engineering',
 'costing':'costing','roi':'roi','roi and cost benefit':'roi','drawings':'drawings','outstanding payments':'outstanding',
 'technical offer':'offer-technical','commercial offer':'offer-commercial','technical calculations':'offer-calculations'
});
function dockNavigate(text){
 const q=text.trim().toLowerCase().replace(/[?.!]+$/,'').trim();
 const match=q.match(/^(?:please )?(?:open|go to|show(?: me)?|take me to)\s+(?:the\s+)?([a-z ]{2,32})$/);
 if(!match||!Object.hasOwn(ravenNavigation,match[1]))return false;
 const route=ravenNavigation[match[1]];
 const target=document.querySelector('#nav a[href="#'+route+'"]');
 if(!target)return false;
 
 target.click();
 message('Opened '+target.textContent.trim()+'.');
 if(matchMedia('(max-width:899px)').matches)dialog.close();
 return true;
}
function ravenLocalHelp(command,current,unknown=false){
  const help={home:'Sales, execution and payment figures, plus priorities.',refs:'Historical project references, not booked orders.',tracker:'Proposal owners, task drafts and the action queue.',sales:'Sales stages, recorded orders and reported totals.',projects:'Booked project details and execution.',outstanding:'Reported balances, invoices and payments.',engineering:'Equipment, Activity and Modules.',costing:'Available cost inputs and scenarios.',roi:'Return and cost-benefit what-if studies.',drawings:'Source drawings and linked assets.','offer-technical':'Technical scope and linked offer documents.','offer-commercial':'Commercial offer and linked enquiry.','offer-calculations':'Saved technical calculation inputs.',alerts:'Current Workbench alerts.'};
  const items=[...document.querySelectorAll('#nav a[href^="#"]')].map(a=>({a,id:a.getAttribute('href').slice(1),name:a.textContent.trim()})).filter(x=>Object.hasOwn(help,x.id));
  const here=location.hash.slice(1).split('?')[0]||'home';
  if(/^(?:what can i do here|what (?:is this (?:page|section)|does this (?:page|section) do))[?.!]*$/i.test(command)&&help[here]){message(help[here]);return true;}
  if(!unknown&&!/^(?:help|what can you do|show (?:the )?(?:pages|sections))[?.!]*$/i.test(command))return false;
  const label=el('label','Which section should I use? '),picker=el('select'),placeholder=el('option','Choose a Workbench section');
  placeholder.value='';picker.append(placeholder);
  for(const item of items){const opt=el('option',item.name);opt.value=item.id;picker.append(opt);}
  const detail=el('p','Choose a section and I can show you where to go.');
  const open=btn('Open selected section');open.disabled=true;
  label.append(picker);picker.onchange=()=>{open.disabled=!items.some(x=>x.id===picker.value);detail.textContent=help[picker.value]||'Choose a section.';};
  open.onclick=()=>{const row=items.find(x=>x.id===picker.value);if(row?.a.isConnected&&dialog.open&&reviewVersion===current){row.a.click();message('Opened '+row.name+'.');}};
  present(label,detail,open);
  return true;
}

function ravenLink(dest,title){
 const l=el('a',title);l.href='#'+dest;return l;
}
function ravenReadProposal(q,command,subject){
 if(/\b(?:renew|assign|add|create|post|record|save|send|mark|delete|update|change)\b/.test(q))return false;
 const asksTasks=/\b(?:tasks?|due|next action|follow.?up)\b/.test(q);
 const asksOwner=/\b(?:owner|owns|responsible|assigned to)\b/.test(q);
 if(!(asksTasks||asksOwner)||/\b(?:invoice|payment|receipt|aging)\b/.test(q))return false;
 if(!/^(?:open|what|who|which|when|list|show|tell)\b/.test(q))return false;
 const ids=[...new Set([...q.matchAll(/\b(?:opp[\s-]*x?|p)[\s-]*\d+\b/gi)].map(m=>key(m[0])))];
  const contextual=subject?.type==='proposal'&&(/\b(?:this|that|the same)\s+proposal\b|\b(?:its|it|this one|that one|linked)\b/.test(q)||/^(?:who owns|what (?:are )?(?:the )?(?:open )?tasks)\??$/.test(q));
 if(!ids.length&&!contextual)return false;
 if(ids.length>1){message('Which proposal should I check first? You named '+ids.join(' and ')+'.');return true;}
 const found=trackedProposals.filter(p=>key(p.opp)===(ids[0]||key(subject.number)));
 if(found.length!==1){message(found.length?'More than one proposal matches that number. No record was opened.':'I could not find that proposal in this workspace.');return true;}
 const p=found[0], label=subjectLabel(proposalSubject(p)), dest=proposalRoute(p);
 const valid=/^proposal-detail-[a-z0-9_-]+$/i.test(dest)&&Object.hasOwn(pageMeta,dest);
 if(valid&&/^open\b/i.test(q)){if(location.hash!=='#'+dest)location.hash='#'+dest;}
 setChatSubject(proposalSubject(p));
 const owner=trackerProposalOwners()[p.id];
 const container=records[proposalTaskRecord(p)]?.s;
 const tasks=(container?.tasks||[]).filter(t=>!t.done&&t.title).slice().sort((a,b)=>String(a.due||'9999').localeCompare(String(b.due||'9999')));
 const list=el('ul');
 for(const t of tasks.slice(0,10))list.append(el('li',[t.title,t.owner||'Unassigned',t.due?'Due '+t.due:'No due date'].join(' / ')));
 present(el('p',label+'. Proposal owner: '+(owner||'Unassigned')+'.'+(asksTasks?' '+tasks.length+' open linked task'+(tasks.length===1?'':'s')+'.':'')),...(asksTasks&&tasks.length?[list]:[]),...(valid?[ravenLink(dest,'Open '+p.opp)]:[]));
 return true;
}

function submit(q){input.value=q;form.requestSubmit();}
function previewDraftField(command,current){
 const m=command.match(/^(?:please )?(?:set|change|update)\s+(?:the )?(?:draft )?(.{2,90}?)\s+to\s+(.+)$/i);
 if(!m)return false;
 const fields=[...document.querySelectorAll('#view [data-studio-field]')].filter(x=>!x.disabled&&x.getClientRects().length&&!x.dataset.studioField.startsWith('lib:'));
 const targets=fields.filter(x=>[x.dataset.studioField.split(':')[1],x.labels?.[0]?.textContent.split('(')[0]].some(l=>key(m[1])===key(l)));
 if(targets.length!==1||!s.rfqStudio||nxDraft.locked(s.rfqStudio)){
  message('Open the unissued draft and name its exact field. Available here: '+(fields.map(x=>x.dataset.studioField.split(':')[1]).join(', ')||'none')+'. Nothing changed.');return true;
 }
 const field=targets[0],original=field.value, val=m[2].trim(), rev=nxDraft.revision(s.rfqStudio);
 if((field.type==='number'&&!/^\d+(?:\.\d+)?$/.test(val))||!val||(field.maxLength>0&&val.length>field.maxLength)){
  message('Please enter the exact value and check the field units in the draft.');return true;
 }
 const target=activeRecord, base=localStorage.getItem(companyKey),before=JSON.stringify(s.rfqStudio),was=route;
 const apply=btn('Apply to draft','primary');apply.dataset.ravenEdit='1';
 present(el('strong',s.opp+' · R'+rev+' · '+(field.labels?.[0]?.textContent.trim()||m[1])),el('p',(original||'Blank')+' → '+val),el('small','Review this field, then save it in the proposal pane.'),apply);
 apply.onclick=()=>{
  if(current!==reviewVersion||!dialog.open||!apply.isConnected||apply.disabled)return;
  apply.disabled=true;
  if(!field.isConnected||field.readOnly||field.disabled||original!==field.value||route!==was||activeRecord!==target||JSON.stringify(s.rfqStudio)!==before||localStorage.getItem(companyKey)!==base||nxDraft.locked(s.rfqStudio))return message('The draft changed or was locked. No value was applied.');
  field.value=val;
  if(!field.value||!field.checkValidity()){field.value=original;return message('Invalid value. Review the units and enter the value manually.');}
  field.dispatchEvent(new Event('input',{bubbles:true}));field.scrollIntoView({block:'center'});
  message('Applied to '+s.opp+' R'+rev+'. Review and save in the proposal pane.');
 };
 return true;
}
function routeCommand(command,current){
 const subject=chat().subject,q=command.toLowerCase().trim().replace(/[?!.]+$/,'');
 if(!q||/^(?:hi|hey|hello|good morning|good evening)$/.test(q))return message('Hi, Sai. What are we working on?');
 if(/^(?:open |show (?:me )?)?(?:needs? attention|what needs (?:my )?attention|priority deadlines|urgent tasks)$/.test(q)){
  const flags=$('raven-needs-attention');flags.open=true;flags.querySelector('button:last-child')?.focus();message('See Needs Attention above for current flags and exact task links.');return;
 }
 if(/^(?:open |show )?(?:api settings|provider usage|credits and balance)$/.test(q)){
  message('Opened API Settings.');$('raven-api-settings-launch')?.click();return;
 }
 if(/^(?:what are we working on|what is this chat about|which (?:proposal|project) is this|which record is linked)$/.test(q))
  return message(subject?'This chat is linked to '+subjectLabel(subject)+'.':'This chat has no selected proposal or project.');
 if(/^(?:delete|purge|post|issue|release|email|send|book|pay|record payment|mark .*(?:sent|paid)|call)\b/.test(q))return message('I can help you review the record. This action must be handled separately by an authorized person.');
 if(/^(?:save|confirm|yes|go ahead|do it)\b/.test(q))return message('There is no matching active confirmation. Ask for a new draft first.');
 const proposal=command.match(/^(?:please\s+)?(?:(?:show(?: me)?|open|go to|take me to|look up|find|tell me about|details (?:of|for)|what is|what's)\s+(?:the\s+)?(?:proposal\s+)?)?((?:opp[\s-]*x?|p)[\s-]*\d+)[?.!]?$/i);
 if(proposal)return showProposalSubject(proposal[1],command);
 if(ravenCompoundProposal(command,current))return;
 if(/^(?:please\s+)?(?:create|add|draft|assign|make)\s+(?:a\s+)?task\b/.test(q)){
  const related=subject?.type==='proposal'&&/\b(?:this|that) proposal\b/i.test(command)?command.replace(/\b(?:this|that) proposal\b/i,subject.number):command;
  if(proposalTaskDraft(related,current))return;
  return message('Which proposal, action and exact deadline? Try “Draft a task for P306 to review the request due 18 Dec 2026”.');
 }
 if(previewDraftField(command,current))return;
 if(/^(?:open|show(?: me)?|take me to|go to) (?:the )?(?:new enquiry|new inquiry)$/.test(q)){
   go('sales');return message('Choose New enquiry on Sales Pipeline to begin. Nothing has been created.');
 }
 if(dockNavigate(command)||ravenLocalHelp(command,current))return;
 if(window.ravenEvidence?.(command,{subject,chat:chat(),present,message,setChatSubject,proposalSubject,submit}))return;
 if(ravenReadProposal(q,command,subject))return;
 if(window.ravenNative?.(command,{chat:chat(),present,message,el,subject,setChatSubject,projectSubject,proposalSubject,submit}))return;
 if(/\b(?:owner|assign|create|delete|task|set|add|update|send|book|pay|draft)\b/.test(q))
   return message('I couldn’t identify one supported action. Use the exact record and field or review it in the manual screen.');
 ravenLocalHelp(command,current,true);
}
const languages=new Map([
 ['ట్రాకర్ చూపించు','open tracker'],['ట్రాకర్ తెరవండి','open tracker'],['లెక్కలు తెరవండి','open technical calculations'],['ఖర్చులు తెరవండి','open costing'],['ప్రాజెక్టులు చూపించు','open projects'],
 ['ट्रैकर दिखाओ','open tracker'],['ट्रैकर खोलो','open tracker'],['लागत खोलें','open costing'],['प्रोजेक्ट्स दिखाओ','open projects'],['गणना खोलें','open technical calculations']
]);
form.onsubmit=e=>{
 e.preventDefault();if(run.disabled||!dialog.open)return;
 const spoken=input.value.trim();if(!spoken)return;
 window.ravenSpeech?.beforeSubmit();
 const raw=spoken.replace(/^(?:(?:hi|hey|hello)[,\s]+)?raven(?:\s*[,!:.-]\s*|\s+|$)/i,'').trim().replace(/^[,!?]+\s*/,'');
 const command=languages.get(raw.replace(/[।.?!]$/,''))||raw;
 if(/^(?:save (?:it|this task|the task|task|owner and task)|confirm (?:task|draft))[\s.!]*$/i.test(command)&&pendingTurn?.status==='review'){
  const save=result.querySelector('[data-raven-task-save]');
  if(save&&!save.disabled&&save.getClientRects().length){
    input.value='';chat().draft='';save.click();return;
  }
 }
 finishActiveTurn();addUser(spoken);
 const current=++reviewVersion;
 try{routeCommand(command,current);}catch(err){console.error('Raven could not resolve this request',err.name);message('I couldn’t verify this request. Please check the current record.');}
};
})();
