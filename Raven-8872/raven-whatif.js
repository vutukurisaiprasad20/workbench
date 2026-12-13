(() => {
'use strict';
const names=['manualOpex','autoOpex','capex','annualTonnes'];
const captions={manualOpex:'Manual annual cost (INR)',autoOpex:'Automatic annual cost (INR)',capex:'Investment (INR)',annualTonnes:'Same annual tonnes'};
const max=1e12;
function valid(x){
 return !!x && names.every(k=>typeof x[k]==='number' && Number.isFinite(x[k]) && x[k] <= max && x[k]>=0)
   && x.capex>=1 && x.annualTonnes>=1;
}
function compare(x,change=10,horizon=5){
 if(!valid(x)||![5,10,15,20,30].includes(change)||![3,5,7,10].includes(horizon))return null;
 const f=change/100;
 const saves=x.manualOpex-x.autoOpex;
 const payback=(m,a,c)=>m>a?c/(m-a):null;
 return {
   savings:saves, roi:100*saves/x.capex, payback:payback(x.manualOpex,x.autoOpex,x.capex),
   manualPerTonne:x.manualOpex/x.annualTonnes, autoPerTonne:x.autoOpex/x.annualTonnes,
   manualTotal:horizon*x.manualOpex,autoTotal:x.capex+horizon*x.autoOpex,
   sensitivity:[
    ['Manual annual cost falls '+change+'%',payback(x.manualOpex*(1-f),x.autoOpex,x.capex)],
    ['Automatic annual cost rises '+change+'%',payback(x.manualOpex,x.autoOpex*(1+f),x.capex)],
    ['Investment rises '+change+'%',payback(x.manualOpex,x.autoOpex,x.capex*(1+f))]
   ]
 };
}
if(typeof module!=='undefined'&&module.exports){module.exports={compare,valid};return;}
if(!isLocalWorkbench8872||sandboxTest)return;
const el=(tag,text)=>{const e=document.createElement(tag);if(text!==undefined)e.textContent=text;return e;};
const btn=(text,id)=>{const b=el('button',text);b.type='button';if(id)b.id=id;return b;};
const fmt=new Intl.NumberFormat('en-IN',{maximumFractionDigits:2});
const amount=n=>n==null?'Not reached':fmt.format(n);
function install(){
 const host=document.getElementById('acmei-assistant'),anchor=host?.querySelector('form');
 if(!anchor||document.getElementById('raven-whatif-launch'))return !!document.getElementById('raven-whatif-launch');
 const make=(tag,text,cls)=>{const e=el(tag,text);if(cls)e.className=cls;return e;};
 const launch=btn('What-if comparison','raven-whatif-launch');
 launch.setAttribute('aria-haspopup','dialog');anchor.before(launch);
 const d=el('dialog');d.id='raven-whatif';d.setAttribute('aria-labelledby','raven-whatif-title');
 const style=el('style');style.textContent='#raven-whatif{width:min(66rem,calc(100vw - 1.1rem));max-width:calc(100vw - 1.1rem);max-height:calc(100dvh - 1.1rem);overflow:auto;padding:0;border-radius:1rem;border:1px solid var(--line);background:var(--paper,Canvas);color:var(--ink,CanvasText);box-shadow:0 24px 64px #0003}#raven-whatif::backdrop{background:#0c17387a}#raven-whatif [hidden]{display:none!important}#raven-whatif .wo-head{padding:.8rem 1.1rem;background:var(--panel,var(--paper,Canvas));border-bottom:1px solid var(--line);position:sticky;top:0;z-index:2}#raven-whatif .wo-top{display:flex;align-items:center;justify-content:space-between;gap:.65rem}#raven-whatif .wo-top h2,#raven-whatif h3{margin:.2rem 0 .5rem}#raven-whatif .wo-kicker,#raven-whatif .wo-meta{font-size:.83rem;color:var(--sub,GrayText);margin:.15rem 0 .4rem}#raven-whatif .wo-shell{display:grid;grid-template-columns:minmax(14rem,1fr) minmax(0,1.35fr);gap:.9rem;padding:1rem}#raven-whatif .wo-box,#raven-whatif .wo-card{border:1px solid var(--line);border-radius:.72rem;padding:.75rem;min-width:0;background:var(--panel,var(--paper,Canvas))}#raven-whatif .wo-box{margin:0 0 .7rem}#raven-whatif .wo-grid,#raven-whatif .wo-kpis{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:.55rem}#raven-whatif .wo-kpis{grid-template-columns:repeat(3,minmax(0,1fr));margin-bottom:.7rem}#raven-whatif .wo-card strong{display:block;font-size:clamp(1rem,2.3vw,1.36rem);overflow-wrap:anywhere;margin-top:.2rem}#raven-whatif .wo-field{display:grid;gap:.25rem;margin:.5rem 0}#raven-whatif .wo-field input,#raven-whatif .wo-field select{box-sizing:border-box;width:100%;min-width:0}#raven-whatif .wo-actions{display:flex;flex-wrap:wrap;gap:.45rem;margin:.5rem 0}#raven-whatif table{font-variant-numeric:tabular-nums;font-size:.88rem}#raven-whatif td,#raven-whatif th{padding:.35rem .42rem;white-space:normal}#raven-whatif .wo-review{border:1px solid var(--line);border-radius:.72rem;padding:.75rem;margin-top:.65rem}#raven-whatif .wo-review[data-state=complete]{border-color:#3a8c71}#raven-whatif .wo-review[data-state=error]{border-color:#b87049}#raven-whatif .wo-review p{margin:.35rem 0}#raven-whatif .wo-consent{display:flex;align-items:center;gap:.45rem;margin:.55rem 0;font-weight:600}#raven-whatif .wo-consent input{width:1rem;height:1rem;flex:0 0 1rem;margin:0}#raven-whatif .wo-guide{padding:.55rem .65rem;border-inline-start:3px solid var(--accent,#486e9d);margin:.5rem 0}#raven-whatif #raven-whatif-review-result{scroll-margin-top:6.4rem}#raven-whatif .wo-report{overflow:auto}#raven-whatif .wo-status{font-size:.83rem;font-weight:625;margin:.25rem 0 0} @media(max-width:750px){#raven-whatif .wo-shell{grid-template-columns:1fr;padding:.7rem}#raven-whatif .wo-head{padding:.65rem .8rem}}@media(max-width:430px){#raven-whatif .wo-kpis{grid-template-columns:1fr}#raven-whatif .wo-grid{grid-template-columns:1fr}}';
 document.head.append(style);
 const header=make('header',undefined,'wo-head'),upper=make('div',undefined,'wo-top'),intro=el('div');
 const heading=el('h2','P306 what-if comparison');heading.id='raven-whatif-title';
 intro.append(heading);
 const close=btn('Close comparison');upper.append(intro,close);
 const status=make('p','Ready for inputs','wo-status');status.setAttribute('role','status');
 header.append(upper,status);
 const shell=make('div',undefined,'wo-shell'),left=el('section'),right=el('section');shell.append(left,right);
 const scenario=make('div',undefined,'wo-box'),saved=el('select'),load=btn('Use saved scenario locally'),manual=btn('Start hypothetical inputs'),demo=btn('Fill synthetic example');
 saved.setAttribute('aria-label','Saved Technical scenario');const savedRow=make('div',undefined,'wo-field');savedRow.append(saved,load);
 const modes=make('div',undefined,'wo-actions');modes.append(manual,demo);
 const provenance=make('p',undefined,'wo-meta');provenance.setAttribute('role','status');
 scenario.append(el('h3','Scenario source'),savedRow,modes,provenance);left.append(scenario);
 const inputPanel=make('section',undefined,'wo-box'),fields=make('div',undefined,'wo-grid');
 const hints={manualOpex:'Comparable annual labour, consumables and maintenance.',autoOpex:'Use the same volume and cost boundary as manual.',capex:'Total upfront investment for the automatic option.',annualTonnes:'Common annual tonnage for both options.'};
 const nodes={};
 for(const k of names){
  const label=make('label',captions[k],'wo-field'), n=el('input');n.id='raven-whatif-'+k;n.type='number';n.step='any';n.min=['capex','annualTonnes'].includes(k)?'1':'0';n.max=String(max);n.inputMode='decimal';n.placeholder=k==='annualTonnes'?'e.g. 12000':'Enter amount';
  label.htmlFor=n.id;label.append(n,make('small',hints[k],'wo-meta'));fields.append(label);nodes[k]=n;
 }
 const knobs=make('div',undefined,'wo-grid');
 const select=(label,values,sel)=>{const labelNode=make('label',label,'wo-field');const s=el('select');for(const [v,t] of values)s.append(new Option(t,v));s.value=sel;labelNode.append(s);knobs.append(labelNode);return s;};
 const stress=select('Sensitivity change',[['5','5%'],['10','10%'],['15','15%'],['20','20%'],['30','30%']],'10');
 const horizon=select('Comparison horizon',[['3','3 years'],['5','5 years'],['7','7 years'],['10','10 years']],'5');
 const calc=btn('Compare locally');calc.className='primary';
 const builder=make('details',undefined,'wo-box');
 builder.append(el('summary','Build annual costs from line items'),make('p','Enter annual INR for the categories you want to include. Blank lines are excluded. Only the resulting totals can be sent for review.','wo-meta'));
 const buildGrid=make('div',undefined,'wo-grid'), costFields={manualOpex:[],autoOpex:[]};
 for(const [kind,title] of [['manualOpex','Manual'],['autoOpex','Automatic']]){
  const col=el('section');col.append(el('h3',title));
  for(const category of ['Labour','Consumables','Energy and utilities','Maintenance','Other annual costs']){
   const field=make('label',category+' (INR/year)','wo-field'),n=el('input');n.type='number';n.min='0';n.step='any';n.inputMode='decimal';
   field.append(n);col.append(field);costFields[kind].push(n);
  }buildGrid.append(col);
 }
 const useTotals=btn('Use these annual totals'),costStatus=make('p',undefined,'wo-meta');costStatus.setAttribute('role','status');
 useTotals.onclick=()=>{
  if(source!=='hypothetical'){costStatus.textContent='Switch to hypothetical inputs to edit the saved totals.';return;}
  const totals={};
  for(const [kind,inputs] of Object.entries(costFields)){
   if(inputs.some(n=>n.validity.badInput)||inputs.every(n=>n.value==='')){costStatus.textContent='Enter at least one cost for each option.';return;}
   const values=inputs.filter(n=>n.value!=='').map(n=>Number(n.value));
   if(values.some(v=>!Number.isFinite(v)||v<0)){costStatus.textContent='Enter non-negative annual costs.';return;}
   totals[kind]=values.reduce((a,b)=>a+b,0);
   if(totals[kind]>max){costStatus.textContent='The total is above the input limit.';return;}
  }
  for(const [kind,value] of Object.entries(totals))nodes[kind].value=value;
  reset();costStatus.textContent='Annual totals applied. Blank lines are excluded.';
 };
 builder.append(buildGrid,useTotals,costStatus);
 inputPanel.append(el('h3','Comparable assumptions'),fields,builder,knobs,make('p','Sensitivity and horizon controls stay on this device.','wo-meta'),calc);left.append(inputPanel);
 left.append(make('p','Internal comparison only. It does not change P306 or save a scenario.','wo-meta'));
 const result=el('section');result.setAttribute('aria-live','polite');
 const review=make('section',undefined,'wo-review');review.id='raven-whatif-review-result';review.tabIndex=-1;review.hidden=true;
 const reviewTitle=el('h3','OpenAI review'),state=make('p',undefined,'wo-meta'),advice=el('p');
 advice.setAttribute('role','status');review.append(reviewTitle,state,advice);
 const approval=make('section',undefined,'wo-box');approval.hidden=true;
 const description=make('p','Optional: ask OpenAI which assumption to validate. Only the four displayed hypothetical values are shared. OpenAI’s reference stress case is 10%.','wo-meta');
 const disclosure=el('details');disclosure.open=true;disclosure.append(el('summary','Hypothetical inputs for review'));const payload=el('dl');disclosure.append(payload);
 const check=el('input');check.type='checkbox';check.id='raven-whatif-approval';
 const consent=make('label',undefined,'wo-consent');consent.htmlFor=check.id;consent.append(check,document.createTextNode('These values are hypothetical. I approve one paid OpenAI call for an independent review of assumptions.'));
 const send=btn('Approve and run OpenAI review');
 approval.append(el('h3','Optional AI review'),description,disclosure,consent,send);
 right.append(result,review,approval);d.append(header,shell);document.body.append(d);
 const rupee=n=>n==null?'Not reached':(n<0?'−₹':'₹')+amount(Math.abs(n));
 const years=n=>n==null?'Not reached':amount(n)+' years';
 let source='hypothetical',ready=null,busy=false,epoch=0,loaded=null;
 const reviews=new Map(), attempted=new Set();
 function clearReview(){review.hidden=true;review.removeAttribute('data-state');advice.textContent='';state.textContent='';}
 function setStatus(text){status.textContent=text;}
 function reset(){
  epoch++;ready=null;check.checked=false;send.disabled=true;approval.hidden=true;clearReview();
  result.replaceChildren(make('div','Enter the comparable assumptions, then select Compare locally.','wo-box'));
  setStatus('Ready for inputs');
 }
 function setValues(vals){for(const k of names)nodes[k].value=vals?.[k]??'';reset();}
 function setSource(kind,text){
  loaded=null;source=kind;provenance.textContent=text;
  for(const k of names)nodes[k].readOnly=kind==='saved';
  for(const n of builder.querySelectorAll('input'))n.value='';
  costStatus.textContent='';builder.hidden=kind==='saved';
 }
 function refresh(){
  const library=window.ravenTechnicalRoi;
  const items=typeof library?.list==='function'?library.list():[];
  saved.replaceChildren(new Option('Choose saved scenario',''));
  for(const item of Array.isArray(items)?items:[])saved.append(new Option(item.name,item.id));
  load.disabled=true;saved.disabled=saved.options.length<2;
 }
 saved.onchange=()=>{load.disabled=!saved.value;};
 launch.onclick=()=>{if(!d.open){refresh();d.showModal();}};
 d.addEventListener('close',()=>{check.checked=false;send.disabled=true;});
 close.onclick=()=>d.close();
 load.onclick=()=>{
  const s=window.ravenTechnicalRoi?.get?.(saved.value);
  if(!s||!valid(s)){setSource('saved','Incomplete saved inputs. Select a complete study or start a hypothetical case.');setValues(null);return;}
  setSource('saved','Saved Technical scenario · '+s.name+' · v'+s.version+' · local comparison only');loaded={id:saved.value,values:JSON.stringify(s)};setValues(s);
 };
 manual.onclick=()=>{setSource('hypothetical','Hypothetical mode. Do not enter customer or proposal figures for OpenAI review.');setValues(null);};
 demo.onclick=()=>{setSource('hypothetical','Synthetic example only. These are not P306 project figures.');setValues({manualOpex:2400000,autoOpex:1200000,capex:3000000,annualTonnes:12000});};
 for(const n of Object.values(nodes))n.addEventListener('input',reset);
 function reportTable(head,rows,label){
  const wrap=make('div',undefined,'wo-report'),t=el('table');t.setAttribute('aria-label',label);
  const thd=el('thead'),tr=el('tr');for(const x of head){const th=el('th',x);th.scope='col';tr.append(th);}thd.append(tr);
  const body=el('tbody');for(const row of rows){const tr=el('tr');for(const [i,x] of row.entries()){const e=el(i?'td':'th',x);if(!i)e.scope='row';tr.append(e);}body.append(tr);}t.append(thd,body);wrap.append(t);return wrap;
 }
 function showReview(kind,text,jump){
  review.hidden=false;review.dataset.state=kind;
  state.textContent=kind==='complete'?'Review complete':kind==='pending'?'Waiting for OpenAI':'Review unavailable';
  advice.textContent=text;
  setStatus(kind==='complete'?'OpenAI review complete · local result unchanged':kind==='pending'?'OpenAI review in progress':'OpenAI review unavailable · local result still ready');
  if(jump&&d.open){review.focus({preventScroll:true});review.scrollIntoView({block:'nearest'});}
 }
 function compareNow(){
  if(busy)return;
  reset();
  if(source==='saved'&&(!loaded||JSON.stringify(window.ravenTechnicalRoi?.get?.(loaded.id))!==loaded.values)){
   setValues(null);setStatus('Saved inputs changed or are unavailable. Reload the exact study.');return;
  }
  const change=Number(stress.value),h=Number(horizon.value);
  const v=Object.fromEntries(names.map(k=>[k,nodes[k].value.trim()===''?NaN:Number(nodes[k].value)])),c=compare(v,change,h);
  if(!c){result.replaceChildren(make('div','Enter all four inputs. Costs may be zero; investment and annual tonnes must be at least one.','wo-box'));return;}
  const cases=c.sensitivity.map(([name,years])=>({name,years}));
  const delta=y=>c.payback==null||y==null?'—':(y-c.payback>=0?'+':'')+amount(y-c.payback)+' yr';
  const score=x=>x.years==null?Infinity:x.years;
  const worst=cases.reduce((a,b)=>score(b)>score(a)?b:a);
  const kpis=make('div',undefined,'wo-kpis');
  for(const [label,value] of [['Annual savings',rupee(c.savings)],['Simple annual ROI',amount(c.roi)+'%'],['Simple payback',years(c.payback)]]){
   const card=make('div',undefined,'wo-card');card.append(make('small',label,'wo-meta'),el('strong',value));kpis.append(card);
  }
  const overview=make('section',undefined,'wo-box');
  overview.append(el('h3','Local comparison'),kpis,reportTable(['Measure','Manual','Automatic'],[
   ['Annual operating cost',rupee(v.manualOpex),rupee(v.autoOpex)],
   ['Operating cost / tonne',rupee(c.manualPerTonne),rupee(c.autoPerTonne)],
   ['Upfront investment','Baseline',rupee(v.capex)],
   [h+'-year cumulative cost',rupee(c.manualTotal),rupee(c.autoTotal)]
  ],'Manual and automatic cost comparison'),make('p','Net savings over '+h+' years: '+rupee(h*c.savings-v.capex)+'. Undiscounted, before financing or tax.','wo-meta'));
  const sensitivity=make('section',undefined,'wo-box');
  sensitivity.append(el('h3','Payback sensitivity · '+change+'%'),reportTable(['Change one assumption','Payback','Vs base'],cases.map(x=>[x.name,years(x.years),delta(x.years)]),'Payback sensitivity'),
    make('p',c.payback==null?'Base case has no positive annual savings; simple payback is not reached.':('Largest downside tested: '+worst.name.toLowerCase()+'. '+(worst.years==null?'Payback is not reached.':'Payback becomes '+years(worst.years)+' ('+delta(worst.years)+').')),'wo-guide'));
  result.replaceChildren(overview,sensitivity);setStatus('Local comparison complete · no credits used');
  if(source==='hypothetical'){
   const key=JSON.stringify(v);ready={v,key};
   payload.replaceChildren();for(const k of names)payload.append(el('dt',captions[k]),el('dd',String(v[k])));
   approval.hidden=false;
   if(reviews.has(key)){approval.hidden=true;showReview('complete',reviews.get(key),false);}
   else if(attempted.has(key)){approval.hidden=true;showReview('error','This input set was already submitted in this window. There was no automatic retry.',false);}
  }
 }
 calc.onclick=compareNow;stress.onchange=horizon.onchange=()=>{if(result.querySelector('table'))compareNow();};
 check.onchange=()=>{send.disabled=!ready||!check.checked||busy;};
 send.onclick=async()=>{
  if(!ready||!check.checked||busy||source!=='hypothetical')return;
  if(names.some(k=>nodes[k].value===''||Number(nodes[k].value)!==ready.v[k])){reset();setStatus('Inputs changed. Compare again before review.');return;}
  const {v,key}=ready,version=epoch;
  attempted.add(key);ready=null;check.checked=false;send.disabled=true;busy=true;
  const controls=[...left.querySelectorAll('input,button,select')].filter(n=>!n.disabled);
  controls.forEach(n=>n.disabled=true);
  approval.hidden=true;
  showReview('pending','Sending the four approved hypothetical numbers. Your local comparison remains visible.',true);
  try{
   const r=await fetch('/raven/whatif-review',{method:'POST',credentials:'omit',cache:'no-store',redirect:'error',signal:AbortSignal.timeout(30000),
    headers:{'Content-Type':'application/json','X-Workbench-WhatIf':'hypothetical-review-v1'},
    body:JSON.stringify({confirmed:true,inputs:v})});
   const x=await r.json();
   if(r.ok&&typeof x.advice==='string'&&x.advice.trim()){
    reviews.set(key,x.advice.trim());if(version===epoch){approval.hidden=true;showReview('complete',x.advice.trim(),true);}
   }else{
    if(r.status===503)attempted.delete(key);
    if(version===epoch){approval.hidden=true;showReview('error',typeof x.error==='string'?x.error:'OpenAI did not return a review. The local comparison is unchanged.',true);}
   }
  }catch{if(version===epoch){approval.hidden=true;showReview('error','The review could not be verified. Raven did not retry it. Your local results are still available.',true);}}
  finally{busy=false;controls.forEach(n=>n.disabled=false);load.disabled=!saved.value;}
 };
 manual.onclick();
 return true;
}

if(!install()){
 const m=new MutationObserver(()=>{if(install())m.disconnect();});
 m.observe(document.documentElement,{subtree:true,childList:true});setTimeout(()=>m.disconnect(),5000);
}
})();
