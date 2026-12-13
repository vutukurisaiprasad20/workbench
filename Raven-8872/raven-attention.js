/* Raven. Read-only task flags; no provider calls. */
(() => {
'use strict';
if(!isLocalWorkbench8872||sandboxTest)return;
const escText=value=>String(value??'').trim();
const isDate=v=>/^\d{4}-\d{2}-\d{2}$/.test(v)&&!Number.isNaN(Date.parse(v))&&new Date(v).toISOString().slice(0,10)===v;
const addDays=(date,n)=>{const d=new Date(date+'T00:00:00Z');d.setUTCDate(d.getUTCDate()+n);return d.toISOString().slice(0,10);};
const today=()=>new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Kolkata',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
function collect(items, date){
 const dedup=new Map(), until=addDays(date,3);
 for(const [record,wrap] of items){
  const row=wrap?.s;
  if(!Array.isArray(row?.tasks))continue;
  row.tasks.forEach((task,index)=>{
   if(!task||task.done)return;
   const title=escText(task.title)||'Untitled task';
   const owner=escText(task.owner), responsible=escText(task.responsible);
   const assigned=Boolean(owner||responsible);
   const priority=escText(task.priority).toLowerCase();
   const urgent=priority==='critical'||priority==='urgent';
   const high=urgent||priority==='high';
   const due=escText(task.due), dated=isDate(due);
   const overdue=dated&&due<date;
   const dueToday=dated&&due===date;
   const soon=high&&dated&&due>date&&due<=until;
   const needsOwner=urgent&&!assigned;
   const reasons=[];
   if(overdue)reasons.push('Overdue');
   else if(dueToday)reasons.push('Due today');
   else if(soon)reasons.push('Priority deadline within 3 days');
   if(needsOwner)reasons.push('Urgent or critical task without an owner');
   if(!reasons.length)return;
   const ref=escText(row.opp)|| (row.project?'Project '+row.project:'')||escText(row.trackerProject)||'Team Action Queue';
   const stable=escText(task.localTaskId)||escText(task.id)||escText(task.sourceSerial);
   // Contain identity to this exact record; retain distinct manually entered tasks.
   const id=JSON.stringify([record,stable||index,Boolean(stable)]);
   const signature=JSON.stringify([title,owner,responsible,due,priority,reasons]);
   const rank=overdue?0:needsOwner?1:dueToday?2:3;
   if(!dedup.has(id))dedup.set(id,{id,record,index,task,title,owner:owner||responsible,due:dated?due:'',ref,reasons,signature,rank});
  });
 }
 return [...dedup.values()].sort((a,b)=>a.rank-b.rank||(a.due||'9999').localeCompare(b.due||'9999')||a.title.localeCompare(b.title));
}
const storeKey=()=> 'acmei.raven.attention.seen.v1:'+ (typeof companyKey==='string'?companyKey:location.pathname);
const el=(tag,text)=>{const n=document.createElement(tag);if(text!==undefined)n.textContent=text;return n;};
const button=text=>{const n=el('button',text);n.type='button';return n;};
function seenFlags(){
 try{const raw=JSON.parse(localStorage.getItem(storeKey())||'[]');return new Map(Array.isArray(raw)?raw.filter(v=>Array.isArray(v)&&typeof v[0]==='string'&&typeof v[1]==='string'):[]);}
 catch{return new Map();}
}
function exactTask(flag){
 if(typeof records==='undefined'||typeof pilotOpenTask==='undefined'||typeof draw!=='function'||typeof go!=='function')return false;
 const tasks=Object.hasOwn(records,flag.record)?records[flag.record]?.s?.tasks:null;
 const index=Array.isArray(tasks)?tasks.indexOf(flag.task):-1;
 if(index<0||tasks[index].done)return false;
 const state={id:flag.record,index,editing:false,fromOwner:null,fromMonthly:false,historical:false,taskRef:flag.task};
 const focus=()=>document.querySelector('#pilotTaskInline .pilot-task-heading')?.focus({preventScroll:false});
 if(location.hash==='#tracker'){
  pilotOpenTask=state;draw('tracker');focus();
 }else{
  window.addEventListener('hashchange',()=>{if(location.hash==='#tracker'){
   if(!Object.hasOwn(records,flag.record)||records[flag.record]?.s?.tasks?.[index]!==flag.task||flag.task.done)return;
   pilotOpenTask=state;draw('tracker');focus();
  }},{once:true});
  go('tracker');
 }
 return true;
}
function mount(){
 const dialog=document.querySelector('#acmei-assistant');
 if(!dialog)return false;
 if(dialog.querySelector('#raven-needs-attention'))return true;
 const thread=dialog.querySelector('.assistant-thread');if(!thread)return false;
 const card=el('details');card.id='raven-needs-attention';card.style.cssText='margin:0 .05rem .35rem;border:1px solid var(--line);border-radius:.55rem;padding:.35rem .55rem;max-height:24vh;overflow:auto;flex-shrink:0';
 // The thread is a grid with a single intro track; keep the card in that track.
 const intro=thread.querySelector('.assistant-thread-header + p');
 if(intro){const band=el('div');band.style.minHeight='0';intro.style.cssText='margin:0 0 .3rem;color:var(--sub,var(--assistant-ink));font-size:.8rem';intro.before(band);band.append(intro,card);}
 else thread.querySelector('.assistant-transcript')?.before(card);
 const name=el('summary','Needs Attention');name.style.cssText='cursor:pointer;font-weight:650';
 const detail=el('div'),note=el('small','Local task checks only. No Workbench records are changed.');card.append(name,detail,note);
 let statuses=seenFlags(), all=false;
 function paint(){
  if(!dialog.open||typeof entries!=='function')return;
  let rows;
  try{rows=collect(entries(),today());}
  catch{detail.replaceChildren(el('p','Could not read the native task list.'));return;}
  const changed=rows.filter(row=>statuses.get(row.id)!==row.signature);
  name.textContent='Needs Attention'+(changed.length?' ('+changed.length+' new or changed)':'');
  const visible=all?rows:changed;
  detail.replaceChildren();
  if(!visible.length)detail.append(el('p',rows.length?'No new or changed flags.':'No open tasks match these checks.'));
  else{
   const list=el('ul');list.style.cssText='padding-inline-start:1rem;margin:.4rem 0';
   for(const f of visible.slice(0,20)){
    const row=el('li'), open=button(f.title);open.style.cssText='text-align:start;padding:.15rem .3rem;margin:0;max-width:100%;overflow-wrap:anywhere';
    open.onclick=()=>{
      if(exactTask(f)){
       if(matchMedia('(max-width:899px)').matches)dialog.close();
      }else{note.textContent='This task changed or is no longer available; refresh Needs Attention.';paint();}
    };
    row.append(open,el('small',' '+[f.ref,f.reasons.join('; '),f.owner||'No owner',f.due?'Due '+f.due:'No due date'].join(' · ')));list.append(row);
   }
   detail.append(list);
   if(visible.length>20)detail.append(el('p','Showing the first 20. Review the Team Action Queue for the full task list.'));
  }
  if(changed.length){
    const seen=button('Mark shown as seen');
    seen.onclick=()=>{
      for(const f of visible.slice(0,20).filter(row=>statuses.get(row.id)!==row.signature))statuses.set(f.id,f.signature);
      const current=new Set(rows.map(f=>f.id));
      statuses=new Map([...statuses].filter(([id])=>current.has(id)).slice(-1000));
      try{localStorage.setItem(storeKey(),JSON.stringify([...statuses]));}catch{}
      all=false;paint();
    };
    detail.append(seen);
  }
  if(rows.length){
    const toggle=button(all?'Show new or changed':'Show all current flags');
    toggle.onclick=()=>{all=!all;paint();};detail.append(toggle);
  }
 }
 new MutationObserver(paint).observe(dialog,{attributes:true,attributeFilter:['open']});
 window.addEventListener('hashchange',paint);
 window.addEventListener('focus',paint);
 window.addEventListener('storage',e=>{if(e.key===storeKey()){statuses=seenFlags();paint();}});
 card.addEventListener('toggle',()=>{if(card.open)paint();});
 // A saved task or changed date is reflected on the next queue render or explicit refresh.
 document.addEventListener('raven-tasks-updated',paint);const refresh=button('Refresh flags');refresh.onclick=paint;card.append(refresh);
 paint();return true;
}
if(!mount()){
 const watcher=new MutationObserver(()=>{if(mount())watcher.disconnect();});
 watcher.observe(document.body,{childList:true,subtree:true});
 setTimeout(()=>watcher.disconnect(),8000);
}
})();
