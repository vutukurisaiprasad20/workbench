/* Each recording and cloud utterance is a separate decision. No chat or record leaves this panel. */
(()=>{
'use strict';
const dialog=document.getElementById('acmei-assistant');
if(!dialog)return;
const form=dialog.querySelector('form'),input=form.querySelector('textarea'),toggle=document.getElementById('raven-voice');
const area=document.createElement('section');
area.id='raven-audio';area.hidden=true;
area.innerHTML='<div class="rv-line"><select aria-label="Speech language"><option value="en-IN">English · India</option><option value="te-IN">తెలుగు</option><option value="hi-IN">हिन्दी</option></select><select aria-label="Speech recognition"><option value="sarvam">Sarvam</option><option value="local">Offline · Vosk</option></select></div>'+
 '<div class="rv-line"><button type="button" id="rv-record">Record</button><button type="button" id="rv-interrupt">Interrupt</button><button type="button" id="rv-end">End voice</button></div>'+
 '<small role="status"></small><audio hidden controls></audio><button type="button" id="rv-approve" hidden></button>'+
 '<label><input type="checkbox" id="rv-tts"> Offer spoken replies with Sarvam</label><small id="rv-statement"></small><button type="button" id="rv-say" hidden>Approve speech</button>';
form.prepend(area);
const [lang,engine]=area.querySelectorAll('select'),record=$('rv-record'), approve=$('rv-approve'),say=$('rv-say'),tts=$('rv-tts'),status=area.querySelector('[role=status]'),audio=area.querySelector('audio'),phrase=$('rv-statement');
let session=0, capture, blob, clip,controller,available={},lastReply='',waiting=false,stamp=0,dictation='',submitted=0;
const note=s=>{status.textContent=s;};
const enabled=()=>engine.value==='sarvam'?available.sarvam:available.languages?.includes(lang.value);
function update(){
 record.disabled=waiting||!enabled();record.textContent=capture?'Stop recording':'Record';
 tts.disabled=!available.sarvam;
 if(tts.disabled)tts.checked=false;
}
function release(){
 const c=capture;capture=null;
 if(c){clearTimeout(c.timer);c.stream.getTracks().forEach(t=>t.stop());c.ctx?.close().catch(()=>{});}
}
function discard(){
 clip=null;approve.hidden=true;audio.pause();audio.removeAttribute('src');audio.hidden=true;
 if(blob)URL.revokeObjectURL(blob);blob=null;
}
function interrupt(){
 session++;stamp=0;dictation='';submitted=0;release();controller?.abort();waiting=false;discard();say.hidden=true;phrase.textContent='';update();note('Stopped · type or record a new message.');
}
function reset(){
 interrupt();area.hidden=true;toggle.setAttribute('aria-expanded','false');lastReply='';tts.checked=false;
}
async function refresh(){
 interrupt();const id=session;
 available={};record.disabled=true;note('Checking voice availability…');
 try{const r=await fetch('/status',{cache:'no-store'});const data=await r.json();if(id!==session)return;available=data;}catch{if(id!==session)return;}
 update();note(!enabled()?(engine.value==='sarvam'?'Sarvam disconnected. Choose Offline or use API Settings.':'No offline model for this language. Use text.'):(engine.value==='sarvam'?'Stopped · generic requests only. Review each clip before sending.':'Stopped · on-device transcription.'));
}
toggle.onclick=()=>{if(!area.hidden)return reset();area.hidden=false;toggle.setAttribute('aria-expanded','true');refresh();};
$('rv-interrupt').onclick=interrupt;$('rv-end').onclick=reset;
engine.onchange=lang.onchange=refresh;
document.addEventListener('raven-provider-connected',()=>{if(!area.hidden)refresh();});
document.addEventListener('visibilitychange',()=>{if(document.hidden&&!area.hidden)interrupt();});
window.addEventListener('pagehide',reset);
input.addEventListener('input',()=>{if(!area.hidden&&(waiting||capture||clip))interrupt();});
function wav(pcm){
 const h=new DataView(new ArrayBuffer(44)),str=(i,s)=>[...s].forEach((c,j)=>h.setUint8(i+j,c.charCodeAt(0)));
 str(0,'RIFF');h.setUint32(4,36+pcm.byteLength,true);str(8,'WAVEfmt ');h.setUint32(16,16,true);h.setUint16(20,1,true);h.setUint16(22,1,true);
 h.setUint32(24,16000,true);h.setUint32(28,32000,true);h.setUint16(32,2,true);h.setUint16(34,16,true);str(36,'data');h.setUint32(40,pcm.byteLength,true);
 return new Blob([h,pcm],{type:'audio/wav'});
}
function player(file){blob=URL.createObjectURL(file);audio.src=blob;audio.hidden=false;}
async function request(path,body){
 controller=new AbortController();
 const headers={'X-Language':lang.value,'X-Workbench-Voice':'call-v1','Content-Type':'application/octet-stream'};
 if(path.startsWith('/sarvam/'))headers['X-Approve']='sarvam-once';
 const r=await fetch(path,{method:'POST',headers,body,signal:AbortSignal.any([controller.signal,AbortSignal.timeout(35000)]),credentials:'omit',redirect:'error'});
 if(!r.ok)throw Error();return r.json();
}
async function transcribe(){
 if(!clip||waiting)return;
 const id=session,pcm=clip,before=input.value;
 discard();waiting=true;update();note('Transcribing…');
 try{
  const {text}=await request(engine.value==='sarvam'?'/sarvam/listen':'/speech/transcribe',pcm);
  if(id!==session||input.value!==before)return;
  if(!text?.trim())return note('No clear words. Try again or type.');
  if(before.length+text.length+1>input.maxLength)return note('Message too long. Shorten it before recording.');
  input.value=(before.trim()+' '+text.trim()).trim();dictation=input.value;input.focus();
  note('Stopped · review the words, then press Send.');
 }catch{if(session===id)note('Transcription unavailable. Type your message. No retry was made.');}
 finally{if(id===session){waiting=false;update();}}
}
function stop(){
 if(!capture?.frames)return;
 const {frames,ctx}=capture;release();update();
 const data=new Float32Array(frames.length*1280);frames.forEach((a,i)=>data.set(a,i*1280));
 const step=ctx.sampleRate/16000,pcm=new Int16Array(Math.min(192000,Math.floor(data.length/step)));
 for(let i=0;i<pcm.length;i++)pcm[i]=Math.min(32767,Math.max(-32768,Math.round(data[Math.floor(step*i)]*32767)));
 if(pcm.length<3200)return note('Stopped · recording too short.');
 clip=pcm;
 if(engine.value==='local')return transcribe();
 player(wav(pcm));approve.hidden=false;approve.textContent='Approve clip for Sarvam · uses credits';note('Stopped · play the clip first. Keep names, figures and company details local.');
}
record.onclick=async()=>{
 if(capture)return stop();
 interrupt();const id=session;stamp=performance.now();waiting=true;update();note('Waiting for microphone permission…');
 try{
  const stream=await navigator.mediaDevices.getUserMedia({audio:{channelCount:1,echoCancellation:true,noiseSuppression:true}});
  if(session!==id){stream.getTracks().forEach(t=>t.stop());return;}
  capture={stream};const ctx=capture.ctx=new AudioContext();
  await ctx.audioWorklet.addModule('/workbench-call-audio.js');if(session!==id)return;
  await ctx.resume();if(session!==id)return;
  const src=ctx.createMediaStreamSource(stream),node=new AudioWorkletNode(ctx,'workbench-capture'),mute=ctx.createGain();mute.gain.value=0;
  capture.frames=[];capture.timer=setTimeout(stop,11500);
  node.port.onmessage=e=>{if(session===id&&capture?.frames)capture.frames.push(e.data);};
  src.connect(node);node.connect(mute).connect(ctx.destination);node.port.postMessage(true);
  waiting=false;update();note('Listening · stops after 11 seconds.');
 }catch{if(session===id){interrupt();note('Microphone unavailable. Use text.');}}
};
approve.onclick=transcribe;
function offer(){
 say.hidden=true;phrase.textContent='';
 if(!lastReply||area.hidden||!tts.checked||!available.sarvam||waiting||capture||clip)return;
 phrase.textContent=lastReply;say.textContent='Approve spoken reply · uses credits';say.hidden=false;
}
function beforeSubmit(){
 const began=stamp&&dictation===input.value?stamp:0;
 interrupt();submitted=began;
 delete area.dataset.captureToAnswerMs;delete area.dataset.captureToPlaybackMs;
}
function answer(text,draft){
 lastReply=lang.value==='te-IN'?'దయచేసి తెరపై సమాధానం చూడండి.':lang.value==='hi-IN'?'कृपया स्क्रीन पर जवाब देखें।':
 draft?'Please check the draft before saving.':text.includes('?')?'I need one more detail.':/^(Opened|Saved)/.test(text)?'Done. Please check the screen.':'Please review my answer on screen.';
 if(submitted&&!area.dataset.captureToAnswerMs)area.dataset.captureToAnswerMs=Math.round(performance.now()-submitted);
 offer();
}
tts.onchange=()=>{if(tts.checked)offer();else interrupt();};
say.onclick=async()=>{
 if(say.hidden||!tts.checked||!lastReply||waiting||capture||clip)return;
 const id=session,body=lastReply;lastReply='';discard();say.hidden=true;waiting=true;update();note('Preparing speech…');
 try{
  const result=await request('/sarvam/speak',body);if(session!==id)return;
  if(typeof result.audio!=='string'||!result.audio)throw Error();
  player(new Blob([Uint8Array.from(atob(result.audio),c=>c.charCodeAt(0))],{type:'audio/wav'}));
  await audio.play();
  if(session===id){
   if(submitted)area.dataset.captureToPlaybackMs=Math.round(performance.now()-submitted);
   note('Playing · Interrupt to stop.');
  }
 }catch{if(id===session)note('Speech unavailable. Read the response here.');}
 finally{if(id===session){waiting=false;update();}}
};
audio.onended=()=>note('Stopped.');
window.ravenSpeech={reset,interrupt,beforeSubmit,answer};
})();
