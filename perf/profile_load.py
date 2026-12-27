"""Bounded, disposable, single-origin load measurements. No external target option."""
import os, tempfile, subprocess, time, json, asyncio, httpx, math, collections, pathlib, statistics
from contextlib import contextmanager
from time import perf_counter as clock
here=pathlib.Path(__file__).resolve().parent
url='http://127.0.0.1:4393'
@contextmanager
def server(prod=True):
 with tempfile.TemporaryDirectory() as root:
  origin='https://eventsync.example' if prod else url
  env=dict(PATH=os.environ['PATH'],HOME=root,DATA_DIR=root,PORT='4393',HOST='127.0.0.1',EVENTSYNC_SKIP_DOTENV='1',PUBLIC_ORIGIN=origin,CONTACT_EMAIL='test@example.org',ACCESS_MODE='personal',NODE_ENV='production' if prod else 'development')
  with tempfile.TemporaryFile() as log:
   p=subprocess.Popen(['node','--import','./perf/probe.mjs','server.mjs'],cwd=here.parent,env=env,stderr=log)
   try:
    for _ in range(100):
     assert p.poll() is None
     if os.fstat(log.fileno()).st_size:
      assert b'listening' in os.pread(log.fileno(),500,0)
      break
     time.sleep(.1)
    else: raise RuntimeError('no server')
    yield origin
   finally:
    p.terminate();p.wait(timeout=15)
def stats(values):
 v=sorted(values)
 return dict(n=len(v),median=round(statistics.median(v),3),p95=round(v[math.ceil(.95*len(v))-1],3),maximum=round(v[-1],3)) if v else {}
async def run():
 rows=[]; batches=[]
 with server() as origin:
  async with httpx.AsyncClient(base_url=url,trust_env=False,timeout=10,headers={'origin':origin}) as c:
   async def wave(route,cnt,level,label):
    async def one():
     t=clock()
     try:
      res=await c.get(route)
      latency=(clock()-t)*1000
      status=res.status_code
      if status==200:
       if route=='/':assert 'Did every invite?' in res.text
       else:assert res.json()['approved']['venue']=='Central Arena'
      rows.append(dict(label=label,level=level,status=status,ms=latency,bytes=len(res.content)))
     except httpx.HTTPError as e:rows.append(dict(label=label,level=level,status=type(e).__name__,ms=(clock()-t)*1000))
    async def worker():
     for _ in range(cnt//level):await one()
    t=clock()
    await asyncio.gather(*(worker() for _ in range(level)))
    batches.append(dict(label=label,level=level,seconds=clock()-t))
   for route in ['/','/api','/api/live/pulse']:
    await wave(route,5,1,'warm')
   for order in [[1,5,15],[5,15,1],[15,1,5]]:
    for level in order:
     for route in ['/','/api','/api/live/pulse']:
      await wave(route,15,level,route)
   await wave('/api/live/pulse',60,15,'same-IP burst')
   pulse=(await c.get('/api')).json()
   def cmd(b,a,**kw):return dict(id=b['id'],revision=b['revision'],action=a,**kw)
   j=await c.post('/api',json=cmd(pulse,'judge',scenario='venue'))
   j.raise_for_status()
   board=j.json();path='/api?judge='+board['id']
   cookie=j.headers['set-cookie'].split(';')[0]
   async def write(b,i):
    t=clock()
    r=await c.post(path,headers={'cookie':cookie},json=cmd(b,'approve',details={**b['approved'],'venue':'Hall '+str(i)}))
    return r,(clock()-t)*1000
   timing=[]
   for i in range(20):
    r,ms=await write(board,i);r.raise_for_status();board=r.json();timing.append(ms)
   race=await asyncio.gather(*(write(board,i) for i in range(20,28)))
   counts=collections.Counter(r.status_code for r,_ in race)
   final=(await c.get(path,headers={'cookie':cookie})).json()
   assert counts=={200:1,409:7} and final['revision']==board['revision']+1
 results=[]
 for label,level in dict.fromkeys((r['label'],r['level']) for r in rows):
  sub=[r for r in rows if r['label']==label and r['level']==level]
  good=[r for r in sub if r['status']==200]
  elapsed=sum(b['seconds'] for b in batches if b['label']==label and b['level']==level)
  results.append(dict(route=label,clients=level,codes=dict(collections.Counter(r['status'] for r in sub)),ok_per_sec=round(len(good)/elapsed,1),**stats([r['ms'] for r in good])))
 report=dict(summary=results,writes=stats(timing),race=dict(counts),write_ms=timing,rows=rows,batches=batches)
 (here/'roundtrip.json').write_text(json.dumps(report,indent=2))
 print(*results,stats(timing),counts,sep='\n')
if __name__=='__main__':asyncio.run(run())
