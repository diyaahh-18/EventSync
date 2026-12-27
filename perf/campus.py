"""70 simulated attendees sharing one egress IP, first 30-second poll."""
from load import asyncio,httpx,server,url,clock,here,collections,json,stats
async def trial():
 with server() as origin:
  async with httpx.AsyncClient(base_url=url,trust_env=False,timeout=10,headers={'origin':origin}) as c:
   t=clock()
   rows=[]
   async def hit(i,stage,path):
    at=clock()
    r=await c.get(path)
    rows.append(dict(visitor=i,stage=stage,start=at-t,ms=(clock()-at)*1000,status=r.status_code))
    if path.startswith('/api') and r.status_code==200:assert r.json()['approved']['venue']=='Central Arena'
    return r.is_success
   async def visit(i):
    await asyncio.sleep(i*.25)
    if await hit(i,'page','/live/pulse'):
     await hit(i,'decision','/api/live/pulse')
     await asyncio.sleep(30)
     await hit(i,'refresh','/api/live/pulse')
   await asyncio.gather(*(visit(i) for i in range(70)))
   print('elapsed',clock()-t)
   for stage in ['page','decision','refresh']:
    sub=[r for r in rows if r['stage']==stage]
    print(stage,collections.Counter(r['status'] for r in sub),stats([r['ms'] for r in sub if r['status']==200]))
   (here/'campus.json').write_text(json.dumps(rows,indent=2))
asyncio.run(trial())
