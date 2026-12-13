(() => {
'use strict';
if (!isLocalWorkbench8872 || sandboxTest) return;
const api='http://127.0.0.1:8883';
const libKey='acmei-8872-approved-offer-library-v1';
const tabs=[['offer-technical','Technical Offer'],['offer-commercial','Commercial Offer'],['offer-calculations','Technical Calculations']];
const fields=[
 ['customer','Customer','customer(?: name)?|company name|client(?: name)?|purchaser|buyer'],
 ['location','Plant / location','(?:plant|project|site)(?: name| location| address)?|location|works'],
 ['description','Equipment / requirement','equipment(?: required| description)?|requirement(?:s)?|scope(?: of work)?|project description|rfq subject|subject'],
 ['id','Coil ID','(?:coil )?(?:i\\.?d\\.?|inner diameter|inside diameter|bore)'],
 ['od','Coil OD','(?:coil )?(?:o\\.?d\\.?|outer diameter|outside diameter)'],
 ['width','Coil width','(?:coil |strip )?width'],
 ['weight','Coil weight','(?:coil )?(?:weight|mass)'],
 ['orientation','Coil orientation','(?:coil )?orientation'],
 ['throughput','Throughput requirement','throughput|(?:required )?(?:capacity|production rate|line rate)'],
 ['stationCount','Number of stations','(?:no\\.? of|number of|total) stations|station count'],
 ['stationList','Stations and equipment','station list|stations and equipment|station names|station sequence|line configuration|equipment at station(?:s)?'],
 ['stationSpacing','Station distances','station distances|station spacing|transfer distance(?:s)?|station to station distance|center(?:line| to center) distance'],
 ['product','Product / material','(?:coil )?material|product(?: type)?|steel grade'],
 ['utilities','Utilities','utilities|utility requirements'],
 ['scope','Supply / scope notes','summary of supply|scope of supply|supply scope'],
 ['inputs','Commercial terms from source','payment terms|delivery terms|incoterms']
];
const techSections=['Expression of Interest','Scope of Work','Product Specifications','Utilities','Station-wise / Functional Description','Hydraulics','Pneumatics','Electrical & Automation','Delivery Schedule','Installation & Commissioning','Training','Civil Works','Exclusions','Performance Guarantee','Two-year Spares','Commissioning Spares','Summary of Supply','Scope Matrix'];
const commercialSections=['Supply basis','Pricing breakdown','Delivery & taxes','Payment terms','Validity','Commercial exclusions'];
const numeric=[
 ['cycleSeconds','Verified bottleneck cycle (s)'],['annualTonnes','Annual packed tonnes'],['coilTonnes','Average coil weight (t)'],
 ['manualOpex','Annual manual operation cost (INR)'],['autoOpex','Annual proposed operation cost (INR)'],['capex','Investment (INR)']
];
const blank=()=>({accepted:{},decisions:{},docs:[],tech:{},commercial:{},calc:{},generated:{},library:'',reviewed:{}});
const attr=esc;
const part=(id,label,value='',extra='')=>'<label for="'+id+'">'+esc(label)+'<input id="'+id+'" value="'+attr(value)+'" '+extra+'></label>';
const box=(label,k,v='')=>'<label class="rfq-box">'+esc(label)+'<textarea data-studio-field="'+attr(k)+'" rows="3" maxlength="10000">'+esc(v)+'</textarea></label>';
const loc=(url)=>go(url);
function active(){return s?.rfqStudio}
function bank(){try{return JSON.parse(localStorage.getItem(libKey)||'[]').filter(x=>x&&x.id&&x.approval);}catch{return [];}}
function kept(){return Object.entries(records).filter(([id,rec])=>!Object.hasOwn(records.inbox?.s?.proposalTrash||{},'rfq-'+id)&&rec.s.step>=1&&rec.s.rfqStudio&&/^OPP X\d+$/i.test(rec.s.opp));}
function identity(){return {id:'rfq-'+activeRecord};}
function toProposal(id,rec){
 const a=rec.s, key='rfq-'+id;
 let p=trackedProposals.find(x=>x.id===key);
 if(!p){p={id:key,opp:a.opp,revision:'R0',sources:[],months:[],location:'',customer:'',description:'',group:'',status:'Draft',valuePaise:null};trackedProposals.push(p);}
 Object.assign(p,{opp:a.opp,customer:a.customer,description:a.description,location:a.rfqStudio?.accepted.location||'',valuePaise:a.offer||null,status:a.step>=2?'Booked':'Draft'});
 pageMeta[proposalRoute(p)]=['Proposal details','Proposal / '+a.opp];
 return p;
}
// A saved enquiry can supply the display owner until a proposal owner is
// explicitly set or cleared. Reading the tracker must not change the archive.
window.workbenchEnquiryOwners=(source)=>{
 const result={};
 for(const [id,rec] of Object.entries(source)){
  const a=rec.s,key='rfq-'+id;
  if(a.step>=1&&a.rfqStudio&&/^OPP X\d+$/i.test(a.opp)&&a.owner&&
     !Object.hasOwn(source.inbox?.s?.proposalTrash||{},key))result[key]=a.owner;
 }
 return result;
};
function sync(){for(const [id,rec] of kept())toProposal(id,rec);}
window.syncWorkbenchEnquiryProposals=sync;
function save(){persist();sync();}
const previousBoot=boot;
boot=function(){previousBoot();sync();};
function nextNumber(){
 const all=[...Object.values(records).map(x=>x.s.opp),...trackedProposals.map(x=>x.opp),...Object.values(records.inbox?.s?.proposalTrash||{}).map(x=>x.opp)];
 let max=0;for(const v of all){const m=String(v||'').match(/^OPP[\s-]*X(\d+)$/i);if(m)max=Math.max(max,Number(m[1]));}
 return 'OPP X'+(max+1);
}
function candidates(docs){
 const out={};for(const [key,,pattern] of fields){
  const rx=new RegExp('^\\s*(?:[\\d.]+[.)]?\\s+)?(?:'+pattern+')\\s*(?:[:=|\\t]|\\s+-\\s+)\\s*(.{1,230})$','i');
  const hits=new Map();
  for(const d of docs){
   const vector=(d.facts||[]).filter(a=>a.key===key&&typeof a.value==='string'&&a.value.trim());
   const vectorPages=new Set(vector.map(a=>Number(a.page)));
   for(const a of vector){
    const k=a.value.trim().replace(/\s+/g,' ').toLowerCase();
    if(!hits.has(k))hits.set(k,{v:a.value,source:d.name+' p.'+a.page+' / drawing',quote:a.quote,ai:false});
   }
   let page='', pageNo=0, isOcr=false;
   for(const line of d.text.split(/\r?\n/)){
    const m=line.match(/^\[Page (\d+)( OCR)?\]$/);if(m){pageNo=Number(m[1]);isOcr=!!m[2];page=' p.'+m[1]+(isOcr?' / OCR':'');continue;}
    const a=rx.exec(line);if(!a||vectorPages.has(pageNo))continue;
    const v=a[1].trim().replace(/\s*\|\s*$/,'');if(!v||/^(?:n\/a|tbd|unknown|not supplied|not applicable)$/i.test(v))continue;
    const k=v.replace(/\s+/g,' ').toLowerCase();
    if(!hits.has(k))hits.set(k,{v,source:d.name+page,quote:line.trim(),ai:isOcr});
   }
  }
  for(const a of docs.flatMap(d=>(d.suggested||[]).map(a=>({...a,source:d.name+' / local field matching suggestion'})))){
   if(a.key!==key)continue;
   const k=a.value.trim().replace(/\s+/g,' ').toLowerCase();
   if(!hits.has(k))hits.set(k,{v:a.value,source:a.source,quote:a.quote,ai:true});
  }
  out[key]=[...hits.values()].slice(0,12);
 }
 return out;
}
window.ravenEnquirySources = docs => candidates(docs);
function merge(st){
 const c=candidates(st.docs);
 for(const [key] of fields){
  if(st.decisions[key])continue;
  if(c[key].length===1&&!c[key][0].ai)st.accepted[key]=c[key][0].v;
  else delete st.accepted[key];
 }
 return c;
}
async function request(path,body,ext=''){
 const headers={'X-Workbench-Request':'rfq-v1','Content-Type':ext?'application/octet-stream':'application/json'};
 if(ext)headers['X-Source-Type']=ext;
 let response;
 try{response=await fetch(api+path,{method:'POST',headers,body:ext?body:JSON.stringify(body),cache:'no-store',credentials:'omit',redirect:'error',signal:AbortSignal.timeout(path==='/suggest'?88000:60000)});}
 catch{throw Error('Cannot reach the local document processor. You can still paste the RFQ text.');}
 const data=await response.json().catch(()=>({}));
 if(!response.ok)throw Error(data.error||'Document processing failed.');
 return data;
}
const mark=(m)=>{const el=tabs.some(([n])=>n===route)?$('studio-message'):$('rfq-message');if(el)el.textContent=m;};
function retainMain(){
 if(!active()||s.step)return;
 for(const [key,id] of [['customer','customer'],['description','desc'],['owner','owner'],['follow','follow'],['action','action']]){
  const v=$(id)?.value.trim()||'';
  if(!['customer','description'].includes(key))s[key]=v;
  else if(v&&active().accepted[key]!==v){active().accepted[key]=v;active().decisions[key]='Manual enquiry entry';}
 }
}
function intake(){
 const form=$('form');if(!form)return;
 if(s.step>=1){if(active())form.insertAdjacentHTML('beforeend','<div class="actions"><button class="primary" type="button" data-studio-go>Generate Offer</button></div>');return;}
 const st=s.rfqStudio??=blank(), c=merge(st);
 const top='<div class="panel rfq-panel"><h3>Upload RFQ / meeting notes</h3><p class="small muted">Read locally. Review extracted details before saving. Attach PDF, Word, Outlook email, or paste text.</p><label>Source files<input type="file" id="rfq-files" accept=".pdf,.doc,.docx,.msg,.eml,.txt" multiple></label><details><summary>Paste RFQ or MoM text</summary><textarea id="rfq-paste" rows="4" maxlength="90000" aria-label="RFQ or meeting notes"></textarea><button type="button" class="secondary" data-rfq-paste>Extract details</button></details><div id="rfq-message" role="status" class="small muted"></div>'+
 st.docs.map((d,i)=>'<p class="small"><b>'+esc(d.name)+'</b> '+esc((d.notices||[]).join(' '))+
  (d.key?' <button type="button" class="secondary" data-rfq-open="'+attr(d.key)+'">Download source</button>':'')+
  (d.key&&/\.pdf$/i.test(d.name)?' <button type="button" class="secondary" data-rfq-reread="'+i+'">Re-read PDF</button>':'')+(d.text? ' <button type="button" class="secondary" data-rfq-suggest="'+i+'">Check labelled fields</button>':'')+'</p>').join('')+
 st.docs.flatMap(d=>(d.drawing||[]).map(p=>'<details class="small"><summary>'+esc(d.name)+' / page '+esc(p.page)+' drawing labels</summary><p class="muted">Text labels only, not a verified station sequence. Verify station numbers, shared equipment, and distance endpoints against the drawing.</p><ul>'+p.labels.map(l=>'<li>'+esc(l)+'</li>').join('')+'</ul></details>')).join('')+
 (st.docs.length?'<div class="fields">'+fields.map(([k,l])=>{
  const option=c[k];const val=st.accepted[k]||'';
  const state=st.decisions[k]?'Confirmed by you':option.length===1?(option[0].ai?'Assistant suggestion. Confirm before use.':'From '+option[0].source):option.length>1?'Conflicting values. Choose or enter the correct one.':'Not found. Enter if required.';
  const multi=['utilities','stationList','stationSpacing','scope'].includes(k);
  const edit=multi?'<textarea data-rfq-field="'+k+'" rows="4" maxlength="6000">'+esc(val)+'</textarea>':'<input data-rfq-field="'+k+'" value="'+attr(val)+'" maxlength="300">';
  return '<div><label>'+esc(l)+edit+'</label><div class="small '+((option.length!==1||option[0]?.ai)&&!st.decisions[k]?'rfq-needs':'muted')+'">'+esc(state)+'</div>'+
  (option.length>1||option[0]?.ai?'<label class="small">Source options<select data-rfq-choice="'+k+'"><option value="">Choose a source value</option>'+option.map(o=>'<option value="'+attr(o.v)+'">'+esc(o.v+' / '+o.source)+'</option>').join('')+'</select></label><details class="small"><summary>Compare source text</summary>'+option.map(o=>'<p><b>'+esc(o.source)+':</b> '+esc(o.quote)+'</p>').join('')+'</details>':option.length===1?'<details class="small"><summary>Source text</summary>'+esc(option[0].quote)+'</details>':'')+'</div>';
 }).join('')+'</div>':'')+'</div>';
 form.insertAdjacentHTML('afterbegin',top);
 $('opp').value=nextNumber();$('opp').readOnly=true;
 $('opp').title='Temporary series until the updated OPP register is available';
 $('customer').value=st.accepted.customer||s.customer||'';
 $('desc').value=st.accepted.description||s.description||'';
 for (const id of ['owner','follow','action','offer']) $(id).required=false;
 const offer=$('offer');offer.placeholder='Set after commercial review';
 if(s.offer)offer.value=s.offer/100;
}
const renderBase=render;
render=function(){renderBase();if(route==='flow'&&mode!=='book')intake();};
function extracted(result,left){
 const text=result.text.slice(0,left);
 const notices=[...result.notices];
 if(text!==result.text)notices.push('Enquiry text budget reached; review the attached original.');
 return {text,notices,drawing:result.drawing||[],facts:result.facts||[]};
}
async function loadFiles(files){
 const target=activeRecord, st=active(), existing=new Set(st.docs.map(d=>d.name.toLowerCase()));const notes=[];
 if(files.length>8||st.docs.length+files.length>12){mark('Attach up to 12 sources per enquiry.');return;}
 retainMain();mark('Reading the documents locally…');
 for(const file of files){
  if(existing.has(file.name.toLowerCase())){notes.push(file.name+': already attached.');continue;}
  const ext=/\.[^.]+$/.exec(file.name)?.[0].toLowerCase();
  try{
   if(file.size>16*1024*1024)throw Error('Limit: 16 MiB per source file.');
   const result=await request('/extract',file,ext||'.unknown');
   if(activeRecord!==target) return;
   const key='source-'+crypto.randomUUID();
   await proposalFile(identity(),key,file);
   if(activeRecord!==target)return;
   const left=Math.max(0,120000-st.docs.reduce((a,d)=>a+d.text.length,0));
   st.docs.push({name:file.name,key,...extracted(result,left)});existing.add(file.name.toLowerCase());
  }catch(e){notes.push(file.name+': '+e.message);}
 }
 if(activeRecord!==target)return;
 merge(st);save();render();mark(notes.join(' ')||'Review the extracted fields and save the enquiry.');
}
function matches(st){
 const q=(st.accepted.description||'').toLowerCase();
 return bank().filter(b=>[b.name,...(b.aliases||[])].some(a=>String(a).trim().length>=4&&q.includes(String(a).trim().toLowerCase())));
}
function libraryBlock(st){
 let hinted=matches(st), entries=bank();
 if(!entries.length)return '';
 return '<p class="small muted">Only approved Engineering library entries are used. Your enquiry facts take precedence.</p><label>Equipment library<select id="studio-library"><option value="">'+(entries.length?'Choose an approved configuration':'No approved configurations recorded')+'</option>'+entries.map(x=>'<option value="'+attr(x.id)+'" '+(x.id===st.library?'selected':'')+'>'+esc(x.name+' / '+x.approval)+(hinted.some(m=>m.id===x.id)?' (matches RFQ)':'')+'</option>').join('')+'</select></label>'+
 (hinted.length>1&&!st.library?'<p class="rfq-needs">More than one library entry matches. Select the correct configuration.</p>':'')+
 (st.libraryApproval?'<p class="small muted">Applied from: '+esc(st.libraryApproval)+'</p>':'')+
 '<p>'+link('Open Engineering library','engineering')+'</p>';
}
function applyLibrary(st,item,explicit){
 if(!item){for(const [area,values] of Object.entries(st.libraryFilled||{})){for(const [k,v] of Object.entries(values))if(String(st[area][k])===String(v))delete st[area][k];} st.libraryFilled={};st.library='';st.libraryApproval='';if(explicit){st.libraryReviewed=true;st.reviewed={};}return;}
 st.library=item.id;st.libraryApproval=item.name+' / '+item.approval;st.libraryReviewed=explicit||st.libraryReviewed;
 for(const [area,vals] of Object.entries({tech:item.technical,commercial:item.commercial,calc:item.calculations})){
  st.libraryFilled??={};st.libraryFilled[area]??={};
  for(const [k,old] of Object.entries(st.libraryFilled[area]))if(String(st[area][k])===String(old))delete st[area][k];
  st.libraryFilled[area]={};
  if(vals&&typeof vals==='object')for(const [k,v] of Object.entries(vals)){
   const allowed=area==='tech'?techSections:area==='commercial'?commercialSections:numeric.map(f=>f[0]);
   if(allowed.includes(k)&&['string','number'].includes(typeof v)&&String(v).length<=10000&&!String(st[area][k]??'').trim()){
    st[area][k]=v;st.libraryFilled[area][k]=v;
   }
  }
 }
 if(explicit)st.reviewed={};
}
function sourced(st){
 const a=st.accepted;
 const coil=fields.filter(([k])=>['id','od','width','weight','orientation','throughput','product'].includes(k)).map(([k,l])=>a[k]?l+': '+a[k]:'').filter(Boolean).join('\n');
 return [['Customer and plant',[s.customer,a.location].filter(Boolean).join(' / ')],['Equipment requirement',s.description],['RFQ coil requirements',coil],['Station count',a.stationCount||''],['Stations and equipment',a.stationList||''],['Station spacing',a.stationSpacing||'']];
}
function value(area,k,st){
 if(String(st[area][k]??'').trim())return st[area][k];
 const a=st.accepted;
 const scopeRows=String(a.scope||'').split('\n');
 const table=scopeRows.some(t=>/ \| Stn .* \| Qty .* \| (?:ACMEI?|Customer)(?: scope)?$/i.test(t));
 const supply=table?scopeRows.filter(t=>/ \| ACMEI?$/i.test(t)).join('\n'):a.scope;
 if(area==='tech')return {'Scope of Work':table?s.description:a.scope||s.description,'Product Specifications':sourced(st)[2][1],'Utilities':a.utilities,'Station-wise / Functional Description':a.stationList?[a.stationList,a.stationSpacing?'Spacing: '+a.stationSpacing:''].filter(Boolean).join('\n'):'','Summary of Supply':supply,'Scope Matrix':table?a.scope:''}[k]||'';
 if(area==='commercial')return {'Supply basis':value('tech','Summary of Supply',st)||value('tech','Scope Matrix',st),'Payment terms':a.inputs}[k]||'';
 return '';
}
function output(st){
 const num=k=>{const v=st.calc[k];return v!==''&&v!==null&&v!==undefined&&Number.isFinite(Number(v))&&Number(v)>=0?Number(v):null;};
 const [sec,t,coil,m,a,c]=numeric.map(([k])=>num(k));
 const delta=m!=null&&a!=null?m-a:null, f=x=>x==null?'Pending inputs':new Intl.NumberFormat('en-IN',{maximumFractionDigits:2}).format(x);
 return [['Capacity (coils/h)',f(sec>0?3600/sec:null)],['Manual cost per tonne (INR)',f(t>0&&m!=null?m/t:null)],['Proposed cost per tonne (INR)',f(t>0&&a!=null?a/t:null)],['Proposed cost per coil (INR)',f(t>0&&a!=null&&coil>0?a/t*coil:null)],['Annual savings (INR)',f(delta)],['Simple annual ROI (%)',f(c>0&&delta!=null?100*delta/c:null)],['Simple payback (years)',delta!=null&&delta<=0?'No positive savings':f(c>0&&delta>0?c/delta:null)]];
}
function guided(area,st){
 const keys=area==='tech'?techSections:area==='commercial'?commercialSections:numeric.map(x=>x[0]);
 const open=keys.filter(k=>!String(area==='calc'?st.calc[k]??'':value(area,k,st)).trim());
 if(!open.length)return '';
 const labels=Object.fromEntries(numeric);
 const name=k=>labels[k]||k;
 const show=(st.suggestions||{})[area]||[];
 return '<details class="panel rfq-panel" '+(show.length?'open':'')+'><summary>Resolve missing inputs with local field matching</summary><p class="small muted">Tell the assistant what you know. It will propose changes using only your answer. Review each change before applying it.</p><p><b>Still open:</b> '+esc(open.map(name).join(' / '))+'</p><label>Your answer<textarea id="review-assistant-input" rows="4" maxlength="5000"></textarea></label><button type="button" class="secondary" data-studio-assist="'+area+'">Review my answer</button><p id="review-assistant-status" role="status"></p>'+
 show.map((r,i)=>'<p><b>'+esc(name(r.key))+':</b> '+esc(r.value)+' <small>'+esc(r.quote)+'</small> <button type="button" class="secondary" data-studio-apply="'+area+':'+i+'">Apply</button></p>').join('')+'</details>';
}
function studio(n){
 const st=active(), options=kept(), isActive=s.step>=1&&!!st;
 const pick='<label>Enquiry<select id="studio-enquiry"><option value="">Select a saved enquiry</option>'+options.map(([id,r])=>'<option value="'+attr(id)+'" '+(id===activeRecord?'selected':'')+'>'+esc(r.s.opp+' / '+r.s.customer)+'</option>').join('')+'</select></label>';
 if(!isActive)return group('Select an enquiry',pick+'<p>Open a saved OPP, or start with an RFQ.</p>'+companyNewButton());
 let top='<div class="toolbar">'+link('Back to enquiry','flow')+proposalOpen(toProposal(activeRecord,{s,demo}),'Open Tracker proposal')+'</div>'+pick+'<div class="toolbar">'+tabs.map(([r,l])=>link(l,r,n===r?'primary':'secondary')).join('')+'</div>';
 const bar='<p id="studio-message" role="status" class="small muted"></p>';
 const suggested=candidates(st.docs);
 const src='<details><summary>Sources and field decisions</summary>'+st.docs.map(d=>'<p>'+(d.key?'<button type="button" class="secondary" data-rfq-open="'+attr(d.key)+'">'+esc(d.name)+'</button>':esc(d.name))+' '+esc((d.notices||[]).join(' '))+'</p>').join('')+
 fields.map(([k,l])=>'<p class="small"><b>'+esc(l)+'</b>: '+esc(st.accepted[k]||'Not recorded')+' '+esc(st.decisions[k]||suggested[k].find(x=>x.v===st.accepted[k])?.source||'')+'</p>').join('')+'</details>';
 const library=libraryBlock(st);
 if(n==='offer-calculations'){
  return group(s.opp+' / '+s.customer,top+library+src+guided('calc',st)+'<p class="small muted">Review assumptions before using results. Capacity uses the verified bottleneck cycle; unit costs use the same annual throughput and operating-cost basis. These are simple ROI figures, not discounted cash flow.</p><div class="fields">'+numeric.map(([k,l])=>part('calc-'+k,l,st.calc[k]??'','type="number" min="0" step="any" data-studio-field="calc:'+k+'"')).join('')+'</div><div class="fields" id="studio-results">'+output(st).map(([l,v])=>'<div class="tile"><small>'+esc(l)+'</small><b>'+esc(v)+'</b></div>').join('')+'</div>'+bar+'<div class="actions"><button type="button" data-studio-save class="secondary">Save calculation inputs</button></div>');
 }
 const technical=n==='offer-technical',area=technical?'tech':'commercial', keys=technical?techSections:commercialSections;
 const introduction=technical?'Review the RFQ and library-based content. Leave genuinely optional sections marked Not applicable.':'Uses the technical Summary of Supply or Scope Matrix. Confirm prices and terms before generating the commercial draft.';
 const sections=keys.map(k=>{const v=value(area,k,st);return box(k+(v?'':' (review)'),area+':'+k,v);}).join('');
 const latest=st.generated[area];
 return group(s.opp+' / '+s.customer,top+library+src+guided(area,st)+'<p class="small muted">'+introduction+'</p><div class="fields">'+sections+'</div>'+
 '<label class="rfq-confirm"><input type="checkbox" id="studio-confirm"> I reviewed these inputs and confirmed the scope'+(technical?'.':' and commercial values.')+'</label>'+bar+
 '<div class="actions"><button class="secondary" type="button" data-studio-save>Save draft</button><button type="button" data-studio-generate="'+area+'">Generate Word &amp; PDF</button>'+
 (latest?'<button type="button" class="secondary" data-rfq-open="'+latest+':word">Open latest Word</button><button type="button" class="secondary" data-rfq-open="'+latest+':pdf">Open latest PDF</button>':'')+'</div>');
}
const wrap=renderWorkspaceMarkup;
renderWorkspaceMarkup=function(n){
 if(tabs.some(x=>x[0]===n))return studio(n);
 const original=wrap(n);
 if(n==='sales'&&!original.includes('data-company-new')){
  const open='<div class="toolbar">'+companyNewButton()+link('Sales Register','sales-register','secondary')+'</div>';
  const former='<div class="toolbar">'+link('Sales Register','sales-register','primary')+'</div>';
  return original.includes(former)?original.replace(former,()=>open):open+original;
 }
 if(n.startsWith('proposal-detail-rfq-')){
  const id=n.slice('proposal-detail-rfq-'.length),r=records[id], st=r?.s.rfqStudio;
  if(!st)return original;
  return original+group('Generated proposal files','<div class="toolbar">'+caseBtn('Open proposal workbench',id,'offer-technical','primary')+caseBtn('Open enquiry',id,'flow','secondary')+'</div>'+
    Object.entries(st.generated).map(([a,key])=>'<div class="toolbar"><b>'+esc(a==='tech'?'Technical offer':'Commercial offer')+'</b>'+['word','pdf'].map(f=>'<button class="secondary" type="button" data-rfq-open="'+attr(key+':'+f)+'" data-rfq-record="'+attr(id)+'">'+esc(f==='word'?'Word':'PDF')+'</button>').join('')+'</div>').join(''));
 }
 return original;
};
for(const [n,l] of tabs){pageMeta[n]=[l,'Proposals / linked enquiry'];pages.push([n,l,'list']);}
const beforeDraw=draw;
draw=function(n){
 beforeDraw(n);
 const first=$('nav')?.querySelector('a[href="#offer-technical"]');
 if(first&&!$('nav').querySelector('[data-proposals-label]'))first.insertAdjacentHTML('beforebegin','<div class="navlabel" data-proposals-label>Proposals</div>');
 if(tabs.some(([key])=>key===n)) $('nav')?.querySelector('a[href="#'+n+'"]')?.setAttribute('aria-current','page');
};
function decodeFile(data,name,mime){
 const raw=atob(data);const bytes=Uint8Array.from(raw,c=>c.charCodeAt(0));return new File([bytes],name,{type:mime});
}
async function pair(p,key,word,pdf,makeCurrent=false){
 const db=await proposalFilesDB();
 try{await new Promise((resolve,reject)=>{
  const t=db.transaction('files','readwrite'), store=t.objectStore('files');
  store.put(word,p.id+':'+key+':word');store.put(pdf,p.id+':'+key+':pdf');
  if(makeCurrent){store.put(word,p.id+':word');store.put(pdf,p.id+':pdf');}
  t.oncomplete=resolve;t.onabort=()=>reject(t.error);
 });}finally{db.close();}
}
const techVersion=st=>JSON.stringify([...sourced(st),...techSections.map(k=>value('tech',k,st)),st.libraryApproval||'',st.calc,st.draftRev,st.snapshot?.version]);
async function generate(area,button){
 const st=active(), target=activeRecord;if(!st||!['tech','commercial'].includes(area))return;
 if(window.nxDraft.locked(st))return mark('Select an open draft.');
 const rev=window.nxDraft.revision(st),before=JSON.stringify(st);
 if(!$('studio-confirm')?.checked){mark('Confirm that you reviewed the inputs before generating.');return;}
 const minimal=area==='tech'?['Scope of Work','Product Specifications','Station-wise / Functional Description','Summary of Supply','Scope Matrix']:commercialSections;
 const open=minimal.filter(k=>!String(value(area,k,st)).trim());
 if(open.length){mark('Resolve before generating: '+open.join(', ')+'.');return;}
 if(area==='commercial'&&(!st.generated.tech||st.techBasis!==techVersion(st))){mark('Generate a reviewed Technical Offer first so the commercial scope has an approved basis.');return;}
 const title=area==='tech'?'Technical Offer':'Commercial Offer', opp=s.opp;
 const keys=area==='tech'?techSections:commercialSections;
 const sections=[...sourced(st),...keys.map(k=>[k,String(value(area,k,st)||'')]),['Configuration source',st.libraryApproval||'Reviewed enquiry inputs; no approved library configuration applied.']];
 const key=area+'-'+crypto.randomUUID(), basis=area==='tech'?techVersion(st):'';
 sections.unshift(['Proposal revision','R'+rev+' / draft · '+key]);
 button.disabled=true;mark('Generating both documents locally…');
 try{
  const response=await request('/offer',{title,opp,sections});
  if(activeRecord!==target)return;
  if(before!==JSON.stringify(st)||window.nxDraft.locked(st))return mark('Inputs changed. Review and generate again.');
  const name=opp.replace(/\s+/g,'-')+'-R'+rev+'-'+title.replace(/\s+/g,'-')+'-'+key.slice(-8);
  const word=decodeFile(response.word,name+'.docx','application/vnd.openxmlformats-officedocument.wordprocessingml.document');
  const pdf=decodeFile(response.pdf,name+'.pdf','application/pdf');
  await pair(identity(),key,word,pdf,area==='tech');
  if(activeRecord!==target)return;
  if(before!==JSON.stringify(st)||window.nxDraft.locked(st))return mark('Draft changed. Review before attaching.');
  st.generated[area]=key;st.reviewed[area]=new Date().toISOString();if(area==='tech')st.techBasis=basis;
  (st.history??=[]).push({rev,area,key,time:st.reviewed[area]});
  save();draw(route);mark('Word and PDF attached to '+opp+' as reviewed drafts. Nothing was sent.');
 }catch(e){if(activeRecord===target)mark('Could not generate and attach both files: '+e.message);}
 finally{button.disabled=false;}
}
function librarySave(){
 try{
  const name=$('studio-lib-name').value.trim(), approval=$('studio-lib-ref').value.trim(), aliases=$('studio-lib-alias').value.split(',').map(x=>x.trim()).filter(Boolean);
  if(!name||!approval)throw Error('Enter the equipment name and approved source or revision.');
  const data={id:crypto.randomUUID(),name,approval,aliases};
  for(const k of ['technical','commercial','calculations']){
   const v=JSON.parse(document.querySelector('[data-studio-field="lib:'+k+'"]').value.trim()||'{}');
   if(!v||Array.isArray(v)||typeof v!=='object')throw Error('Defaults must be a JSON object.');
   const allowed=k==='technical'?techSections:k==='commercial'?commercialSections:numeric.map(f=>f[0]);
   if(Object.keys(v).some(x=>!allowed.includes(x)))throw Error('Check the supported field names before saving.');
   data[k]=v;
  }
  const rows=bank();if(rows.some(x=>x.name.toLowerCase()===name.toLowerCase()&&x.approval===approval))throw Error('This source and revision are already registered.');
  localStorage.setItem(libKey,JSON.stringify([...rows,data]));draw('engineering');mark('Approved entry saved.');
 }catch(e){mark(e.message);}
}
document.addEventListener('submit',e=>{
 if(e.target.id!=='form'||route!=='flow'||s.step||!active())return;
 e.preventDefault();e.stopImmediatePropagation();retainMain();const st=active();
 const customer=$('customer').value.trim(), description=$('desc').value.trim();
 if(!customer||!description){stop('Enter the customer and equipment requirement before saving.');return;}
 const ambiguity=candidates(st.docs);
 if(['customer','description'].some(k=>ambiguity[k].length>1&&!st.decisions[k])){stop('Choose the correct customer or equipment requirement from the conflicting sources.');return;}
 const opp=nextNumber();const offer=$('offer').value;
 Object.assign(s,{step:1,opp,customer,description,owner:$('owner').value.trim(),follow:$('follow').value,action:$('action').value.trim(),offer:offer?Math.round(Number(offer)*100):0,createdOn:day()});
 st.accepted.customer=customer;st.accepted.description=description;
 s.events.push('Enquiry saved: '+opp+' (temporary number)');
 save();render();
},true);
document.addEventListener('input',e=>{
 const t=e.target, st=active();if(!st)return;
 if(t.dataset.rfqField){
  const k=t.dataset.rfqField;st.accepted[k]=t.value.trim();st.decisions[k]='Manual review';
  const main=k==='customer'?'customer':k==='description'?'desc':'';
  if(main&&$(main))$(main).value=t.value;
 }
 const f=t.dataset.studioField;
 if(!f||f.startsWith('lib:'))return;
 const j=f.indexOf(':'),a=f.slice(0,j),k=f.slice(j+1);st[a][k]=t.value;st.reviewed[a]=null;
 if(a==='calc'&&$('studio-results'))$('studio-results').innerHTML=output(st).map(([l,v])=>'<div class="tile"><small>'+esc(l)+'</small><b>'+esc(v)+'</b></div>').join('');
});
document.addEventListener('change',e=>{
 const t=e.target, st=active();
 if(t.id==='rfq-files'&&st){loadFiles([...t.files]);return;}
 if(t.id==='studio-enquiry'&&t.value&&selectRecord(t.value)){go(route);return;}
 if(t.id==='studio-library'&&st){applyLibrary(st,bank().find(x=>x.id===t.value),true);save();draw(route);return;}
 if(t.dataset.rfqChoice&&st&&t.value){
  const k=t.dataset.rfqChoice;st.accepted[k]=t.value;st.decisions[k]='Selected source: '+(candidates(st.docs)[k].find(x=>x.v===t.value)?.source||'RFQ');
  render();mark('Source value selected.');
 }
});
document.addEventListener('click',async e=>{
 const b=e.target.closest?.('button');if(!b)return;
 if(b.hasAttribute('data-library-save'))return librarySave();
 const st=active();
 if(b.hasAttribute('data-studio-go'))return loc('offer-technical');
 if(b.hasAttribute('data-studio-save')&&st){save();mark('Saved to '+s.opp+'.');return;}
 if(b.dataset.studioGenerate&&st)return generate(b.dataset.studioGenerate,b);
 if(b.dataset.rfqReread!==undefined&&st&&!s.step){
  const d=st.docs[Number(b.dataset.rfqReread)], target=activeRecord;
  if(!d?.key||!/\.pdf$/i.test(d.name))return;
  retainMain();b.disabled=true;mark('Re-reading the attached PDF locally.');
  try{
   const file=await proposalFile({id:'rfq-'+target},d.key);
   if(!file)throw Error('This PDF is not saved in this browser. Attach it again to a new enquiry.');
   const result=await request('/extract',file,'.pdf');
   if(activeRecord!==target||s.step||active()!==st)return;
   const left=Math.max(0,120000-st.docs.reduce((a,x)=>a+(x===d?0:x.text.length),0));
   Object.assign(d,extracted(result,left));delete d.suggested;
   merge(st);save();render();mark('PDF re-read. Review the drawing fields before saving.');
  }catch(e){if(activeRecord===target)mark(e.message);}
  finally{b.disabled=false;}
  return;
 }
 if(b.dataset.rfqSuggest!==undefined&&st&&!s.step){
  const d=st.docs[Number(b.dataset.rfqSuggest)], target=activeRecord;
  if(!d?.text)return;
  retainMain();b.disabled=true;mark('Checking the source. Review any suggestions before using them.');
  try{
   const result=await request('/suggest',{text:((d.drawing||[]).flatMap(page=>['[Drawing page '+page.page+' labels, unordered]',...page.labels]).join('\n')+'\n'+d.text).slice(0,22000)});
   if(activeRecord!==target)return;
   d.suggested=result.fields;
   merge(st);save();render();mark(result.fields.length?'Source-checked AI suggestions are ready to review.':'Local field matching found no additional supported fields.');
  }catch(e){if(activeRecord===target)mark(e.message);}
  finally{b.disabled=false;}
  return;
 }
 if(b.dataset.studioAssist&&st){
  const area=b.dataset.studioAssist, target=activeRecord, text=$('review-assistant-input').value.trim();
  const info=$('review-assistant-status');
  const keys=(area==='tech'?techSections:area==='commercial'?commercialSections:numeric.map(x=>x[0])).filter(k=>!String(area==='calc'?st.calc[k]??'':value(area,k,st)).trim());
  if(!text){info.textContent='Enter your answer first.';return;}
  b.disabled=true;info.textContent='Checking your answer with local field matching…';
  try{
   const labels=Object.fromEntries(numeric);
   const mapped=keys.map(k=>area==='calc'?labels[k]:k);
   const r=await request('/suggest',{mode:'review',fields:mapped,text});
   if(activeRecord!==target)return;
   st.suggestions??={};st.suggestions[area]=r.fields.map(a=>({...a,key:keys[mapped.indexOf(a.key)]})).filter(a=>a.key);
   draw(route);$('review-assistant-input').value=text;
   $('review-assistant-status').textContent=r.fields.length?'Review and apply the answers you want.':'No supported answers were found. Try including the field name and value, or fill the field directly.';
  }catch(e){if(activeRecord===target)info.textContent=e.message;}
  finally{b.disabled=false;}
  return;
 }
 if(b.dataset.studioApply&&st){
  const [area,n]=b.dataset.studioApply.split(':'), item=st.suggestions?.[area]?.[Number(n)];
  if(!item)return;
  let val=item.value;
  if(area==='calc'){
   val=val.replace(/(?:INR|Rs\\.|₹)/gi,'').replace(/,/g,'').trim();
   if(!/^\\d+(?:\\.\\d+)?$/.test(val)){ $('review-assistant-status').textContent='Confirm the units and type the numeric amount in the calculation field.';return;}
  }
  st[area][item.key]=val;st.suggestions[area].splice(Number(n),1);st.reviewed[area]=null;
  save();draw(route);mark('Applied to the proposal draft. Review before generating.');
  return;
 }
 if(b.hasAttribute('data-rfq-paste')&&st&&!s.step){
  const val=$('rfq-paste').value.trim();if(!val){mark('Paste the RFQ or meeting notes first.');return;}
  if(st.docs.length>=12){mark('Attach up to 12 sources per enquiry.');return;}
  retainMain();st.docs.push({name:'Pasted source '+(st.docs.length+1),text:val.slice(0,Math.max(0,120000-st.docs.reduce((a,d)=>a+d.text.length,0))),key:'',notices:[]});merge(st);save();render();mark('Review the extracted fields and save the enquiry.');
 }
 if(b.dataset.rfqOpen){
  try{
   const file=await proposalFile({id:'rfq-'+(b.dataset.rfqRecord||activeRecord)},b.dataset.rfqOpen);
   if(!file)throw Error('This file was not found in this browser profile.');
   const url=URL.createObjectURL(file),a=document.createElement('a');a.href=url;a.download=file.name;a.click();setTimeout(()=>URL.revokeObjectURL(url),10000);
  }catch(e){mark(e.message);}
 }
});
sync();
const requested=location.hash.slice(1).split('?')[0];
if(pageMeta[requested])takeRoute();else draw(route);
})();


