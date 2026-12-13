"""ACMEI Raven metering. Stores request metadata, never bodies, replies or credentials."""
import http.client
import json
import math
import os
from pathlib import Path
import sqlite3
from contextlib import closing
import time

OPENAI_NANO = (0.20, 0.02, 1.25)
SARVAM_LISTEN = 0.49
SARVAM_SPEAK = 3.00
_TARIFF_DATE = '2026-12-13'

def db_path():
    root = os.environ.get('LOCALAPPDATA')
    if not root:
        raise OSError('Local usage directory unavailable')
    return Path(root) / 'ACMEI' / 'Workbench8872Raven' / 'raven-api-meter.sqlite3'

def openai_usage(data, requested_model):
    if not isinstance(data, dict) or not isinstance(data.get('usage'), dict):
        return None
    u = data['usage']
    i, o = u.get('input_tokens'), u.get('output_tokens')
    if any(type(t) is not int or not 0 <= t <= 10_000_000 for t in (i,o)):
        return None
    d = u.get('input_tokens_details')
    cached = d.get('cached_tokens') if isinstance(d,dict) else None
    if cached is not None and (type(cached) is not int or not 0 <= cached <= i):
        return None
    actual = data.get('model') or requested_model
    allowed = actual == 'gpt-5.4-nano' or (isinstance(actual,str) and actual.startswith('gpt-5.4-nano-'))
    tier = data.get('service_tier')
    rate = OPENAI_NANO
    cost = ((i-(cached or 0))*rate[0]+(cached or 0)*rate[1]+o*rate[2])/1_000_000 if allowed and tier in (None,'default','auto','standard') else None
    return {'cost':cost,'input':i,'output':o,'seconds':0.0,'characters':0}

def capture_connection(model, result, factory=None):
    factory = factory or http.client.HTTPSConnection
    class Response:
        def __init__(self,r):
            self.r=r
            self.status=r.status
        def read(self,*args,**kwargs):
            raw=self.r.read(*args,**kwargs)
            if self.status==200:
                try:
                    measured=openai_usage(json.loads(raw),model)
                    if measured is not None:
                        result.update(measured)
                except (ValueError,TypeError):
                    pass
            return raw
        def __getattr__(self,key):
            return getattr(self.r,key)
    class Connection:
        def __init__(self,*args,**kwargs):
            self.c=factory(*args,**kwargs)
        def getresponse(self):
            return Response(self.c.getresponse())
        def __getattr__(self,key):
            return getattr(self.c,key)
    return Connection

def sarvam_audio(seconds):
    if not 0 <= seconds <= 600 or not math.isfinite(seconds):
        return None
    return {'cost':seconds*SARVAM_LISTEN/60,'seconds':seconds,'characters':0,'input':0,'output':0}

def sarvam_text(characters):
    if type(characters) is not int or not 0 <= characters <= 3500:
        return None
    return {'cost':characters*SARVAM_SPEAK/1000,'seconds':0.0,'characters':characters,'input':0,'output':0}

def provider_for(kind):
    return 'openai' if kind.startswith('openai') else 'sarvam' if kind.startswith('sarvam') else None

def record(kind, measure):
    provider=provider_for(kind)
    if not provider:
        return
    path=db_path()
    path.parent.mkdir(parents=True,exist_ok=True)
    m=measure or {}
    with closing(sqlite3.connect(path,timeout=3)) as db, db:
        db.execute('CREATE TABLE IF NOT EXISTS meter (at REAL, provider TEXT, cost REAL, input INTEGER, output INTEGER, seconds REAL, characters INTEGER)')
        db.execute('INSERT INTO meter VALUES (?,?,?,?,?,?,?)',(time.time(),provider,m.get('cost'),m.get('input',0),m.get('output',0),m.get('seconds',0.0),m.get('characters',0)))

def read_summary(cutoffs, persistent=True):
    result={}
    path=db_path() if persistent else None
    for p in ('openai','sarvam'):
        result[p]={'measured':0,'unpriced':0,'amount':0.0,'since_amount':0.0,'since_unpriced':0,'input_tokens':0,'output_tokens':0,'seconds':0.0,'characters':0,'tracking_from':None}
    if path and path.is_file():
        with closing(sqlite3.connect(path.as_uri()+"?mode=ro",uri=True,timeout=3)) as db, db:
            for p,acc in result.items():
                cut=cutoffs[p]
                data=db.execute('SELECT COUNT(cost), COUNT(*)-COUNT(cost), COALESCE(SUM(cost),0), COALESCE(SUM(input),0), COALESCE(SUM(output),0), COALESCE(SUM(seconds),0), COALESCE(SUM(characters),0), MIN(at) FROM meter WHERE provider=?',(p,)).fetchone()
                for k,value in zip(('measured','unpriced','amount','input_tokens','output_tokens','seconds','characters','tracking_from'),data):
                    acc[k]=value
                if cut is not None:
                    acc['since_amount'],acc['since_unpriced']=db.execute('SELECT COALESCE(SUM(cost),0), COUNT(*)-COUNT(cost) FROM meter WHERE provider=? AND at>=?',(p,cut)).fetchone()
    return {'scope':'workbench-estimated-local-usage','tariff_date':_TARIFF_DATE,'providers':result}
