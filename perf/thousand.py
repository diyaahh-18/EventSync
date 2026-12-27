"""Fixed localhost schedule, including independent API probes for rejected pages."""
from load import asyncio,httpx,server,url,clock,here,collections,json,stats
import sys,math
async def trial():
 with server() as origin:
  async with httpx.AsyncClient(base_url=url,trust_env=False,timeout=10,headers={'origin':origin},limits=httpx.Limits(max_connections=100,max_keepalive_connections=80)) as c:
   t=clock()
   rows=[]
   async def hit(i,stage,path):
    at=clock()
    try:
     r=await c.get(path)
     code=r.status_code
     if code==200:
      assert ('id=decision' in r.text if stage=='page' else r.json()['approved']['venue']=='Central Arena')
    except httpx.HTTPError:code=0
    rows.append(dict(visitor=i,stage=stage,start=at-t,ms=(clock()-at)*1000,status=code))
   async def visit(i):
    await asyncio.sleep(max(0,t+i*.02-clock()))
    await hit(i,'page','/live/pulse')
    await hit(i,'decision','/api/live/pulse')
    await asyncio.sleep(30)
    await hit(i,'refresh','/api/live/pulse')
   await asyncio.gather(*(visit(i) for i in range(1000)))
   print('elapsed',clock()-t)
   for stage in ['page','decision','refresh']:
    sub=[r for r in rows if r['stage']==stage]
    print(stage,collections.Counter(r['status'] for r in sub),stats([r['ms'] for r in sub if r['status']==200]))
   print('complete',1000-len({r['visitor'] for r in rows if r['status']!=200}))
   (here/'campus1000'/(sys.argv[1]+'.json')).write_text(json.dumps(rows,indent=2))
asyncio.run(trial())
