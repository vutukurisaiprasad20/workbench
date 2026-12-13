"""ACMEI Workbench Raven. Loopback only, in-memory static asset map, narrow provider routes."""
import argparse, base64, http.client, importlib.util, io, json, os, re, subprocess
import sys, threading, time, uuid, wave
from datetime import datetime, timezone
from http.server import ThreadingHTTPServer
from pathlib import Path
from urllib.parse import parse_qs, urlsplit

HERE = Path(__file__).resolve().parent
ROOT = HERE.parent
APP = ROOT / 'app'
VOICE = ROOT / 'runtime' / 'voice'
sys.path[:0] = [str(HERE), str(APP), str(VOICE / 'deps')]
import provider_keys
import raven_api_meter
import raven_whatif

host = '127.0.0.1'
model = 'gpt-5.4-nano'
models = {'en-IN': VOICE / 'vosk-model-small-en-in-0.4',
          'hi-IN': ROOT / 'Workbench Next/models/vosk-model-small-hi-0.22',
          'te-IN': ROOT / 'Workbench Next/models/vosk-model-small-te-0.42'}
loaded = {}
lock = threading.Lock()
SPEAKER = 'priya'
GENERIC_SPEECH = frozenset((
    'Please review my answer on screen.', 'Please check the draft before saving.',
    'I need one more detail.', 'Done. Please check the screen.', 'Please try again.',
    'దయచేసి తెరపై సమాధానం చూడండి.', 'कृपया स्क्रीन पर जवाब देखें।',
))
SCRIPTS = ('technical.js', 'native.js', 'evidence.js', 'raven-assistant.js', 'speech.js',
           'raven-attention.js', 'raven-whatif.js')
STYLES = ('technical.css', 'raven.css')
EXCLUDE = {'workbench-ai-assistant.js','workbench-assistant-voice.js','workbench-assistant-call.js'}
OVERLAYS = (*SCRIPTS, *STYLES, 'start.html', 'workbench-rfq-studio.js')


def local_suggestion(x):
    """Only literal labelled answers can become review suggestions. Do not infer missing values."""
    aliases = {
        'customer': ('customer name','buyer','purchaser'), 'location': ('plant','site','works'),
        'description': ('equipment requirement','equipment required','requirement'),
        'id': ('coil id','inner diameter'), 'od': ('coil od','outer diameter'),
        'width': ('coil width',), 'weight': ('coil weight',), 'product': ('material',),
        'scope': ('scope of supply',), 'inputs': ('payment terms',),
        'stationCount': ('number of stations',), 'stationList': ('station list',),
        'stationSpacing': ('station spacing',),
    }
    if not isinstance(x,dict) or not isinstance(x.get('text'), str):
        raise ValueError('Provide labelled text to review.')
    allowed = rfq.FIELDS if x.get('mode','rfq') == 'rfq' else x.get('fields')
    if not isinstance(allowed,(list,tuple)) or len(allowed)>20 or any(not isinstance(k,str) or len(k)>90 for k in allowed):
        raise ValueError('Check the requested fields.')
    lookup = {label.casefold():k for k in allowed for label in (k,*aliases.get(k,()))}
    out=[]
    for line in x['text'][:22000].splitlines():
        pair = re.split(r'[:=|]',line,maxsplit=1)
        if len(pair)!=2 or len(line)>650:
            continue
        label,value=map(str.strip,pair)
        key=lookup.get(label.casefold())
        if key and 0<len(value)<=230:
            out.append({'key':key,'value':value,'quote':line})
        if len(out)>=32:
            break
    return {'fields':out}


spec=importlib.util.spec_from_file_location('workbench_rfq_worker',APP/'workbench-rfq-worker.py')
rfq=importlib.util.module_from_spec(spec)
spec.loader.exec_module(rfq)
rfq.suggest=local_suggestion


def listen(audio, lang):
    from vosk import Model, KaldiRecognizer, SetLogLevel
    SetLogLevel(-1)
    with lock:
        if lang not in loaded:
            loaded[lang] = Model(str(models[lang]))
        engine = KaldiRecognizer(loaded[lang], 16000)
        text = []
        for i in range(0,len(audio),8000):
            if engine.AcceptWaveform(audio[i:i+8000]):
                text.append(json.loads(engine.Result()).get('text',''))
        text.append(json.loads(engine.FinalResult()).get('text',''))
    return ' '.join(text).strip()[:600]

class SarvamProviderError(Exception):
    def __init__(self, status):
        self.status = int(status)

def sarvam(path, payload, mime, api_key):
    conn = http.client.HTTPSConnection('api.sarvam.ai', timeout=25)
    try:
        conn.request('POST', path, payload, {'api-subscription-key': api_key, 'Content-Type':mime})
        response = conn.getresponse()
        if response.status != 200:
            raise SarvamProviderError(response.status)
        return json.loads(response.read(3000000))
    finally:
        conn.close()

def speech(audio, lang, key):
    buf = io.BytesIO()
    with wave.open(buf,'wb') as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(16000)
        w.writeframes(audio)
    token = uuid.uuid4().hex
    fields = {'model':'saaras:v4','language_code':lang,'mode':'transcribe'}
    body = ''.join(f'--{token}\r\nContent-Disposition: form-data; name="{k}"\r\n\r\n{v}\r\n'
                   for k,v in fields.items()).encode()
    body += f'--{token}\r\nContent-Disposition: form-data; name="file"; filename="voice.wav"\r\nContent-Type: audio/wav\r\n\r\n'.encode()
    body += buf.getvalue() + f'\r\n--{token}--\r\n'.encode()
    return sarvam('/speech-to-text',body,'multipart/form-data; boundary='+token,key)['transcript'][:600]


def synthesize(text, lang, key):
    body={'text':text,'language_code':lang,'model':'bulbul:v3','speaker':SPEAKER}
    audio=sarvam('/text-to-speech',json.dumps(body).encode(),'application/json',key)['audios'][0]
    raw=base64.b64decode(audio,validate=True)
    if not (raw.startswith(b'RIFF') and raw[8:12]==b'WAVE' and len(raw)>44):
        raise ValueError('Unexpected speech response')
    return audio


def check_openai(key, connect):
    # Fixed synthetic prompt only. Connection checks never use chat, user records or attachments.
    payload={'input':'Reply with only the word READY.', 'model':model, 'store':False,
             'reasoning':{'effort':'none'}, 'max_output_tokens':32}
    conn=connect('api.openai.com',timeout=15)
    try:
        conn.request('POST','/v1/responses',json.dumps(payload).encode(),
                     {'Authorization':'Bearer '+key,'Content-Type':'application/json'})
        rsp=conn.getresponse()
        if rsp.status!=200:
            return rsp.status
        msg=json.loads(rsp.read(24000))
        answers=[p['text'] for x in msg['output'] if x['type']=='message'
                 for p in x['content'] if p['type']=='output_text']
        return 200 if msg['status']=='completed' and len(answers)==1 and answers[0].strip()=='READY' else 502
    finally:
        conn.close()


# Adapt only known legacy hooks in the in-memory release. Abort on source drift
# instead of silently reintroducing legacy boot writes on the shared origin.
def replace_once(source, old, new):
    if source.count(old)!=1:
        raise ValueError('Review changed Workbench source hook: '+old[:60])
    return source.replace(old,new,1)


def guard_workspace(name, source):
    if name=='company-workspace.js':
        def omit(start, end):
            nonlocal source
            a=source.index(start)
            b=source.index(end,a)
            source=source[:a]+source[b:]
        omit('const retiredCompanyKeys=', 'const isLocalWorkbench8872=')
        omit('function clearRetiredWorkbenchRecords()', 'const companyBaseBoot=')
        omit('function companyImportVerifiedHyundai(', 'function companySeeds()')
        omit('function companyApplyHyundaiOwner()', 'const companyNewButton=')
        omit('  clearRetiredWorkbenchRecords();', ' ({s,demo}=records[activeRecord]);')
        source=replace_once(source,'boot=function(){',r"""
let ravenArchiveSnapshot, ravenArchiveReady=false;
function validatedArchive(raw){
 const archive=JSON.parse(raw);
 if(archive?.schema!==1||!archive.records||!Object.hasOwn(archive.records,'primary')||
    !Object.values(archive.records).every(insured))throw Error('Invalid company archive');
 return archive;
}
function writeCompanyArchive(value){
 if(!ravenArchiveReady||localStorage.getItem(companyKey)!==ravenArchiveSnapshot)
  throw Error('Company archive changed.');
 validatedArchive(value);
 localStorage.setItem(companyKey,value);
 ravenArchiveSnapshot=value;
}
boot=function(){
 ravenArchiveReady=false;""")
        source=replace_once(source,' ({s,demo}=records[activeRecord]);',r"""
  ravenArchiveSnapshot=localStorage.getItem(companyKey);
  if(ravenArchiveSnapshot!==null){
   const archive=validatedArchive(ravenArchiveSnapshot);
   records=archive.records;
   activeRecord=Object.hasOwn(records,archive.active)?archive.active:'primary';
  }
  ravenArchiveReady=true;
 }catch{
  // Fail closed on a direct deep link as well as on the launcher entry point.
  location.replace('/start.html?invalid=1');
 }
 ({s,demo}=records[activeRecord]);""")
        source=replace_once(source,'selectRecord(id);go(\'flow\');',"selectRecord(id);persist();go('flow');")
        source=replace_once(source,
            'const trackerProposalOwners=()=>records.inbox?.s?.proposalOwners||{};',
            """const trackerProposalOwners=(source=records)=>({
 ...window.workbenchEnquiryOwners?.(source),...source.inbox?.s?.proposalOwners
});""")
        source=replace_once(source,'if(next)map[id]=next;else delete map[id];',
            "if(next||id.startsWith('rfq-'))map[id]=next;else delete map[id];")
        source=replace_once(source,'localStorage.setItem(companyKey,JSON.stringify(',
                             'writeCompanyArchive(JSON.stringify(')
        source=replace_once(source,
            "alert('Local storage could not save this change. Do not close this tab until storage is available.');",
            """alert(err.message==='Company archive changed.'?
 'The workspace changed or could not be validated. Reload before saving. No records overwritten.':
 'Local storage could not save this change. Do not close this tab until storage is available.');
 throw err;""")
    elif name in ('company-proposal-booking.js','pilot-tracker-details.js','workbench-proposal-trash.js'):
        source=replace_once(source,'localStorage.setItem(companyKey,','writeCompanyArchive(')
    elif name=='tracker-owner-cards.js':
        source=replace_once(source,
            "stored=JSON.parse(localStorage.getItem(companyKey)||'null')?.records?.inbox?.s?.proposalOwners||{};",
            "stored=trackerProposalOwners(JSON.parse(localStorage.getItem(companyKey)||'null')?.records||{});")
        source=replace_once(source,'inbox.proposalOwners={...current,','inbox.proposalOwners={...before,')
    elif name=='workbench-proposal-metadata.js':
        source=replace_once(source,"(priorOwners?.[p.id]||'')===owner",
            "(trackerProposalOwners()[p.id]||'')===owner")
        source=replace_once(source,"if(owner)owners[p.id]=owner;",
            "if(owner||p.id.startsWith('rfq-'))owners[p.id]=owner;")
    elif name=='portfolio.js':
        source=replace_once(source,"journeyView='';persist();return true;","journeyView='';return true;")
    elif name=='bind.js':
        source=replace_once(source,'oldRender();if(demo){persist();','oldRender();if(demo){')
    elif name=='core.js':
        for before in ("'Task linked to '+s.opp+' · '+task.title);","'Task completed · '+t.title);"):
            source=replace_once(source,before+'render()',before+'persist();render()')
        source=replace_once(source,"let bookedNow=mode==='book'", "persist();let bookedNow=mode==='book'")
    elif name=='start.html':
        source=replace_once(source,'if(!saved){','if(saved===null){')
    return source


def assets(port):
    """Expose only manifest browser files plus the reviewed Raven overlay, never private siblings."""
    public = {}
    allowed = json.loads((ROOT/'PACKAGE-MANIFEST.sha256.json').read_text(encoding='utf8'))['files']
    base_files = [APP/Path(n).name for n in allowed if Path(n).parent==Path('app')
                  and Path(n).suffix.lower() in {'.js','.css','.png','.html'}
                  and Path(n).name not in EXCLUDE and Path(n).name not in OVERLAYS]
    for p in base_files+[HERE/name for name in OVERLAYS]:
        if p.is_symlink() or not p.is_file() or p.resolve().parent not in (APP,HERE):
            raise ValueError('Missing local browser asset: '+p.name)
        raw=p.read_bytes()
        if p.suffix in ('.js','.html'):
            source=guard_workspace(p.name,raw.decode('utf-8-sig'))
            if p.name=='index.html':
                for name in EXCLUDE:
                    source=re.sub(r'<script src="'+re.escape(name)+r'(\?[^"]*)?" defer></script>','',source)
                scripts=''.join(f'<script src="/{name}" defer></script>' for name in SCRIPTS)
                styles=''.join(f'<link rel="stylesheet" href="/{name}">' for name in STYLES)
                source=source.replace('</head>',styles+'</head>',1).replace('</body>',scripts+'</body>',1)
            if p.parent==APP:
                source=source.replace("location.port==='8872'",f"location.port==='{port}'").replace("location.port!=='8872'",f"location.port!=='{port}'")
            if p.name=='workbench-transfer-20261212.html':
                source=source.replace('127.0.0.1:8872',f'127.0.0.1:{port}')
            if p.name=='workbench-rfq-studio.js':
                source=source.replace('http://127.0.0.1:8883','/documents')
            raw=source.encode()
        mime={'.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8',
              '.html':'text/html; charset=utf-8','.png':'image/png'}[p.suffix]
        public['/'+p.name]=(mime,raw)
    public['/']=public['/index.html']
    public['/favicon.ico']=public['/acme-emblem.png']
    return public

class Handler(rfq.Handler):

    def metered_openai(self, kind, operation, result_ok=None):
        measured={}
        connect=raven_api_meter.capture_connection(model,measured)
        return self.track_api(kind,lambda: operation(connect),result_ok,measure=lambda: measured or None)

    def track_api(self, kind, operation, result_ok=None, measure=None):
        server = self.server
        with server.api_usage_lock:
            server.api_usage[kind]['attempted'] += 1
        good = False
        try:
            result = operation()
            good = result_ok(result) if result_ok else True
            return result
        finally:
            with server.api_usage_lock:
                server.api_usage[kind]['completed' if good else 'failed'] += 1
            try:
                if server.persistent:
                    raven_api_meter.record(kind,measure() if callable(measure) else measure if good else None)
            except Exception:
                server.api_meter_error=True

    def approved(self):
        return self.headers.get('Origin') == self.server.origin and self.local()

    def local(self):
        return self.headers.get('Host') == self.server.address

    def do_GET(self):
        if not self.local():
            return self.reply(403)
        path = urlsplit(self.path).path
        if path == '/raven/cost-usage':
            try:
                parts=parse_qs(urlsplit(self.path).query,max_num_fields=2)
                cutoffs={}
                for p in ('openai','sarvam'):
                    value=parts.get(p,[None])[0]
                    value=float(value) if value is not None else None
                    if value is not None and not 0 <= value <= time.time()+86400:
                        raise ValueError('Invalid date')
                    cutoffs[p]=value
                if set(parts)-set(cutoffs):
                    raise ValueError('Unexpected filters')
                if getattr(self.server,'api_meter_error',False):
                    return self.reply(503,{'error':'Some usage could not be stored.'})
                return self.reply(200,raven_api_meter.read_summary(cutoffs,persistent=self.server.persistent))
            except ValueError:
                return self.reply(400,{'error':'Invalid snapshot date.'})
            except Exception:
                return self.reply(503,{'error':'Local estimates are unavailable.'})
        if path == '/raven/api-usage':
            with self.server.api_usage_lock:
                counts = {kind: dict(values) for kind, values in self.server.api_usage.items()}
            return self.reply(200, {'scope': 'server-session', 'since': self.server.api_usage_since,
                'openai_configured': bool(self.server.keys.get('openai')), 'sarvam_configured': bool(self.server.keys.get('sarvam')), 'counts': counts})
        if path=='/status':
            return self.reply(200,{'version':'ACMEI-Raven-1','configured':bool(self.server.keys.get('openai')),
                  'sarvam':bool(self.server.keys.get('sarvam')), 'languages':[k for k,v in models.items() if (v/'am/final.mdl').is_file()]})
        if path not in self.server.files:
            return self.reply(404)
        mime,data = self.server.files[path]
        self.send_response(200)
        self.send_header('Content-Type',mime)
        self.send_header('Cache-Control','no-store')
        self.send_header('X-Content-Type-Options','nosniff')
        self.send_header('Referrer-Policy','no-referrer')
        self.send_header('Content-Security-Policy',"default-src 'self'; connect-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' blob: data:; media-src 'self' blob: data:; object-src 'none'; frame-ancestors 'none'; form-action 'self'; base-uri 'none'")
        self.send_header('Content-Length',str(len(data)))
        self.end_headers()
        self.wfile.write(data)


    def connect_provider(self):
        if self.headers.get('X-Workbench-Settings')!='connect-v1' or self.headers.get('X-Approve')!='connect-once':
            return self.reply(403)
        try:
            length = int(self.headers.get('Content-Length','0'))
            if not 1 <= length <= 2048 or self.headers.get('Content-Type') != 'application/json':
                return self.reply(400, {'error':'Invalid connection request.'})
            value = json.loads(self.rfile.read(length))
            if not isinstance(value, dict) or set(value) != {'provider','key','remember'}:
                return self.reply(400, {'error':'Invalid connection request.'})
            provider, key, keep = value['provider'], provider_keys.decode_key(value['key']), value['remember']
            if provider not in provider_keys.PROVIDERS or not key or type(keep) is not bool:
                return self.reply(400, {'error':'Check the provider and key format. No key changed.'})
        except (ValueError, TypeError, UnicodeError):
            return self.reply(400, {'error':'Invalid connection request.'})
        server = self.server
        if not server.persistent:
            return self.reply(403,{'error':'The isolated preview uses simulated connections only.'})
        if not server.provider_connect_lock.acquire(False):
            return self.reply(429, {'error':'A connection test is already running.'})
        try:
            now = time.monotonic()
            previous = server.provider_connect_at.get(provider)
            if previous is not None and now - previous < 4:
                return self.reply(429, {'error':'Wait a few seconds before trying again.'})
            server.provider_connect_at[provider] = now
            if provider == 'openai':
                code=self.metered_openai('openai_connect',lambda c:check_openai(key,c),lambda x:x==200)
                if code!=200:
                    return self.reply(502,{'error':self.provider_connect_error(code),'provider_status':code})
            else:
                sample='Raven ready.'
                self.track_api('sarvam_connect',lambda:synthesize(sample,'en-IN',key),bool,
                               raven_api_meter.sarvam_text(len(sample)))
            if keep:
                try:
                    provider_keys.remember(provider, key)
                except (OSError, ValueError):
                    return self.reply(500, {'error':'The test passed, but Windows could not save the key securely. No key changed.'})
            server.keys[provider] = key
            return self.reply(200, {'connected':True, 'remembered':keep})
        except SarvamProviderError as exc:
            return self.reply(502, {'error':self.provider_connect_error(exc.status), 'provider_status':exc.status})
        except Exception:
            return self.reply(502, {'error':'The provider test could not be verified. No key changed.'})
        finally:
            server.provider_connect_lock.release()

    @staticmethod
    def provider_connect_error(code):
        if code in (401,403):
            return 'The provider rejected the key or permissions. No key changed.'
        if code == 402:
            return 'The provider reports insufficient credits. No key changed.'
        if code == 429:
            return 'The provider reports a rate or quota limit. No key changed.'
        if code == 404:
            return 'This key cannot access the configured model. No key changed.'
        return 'The provider test failed. No key changed.'

    def do_POST(self):
        if not self.approved():
            return self.reply(403)
        if self.path=='/raven/whatif-review':
            return raven_whatif.handle(self,self.server.keys,model)
        if self.path=='/raven/provider-connect':
            return self.connect_provider()
        if self.path.startswith('/documents/'):
            self.path = self.path.removeprefix('/documents')
            return super().do_POST()
        if self.headers.get('X-Workbench-Voice')=='call-v1' and self.path=='/speech/health':
            return self.reply(200,{'engine':'vosk','language':'en-IN','sampleRate':16000})
        try:
            length = int(self.headers.get('Content-Length',0))
            if not 1 <= length <= 384000:
                return self.reply(413)
            lang = self.headers.get('X-Language','en-IN')
            if lang not in models:
                return self.reply(400)
            data = self.rfile.read(length)
            if len(data)!=length:
                return self.reply(400)
            if self.headers.get('X-Workbench-Voice')!='call-v1':
                return self.reply(403)
            if self.path=='/speech/transcribe':
                if length%2 or not models[lang].is_dir():
                    return self.reply(422)
                return self.reply(200,{'text':listen(data,lang)})
            if self.path not in ('/sarvam/listen','/sarvam/speak'):
                return self.reply(404)
            key=self.server.keys.get('sarvam')
            if self.headers.get('X-Approve')!='sarvam-once' or not key:
                return self.reply(403)
            if self.path=='/sarvam/listen':
                if length%2 or length<2500:
                    return self.reply(400)
                transcript=self.track_api('sarvam_listen',lambda:speech(data,lang,key),
                                          measure=raven_api_meter.sarvam_audio(length/32000))
                return self.reply(200,{'text':transcript})
            text=data.decode()
            if text not in GENERIC_SPEECH:
                return self.reply(400,{'error':'Speech is limited to approved generic messages.'})
            audio=self.track_api('sarvam_speak',lambda:synthesize(text,lang,key),bool,
                                 raven_api_meter.sarvam_text(len(text)))
            return self.reply(200,{'audio':audio})
        except SarvamProviderError as exc:
            self.reply(502,{'error':'Sarvam could not process the request. Use text.','provider_status':exc.status})
        except Exception:
            self.reply(502,{'error':'Speech unavailable. Continue with text.'})


def configure(server, persistent):
    server.persistent=persistent
    server.keys=provider_keys.restore() if persistent else {}
    server.api_usage_since=datetime.now(timezone.utc).isoformat()
    server.api_usage_lock=threading.Lock()
    server.provider_connect_lock=threading.Lock()
    server.provider_connect_at={}
    server.api_usage={k:dict(attempted=0,completed=0,failed=0)
        for k in ('openai','sarvam_listen','sarvam_speak','openai_connect','sarvam_connect')}


def start():
    parser=argparse.ArgumentParser()
    parser.add_argument('--port',type=int,choices=[8872,8894],default=8894)
    parser.add_argument('--open',action='store_true')
    args=parser.parse_args()
    files=assets(args.port)
    with ThreadingHTTPServer((host,args.port),Handler) as server:
        server.address=f'{host}:{args.port}'
        server.origin='http://'+server.address
        server.files=files
        configure(server,args.port==8872)
        url=server.origin+('/start.html' if args.port==8872 else '/?workspace=acmei-company-1#home')
        print('ACMEI Workbench Raven | '+url,flush=True)
        try:
            if args.open:
                edge=Path(os.environ['ProgramFiles(x86)'])/'Microsoft/Edge/Application/msedge.exe'
                if edge.is_file():
                    subprocess.Popen([str(edge),url])
            server.serve_forever()
        except KeyboardInterrupt:
            pass

if __name__=='__main__':
    start()
