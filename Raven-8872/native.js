/* Read-only, workspace-native commercial queries. No provider, writes or pilot records. */
(() => {
'use strict';
const sessions = new WeakMap();
const norm = x => String(x ?? '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu,' ').trim();
const same = (a,b) => norm(a)===norm(b);
const words = (q,s) => !!norm(s) && (' '+norm(q)+' ').includes(' '+norm(s)+' ');
const unique = a => [...new Set(a.filter(Boolean))];
const listOf = (...xs)=>xs.filter(Boolean).join(' · ');
const sum = xs => xs.length && xs.every(Number.isSafeInteger) ? xs.reduce((a,b)=>a+b,0) : null;
const amount = (value,currency='INR') => {
 if(!Number.isSafeInteger(value) || !/^[A-Z]{3}$/.test(currency)) return 'not supplied';
 return currency==='INR'?inr(value):new Intl.NumberFormat('en-IN',{style:'currency',currency,currencyDisplay:'code'}).format(value/100);
};
const periodOf = q => {
 const n=q.match(/\b(?:q(?:uarter)?\s*[-#]?\s*([1-4])|([1-4])(?:st|nd|rd|th) quarter|(first|second|third|fourth) quarter)\b/);
 return n?Number(n[1]||n[2]||(['first','second','third','fourth'].indexOf(n[3])+1)):0;
};
const fyOf = q => {
 const m=q.match(/\b(?:fy|financial year|fiscal year)\s*[-:]?\s*((?:20)?\d{2})(?:\s*[-–/]\s*((?:20)?\d{2}))?\b/) || q.match(/\b(20\d\d)[–/-](\d{2}|20\d{2})\b/);
 if(!m){
  if(/\b(?:previous|last) (?:financial |fiscal )?(?:year|fy)\b/.test(q))return companyCurrentFY()-1;
  if(/\b(?:this|current) (?:financial |fiscal )?(?:year|fy)\b/.test(q))return companyCurrentFY();
  return null;
 }
 const y=m[1].length===2?2000+Number(m[1]):Number(m[1]);
 return !m[2]||Number(m[2])%100===(y+1)%100 ? y:-1;
};
const poParts = po => String(po||'').replace(/\([^)]*\)/g,'').split(/[\s,;&|]+/).filter(x=>/\d/.test(x));
const isShared = r => poParts(r.po).length>1;
const sources = rows => {
 // A row can be found by multiple PO references. It is one observation.
 const byRow=new Map();
 for(const r of rows)byRow.set(r.sourceRow!=null?JSON.stringify([r.sourceSheet,r.sourceRow]):r,r);
 return [...byRow.values()];
};
const projectLabel = x=>listOf(x.project&&'Project '+x.project,x.customer,x.po&&'PO '+x.po);
const projectLink = row=>companyCardHref('projectflow',{record:row.id});
const postedLink = (r,kind)=>companyLedgerHref(r.id,kind,r.reference,kind==='invoice'?'posted-invoices':'posted-receipts');
const act = /\b(?:assign|reassign|save|delete|remove|issue|send|call|email|message|create|add|update|change|edit|set|draft|remind|generate|approve|confirm|mark|close|cancel|pay|post|book an?|log a|record a|upload|attach|export)\b/;
const technical = /\b(?:what[ -]?if|roi|payback|comparison|technical|commercial offer|engineering|library|equipment|drawings?|blender|calculation|costing|cost benefit|rfq|revision|attachments?|pdf|word|photos?|needs attention|alerts?)\b/;
const payment = /\b(?:overdue|over due|unpaid|uncollected|pending|past due|receivables?|owed|owes?|outstandings?|out standing|balance|payments?|collections?|uninvoiced|unbilled|not invoiced|yet to (?:be )?invoic(?:e|ed)|to invoice|dues?|receipts?|invoice ag(?:e?ing)|invoices?)\b/;
const entities = (q, data) => {
 const found=unique(data.map(x=>x.customer).filter(s=>words(q,s)));
 if(found.length)return found.filter(c=>!found.some(x=>norm(x).length>norm(c).length&&words(x,c)));
 const tokens=norm(q).split(' ').filter(x=>x.length>=3&&!/^\d+$|^(?:the|our|for|and|from|which|show|sales|project|limited|metals|india|work|pending|invoice|cost|order|company|ltd|private|pvt|status|orders|for|open|balance|total|paid|due|all|workbench)$/.test(x));
 return unique(data.map(x=>x.customer).filter(c=>tokens.some(t=>words(c,t))));
};
window.ravenNative = (command,{chat,present,el,subject,setChatSubject,projectSubject})=>{
 let q=command.toLowerCase().trim().replace(/[?.!]+$/,'').replace(/’/g,"'").replace(/\s+/g,' ');
 const prev=chat&&sessions.get(chat);
 const knownPrev=prev?.fy===companyFY() && (!prev.turn||chat.messages.length===prev.turn+2);
 if(knownPrev&&prev.type==='project'&&prev.payment){
  const next=q.match(/^(?:and|how about|what about|for|and for|what about for) (.+)$/)?.[1];
  if(next && !periodOf(next)&&!/\b(?:quarter|booked|bookings?|sales|tasks?|offers?|projects|tracker|overview|register|historical|execution|invoicing|owner|proposals?)\b/.test(next)&&!payment.test(next))q='payment status for '+next;
 }
 const remember=ctx=>{if(chat)sessions.set(chat,{...ctx,fy:companyFY(),turn:chat.messages?.length});};
 const link=(title,href)=>{const a=el('a',title);a.href=href;return a;};
 const answer=(dest,title,rows=[],note='',ctx={})=>{
  // projectflow navigation changes the selected record in storage. Offer its exact
  // link, and show a read-only list/source alongside the chat instead.
  // A second question can resolve to the same source row or PO document.
  // go() redraws an unchanged hash as a bare route, including any query string.
  if(dest && window.location?.hash!=='#'+dest)go(dest);
  const out=[el('p',title)];
  if(rows.length){
   const list=el('ul');
   for(const [name,href] of rows.slice(0,15)){
    const li=el('li');li.append(href?link(name,href):el('span',name));list.append(li);
   }
   out.push(list);
  }
  if(rows.length>15)out.push(el('small','Showing 15 of '+rows.length+'. Open the list for the remaining records.'));
  if(note)out.push(el('p',note));
  if(dest)out.push(link('Open '+(pageMeta[dest.split('?')[0]]?.[0]||'source'),'#'+dest));
  remember(ctx);present(...out);return true;
 };
 const ask=(msg,rows=[],ctx={})=>answer('',msg,rows,'',ctx);
 if(!q||act.test(q)||technical.test(q)||/\b(?:opp|p)\s*[-#]?\s*x?\d+\b/.test(q))return false;
 const task=/\b(?:tasks?|follow[ -]?ups?|priorities|action queue|workload|actions? due|due today)\b/.test(q)&&!/\b(?:payments?|invoices?)\b/.test(q);
 const hasProject=/\bprojects?\b/.test(q);
 const hasRef=/\b(?:historical (?:projects?|references?)|past projects?|project references?|references? catalogue)\b/.test(q);
 const hasPayment=payment.test(q)&&!task&&!/\b(?:terms|schedule|milestones?|pending proposals?|pending enquiries)\b/.test(q);
 const idMatches=unique([...q.matchAll(/\b(?:project|proj)\s*(?:(?:id|no\.?|number)\s*)?[:#\-]?\s*(\d{1,12})\b/g)].map(x=>x[1]));
 const hasOwner=/\b(?:owners?|assigned|responsible|team|tracker)\b/.test(q)||/\bproposals?\b/.test(q)&&trackerOwnerRoster.some(n=>words(q,n));
 const asksBooking=/\b(?:bookings?|booked|orders?|sales|sold|book value|book this|book in|pipeline|open offers?)\b/.test(q);
 const asksExec=/\b(?:invoicing|invoiced|executed|execution)\b/.test(q);
 const scopeFY=companyFYLabel();
 let fy=fyOf(q), requested=periodOf(q);
 const relative=q.match(/\b(this|current|previous|last) quarter\b/)?.[1];
 if(relative&&!requested){
  const current=companyCurrentFY();
  const index=quarter(companyToday(),current)-Number(relative==='previous'||relative==='last');
  const year=index<0?current-1:current;
  if(fy!=null&&fy!==year)return ask('Which quarter of '+scopeFY+' do you want? Choose Q1, Q2, Q3 or Q4.');
  fy=year;
  requested=(index+4)%4+1;
 }
 const follow=knownPrev && /^(?:what about|how about|and|what of|that|those|their|its|same|q\s*\d|quarter|for |what(?:'s| is) (?:its|their|the|pending|outstanding|due)|how much|which ones?|any |the |what do they|overdue|due|received|unpaid)/.test(q);
 const overview=/\b(?:overview|dashboard)\b/.test(q);
 const register=/\b(?:sales register|sent proposals?|proposals? sent|register of sales)\b/.test(q);
 const tracker=/\btracker\b/.test(q);
 const bare=q.match(/^(?:(?:please )?(?:open|show(?: me)?|find|look up|tell me about|status of) )?#?(\d{1,10})$/)?.[1];
 const explicitPO=unique([...q.matchAll(/\b(?:po|p\.o\.?|purchase order)\s*(?:(?:ref(?:erence)?|no\.?|number)\s*)?[:#\-]?\s*((?=[a-z0-9/._-]*\d)[a-z0-9][a-z0-9/._-]*)\b/g)].map(x=>x[1]));
 if(!bare&&!hasProject&&!hasRef&&!hasPayment&&!hasOwner&&!asksBooking&&!asksExec&&!task&&!overview&&!register&&!follow&&!requested&&!explicitPO.length&&!idMatches.length&&!/\b(?:fy|financial year|fiscal year)\b/.test(q))return false;
 if(fy===-1)return ask('Which April–March financial year should I use? The selected year is '+scopeFY+'.');
 if(fy&&fy!==companyFY())return ask('Your selector is on '+scopeFY+'. Select '+companyFYLabel(fy)+' in Workbench and repeat the question so the screen and answer use the same period.');
 if(/^(?:what(?:'s| is) (?:our |the )?(?:selected |current )?|which )?(?:fy|financial year|fiscal year)(?: is selected| are we in)?$/.test(q))
  return answer('home',scopeFY+' covers April '+companyFY()+' through March '+(companyFY()+1)+'. Current financial year is '+companyFYLabel(companyCurrentFY())+'.');
 if(!explicitPO.length&&!/\binvoice\b/.test(q)&&/\bq(?:uarter)?\s*[-#]?\s*(?:[05-9]|\d{2,})\b/.test(q))return ask('Which quarter should I use for '+scopeFY+'? Choose Q1, Q2, Q3 or Q4.');
 if(idMatches.length>1)return ask('Which project should I check first? '+idMatches.join(' or ')+'?');
 const refs=CData.references?.references||[];
 const booked=companyLedger().filter(([,r])=>r.s.step>=2&&r.s.project).map(([id,{s:a}])=>({id,a}));
 const oss=sources(companyRows.outstanding||[]),execution=companyRows.execution?.detail||[];
 const evidence=companyFY()===companySourceFY?CData.commercial.verifiedOrderEvidence||[]:[];
 const inventory=[...oss,...booked.map(x=>x.a),...execution,...evidence];
 if(bare){
  const candidates=trackedProposals.filter(p=>new RegExp('^(opp|p)[ -]*'+bare+'$','i').test(p.opp));
  const matches=inventory.some(x=>same(x.project,bare))||refs.some(x=>same(x.projectNumber,bare));
  const choices=[...candidates.map(p=>[listOf(p.opp,p.customer),'#'+proposalRoute(p)]),...(matches?[['Project '+bare,'#projects']]:[])];
  return choices.length?ask(choices.length>1?'Which record do you mean?':'I found one matching identifier. Open the link to check the record.',choices):ask('I found no matching project or proposal for '+bare+' in this workspace.');
 }
 if(hasRef){
  const term=idMatches[0]||q.match(/\breferences? (?:for|at|from|of) (.+)$/)?.[1]||document.getElementById('company-ref-search')?.value?.trim()||'';
  const hit=refs.map((x,i)=>({x,i})).filter(({x})=>idMatches.length?same(x.projectNumber,term):!term||[x.customer,x.projectNumber,x.description,x.year,x.quantityNote].some(v=>String(v||'').toLowerCase().includes(term.toLowerCase())));
  return answer(hit.length===1?'project-reference-'+hit[0].i:'refs',hit.length+' historical project references'+(term?' matching '+term:'')+'.',hit.map(({x,i})=>[listOf(x.projectNumber,x.customer,x.description,x.year),'#project-reference-'+i]),'Catalogue entries do not establish a booking or payment.');
 }
 if(task||hasOwner&&!idMatches.length||/\bproposals?\b/.test(q)&&follow&&prev?.type==='owner'){
  if(subject?.type==='proposal'&&/\b(?:this|that|same|the) proposal\b/.test(q))return false;
  if(hasPayment||asksBooking&&!tracker&& !task||register)return false;
  const roster=trackerOwnerRoster;
  const full=roster.filter(n=>words(q,n));
  const ownerHints=full.length?full:roster.filter(n=>n.split(' ').some(token=>token.length>2&&words(q,token)));
  if(ownerHints.length>1)return ask('Which employee should I use?',ownerHints.map(n=>[n,'#'+trackerOwnerRoute(n)]));
  const chosen=ownerHints[0]||(follow&&prev?.type==='owner'?prev.name:'');
  const unassigned=/\b(?:unassigned|no owner|without (?:an )?owner)\b/.test(q);
  const depends=/\b(?:my|mine|me as owner|his|hers?|their)\b|\b\w+'s (?:tasks?|workload|proposals?)\b/.test(q)||/\b(?:tasks?|workload|proposals?) (?:for|of|assigned to|by) (?!all|this|the|project|today|tomorrow|yesterday|unassigned)\w/.test(q);
  if(!chosen&&!unassigned&&depends)return ask('Which owner should I use?',roster.map(n=>[n,'#'+trackerOwnerRoute(n)]));
  if(!chosen&&!task&&!unassigned)return answer('tracker','Tracker · select an owner to see their proposals and tasks.',roster.map(n=>[n,'#'+trackerOwnerRoute(n)]));
  const target=chosen?trackerOwnerRoute(chosen):'tracker', live=companyFYLive();
  const useFilters=route==='tracker'&&!chosen&&!unassigned&&live;
  const ownerMatches=n=>chosen?n===chosen:unassigned?!n:!useFilters||trackerOwnerMatches(n);
  const owners=trackerProposalOwners();
  const assigned=trackedProposals.filter(p=>ownerMatches(owners[p.id]));
  const status=/\b(?:done|finished|completed)\b/.test(q)?'done':/\ball tasks\b/.test(q)?'all':'open';
  const now=live?day():companyFYEnd(), overdue=/\b(?:overdue|late|past due)\b/.test(q);
  if(!live&&/\btoday\b/.test(q))return ask('Select the current FY to see tasks due today.');
  const rows=entries().flatMap(([id,{s:a}])=>(a.tasks||[]).map(t=>({t,a,id}))).filter(({t,a})=>{
   if(!ownerMatches(t.owner)||idMatches.length&&!same(a.project,idMatches[0]))return false;
   if(requested&&quarter(t.due,companyFY())!==requested-1)return false;
   if(!live&&![t.due,t.createdOn,t.completedOn].some(d=>companyFYHasDate(d)))return false;
   const done=live?t.done:companyFYOf(t.completedOn)&&t.completedOn<=now;
   if(!live&&(t.done&&!companyFYOf(t.completedOn)||t.createdOn&&t.createdOn>now)&&status!=='all')return false;
   if(status==='open'&&done||status==='done'&&!done)return false;
   if(overdue&&(!t.due||t.due>=now)||/\b(?:today|priorities)\b/.test(q)&&t.due!==now)return false;
   const pk=a.trackerProject||a.project||a.opp;
   return !useFilters||trackerProjectMatches(pk,a.opp)&&trackerSearchMatches(t.title,pk,a.opp,t.notes,t.owner);
  }).sort((a,b)=>String(a.t.due||'9999').localeCompare(b.t.due||'9999'));
  const title=listOf(chosen|| (unassigned?'Unassigned':'Team'),requested&&'Due in '+scopeFY+' Q'+requested,!live&&scopeFY+' at year end',overdue&&'Overdue',/\btoday\b/.test(q)&&'Due '+now,rows.length+' '+status+' tasks',live&&!task&&assigned.length+' assigned proposals');
  const data=!task&&live?assigned.map(p=>[listOf(p.opp,p.customer,p.status),'#'+proposalRoute(p)]):rows.map(({a,t})=>{
   const p=trackedProposals.find(p=>p.id===a.proposalId);
   return [listOf(p?.opp||a.opp||a.project,t.title,t.owner||'Unassigned',t.due?'Due '+t.due:'No due date'),p?'#'+proposalRoute(p):'#'+target];
  });
  return answer(target,title,data,useFilters?'Uses Tracker owner, project and search filters. Task status follows the question.':'',{type:'owner',name:chosen});
 }
 const quarterOnly=requested&&/^(?:(?:and|how about|what about|for|show me|in) )?(?:q(?:uarter)?\s*[1-4]|(?:first|second|third|fourth|this|current|last|previous) quarter)$/.test(q);
 const shortFigure=knownPrev&&prev.type==='fy'&&/^(?:sales |execution |posted )?(?:bookings?|invoicing|invoices?|receipts?)$/.test(q);
 const qt=requested||((follow||shortFigure)&&prev.type==='fy'&& !/\b(?:all|whole|year|annual|full|fy)\b/.test(q)?prev.qt:0);
 const scope=listOf(scopeFY,qt&&('Q'+qt+' ('+['Apr–Jun','Jul–Sep','Oct–Dec','Jan–Mar'][qt-1]+')'));
 // The reporting helper returns April–June as 0 and January–March as 3.
 const fyRows=kind=>companyFYRows(kind).filter(x=>!qt||quarter(x.date,companyFY())===qt-1);
 const inherited=knownPrev&&prev.type==='fy'&&quarterOnly?prev.kind:'';
 if(register){
  if(qt)return ask('The Sales Register is an FY view. Choose dated bookings or invoicing for '+scope+'.',[['Sales Register','#sales-register'],['Bookings','#book-q'+qt],['Invoicing','#exec-q'+qt]]);
  const sent=companyFYProposals(),issued=companyIssuedProposals(),observations=companyRows.sales||[];
  return answer('sales-register',scopeFY+' · '+sent.length+' sent proposals, '+issued.length+' issued in Workbench, '+observations.length+' register observations.',sent.map(p=>[listOf(p.opp,p.customer,p.revision),'#'+proposalRoute(p)]),'Repeated observations and revisions are not new bookings.');
 }
 if(overview&&!requested){
  const box=document.createElement('template');box.innerHTML=companyKpis();
  const facts=[...box.content.querySelectorAll('button.metric')].map(b=>[listOf(b.querySelector('small')?.textContent,b.querySelector('strong')?.textContent,b.querySelector('.company-metric-plan')?.textContent),'#'+b.dataset.route]);
  return answer('home',scopeFY+' · Overview',facts,'Reported balances and posted receipts use separate sources.');
 }

 const projectList=/\b(?:projects?|project list)\b/.test(q)&&!idMatches.length&&!hasPayment&&!explicitPO.length&&!/\b(?:this|that|same|which|by|for)\s+project\b/.test(q)&&!/\b(?:this|that|same|its)\b/.test(q);
 const hasReceipt=/\b(?:received|receipts?|collected|money in)\b/.test(q);
 const invoiceId=q.match(/\binvoice\s*(?:(?:ref(?:erence)?|no\.?|number)\s*)?[:#\-]?\s*((?!q[1-4]\b)(?=[a-z0-9/._-]*\d)[a-z0-9][a-z0-9/._-]*)\b/)?.[1];
 const standaloneInvoice=/\b(?:invoices?|invoicing|executed|invoiced)\b/.test(q)&&!/\b(?:overdue|past due|pending|unpaid|outstanding|balance|awaiting|yet|not|payments?|due|aging|ageing)\b/.test(q);
 const projectContext=follow && prev.type==='project' || /\b(?:this|that|same) project\b/.test(q) || hasPayment && /\b(?:it|its|this one|that one)\b/.test(q);
 const paymentInventory=[...oss,...booked.map(x=>x.a)];
 const parties=hasPayment?paymentInventory:inventory;
 let account=(hasPayment||asksBooking||projectList||hasProject||asksExec)?entities(q,parties):[];
 if(idMatches.length&&account.length){
  const exact=entities(q,parties.filter(x=>same(x.project,idMatches[0])));
  if(exact.length)account=exact;
 }
 if(!account.length&&hasPayment&&!idMatches.length&&!explicitPO.length&&!invoiceId){
  const named=unique(entities(q,inventory));
  if(named.length){
   const projects=unique(inventory.filter(x=>named.includes(x.customer)).map(x=>x.project));
   return ask('No exact payment account matches '+named.join(' or ')+'. '+(projects.length?'Which project should I use? '+projects.join(' or ')+'?':'Please give the project or PO number.'));
  }
  const raw=q.match(/\b(?:for|from|of|on)\s+#?([a-z]*\d[\w/-]*)\b/)?.[1];
  if(raw){
   const byNumber=paymentInventory.some(a=>same(a.project,raw)),byPO=paymentInventory.some(a=>poParts(a.po).some(p=>same(p,raw)));
   if(byNumber&&byPO)return ask('Do you mean project '+raw+' or PO '+raw+'?');
   if(byNumber)idMatches.push(raw);
   if(byPO)explicitPO.push(raw);
  }
 }
 const custFilter=account.length>0;
 const scopedFollow=knownPrev&&prev.type==='project'&&prev.kind&&quarterOnly;
 const lookup=!!(idMatches.length||explicitPO.length||invoiceId||custFilter||hasPayment&&projectContext||scopedFollow);
 if(!lookup&&projectList){
  const rows=fyRows('book');
  return answer('projects',scope+' · '+rows.length+' dated project bookings.',rows.map(r=>[listOf(projectLabel(r.a),r.date,amount(r.amount)),projectLink(r)]),
    rows.length?'Separate POs retain their own references.':'No individual dated PO bookings were recorded for this period. The dashboard may still contain reported activity.');
 }
 if(!lookup&&(inherited==='receipt'||hasReceipt&&!hasProject&&!/\b(?:from|by|customer|client)\b/.test(q))){
  const rows=fyRows('receipt');
  return answer('posted-receipts',scope+' · '+(rows.length?'Posted receipts '+amount(sum(rows.map(x=>x.amount)))+'.':'No dated receipts recorded.'),rows.map(r=>[listOf(r.a.customer,r.reference,r.date,amount(r.amount)),postedLink(r,'receipt')]),'Only dated receipts in this ledger.',{type:'fy',kind:'receipt',qt});
 }
 const pipeline=/\b(?:pipeline|open offers?)\b/.test(q);
 if(pipeline&&qt&&!/\b(?:bookings?|booked|orders?)\b/.test(q))return ask('Open offers are a current snapshot. Do you want the Sales Pipeline or dated bookings for '+scope+'?',[['Sales Pipeline','#sales'],['Bookings','#book-q'+qt]]);
 if(!lookup&&pipeline&&!qt&&!/\b(?:bookings?|booked|orders?)\b/.test(q)){
  const offers=companyFYLive()?companyLedger().filter(([,r])=>r.s.step===1):[];
  return answer('sales',scope+' · Sales Pipeline. '+(companyFYLive()?offers.length+' open offers.':'Historical open-offer status was not archived.'),offers.map(([id,{s:a}])=>[listOf(a.opp,a.customer,a.description),companyCardHref('flow',{record:id})]),'Booked value on the dashboard · '+amount(reportedBooking())+'.');
 }
 const needsInvoice=standaloneInvoice||asksExec&&!hasPayment;
 if(!lookup&&(!hasPayment||needsInvoice)&&(asksBooking||needsInvoice||requested||inherited)){
  const kind=inherited||(needsInvoice?'exec':asksBooking?'book':'');
  if(!kind)return ask('Which figure do you need for '+scope+'?',[['Sales booking','#book-q'+qt],['Execution invoicing','#exec-q'+qt],['Posted receipts','#posted-receipts']],{type:'fy',kind:'',qt});
  const isBooking=kind==='book', chart=isBooking?companyRows.booking:companyRows.execution;
  const value=field=>qt?chart[field]?.[qt-1]:cSum(chart[field]||[]);
  const rows=fyRows(kind).sort((a,b)=>b.date.localeCompare(a.date));
  const amountName=isBooking?'Sales booking':'Execution invoicing';
  const cutoff=companyRows.metadata?.reportedMonth;
  const basis=chart.local?'Workbench dated records':'Reported dashboard'+(cutoff?' through '+cutoff:'');
  const heading=scope+' · '+amountName+' · '+basis+'. Actual '+amount(value('actualPaise'))+'. Plan '+amount(value('planPaise'))+'.';
  const dated=isBooking?'dated PO bookings':'posted invoices';
  const details=rows.length?rows.length+' '+dated+' · '+amount(sum(rows.map(x=>x.amount)))+'.':'No '+dated+' found. Missing ledger entries do not mean zero sales.';
  const caution=qt===3&&!isBooking&&Number.isFinite(companyExecutionReportedQ3(chart))?' Unverified Q3 report through November · '+amount(companyExecutionReportedQ3(chart))+'.':'';
  const dest=qt?kind+'-q'+qt:(isBooking?'sales':(/\bposted invoices?\b/.test(q)?'posted-invoices':'projects'));
  return answer(dest,heading,rows.map(r=>[listOf(projectLabel(r.a),r.date,!isBooking&&r.reference,amount(r.amount)),isBooking?projectLink(r):postedLink(r,'invoice')]),details+caution+(chart.local?'':' Dashboard and ledger totals are not added together.'),{type:'fy',kind,qt});
 }
 const priorAccount=knownPrev&&prev.type==='project'&&(!lookup||!custFilter&&!idMatches.length&&!explicitPO.length);
 const contextID=priorAccount?prev.id:subject?.type==='project'?subject.number:null;
 const id=idMatches[0]||(!custFilter&&!explicitPO.length&&(projectContext||scopedFollow)?contextID:null);
 const names=custFilter?account:(!id&&!explicitPO.length&&priorAccount&&(projectContext||scopedFollow)?prev.names||[]:[]);
 const po=explicitPO.length?explicitPO:(priorAccount&&(projectContext||scopedFollow)?prev.po||[]:[]);
 if(!id&&!po.length&&!names.length&&!hasPayment&&!hasProject&&!invoiceId)return false;
 if(hasProject&&!id&&!names.length&&!po.length&&!hasPayment)return ask('Which project number should I open?',[['Projects','#projects'],['Historical references','#refs']]);
 if(!id&&!names.length&&!po.length&&!invoiceId&&hasPayment&&(/\b(?:customer|client|that project|this project|their|its|this account)\b|\b(?:does|do) (?!we |they )\w+ (?:owe|have)|\b(?!today|company|what)\w+'s (?:outstanding|dues?|pending|unpaid)\b/.test(q)||/\b(?:for|from|of|by|on|against)\s+(?!(?:the |our )?(?:all|recorded|the selected|this|company|us|fy|current|selected|posted|invoices?|unpaid|late|overdue|workbench|project list|q[1-4])\b)[\w-]+/.test(q))){
  return ask('Which customer, project number or PO should I check? I could not identify a unique account.',unique(oss.map(x=>x.customer)).slice(0,8).map(n=>[n,'#outstanding']));
 }
 if(names.length>1)return ask('Which customer should I check? '+names.join(' or ')+'?');
 const poMatch=x=>!po.length||po.some(v=>same(x.po,v)||poParts(x.po).some(p=>same(v,p)));
 const identity=x=>(!id||same(x.project,id))&&(!names.length||names.some(n=>same(n,x.customer)));
 const matches=x=>identity(x)&&poMatch(x);
 const selection=booked.filter(({a})=>matches(a)&&(!invoiceId||a.invoices.some(i=>same(i.id,invoiceId))));
 const imported=invoiceId?[]:oss.filter(matches);
 const physical=execution.filter(r=>identity(r)&&(!po.length||(r.poCandidates||[]).some(p=>po.some(v=>same(p,v)))));
 const verified=evidence.filter(r=>identity(r)&&(r.orders||[]).some(poMatch));
 const hasScope=!!(id||names.length||po.length||invoiceId);
 const title=listOf(id&&'Project '+id,names.join(', '),po.length&&'PO '+po.join(' / '),invoiceId&&'Invoice '+invoiceId);
 const nextCtx=hasScope?{type:'project',id,names,po,invoiceId,payment:hasPayment}:{};
 const related=refs.map((r,i)=>({r,i})).filter(({r})=>id&&same(id,r.projectNumber));
 if(hasScope&&!selection.length&&!imported.length&&!physical.length&&!verified.length){
  const choices=related.map(({r,i})=>[listOf(r.projectNumber,r.customer,r.description),'#project-reference-'+i]);
  return ask('No matching '+(hasPayment?'payment ':'')+'record for '+title+' in this Workbench view.'+(related.length?' Only historical references were found.':''),choices);
 }
 if(id){
  const parties=unique([...imported.map(x=>x.customer),...selection.map(x=>x.a.customer)]);
  if(parties.length>1&&!names.length&&!po.length)return ask('Project '+id+' matches more than one customer. Which one? '+parties.join(' or ')+'?');
  if(chat)chat.lastLocalProject=String(id);
  if(projectSubject&&setChatSubject)setChatSubject(projectSubject(id,parties[0]||''));
 }
 const rows=[];
 // A dated transaction question about one customer or project must use the
 // same posting dates as the company chart, never the all-time PO balance.
 const periodKind=scopedFollow?prev.kind:hasReceipt?'receipt':needsInvoice?'exec':asksBooking&&!hasPayment?'book':'';
 if(hasScope&&(qt||fy)&&periodKind){
  const dated=fyRows(periodKind).filter(r=>matches(r.a)&&(!invoiceId||same(invoiceId,periodKind==='receipt'?r.q.invoice:r.reference)));
  const kind=periodKind==='receipt'?'receipt':'invoice';
  const names={receipt:'posted receipts',book:'dated PO bookings',exec:'posted invoices'};
  const dest=periodKind==='receipt'?'posted-receipts':qt?periodKind+'-q'+qt:periodKind==='book'?'projects':'posted-invoices';
  const summary=dated.length?dated.length+' '+names[periodKind]+' · '+amount(sum(dated.map(r=>r.amount))):'No '+names[periodKind]+' found';
  return answer(dest,listOf(title,scope,summary)+'.',dated.map(r=>[listOf(projectLabel(r.a),r.date,periodKind!=='book'&&r.reference,amount(r.amount)),periodKind==='book'?projectLink(r):postedLink(r,kind)]),'Only dated ledger entries are included. Missing entries do not establish a zero balance.',{...nextCtx,kind:periodKind});
 }
 if(requested&&hasPayment)return ask('Outstanding and overdue balances are snapshots. Which dated figure should I check for '+scope+'?',[['Posted invoices','#exec-q'+qt],['Posted receipts','#posted-receipts']]);
 if(hasScope&&!hasPayment){
  for(const {id:key,a} of selection)rows.push([listOf(projectLabel(a),a.description,a.owner&&'Owner '+a.owner,a.bookingDate,amount(a.booked),a.executionStage||a.executionStatus||'Physical progress not supplied'),projectLink({id:key})]);
  for(const r of verified){
   for(const o of r.orders.filter(poMatch))rows.push([listOf('PO evidence',r.customer,o.po,o.date,o.scope,'Basic '+amount(o.basicMinor,o.currency),'Tax '+amount(o.taxMinor,o.currency)),companyCardHref('verified-po-documents',{project:r.project})]);
  }
  for(const x of physical.filter(r=>!r.id&&r.sourceRow!=null)){
   const values=(x.actualPaise||[]).flatMap((v,i)=>Number.isFinite(v)&&(!qt||qt===i+1)?['Q'+(i+1)+' '+amount(v)]:[]);
   rows.push([listOf('Execution report',projectLabel(x),x.scope,...values),companySourceHref('execution',x,'projects')]);
  }
  for(const r of imported)rows.push([listOf('OSS reference',projectLabel(r),r.scope,r.owner&&'Reported owner '+r.owner,'Reported pending '+amount(r.pendingPaise)),companySourceHref('balance',r,'projects')]);
  let dest='projects';
  if(!selection.length&&rows.length===1)dest=rows[0][1].slice(1);
  if(verified.length===1&&/\b(?:po|purchase order|documents?)\b/.test(q))dest=companyCardHref('verified-po-documents',{project:verified[0].project}).slice(1);
  return answer(dest,title+' · '+selection.length+' matching booked Workbench records.',rows,'Source reports do not establish physical progress or payment.',nextCtx);
 }
 const late=/\b(?:overdue|over due|past due|aging|ageing)\b/.test(q);
 const asOf=day(),entriesOnly=companyFYLive()?selection:[];
 const ledger=entriesOnly.flatMap(({id,a})=>a.invoices.filter(i=>!invoiceId||same(i.id,invoiceId)).map(i=>({id,a,i})));
 const due=companyFYLive()?amountDueRows().filter(r=>matches(r.a)&&(!invoiceId||same(r.i.id,invoiceId))):[];
 const missing=due.filter(r=>!r.i.due);
 const overdue=due.filter(r=>r.i.due&&r.i.due<asOf);
 const recorded=hasScope?cSum(imported.map(r=>r.pendingPaise)):companyPaymentTotal();
 const combined=imported.some(isShared);
 const partial=imported.some(r=>!Number.isFinite(r.pendingPaise));
 const notes=[];
 if(!invoiceId){
  notes.push((po.length&&combined?'Reported shared balance':'Reported outstanding')+' · '+amount(recorded)+(partial?' (some rows lack amounts)':'')+'.');
  if(combined)notes.push('A source row spans multiple POs. Counted once, with no per-PO allocation.');
  for(const r of imported)rows.push([listOf(projectLabel(r),r.scope,'Reported '+amount(r.pendingPaise),isShared(r)&&'shared amount','OSS row '+r.sourceRow),companySourceHref('balance',r,'outstanding')]);
 }
 if(companyFYLive()){
  if(!ledger.length)notes.push('No posted invoices in this ledger. Unpaid and overdue amounts are unknown.');
  else{
   notes.push('Unpaid on posted invoices '+amount(due.length?sum(due.map(x=>x.v)):0)+'. Overdue as of '+asOf+' · '+amount(overdue.length?sum(overdue.map(x=>x.v)):0)+'.');
   if(missing.length)notes.push(missing.length+' open invoices lack a due date and are excluded from overdue.');
   for(const r of late?overdue:due)rows.push([listOf(projectLabel(r.a),r.i.id,'Unpaid '+amount(r.v),r.i.due?'Due '+r.i.due:'Due date missing'),companyLedgerHref(r.id,'invoice',r.i.id,'outstanding')]);
  }
  if(!invoiceId&&(hasScope||/\b(?:uninvoiced|unbilled|to invoice|yet to|not invoiced)\b/.test(q))){
   for(const {a,id:record} of entriesOnly){
    const billed=a.invoices.length?sum(a.invoices.map(i=>i.amount)):0;
    const open=Number.isSafeInteger(a.booked)&&billed!==null?a.booked-billed:null;
    rows.push([listOf(projectLabel(a),'Still to invoice '+amount(open),'Posted '+(a.invoices.length?amount(billed):'none'),'Receipts '+amount(sum(a.receipts.map(x=>x.amount)))),projectLink({id:record})]);
   }
   if(!entriesOnly.length)notes.push('No booked PO ledger to establish uninvoiced value.');
  }
 }else notes.push('Current invoice aging is unavailable for historical FY views.');
 if(hasReceipt&&hasScope){
  const receipts=fyRows('receipt').filter(r=>matches(r.a)&&(!invoiceId||same(invoiceId,r.q.invoice)));
  notes.push(scope+' posted receipts · '+amount(sum(receipts.map(x=>x.amount)))+'.');
 }
 const dest=hasScope&&rows.length===1&&!rows[0][1].startsWith('#projectflow')?rows[0][1].slice(1):late?'overdue':'outstanding';
 return answer(dest,listOf(title||scope,'Payments')+'. '+notes.join(' '),rows,'OSS is a reported snapshot. It is separate from posted invoices, receipts and due dates.',nextCtx);
};
})();
