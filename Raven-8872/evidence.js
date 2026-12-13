/* Read-only Workbench retrieval. Resolve citations from the same proposal and study
   each time. Never use an unversioned attachment as an issued-revision lookup. */
(() => {
'use strict';
const node=(tag,text)=>{const el=document.createElement(tag);el.textContent=text;return el;};
const norm=x=>String(x??'').trim().toLowerCase().replace(/[\s-]+/g,'');
const clean=x=>String(x??'').replace(/\s+/g,' ').trim();
const visible=p=>p?.id&&!Object.hasOwn(records.inbox?.s?.proposalTrash||{},p.id);
const proposalIds=q=>[...new Set([...q.matchAll(/\b(?:opp[\s-]*x?|p)[\s-]*\d+\b/gi)].map(m=>norm(m[0])))];
const docWords=/\b(?:offers?|documents?|revisions?|versions?|attachments?|files?|pdfs?|word|docx?|rfq|enquir(?:y|ies)|inquir(?:y|ies)|sources?|conflicts?|evidence|commercial draft|technical draft|technical calculations|technical proposal|commercial proposal|technical specifications|scope of supply)\b/;
const followUps=new WeakMap();
const studies=new WeakMap();
const getProposal=id=>trackedProposals.find(p=>p.id===id&&visible(p));
function proposals(command,subject){
 const ids=proposalIds(command);
 const project=command.match(/\bproject\s*(?:no\.?|#)?\s*(\d+)\b/);
 const all=trackedProposals.filter(visible);
 if(ids.length)return all.filter(p=>ids.includes(norm(p.opp)));
 if(project||subject?.type==='project'){
  const n=project?.[1]||subject?.number;
  const links=new Set();
  for(const [id,r] of Object.entries(records)){
   if(r.s?.scopeType||!r.s?.project||norm(r.s.project)!==norm(n))continue;
   if(r.s.proposalId)links.add(r.s.proposalId);
   else if(r.s.rfqStudio)links.add('rfq-'+id);
  }
  return all.filter(p=>links.has(p.id));
 }
 if(subject?.type==='proposal')return all.filter(p=>subject.id?p.id===subject.id:norm(p.opp)===norm(subject.number));
 const active=typeof activeRecord!=='undefined'&&activeRecord;
 if(['offer-commercial','offer-technical','offer-calculations','flow'].includes(route))return all.filter(p=>p.id==='rfq-'+active);
 return all.filter(p=>proposalRoute(p)===route);
}
function studio(p){
 if(!p.id.startsWith('rfq-'))return null;
 const r=records[p.id.slice(4)]?.s;
 return r?.rfqStudio&&norm(r.opp)===norm(p.opp)?r.rfqStudio:null;
}
function getRevision(st,r){
 if(st&&r===Number(st.draftRev??0))return st;
 return (st?.archives||[]).find(snapshot=>r===Number(snapshot.draftRev??0));
}
function readButton(label,fn){
 const btn=node('button',label);btn.type='button';btn.className='secondary';btn.dataset.ravenRead='1';btn.onclick=fn;return btn;
}
function render(ctx,text,lines=[],buttons=[]){
 const nodes=[node('p',text)];
 if(lines.length){
  const ul=node('ul','');
  lines.forEach(line=>ul.append(node('li',line)));
  nodes.push(ul);
 }
 if(buttons.length){
  const row=node('div','');row.className='actions';row.append(...buttons);
  nodes.push(row);
 }
 ctx.present(...nodes);return true;
}
function attachment(label,id,key,active,hash){
 const b=readButton(label,async()=>{
  b.disabled=true;
  const pending=()=>b.isConnected&&active();
  try{
   if(!pending())throw Error();
   const file=await proposalFile({id},key);
   if(!(file instanceof Blob))throw Error();
   if(hash){
    const bytes=await crypto.subtle.digest('SHA-256',await file.arrayBuffer());
    if([...new Uint8Array(bytes)].map(x=>x.toString(16).padStart(2,'0')).join('')!==hash)throw Error();
   }
   if(!pending())throw Error();
   const link=node('a',label),url=URL.createObjectURL(file);
   link.href=url;link.download=file.name||label;link.click();setTimeout(()=>URL.revokeObjectURL(url),30000);
   b.disabled=false;
  }catch{b.textContent='File missing or changed. Review the source again.';}
 });
 return b;
}
function openProposal(p,documents){
 const dest=proposalRoute(p);
 if(!getProposal(p.id)||!Object.hasOwn(pageMeta,dest))return;
 const focus=()=>{
  if(route===dest&&documents)document.querySelector('[data-stage-panel="documents"]')?.click();
 };
 if(route===dest)focus();
 else {window.addEventListener('hashchange',focus,{once:true});go(dest);}
}
function renderEvidence(ctx,p,st,q,rev,area,format,opener){
 const label=[p.opp,p.customer,p.location].filter(Boolean).join(' · ');
 const draw=(text,lines=[],buttons=[])=>render(ctx,label+' · '+text,lines,buttons);
 const source=/\b(?:source[s]?|rfq|enquir(?:y|ies)|inquir(?:y|ies)|conflict[s]?|evidence|minutes|mom)\b/.test(q)&&!area;
 const calculations=/\b(?:calculations?|technical specifications|scope of supply)\b/.test(q);
 const snap=st&&getRevision(st,rev??Number(st.draftRev??0));
 const history=Array.isArray(st?.history)?st.history.filter(h=>h&&Number.isSafeInteger(h.rev)&&h.rev>=0&&h.key&&['tech','commercial'].includes(h.area)):[];
 const detail=readButton('Open proposal',()=>openProposal(p,false));
 const documents=readButton('Proposal documents',()=>openProposal(p,true));
 const sent=typeof trackerSentEvents==='function'?trackerSentEvents(p):[];
 const current=st?'Current workspace R'+Number(st.draftRev??0):p.revision?'Register '+p.revision:'Revision not recorded';
 const expectedOpp=p.opp;
 const who=()=>getProposal(p.id)?.opp===expectedOpp;
 const versions=history.map(h=>'R'+h.rev+' · '+(h.area==='tech'?'Technical':'Commercial')+' draft · '+(h.time||'creation date missing'));
 const issuance=sent.map(h=>'Marked sent R'+h.revision+' · '+h.date);
 if(source){
  if(!st)return draw('No linked enquiry source in this workspace.',[],[detail]);
  if(rev!=null)return draw('The RFQ sources are linked to the enquiry. Their exact identity at R'+rev+' is unverified. No substitute was opened.',versions,[detail]);
  const docs=st.docs||[],buttons=[];
  const lines=docs.map((doc,i)=>{
   if(doc.key&&(!format||new RegExp(format==='pdf'?'\\.pdf$':'\\.docx?$','i').test(doc.name)))buttons.push(attachment('Download source '+(i+1),p.id,doc.key,()=>who()&&studio(p)?.docs?.some(d=>d.key===doc.key&&d.name===doc.name)));
   return [i+1,doc.name,doc.key?'Local attachment':'Pasted text',...(doc.notices||[])].join(' · ');
  });
  const facts=window.ravenEnquirySources?.(docs.map(d=>({...d,text:d.text||''})))||{};
  let conflicts=0;
  for(const [field,values] of Object.entries(facts)){
   if(values.length<=1)continue;
   conflicts++;
   const chosen=st.decisions?.[field];
   lines.push(field+' · conflicting values · '+values.map(x=>x.v+' ('+x.source+')').join(' / ')+(chosen?' · '+chosen+' · '+(st.accepted?.[field]||'unresolved'):' · unresolved'));
  }
  for(const [k,v] of Object.entries(st.accepted||{})){
   if(!v||facts[k]?.length>1)continue;
   const source=st.decisions?.[k]||facts[k]?.find(x=>x.v===v)?.source||'Source not confirmed';
   lines.push(k+' · '+v+' · '+source);
  }
  if(opener)openProposal(p,false);
  return draw(docs.length+' enquiry sources · '+conflicts+' detected conflicts among extracted fields.'+(format&&!buttons.length?' Requested format unavailable.':''),lines,[...buttons,detail]);
 }
 if(calculations&&!format){
  if(!snap)return draw('No linked calculation basis'+(rev!=null?' at R'+rev:'')+'.',[],[detail]);
  const values=snap.calc||{},fields={cycleSeconds:'Cycle (s)',annualTonnes:'Annual tonnes',coilTonnes:'Mean coil (t)',manualOpex:'Existing annual cost (INR)',autoOpex:'Proposed annual cost (INR)',capex:'Investment (INR)'};
  const lines=Object.entries(fields).map(([k,l])=>l+' · '+(clean(values[k])||'Pending'));
  for(const k of ['Product Specifications','Summary of Supply','Scope Matrix'])if(snap.tech?.[k])lines.push(k+' · '+snap.tech[k]);
  if(snap.snapshot)lines.push('Pinned '+snap.snapshot.name+' · v'+snap.snapshot.version);
  if(opener)openProposal(p,false);
  return draw('R'+Number(snap.draftRev??0)+' · recorded calculation inputs',lines,[detail]);
 }
 const scope=history.filter(h=>(rev==null||h.rev===rev)&&(!area||h.area===area));
 const wantFile=format||/\b(?:offer|files?|attachment[s]?|document[s]?|download|draft|technical proposal|commercial proposal)\b/.test(q);
 if(!wantFile){
  const known=scope.length||sent.some(x=>x.revision===rev)||snap||norm(p.revision)==='r'+rev;
  if(rev!=null&&!known)return draw('No evidence for R'+rev+'. No substitute was opened.',[current,...versions,...issuance],[detail]);
  if(opener)openProposal(p,false);
  return draw(current+'. Register, generated draft and sent event have separate histories.',[...versions,...issuance],[detail,documents]);
 }
 if(!scope.length){
  if(rev!=null)return draw('No exact '+(area==='tech'?'technical ':area?'commercial ':'')+'file at R'+rev+'. No substitute was opened.',[current,...versions],[detail]);
  if(opener)openProposal(p,true);
  return draw('No revision-linked file for that request. Manual attachments, if present, have no verified revision.',[current,...issuance],[documents]);
 }
 let candidates=scope;
 if(rev==null&&/\blatest\b/.test(q))candidates=scope.filter(h=>h.rev===Math.max(...scope.map(x=>x.rev)));
 const multiple=candidates.length>1;
 const lines=[],buttons=[];
 for(const item of candidates.slice(-8)){
  const title='R'+item.rev+' '+(item.area==='tech'?'Technical':'Commercial')+' · '+item.key.slice(-8);
  lines.push('R'+item.rev+' · '+item.key+' · '+(item.time||'Creation date missing'));
  for(const type of (format?[format]:['pdf','word'])){
   const valid=()=>who()&&studio(p)?.history?.some(h=>h.key===item.key&&h.rev===item.rev&&h.area===item.area&&h.time===item.time);
   buttons.push(attachment('Download '+title+' '+type.toUpperCase(),p.id,item.key+':'+type,valid));
  }
 }
 if(opener)openProposal(p,true);
 return draw((multiple?'Which generated draft?':format?'Exact generated draft.':'Which format?')+' Draft generation does not establish issue.'+(candidates.length>8?' Showing the last eight.':''),
  lines,[...buttons,documents]);
}

function technicalKind(q){
 if(/\b(?:saved|available|my|list|show)\s+(?:the\s+)?(?:technical\s+)?(?:studies|scenarios)\b/.test(q))return 'scenarios';
 if(/\b(?:drawings?|cad|blender|photos?|pictures?|layout files?|attached models?)\b/.test(q))return 'drawings';
 if(/\b(?:roi|payback|return on investment|cost benefit|annual savings|opex)\b/.test(q))return 'roi';
 if(/\b(?:costing|costs?|known subtotal|unpriced|cost breakdown|unit cost)\b/.test(q))return 'costing';
 if(/\b(?:recipe time|cycle time|connected (?:load|kw)|electrical load|theoretical throughput|installed machines|coils per hour|throughput|engineering results?)\b/.test(q))return 'engineering';
 if(/\b(?:engineering library|approved (?:entries|equipment|activit(?:y|ies)|modules?)|library (?:items|equipment|activities|modules)|(?:what|which|show|list|open)(?: me)?(?: the)? (?:equipment|activit(?:y|ies)|modules?))\b/.test(q))return 'library';
 return '';
}
function readStudy(q,command,kind,ctx,options){
 const {opener,rev,format,explicit}=options;
 const category=/\bequipment\b/.test(q)?'equipment':/\bactivit(?:y|ies)\b/.test(q)?'activity':/\bmodules?\b/.test(q)?'modules':'';
 const studyName=command.match(/\b(?:scenario|study)\s+["“]([^"”]{1,100})["”]/i)?.[1]||command.match(/\b(?:for|in|of|from|on)\s+(?:the\s+)?(?:saved\s+)?(?:scenario|study)\s+([^?!.]{1,100})[?!.]*$/i)?.[1]?.trim();
 const quoted=command.match(/["“]([^"”]{1,100})["”]/)?.[1]||'';
 let name=studyName||(kind==='drawings'||kind==='library'?'':quoted);
 const follow=/\b(?:same study|same scenario|its|this study|that study|this scenario|that scenario|for it|and (?:its|the)|what about)\b/.test(q)||/^and /.test(q);
 if(!name&&!explicit&&follow)name=studies.get(ctx.chat)||'';
 const fileName=command.match(/\b[\w.-]+\.(?:pdf|blend|dwg|dxf|stp|step|jpe?g|png|glb|gltf)\b/i)?.[0];
 const find=kind==='library'?quoted||(q.match(/\b(?:eq|mod|act|md)-\d+\b/)?.[0]||''):kind==='drawings'?(quoted!==name?quoted:'')||fileName||'':'';
 const type=kind==='drawings'?(/\bblender\b/.test(q)?'blender':/\b(?:photos?|pictures?)\b/.test(q)?'photo':/\bcad\b/.test(q)?'cad':format==='pdf'?'pdf':''):'';
 let pinned=null,revision=rev==null?'':'R'+rev,p;
 if((explicit||/\b(?:this|that) (?:proposal|project|enquiry)\b/.test(q))&&!name&&!['scenarios','library'].includes(kind)){
  const matches=proposals(q,ctx.subject);
  if(matches.length!==1)return render(ctx,matches.length?'Which linked proposal?':'No exact linked proposal in this workspace.',matches.map(p=>p.opp+' · '+p.customer));
  p=matches[0];const st=studio(p);
  if(!st){
   const register=clean(p.revision),sent=typeof trackerSentLast==='function'?trackerSentLast(p):null;
   const facts=[register?'Sales Register · '+register:'Sales Register · revision not recorded'];
   if(sent)facts.push('Marked sent · R'+sent.revision+' · '+sent.date);
   const label={costing:'cost breakdown',engineering:'engineering calculation',roi:'ROI comparison',drawings:'drawing reference'}[kind];
   const target=rev==null?'':' for R'+rev;
   const heading=[p.opp,p.customer,p.location].filter(Boolean).join(' · ');
   ctx.setChatSubject(ctx.proposalSubject(p));
   if(opener)openProposal(p,false);
   return render(ctx,heading+' · No linked enquiry or pinned study supplies the requested '+label+target+'.',
    [...facts,'A proposal revision does not verify these technical inputs. No internal study was substituted.'],
    [readButton('Open proposal',()=>openProposal(p,false))]);
  }
  const r=rev??Number(st?.draftRev??0);
  pinned=getRevision(st,r)?.snapshot;
  if(!pinned)return render(ctx,p.opp+' · No pinned study available for R'+r+'. The selected internal study was not substituted.');
  revision='';
 }
 const request={kind,name:kind==='library'?category:name,find,revision,format:type,pinned};
 const info=window.ravenTechnicalRead?.(request);
 if(!info)return false;
 const study=info.study, buttons=[];
 const dest=kind==='library'||kind==='scenarios'?'engineering':kind;
 const navigate=()=>{
  if(study&&!pinned&&!study.active){
   const visible=window.ravenTechnicalRead(request)?.study;
   if(visible?.id!==study.id||visible.version!==study.version)return ctx.message('The saved study changed. Check the current version first.');
   if(!confirm('Select '+study.name+' v'+study.version+' as the active internal study?'))return;
   go(dest);
   const apply=()=>{
    const select=document.getElementById('nx-select');
    const check=window.ravenTechnicalRead(request)?.study;
    if(route!==dest||check?.id!==study.id||check.version!==study.version||!select||![...select.options].some(o=>o.value===study.id))return;
    select.value=study.id;select.dispatchEvent(new Event('change',{bubbles:true}));
   };
   if(route===dest)apply();else window.addEventListener('hashchange',apply,{once:true});
   return;
  }
  if(pinned)return openProposal(p,false);
  const focus=()=>{if(route===dest&&category)document.querySelector('[data-next="tab"][data-arg="'+category+'"]')?.click();};
  go(dest);if(route===dest)focus();else window.addEventListener('hashchange',focus,{once:true});
 };
 if(ctx.chat&&study&&!pinned)studies.set(ctx.chat,study.name);
 for(const file of info.links||[]){
  const token=JSON.stringify(file);
  buttons.push(attachment('Download '+file.name+' · '+(file.revision||'unversioned'),'nx',file.key,()=>{
   if(pinned&&getRevision(studio(p),rev??Number(studio(p)?.draftRev??0))?.snapshot!==pinned)return false;
   const latest=window.ravenTechnicalRead(request);
   return latest?.study?.id===study.id&&latest.study.version===study.version&&latest.links?.some(x=>JSON.stringify(x)===token);
  },file.hash));
 }
 if(opener&&(!study||study.active||pinned)&&(!name||study)&&(!revision||info.links?.length))navigate();
 if(!name||study)buttons.push(readButton(pinned?'Open proposal':study&&!study.active?'Select '+study.name:'Open '+pageMeta[dest][0],navigate));
 return render(ctx,(p?p.opp+' · ':'')+info.text,info.lines,buttons);
}
function handle(command,ctx){
 const q=clean(command).toLowerCase().replace(/[?.!]+$/,'');
 if(!q||/\b(?:send|save|approve|book|post|delete|edit|update|assign|reassign|log|mark|create|generate|add|attach|replace|write|export|remove|prepare|transfer|copy|confirm|issue|release)\b/.test(q))return false;
 const opener=/\b(?:open|go to|take me to|bring up|navigate|view)\b/.test(q);
 if(/\bp[\s-]*306\b/.test(q)&&/\b(?:what[ -]?if|compar(?:e|ison)|sensitivity|downside|horizon)\b/.test(q)){
  const button=document.getElementById('raven-whatif-launch');
  ctx.message(button?'The P306 what-if worksheet is separate from the proposal. Compare locally with your inputs or choose the synthetic example.':'What-if is unavailable in this build.');
  button?.click();return true;
 }
 const ids=proposalIds(q);
 // Commercial PO records have their own source and may have no linked proposal.
 // Let the native handler resolve those, including split purchase orders.
 if(!ids.length&&/\b(?:project|proj)\s*(?:no\.?|#)?\s*\d+\b/.test(q)&&
    /\b(?:pos?|purchase orders?)\b/.test(q)&&/\b(?:documents?|evidence|sources?|reprints?)\b/.test(q))return false;
 const refs=[...new Set([...q.matchAll(/\b(?:r|rev(?:ision)?\.?)\s*#?\s*(\d+)\b/g)].map(m=>Number(m[1])))];
 const rev=refs[0],explicit=ids.length>0||/\bproject\s*(?:no\.?|#)?\s*\d+\b/.test(q);
 const kind=technicalKind(q);
 const last=followUps.get(ctx.chat);
 const prev=last&&last.subject.id===ctx.subject?.id?last:null;
 const short=/^(?:(?:and|what about|how about|open|show|the|same|instead|version|please)\s+)*(?:r(?:ev(?:ision)?)?\.?\s*\d+|pdf|word|commercial|technical|docx)(?:\s+(?:pdf|word|docx|instead|please|r\d+))*$/.test(q);
 const format=/\bpdfs?\b/.test(q)?'pdf':/\b(?:word|docx?)\b/.test(q)?'word':null;
 const area=/\bcommercial\b/.test(q)?'commercial':/\btechnical\b/.test(q)?'tech':null;
 if(!kind&&!docWords.test(q)&&rev==null&&!short)return false;
 if(/\b(?:annual|operating|manual|proposed|labor|labour|investment) costs?\b/.test(q)&&/\b(?:what[ -]?if|compar(?:e|ison))\b/.test(q))return false;
 if(/\b(?:tasks?|owner|deadline|payment|invoice|visit)\b/.test(q)&&!/\b(?:offer|document|attachment|rfq|pdf)\b/.test(q))return false;
 if(refs.length>1)return render(ctx,'Which revision should I check?',refs.map(x=>'R'+x));
 if(kind)return readStudy(q,command,kind,ctx,{opener,rev,format,explicit});
 if((/\b(?:pdf|pdfs)\b/.test(q)&&/\b(?:word|docx?)\b/.test(q)))return render(ctx,'Which file format should I check first?',['Word','PDF']);
 if(!explicit&&!short&&rev==null&&!format&&/^(?:please )?(?:open|show|go to|take me to|navigate to) (?:the )?(?:technical offer|commercial offer|technical calculations|new enquiry)$/.test(q))return false;
 if(/\b(?:both|technical and commercial|commercial and technical)\b/.test(q)&&area)return render(ctx,'Which offer first?',['Technical','Commercial']);
 const subject=short&&prev?prev.subject:ctx.subject;
 const candidates=proposals(q,subject);
 if(!candidates.length){
  if(explicit)followUps.delete(ctx.chat);
  if(!explicit&&!short&&!subject&&/\b(?:enquir(?:y|ies)|inquir(?:y|ies))\b/.test(q)){
   const list=trackedProposals.filter(p=>visible(p)&&studio(p));
   return render(ctx,list.length+' linked enquiries in this workspace.',list.slice(0,10).map(p=>p.opp+' · '+p.customer+' · R'+Number(studio(p).draftRev??0)),[readButton('Open Sales Pipeline',()=>go('sales'))]);
  }
  return render(ctx,explicit?'No exact local proposal or project link was found. No file was opened.':'Which proposal number should I check?',trackedProposals.filter(p=>visible(p)&&studio(p)).slice(0,6).map(p=>p.opp+' · '+p.customer));
 }
 if(candidates.length!==1||ids.length>1)return render(ctx,'Which proposal should I check?',candidates.slice(0,10).map(p=>[p.opp,p.customer,p.location].filter(Boolean).join(' · ')));
 const p=candidates[0],st=studio(p);
 const prior=short&&prev?.subject?.id===p.id?prev:null;
 const context={subject:ctx.proposalSubject(p),area:area||prior?.area,rev:rev??prior?.rev,format:format||prior?.format};
 if(ctx.chat)followUps.set(ctx.chat,context);
 ctx.setChatSubject(context.subject);
 return renderEvidence(ctx,p,st,q,context.rev,context.area,context.format,opener);
}
window.ravenEvidence=(text,context)=>{
 try{return handle(text,context);}
 catch{return render(context,'Unable to read this local source safely. Open the original record to check it.');}
};
})();
