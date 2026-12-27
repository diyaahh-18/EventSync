import os,secrets
def register_test_account(p):
 assert os.environ['ISOLATED']=='1'
 login=dict(username='test_'+secrets.token_hex(6),password=secrets.token_urlsafe(20))
 assert p.request.post(os.environ['URL']+'/api/account/register',data=login).ok
 return login
