"""ACMEI Raven review of user-approved hypothetical ROI inputs."""
import http.client
import json
import math
import threading

_FIELDS = ('manualOpex','autoOpex','capex','annualTonnes')
_MAX_VALUE = 1e12
_MAX_ATTEMPTS = 3
_LOCK = threading.Lock()
_SCHEMA = {'type':'object','additionalProperties':False,'required':['advice'],
           'properties':{'advice':{'type':'string'}}}
_INSTRUCTIONS = (
    'Give one or two concise sentences about which uncertainty to validate first for this '
    'HYPOTHETICAL manual-versus-automatic ROI calculation. Compare 10% lower manual '
    'annual cost, 10% higher automatic annual cost, and 10% higher investment. '
    'Payback is investment divided by positive annual savings. If an option has no positive '
    'savings say payback is not reached under that assumption. Do not create a proposal, '
    'invent numbers, or assert real-work findings. Do not repeat calculated amounts or '
    'payback estimates. Advise what input to verify, not whether to commit money. '
    'Return only the schema.'
)

def inputs_only(packet):
    if not isinstance(packet, dict) or set(packet) != {'confirmed','inputs'} or packet['confirmed'] is not True:
        raise ValueError('No approval')
    raw = packet['inputs']
    if not isinstance(raw, dict) or set(raw) != set(_FIELDS):
        raise ValueError('Unexpected data')
    result={}
    for k in _FIELDS:
        n=raw[k]
        if type(n) not in (int,float) or not 0 <= n <= _MAX_VALUE or not math.isfinite(n):
            raise ValueError('Invalid number')
        result[k]=float(n)
    if result['capex']<1 or result['annualTonnes']<1:
        raise ValueError('Missing basis')
    return result

def review(key, model, inputs, connect=None):
    body={'model':model,'store':False,'input':json.dumps(inputs,separators=(',',':'),allow_nan=False),
          'instructions':_INSTRUCTIONS,'reasoning':{'effort':'none'},'max_output_tokens':120,
          'text':{'format':{'type':'json_schema','name':'raven_roi_review','strict':True,'schema':_SCHEMA}}}
    conn=(connect or http.client.HTTPSConnection)('api.openai.com',timeout=15)
    try:
        conn.request('POST','/v1/responses',json.dumps(body).encode(),
                     {'Authorization':'Bearer '+key,'Content-Type':'application/json'})
        rsp=conn.getresponse()
        if rsp.status!=200:
            return 502,{'error':'OpenAI rejected the review. No automatic retry.', 'provider_status':rsp.status}
        obj=json.loads(rsp.read(24000))
        parts=[p['text'] for x in obj.get('output',[]) if x.get('type')=='message'
               for p in x.get('content',[]) if p.get('type')=='output_text']
        if obj.get('status')!='completed' or len(parts)!=1:
            raise ValueError('Incomplete response')
        value=json.loads(parts[0])
        if not isinstance(value,dict) or set(value)!={'advice'} or not isinstance(value['advice'],str):
            raise ValueError('Invalid response')
        advice=value['advice'].strip()
        if not 1<=len(advice)<=550:
            raise ValueError('Unexpected output length')
        return 200,{'advice':advice}
    finally:
        conn.close()

def handle(h, keys, model):
    if not h.approved() or h.headers.get('X-Workbench-WhatIf')!='hypothetical-review-v1':
        return h.reply(403,{'error':'Use the Workbench approval control before any review.'})
    try:
        length=int(h.headers.get('Content-Length','0'))
        if not 1<=length<=512 or h.headers.get('Content-Type')!='application/json':
            raise ValueError('Invalid content')
        raw=h.rfile.read(length)
        if len(raw)!=length:
            raise ValueError('Truncated')
        numeric=inputs_only(json.loads(raw))
    except (ValueError,TypeError,OverflowError,UnicodeError):
        return h.reply(400,{'error':'Only the four approved hypothetical numeric fields are accepted.'})
    key=keys.get('openai')
    if not key:
        return h.reply(503,{'error':'OpenAI is not connected. The local comparison is ready; use API Settings if you want AI review.'})
    fingerprint=tuple(numeric[k] for k in _FIELDS)
    with _LOCK:
        used=getattr(h.server,'raven_whatif_attempts',None)
        if used is None:
            used=h.server.raven_whatif_attempts=set()
        if fingerprint in used:
            return h.reply(429,{'error':'This numeric set already used its one review attempt. No retry was sent.'})
        if len(used)>=_MAX_ATTEMPTS:
            return h.reply(429,{'error':'This server session reached its three-request review cap. Continue locally.'})
        used.add(fingerprint)
    try:
        return h.reply(*h.metered_openai('openai',lambda c:review(key,model,numeric,connect=c),lambda x:x[0]==200))
    except Exception:
        return h.reply(502,{'error':'Could not verify the OpenAI review. No retry was sent.'})
