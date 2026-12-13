(() => {
'use strict';
if (!isLocalWorkbench8872 || sandboxTest) return;
const key='acmei-technical-v1', uid=()=>crypto.randomUUID(), E=v=>esc(String(v??'')), clone=structuredClone;
const routes=['engineering','costing','roi','drawings'];
const offers=['offer-calculations','offer-technical','offer-commercial'];
const labels={equipment:'Equipment',activity:'Activity',modules:'Modules'};
const numbers={cycleSeconds:'Verified cycle (s)',annualTonnes:'Annual tonnes',coilTonnes:'Mean coil (t)',manualOpex:'Existing annual cost (INR)',autoOpex:'Proposed annual cost (INR)',capex:'Investment (INR)'};
const types=['assets','steps','parts','costs','files'];
const read=()=>localStorage.getItem(key);
let previous=read(), db=previous?JSON.parse(previous):{library:[],scenarios:[],active:''};
let tab='equipment', note='', dirty=false;
const current=()=>db.scenarios.find(z=>z.id===db.active);
const num=(x,min=0)=>String(x??'').trim()!=='' && Number.isFinite(+x)&&+x>=min?+x:null;
const pos=x=>num(x)>0?+x:null;
const fmt=x=>Number.isFinite(x)?new Intl.NumberFormat('en-IN',{maximumFractionDigits:3}).format(x):'Pending';
const txt=(x)=>String(x??'').trim();
const btn=(label,act,arg='',primary=false)=>'<button type="button" class="'+(primary?'primary':'secondary')+'" data-next="'+act+'" data-arg="'+E(arg)+'">'+E(label)+'</button>';
const opts=(arr,v,empty='Choose…')=>'<option value="">'+E(empty)+'</option>'+arr.map(([k,n])=>'<option value="'+E(k)+'" '+(String(k)===String(v)?'selected':'')+'>'+E(n)+'</option>').join('');
const fld=(o,k,l,type='text',extra='')=>'<label>'+E(l)+(Array.isArray(type)?'<select data-k="'+k+'">'+opts(type,o[k])+'</select>':'<input data-k="'+k+'" type="'+type+'" '+(type==='number'?'min="0" step="any" ':'')+'maxlength="300" value="'+E(o[k])+'" '+extra+'>')+'</label>';
const grid=s=>'<div class="nx-grid">'+s+'</div>';
const row=s=>'<div class="nx-row">'+s+'</div>';
const panel=(title,html)=>'<section class="panel nx-panel"><h2>'+E(title)+'</h2>'+html+'</section>';
const metrics=arr=>'<div class="nx-metrics">'+arr.map(([k,v])=>'<div><small>'+E(k)+'</small><strong>'+E(v)+'</strong></div>').join('')+'</div>';
function flash(text){note=text;const n=$('nx-message');if(n)n.textContent=text;else show(text);}
function save(message='Saved on this device.'){
 if(read()!==previous){flash('A different tab saved changes. Reload before editing.');return false;}
 const next=JSON.stringify(db);
 try{localStorage.setItem(key,next);previous=next;dirty=false;flash(message);return true;}
 catch{flash('Storage full. Keep this page open and export your work.');return false;}
}
function mark(z){if(!dirty)z.version++;dirty=true;z.updated=new Date().toISOString();}
function download(data,name,mime='application/json'){
 const a=document.createElement('a'),u=URL.createObjectURL(data instanceof Blob?data:new Blob([data],{type:mime}));
 a.href=u;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(u),30000);
}
function calc(z){
 const stages=new Map(), ids=new Set(), errors=[];
 for(const x of z.steps){
  const sec=num(x.seconds), stage=txt(x.stage).toLowerCase(), occurrence=txt(x.tag).toLowerCase();
  const host=z.assets.find(a=>a.id===x.host);
  if(!occurrence||ids.has(occurrence)||!stage||sec==null||!txt(x.source)||(!host&&x.host!=='manual')|| (host&&!txt(host.tag)))errors.push('Check activity ID, performer, time, stage and evidence.');
  ids.add(occurrence);
  if(!stages.has(stage))stages.set(stage,{max:0,hosts:new Set()});
  const a=stages.get(stage);
  if(host&&a.hosts.has(host.id))errors.push('One machine has parallel operations. Check the stage grouping.');
  a.hosts.add(x.host);a.max=Math.max(a.max,sec??0);
 }
 const elapsed=stages.size&&!errors.length?[...stages.values()].reduce((t,b)=>t+b.max,0):null;
 const tags=z.assets.map(a=>txt(a.tag).toLowerCase());
 const distinct=tags.every(Boolean)&&new Set(tags).size===tags.length;
 if(z.parts.some(p=>!p.host||!txt(p.position)))errors.push('Check module host and position.');
 if(!distinct)errors.push('Assign a unique installation ID to every machine.');
 const connected=z.assets.length&&distinct&&z.assets.every(x=>num(x.kw)!=null&&txt(x.source))?z.assets.reduce((t,x)=>t+Number(x.kw),0):null;
 const currency=txt(z.currency).toUpperCase(), priced=new Set();
 let sum=0,covered=0;
 const lines=z.costs.map(x=>{
  const qty=pos(x.qty),rate=num(x.rate), id=txt(x.tag).toLowerCase();
  if(!id||!txt(x.scope)||!txt(x.source)||!x.date||!txt(x.unit)||!(/^[A-Z]{3}$/.test(currency))||!qty||rate==null)return null;
  if(z.costs.filter(c=>txt(c.tag).toLowerCase()===id).length!==1)return null;
  if(x.host&&!z.assets.some(a=>a.id===x.host))return null;
  if(x.host&&z.costs.filter(c=>c.host===x.host).length!==1)return null;
  if(x.host&&qty!==1)return null;
  if(x.host)priced.add(x.host);
  const value=qty*rate;
  sum+=value;covered++;return value;
 });
 const uncovered=z.assets.filter(a=>!priced.has(a.id));
 const known=covered?sum:null;
 const complete=covered===lines.length&&covered>0&&!uncovered.length&&distinct&&Number.isFinite(sum);
 const values={},valid=!!(txt(z.basis)&&txt(z.source)&&pos(z.annualTonnes));
 for(const k of Object.keys(numbers))values[k]=['annualTonnes','coilTonnes','cycleSeconds','capex'].includes(k)?pos(z[k]):num(z[k]);
 if(z.mode==='detail'){
  for(const [k,prefix] of [['manualOpex','old'],['autoOpex','new']]){
   const a=['hours','wage','kwh','tariff','material','maintenance','other'].map(n=>num(z[prefix+n]));
   values[k]=a.includes(null)?null:a[0]*a[1]+a[2]*a[3]+a[4]+a[5]+a[6];
  }
 }
 const {manualOpex:m,autoOpex:a,annualTonnes:t,coilTonnes:w,capex:c,cycleSeconds:b}=values;
 const delta=valid&&m!=null&&a!=null?m-a:null;
 return {lines,complete,known,currency,uncovered,values,errors,valid,
  engineering:[['Installed machines',z.assets.length],['Recipe time (s)',fmt(elapsed)],['Connected kW',fmt(connected)],['Theoretical coils/h',fmt(b&&txt(z.cycleRef)?3600/b:null)]],
  cost:[['Known subtotal '+currency,fmt(known)],['Cost lines checked',covered+' / '+lines.length],['Unpriced machines',uncovered.length],['Scope',complete?'Listed items priced':'Incomplete']],
  roi:[['Annual savings · INR',fmt(delta)],['Simple ROI · %',fmt(delta!=null&&c?100*delta/c:null)],['Payback · years',delta!=null&&delta<=0?'No positive savings':fmt(delta>0&&c?c/delta:null)],['Existing INR/t',fmt(valid&&m!=null?m/t:null)],['Proposed INR/t',fmt(valid&&a!=null?a/t:null)],['Proposed INR/coil',fmt(valid&&a!=null&&w?a/t*w:null)]]};
}

/* Raven reads bounded summaries from the same native technical calculator. */
{
 const snapshot=()=>{
  try{
   const raw=read(), saved=raw?JSON.parse(raw):{library:[],scenarios:[],active:''};
   if(!Array.isArray(saved.library)||!Array.isArray(saved.scenarios))return null;
   return saved;
  }catch{return null;}
 };
 const studyOk=z=>z&&typeof z.name==='string'&&types.every(k=>Array.isArray(z[k]));
 const same=(a,b)=>txt(a).toLowerCase()===txt(b).toLowerCase();
 const oneStudy=(saved,name)=>{
  if(!name)return {study:saved.scenarios.find(z=>z.id===saved.active)||null};
  const exact=saved.scenarios.filter(z=>same(z.name,name));
  return {study:exact.length===1?exact[0]:null,duplicate:exact.length>1};
 };
 const examples=saved=>saved.scenarios.filter(studyOk).slice(0,10).map(z=>z.name);
 const response=(text,lines=[])=>({text,lines});
 window.ravenTechnicalRead=({kind,name='',find='',specificRecord=false,format='',revision='',pinned=null}={})=>{
  if(!['library','engineering','costing','roi','drawings','scenarios'].includes(kind))return null;
  const saved=snapshot();
  if(!saved)return response('The local technical records are unavailable in this browser. No value was inferred.');
  if(kind==='library'){
   const wanted=Object.hasOwn(labels,name)?[name]:Object.keys(labels);
   const approved=saved.library.filter(x=>x&&wanted.includes(x.type)&&txt(x.approval)&&txt(x.source)&&txt(x.name));
   if(!approved.length)return response('No approved '+(wanted.length===1?labels[wanted[0]].toLowerCase():'engineering library')+' entries are registered in this workspace.');
   const key=txt(find).toLowerCase();
   const found=approved.filter(x=>!key||[x.code,x.name,x.variant].some(v=>same(v,key)));
   if(!found.length)return response('No approved library entry matches that exact term. Try a library name or stable ID.');
   const heading=key?found.length+' matching approved entries.':wanted.map(t=>labels[t]+': '+approved.filter(x=>x.type===t).length).join('; ')+'.';
   return response(heading+(found.length>10?' Showing the first 10.':''),found.slice(0,10).map(x=>[x.code,x.name,x.variant,'Evidence: '+x.source,'Approval: '+x.approval].filter(Boolean).join(' / ')));
  }
  if(kind==='scenarios')return response(saved.scenarios.length+' saved scenario'+(saved.scenarios.length===1?'':'s')+' in this browser.',examples(saved));
  if(specificRecord&&!name&&!pinned)return response('I cannot identify a saved internal study from a project or proposal number alone. Give me the exact scenario name.',examples(saved));
  const selected=oneStudy(saved,name),z=pinned||selected.study;
  if(!studyOk(z))return response(selected.duplicate?'More than one saved scenario has that name. Choose one in Workbench.':name?'No saved scenario matches that name.':'No saved scenario is selected. Name a scenario or select one in Workbench.',examples(saved));
  const details={study:{id:z.id,name:z.name,version:z.version,active:!pinned&&saved.active===z.id}};
  if(kind==='drawings'){
   const files=z.files.filter(f=>f&&txt(f.name)&&txt(f.file));
   const filter=txt(find).toLowerCase();
   const formats={blender:/\.blend$/i,photo:/\.(?:jpe?g|png)$/i,cad:/\.(?:dwg|dxf|stp|step)$/i,pdf:/\.pdf$/i};
   const chosen=files.filter(f=>(!filter||[f.name,f.rev].some(v=>same(v,filter)))&&
     (!format||formats[format]?.test(f.name))&&(!revision||txt(f.rev).toUpperCase().split(/\s*[/·,]\s*|\s+/).includes(revision)));
   const links=chosen.slice(0,10).map(f=>({name:f.name,revision:txt(f.rev),key:f.file,hash:f.hash,id:f.id}));
   return {...details,links,...response(z.name+' / '+(pinned?'pinned':'saved')+' study v'+z.version+' · '+(chosen.length?chosen.length+' matching local drawing reference'+(chosen.length===1?'':'s')+(chosen.length>10?' (first 10 shown)':'')+'.':'No matching drawing is attached. No substitute was opened.'),chosen.slice(0,10).map(f=>[f.name,txt(f.rev)||'Revision not recorded',txt(f.source)||'Source not recorded',txt(f.purpose),txt(f.datum),f.confirmed?'Envelope marked verified':'Envelope not confirmed'].filter(Boolean).join(' / ')))};
  }
  try{
   const result=calc(z);
   const lines=result[kind==='costing'?'cost':kind].map(([label,val])=>label+': '+val);
   const suffix=kind==='engineering'?'Recipe time is not guaranteed line throughput.':
    kind==='costing'?(result.complete?'Scope: listed items only, not an issued quote.':'Incomplete scope; subtotal covers validated lines only.') :
    result.valid?'Simple ROI and payback are based on the comparable annual operating costs recorded in this study.':'Comparison basis, source or annual tonnes are missing; savings cannot be verified.';
   if(kind==='engineering'){
    lines.push(...new Set(result.errors));
    if(txt(z.cycleRef))lines.push('Cycle basis · '+z.cycleRef);
    lines.push(...z.steps.slice(0,6).map(step=>[step.tag,step.entry?.name,'Stage '+(step.stage||'pending'),fmt(num(step.seconds))+' s',step.source||'Timing source missing'].filter(Boolean).join(' / ')));
   }
   if(kind==='costing')lines.push(...z.costs.slice(0,6).map((item,i)=>[item.tag,item.scope,fmt(result.lines[i]),item.date,item.source||'Cost source missing'].filter(Boolean).join(' / ')));
   if(kind==='roi'&&txt(z.source))lines.push([z.basis,z.source].filter(Boolean).join(' / '));
   return {...details,...response(z.name+' / '+(pinned?'pinned':'saved')+' study v'+z.version+'. '+suffix,lines)};
  }catch{return response('The scenario data cannot be calculated safely. Check its inputs in Workbench.');}
 };
 window.ravenTechnicalRoi=Object.freeze({
  list(){return (snapshot()?.scenarios||[]).filter(studyOk).map(({id,name})=>({id,name}));},
  get(id){
   const z=(snapshot()?.scenarios||[]).find(s=>s.id===id);
   if(!studyOk(z))return null;
   try{
    const c=calc(z), {manualOpex,autoOpex,capex,annualTonnes}=c.values;
    if(!c.valid||![manualOpex,autoOpex,capex,annualTonnes].every(Number.isFinite))return null;
    return {name:z.name,version:z.version,manualOpex,autoOpex,capex,annualTonnes};
   }catch{return null;}
  }
 });
}

function library(z){
 const items=db.library.filter(x=>x.type===tab);
 return panel('Engineering library',row(Object.entries(labels).map(([id,name])=>btn(name,'tab',id,tab===id)).join(''))+
 '<div class="nx-cards">'+items.map(x=>'<article><b>'+E(x.name)+'</b><p>'+E(x.variant)+'</p><small>'+E(x.code+' · '+x.source+' · '+x.approval)+'</small>'+(z?row(btn('Add to scenario','include',x.id)):'')+'</article>').join('')+'</div>'+
 (items.length?'':'<p class="muted">No approved entries here yet.</p>')+
 '<details id="nx-register"><summary>Register '+E(labels[tab].toLowerCase())+'</summary><form id="nx-library">'+grid([['code','Stable ID'],['name','Name'],['variant','Variant or operating boundary'],['source','Document, revision and page'],['approval','Engineering approval reference & allowed use']].map(([k,l])=>'<label>'+l+'<input required maxlength="220" name="'+k+'"></label>').join(''))+
 '<label class="nx-check"><input required type="checkbox"> I confirm owner selection and Engineering approval for the stated use.</label><button class="primary">Register entry</button></form></details>');
}
function occurrence(z,list,x){
 const hosts=z.assets.map(a=>[a.id,a.tag||a.entry.name]);
 let body='';
 if(list==='assets')body=fld(x,'tag','Installation ID')+fld(x,'kw','Connected kW','number')+fld(x,'source','Load source and revision')+fld(x,'limits','Product and interface limits');
 if(list==='steps')body=fld(x,'tag','Occurrence ID')+fld(x,'stage','Stage / parallel group')+fld(x,'host','Performer',[['manual','Operator'],...hosts])+fld(x,'seconds','Duration (s)','number')+fld(x,'source','Timing basis and source');
 if(list==='parts')body=fld(x,'host','Installed on',hosts)+fld(x,'position','Position or role')+fld(x,'step','Supports activity',z.steps.map(a=>[a.id,a.tag||a.entry.name]));
 if(list==='costs')body=fld(x,'tag','Unique line ID')+fld(x,'scope','Scope and exclusions')+fld(x,'host','Machine (blank for service)',hosts)+fld(x,'qty','Quantity','number')+fld(x,'unit','Unit')+fld(x,'rate','Unit cost','number')+fld(x,'date','Effective date','date')+fld(x,'source','Source & revision');
 if(list==='files')body=fld(x,'host','Equipment or module',[...hosts,...z.parts.map(a=>[a.id,a.entry.name+' '+(a.position||'')])])+fld(x,'rev','Drawing no. & revision')+fld(x,'source','Source / owner')+fld(x,'datum','Datum & orientation')+fld(x,'clearance','Clearance requirement')+fld(x,'purpose','Verified use');
 return '<article class="nx-entry" data-list="'+list+'" data-id="'+x.id+'">'+row('<b>'+E(x.entry?x.entry.code+' · '+x.entry.name:x.name||'Cost line')+'</b>'+
 (list==='costs'?'<strong data-amount></strong>':'')+(x.file?btn('Download original','file',x.id):'')+btn('Remove','remove',x.id))+
 (x.entry?'<small>'+E([x.entry.variant,x.entry.source,x.entry.approval].join(' · '))+'</small>':'')+grid(body)+
 (x.file?'<details><summary>Layout envelope · mm</summary>'+grid(['x','y','length','width','height'].map(k=>fld(x,k,k+' (mm)','number')).join(''))+'<label class="nx-check"><input type="checkbox" data-k="confirmed" '+(x.confirmed?'checked':'')+'> Verified origin at lower left, dimensions and axis alignment from the drawing</label><small>SHA-256 · '+x.hash+'</small></details>':'')+'</article>';
}
function roi(z){
 const detail=z.mode==='detail';
 const totals=grid(['manualOpex','autoOpex'].map(k=>fld(z,k,numbers[k],'number')).join(''));
 const costs=(prefix,title)=>'<h3>'+title+'</h3>'+grid([['hours','Labour hours/year'],['wage','INR/labour hour'],['kwh','Annual kWh'],['tariff','INR/kWh'],['material','Consumables INR/year'],['maintenance','Maintenance INR/year'],['other','Other INR/year']].map(([k,l])=>fld(z,prefix+k,l,'number')).join(''));
 return panel('Existing vs proposed',grid(fld(z,'basis','Comparable product, shifts & operating scope')+fld(z,'source','Assumptions · owner / date / source')+fld(z,'annualTonnes',numbers.annualTonnes,'number')+fld(z,'coilTonnes',numbers.coilTonnes,'number')+fld(z,'capex',numbers.capex,'number'))+
 row(btn('Annual totals','mode','total',!detail)+btn('Cost breakdown','mode','detail',detail))+
 (detail?costs('old','Existing')+costs('new','Proposed'):totals)+
 '<div id="nx-results"></div><small>Enter zero only when confirmed. Payback requires positive savings and investment. Results use the same annual volume for both cases.</small>');
}
function summary(z,n){
 const c=calc(z);
 if(n==='engineering')return metrics(c.engineering)+'<p class="nx-hint">'+E([...new Set(c.errors)].join(' ')||'Same stage runs in parallel. Separate stages add time. Recipe time does not establish line throughput.')+'</p>';
 if(n==='costing')return metrics(c.cost)+'<p class="nx-hint">'+E(c.uncovered.map(a=>a.tag||a.entry.name).join(' · '))+'</p>';
 return metrics(c.roi)+(c.valid?'':'<p class="nx-hint">Enter the comparison basis, source and annual tonnes to calculate savings.</p>');
}
function technical(n){
 const z=current(), showList=k=>z[k].map(x=>occurrence(z,k,x)).join('');
 let html='<div class="nx" id="nx-root">'+row('<label>What-if scenario<select id="nx-select">'+opts(db.scenarios.map(a=>[a.id,a.name]),db.active,'Select a scenario')+'</select></label>'+btn('Start what-if','new','',!z)+(z?btn('Duplicate','copy')+btn('Save scenario','save','',true)+btn('Export review','export'):'')+'<small id="nx-message" role="status">'+E(note||'Internal only · no OPP created')+'</small>')+
 '<form hidden id="nx-create">'+row('<label>Scenario name<input name="name" maxlength="100" required></label><button class="primary">Create scenario</button>'+btn('Cancel','cancel'))+'</form>';
 if(n==='engineering')html+=library(z);
 if(!z)return html+(n==='engineering'?'':panel('Internal study','<p>Start a scenario or open one saved in this browser. The same inputs follow you across all four Technical pages.</p>'))+'</div>';
 if(n==='engineering')html+=panel('Process & load',grid(fld(z,'cycleSeconds',numbers.cycleSeconds,'number')+fld(z,'cycleRef','Verified cycle source and revision')+fld(z,'recipe','Recipe and indexing boundary'))+'<div id="nx-results"></div>'+['assets','steps','parts'].map((k,i)=>'<h3>'+['Installed machines','Activity sequence','Supporting modules'][i]+' · '+z[k].length+'</h3>'+showList(k)).join(''));
 if(n==='costing')html+=panel('Cost basis',grid(fld(z,'currency','Currency · three letters','text','pattern="[A-Za-z]{3}"')+fld(z,'costNotes','Scope, owner & exclusions'))+'<div id="nx-results"></div><p class="small muted">One line per installed machine with quantity 1. Include integrated parts once. Separate services may use other quantities. This subtotal is internal.</p>'+showList('costs')+row(btn('Add cost line','line')+btn('Use checked INR subtotal as investment','capex')));
 if(n==='roi')html+=roi(z);
 if(n==='drawings')html+=panel('Controlled references','<label>Attach a drawing, photo or model · local only<input id="nx-file" type="file" accept=".pdf,.png,.jpg,.jpeg,.dwg,.dxf,.step,.stp,.blend,.glb,.gltf"></label><small>Each attachment retains its own revision. Use verified dimensions for layout, never estimate from a photo.</small>'+showList('files')+row(btn('Preview envelopes','layout')+btn('Export layout SVG','svg')+btn('Export Blender envelopes','blender'))+'<div id="nx-layout"></div>');
 return html+'</div>';
}

function layout(z,act){
 const files=z.files.filter(f=>f.confirmed);
 if(!files.length||files.some(f=>!f.host||!txt(f.rev)||!txt(f.datum)||!txt(f.source)||!txt(f.clearance)||!txt(f.purpose)||!pos(f.width)||!pos(f.length)||!pos(f.height)||num(f.x)==null||num(f.y)==null)
  ||new Set(files.map(f=>f.host)).size!==files.length)return flash('Check each confirmed envelope. One per host, all reference fields and dimensions required.');
 const w=Math.max(...files.map(f=>+f.x + +f.length)),h=Math.max(...files.map(f=>+f.y + +f.width)),size=Math.max(w,h)/42;
 const overlaps=files.some((a,i)=>files.slice(i+1).some(b=>+a.x < +b.x + +b.length && +b.x < +a.x + +a.length && +a.y < +b.y + +b.width && +b.y < +a.y + +a.width));
 const svg='<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 '+w+' '+(h+size*3)+'">'+files.map((f,i)=>'<rect fill="#27a9a04d" stroke="#217b81" stroke-width="'+size/12+'" x="'+(+f.x)+'" y="'+(h-f.y-f.width)+'" width="'+(+f.length)+'" height="'+(+f.width)+'"/><text font-size="'+size+'" x="'+(+f.x+size/4)+'" y="'+(h-f.y-f.width/2)+'">'+E(f.rev)+'</text>').join('')+'<text font-size="'+size+'" y="'+(h+size*2)+'">ACMEI · mm · internal · '+(overlaps?'Overlap detected':'Check clearances manually')+'</text></svg>';
 $('nx-layout').innerHTML=svg;
 if(act==='svg')download(svg,'ACMEI-layout.svg','image/svg+xml');
 if(act==='blender'){
  const boxes=files.map(f=>[f.rev,...['x','y','length','width','height'].map(k=>Number(f[k])/1000)]);
  download('import bpy\n# Internal envelopes in metres. Adds a new collection and preserves existing objects.\nc = bpy.data.collections.new("ACMEI review")\nbpy.context.scene.collection.children.link(c)\nfor name,x,y,l,w,h in '+JSON.stringify(boxes)+':\n    mesh = bpy.data.meshes.new(name)\n    mesh.from_pydata([(i*l,j*w,k*h) for k in (0,1) for j in (0,1) for i in (0,1)],[],[(0,2,3,1),(4,5,7,6),(0,1,5,4),(1,3,7,5),(2,6,7,3),(0,4,6,2)])\n    obj = bpy.data.objects.new(name,mesh)\n    obj.location=(x,y,0)\n    c.objects.link(obj)\n','ACMEI-envelopes.py','text/plain');
 }
}
function getProjection(z){
 const c=calc(z), v=c.values, a={};
 for(const [k,val] of Object.entries(v)){
  if(val==null||!(k==='cycleSeconds'?txt(z.cycleRef):txt(z.source)))continue;
  if(['manualOpex','autoOpex'].includes(k)&&!c.valid)continue;
  a[k]=String(val);
 }
 return a;
}
function report(z){
 const c=calc(z);
 const rows=[...c.engineering,...c.cost,...c.roi];
 const h='<!doctype html><meta charset="utf-8"><title>ACMEI · Internal study</title><style>body{font:15px system-ui;margin:6% auto;max-width:850px;color:#182e40}h1,h2{color:#174568}article{padding:10px;border-bottom:1px solid #ddd;break-inside:avoid}pre{white-space:pre-wrap;overflow-wrap:anywhere}small{color:#42596e}</style><small>ACMEI / TECHNICAL · INTERNAL REVIEW ONLY</small><h1>'+E(z.name)+'</h1><p>Version '+z.version+' · '+E(z.updated)+' · No quotation or performance commitment</p>'+rows.map(([k,v])=>'<article>'+E(k)+' <b>'+E(v)+'</b></article>').join('')+'<p>'+E(c.errors.join(' '))+'</p><h2>Inputs and sources</h2><p>Same-stage activities overlap. Cost uses listed items only. ROI uses comparable annual operating costs. Files are referenced by digest.</p><pre>'+E(JSON.stringify(z,null,2))+'</pre>';
 const nameOf=id=>[...z.assets,...z.steps,...z.parts].find(x=>x.id===id)?.tag||z.parts.find(x=>x.id===id)?.entry.name||(id==='manual'?'Operator':'Pending');
 const list=(title,items)=>items.length?'<h2>'+E(title)+'</h2>'+items.map(fields=>'<article>'+fields.map(x=>E(x||'Pending')).join(' · ')+'</article>').join(''):'';
 const detail=list('Study basis',[[z.basis,z.source],[z.recipe,z.cycleRef],[z.costNotes,c.currency]])+
  list('Inputs',Object.entries(numbers).map(([k,label])=>[label,fmt(c.values[k])]))+
  list('Installed machines',z.assets.map(x=>[x.tag,x.entry.name,x.entry.variant,fmt(num(x.kw))+' kW',x.source]))+
  list('Activities',z.steps.map(x=>[x.tag,x.entry.name,nameOf(x.host),x.stage,fmt(num(x.seconds))+' s',x.source]))+
  list('Modules',z.parts.map(x=>[x.entry.name,nameOf(x.host),x.position]))+
  list('Cost lines',z.costs.map((x,i)=>[x.tag,x.scope,x.qty,x.unit,x.rate,fmt(c.lines[i]),x.date,x.source]))+
  list('Drawing references',z.files.map(x=>[x.name,x.rev,nameOf(x.host),x.datum,x.clearance,x.purpose]));
 download(h.replace('<pre>',detail+'<details><summary>Complete source record</summary><pre>')+'</details>','ACMEI-'+z.name.replace(/[^\p{L}\d-]/gu,'_')+'-v'+z.version+'.html','text/html');
}
const pID=()=>({id:'rfq-'+activeRecord});
function revision(st){return st.draftRev??0;}
function locked(st){
 const p=trackedProposals.find(q=>q.id===pID().id);
 return !p||s.step!==1||trackerProposalClosed(p)||!!records.inbox.s.proposalTrash?.[p.id]||trackerLastSentRev(p)>=revision(st)||
 (demo.revisions||[]).some(r=>r.status==='Issued'&&/^R?\d+$/i.test(r.id)&&+r.id.replace(/^R/i,'')>=revision(st));
}
function pinned(st){
 const x=st.snapshot;
 return x?x.name+' · v'+x.version+' · '+x.updated:'';
}
function revisionPanel(st){
 const lock=locked(st), files=st.history||[];
 return '<section class="nx nx-revision">'+row('<b>'+E(s.opp)+' · R'+revision(st)+(lock?' · Locked':' · Draft')+'</b>'+E(pinned(st))+
 (lock&&s.step===1?btn('Start next revision','revision'):'')+
 (!lock?'<label>Internal study<select id="nx-study">'+opts(db.scenarios.map(z=>[z.id,z.name]),'','Choose scenario')+'</select></label>'+btn('Compare inputs','compare'):'')+
 (files.length?'<details><summary>Draft file history · '+files.length+'</summary>'+files.map(x=>row('R'+x.rev+' · '+E(x.area)+' · '+E(x.time)+['word','pdf'].map(k=>'<button type="button" class="secondary" data-rfq-open="'+E(x.key+':'+k)+'">'+k.toUpperCase()+'</button>').join(''))).join('')+'</details>':'')+
 (st.snapshot?btn('Review pinned study','pinned'):'')+
 '<small id="nx-message" role="status"></small>')+'<div id="nx-compare"></div></section>';
}
let preview;
function compare(st){
 const z=db.scenarios.find(a=>a.id===$('nx-study').value);
 if(!z||locked(st))return flash('Select a study and an open draft.');
 const values=getProjection(z);
 preview={record:activeRecord,st:JSON.stringify(st),study:JSON.stringify(z),values};
 $('nx-compare').innerHTML='<h3>'+E(z.name)+' · version '+z.version+'</h3><p>Copy selected inputs and pin this study for internal review. Existing draft values are protected. Review against the enquiry and original sources before use.</p>'+
 '<p>'+E([z.basis,z.source,z.cycleRef].filter(Boolean).join(' · '))+'</p>'+
 Object.entries(values).map(([k,v])=>{
  const old=txt(st.calc[k]),diff=!!old&&Number(old)!==Number(v);
  return '<label class="nx-check"><input type="checkbox" name="nx-pick" value="'+k+'" '+(diff?'disabled':'')+'>'+E(numbers[k]+' · '+(old||'Blank')+' → '+v+(diff?' · Conflict – retained':''))+'</label>';
 }).join('')+row(btn('Confirm copy to R'+revision(st),'apply','',true)+btn('Cancel','cancel'));
}
window.nxDraft={revision,locked,pinned};
function update(){
 const z=current();if(!z||!$('nx-results'))return;
 $('nx-results').innerHTML=summary(z,route);
 document.querySelectorAll('[data-amount]').forEach((el,i)=>el.textContent=fmt(calc(z).lines[i]));
}
const original=renderWorkspaceMarkup;
renderWorkspaceMarkup=function(n){
 if(routes.includes(n))return technical(n);
 return original.apply(this,arguments);
};
const previousDraw=draw;
draw=function(n){
 previousDraw(n);
 if(routes.includes(n))update();
 if(offers.includes(n)&&$('studio-enquiry')&&s.rfqStudio&&s.step>=1){
  const st=s.rfqStudio;
  $('studio-enquiry').closest('label').insertAdjacentHTML('afterend',revisionPanel(st));
  if(locked(st))document.querySelectorAll('[data-studio-field],[data-studio-generate],[data-studio-save],[data-studio-assist],[data-studio-apply],#studio-library,#studio-confirm').forEach(el=>el.disabled=true);
 }
};
function redraw(){draw(route);}
function newStudy(name,from){
 if(!name||db.scenarios.some(z=>z.name.toLowerCase()===name.toLowerCase()))return flash('Use a unique scenario name.');
 const z=from?clone(from):Object.fromEntries(types.map(k=>[k,[]]));
 Object.assign(z,{id:uid(),name,version:0});mark(z);db.scenarios.push(z);db.active=z.id;
 if(save())redraw();
}
document.addEventListener('submit',e=>{
 const f=e.target;
 if(!['nx-library','nx-create'].includes(f.id))return;
 e.preventDefault();
 const data=Object.fromEntries([...new FormData(f)].map(([k,v])=>[k,v.trim()]));
 if(f.id==='nx-create')return newStudy(data.name);
 if(Object.values(data).some(x=>!x)||db.library.some(x=>x.code.toLowerCase()===data.code.toLowerCase()))return flash('Fill all fields and use a unique ID.');
 db.library.push({...data,id:uid(),type:tab});
 if(save())redraw();
});
document.addEventListener('input',e=>{
 const el=e.target, k=el.dataset.k, z=current();
 if(!k||!z||!el.closest('#nx-root'))return;
 const item=el.closest('[data-list]'),obj=item?z[item.dataset.list].find(a=>a.id===item.dataset.id):z;
 obj[k]=el.type==='checkbox'?el.checked:el.value;
 if(item?.dataset.list==='files'&&k!=='confirmed'){obj.confirmed=false;item.querySelector('input[type=checkbox]').checked=false;}
 if($('nx-layout'))$('nx-layout').replaceChildren();
 mark(z);update();flash('Editing · local scenario');
});
window.addEventListener('beforeunload',e=>{if(dirty&&!save()){e.preventDefault();e.returnValue=true;}});
document.addEventListener('change',async e=>{
 const el=e.target,z=current();
 if(el.id==='nx-select'){db.active=el.value;if(save())redraw();return;}
 if(el.id==='nx-study'){$('nx-compare').replaceChildren();preview=null;}
 if(el.closest('#nx-root')&&el.dataset.k&&z){
  if(save()&&['assets','steps'].includes(el.closest('[data-list]')?.dataset.list)&&el.dataset.k==='tag'){
   document.querySelectorAll('#nx-root option').forEach(o=>{const a=[...z.assets,...z.steps].find(x=>x.id===o.value);if(a)o.textContent=a.tag||a.entry.name;});
  }
 }
 if(el.id==='nx-file'&&el.files.length&&z){
  try{
   const file=el.files[0],id=uid();
   if(!file.size||file.size>64*1024*1024||!/\.(pdf|jpe?g|png|dwg|dxf|stp|step|blend|glb|gltf)$/i.test(file.name))throw Error();
   const hash=[...new Uint8Array(await crypto.subtle.digest('SHA-256',await file.arrayBuffer()))].map(x=>x.toString(16).padStart(2,'0')).join('');
   await proposalFile({id:'nx'},id,file);z.files.push({id,name:file.name,file:id,hash});mark(z);
   if(save()&&route==='drawings')redraw();
  }catch{flash('Could not attach file. Use a supported file up to 64 MB and check browser storage.');}
 }
});
document.addEventListener('click',async e=>{
 const b=e.target.closest('[data-next]');if(!b)return;
 const {next:a,arg:id}=b.dataset,z=current(),st=s.rfqStudio;
 if(a==='new'){$('nx-create').hidden=false;$('nx-create').elements.name.focus();return;}
 if(a==='cancel'){preview=null;return redraw();}
 if(a==='tab'){tab=id;return redraw();}
 if(a==='compare')return compare(st);
 if(a==='pinned')return report(st.snapshot);
 if(a==='revision'){
  const p=trackedProposals.find(q=>q.id===pID().id);
  if(!p||!locked(st)||s.step!==1||trackerProposalClosed(p)||records.inbox.s.proposalTrash?.[p.id])return flash('This proposal is closed.');
  const next=Math.max(revision(st),trackerLastSentRev(p),...(demo.revisions||[]).filter(r=>r.status==='Issued'&&/^R?\d+$/i.test(r.id)).map(r=>Number(r.id.replace(/^R/i,''))))+1;
  if(!confirm('Preserve R'+revision(st)+' and carry its inputs into draft R'+next+'?'))return;
  const {archives,docs,history,...frozen}=st;
  st.archives=[...(archives||[]),clone(frozen)];st.draftRev=next;st.generated={};st.reviewed={};st.techBasis='';persist();return redraw();
 }
 if(a==='apply'){
  if(!preview||preview.record!==activeRecord||preview.st!==JSON.stringify(st)||locked(st)||preview.study!==JSON.stringify(db.scenarios.find(a=>a.id===$('nx-study').value))||read()!==previous)return flash('The selection changed. Compare again.');
  const picked=[...document.querySelectorAll('[name=nx-pick]:checked:not(:disabled)')].map(el=>el.value);
  if(!picked.length&&!confirm('Pin this study for reference only, without copying numeric inputs?'))return;
  if(st.snapshot&&!confirm('Replace the pinned reference for this draft? Existing calculation fields will be retained.'))return;
  for(const k of picked)if(Object.hasOwn(preview.values,k)&&!txt(st.calc[k]))st.calc[k]=preview.values[k];
  st.snapshot=JSON.parse(preview.study);st.copied=picked;st.reviewed={};st.techBasis='';preview=null;persist();redraw();return flash('Pinned to this draft only. Confirm the selected values before issue.');
 }
 if(!z)return;
 if(a==='save')return save();
 if(a==='copy'){const name=prompt('New scenario name');if(name)return newStudy(name.trim(),z);return;}
 if(a==='export')return report(z);
 if(a==='file'){try{const f=await proposalFile({id:'nx'},z.files.find(f=>f.id===id).file);if(!f)throw Error();download(f,f.name);}catch{flash('File unavailable in this profile.');}return;}
 if(['layout','svg','blender'].includes(a))return layout(z,a);
 if(a==='mode')z.mode=id;
 if(a==='line')z.costs.push({id:uid()});
 if(a==='capex'){
  const c=calc(z);
  if(!c.complete||c.currency!=='INR'||!pos(c.known)||!txt(z.costNotes))return flash('Complete the INR line items, source, scope and machine coverage first.');
  if(!confirm('Copy INR '+fmt(c.known)+' as investment? Confirm all project costs are covered.'))return;
  z.capex=String(c.known);z.investmentBasis={version:z.version,lines:clone(z.costs),notes:z.costNotes};
 }
 if(a==='include'){
  const x=db.library.find(x=>x.id===id);
  if(!x)return;
  z[{equipment:'assets',activity:'steps',modules:'parts'}[x.type]].push({id:uid(),entry:clone(x)});
 }
 if(a==='remove'){
  if([...z.parts,...z.steps,...z.costs,...z.files].some(x=>x.host===id||x.step===id))return flash('Unlink dependants before removing this item.');
  if(!confirm('Remove this item from the current study only?'))return;
  for(const k of types)z[k]=z[k].filter(x=>x.id!==id);
 }
 mark(z);if(save())redraw();
});
if([...routes,...offers].includes(route))redraw();
})();
