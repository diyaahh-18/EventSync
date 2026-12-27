"""Supplemental HTTP payload measurements against the same demo board."""
from load import server, httpx, url, here, json
result=[]
with server() as origin, httpx.Client(base_url=url, trust_env=False,headers={"origin":origin}) as c:
    b=c.get("/api").json()
    def update(route, action, **extra):
        r=c.post(route,json=dict(action=action,id=b['id'],revision=b['revision'],**extra))
        r.raise_for_status()
        if action=="judge":c.headers["cookie"]=r.headers["set-cookie"].split(";")[0]
        return r.json()
    b=update("/api","judge",scenario="venue")
    q="?judge="+b["id"]
    for size in (7,50,150):
        while b["revision"]<size:
            b=update("/api"+q,"approve",details={**b["approved"],"venue":"Festival Hall "+str(b["revision"])})
        full,head,page=[c.get(path+q) for path in ["/api","/api/current","/api/history"]]
        assert full.json()["approved"]==head.json()["approved"]==page.json()["items"][0]["details"]
        result.append(dict(entries=size,full=len(full.content),current=len(head.content),history=len(page.content),items=len(page.json()["items"])))
print(result)
(here/"history.json").write_text(json.dumps(result,indent=2))
