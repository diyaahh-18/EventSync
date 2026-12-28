"""Launch a disposable localhost-only service for the browser suite."""
import tempfile,sys,subprocess,time,os,urllib.request
def run_group(port,scripts):
 with tempfile.TemporaryDirectory(prefix='eventsync-') as data:
    env={key:os.environ[key] for key in ('PATH','LANG','CHROMIUM','PLAYWRIGHT_BROWSERS_PATH','PYTHONPATH','DECODE_QR') if key in os.environ}
    env.update(HOME=data,EVENTSYNC_SKIP_DOTENV='1',PORT=str(port),DATA_DIR=data,HOST='127.0.0.1',NODE_ENV='development',URL='http://127.0.0.1:'+str(port),ISOLATED='1')
    env['OFFLINE_QR']='1' if scripts==['offline_test'] else '0'
    service=subprocess.Popen(['node','server.mjs'],env=env)
    try:
        for _ in range(60):
            if service.poll() is not None: raise RuntimeError('Test server failed')
            try:
                with urllib.request.urlopen(env['URL']+'/api/health',timeout=2) as response:
                    if response.status==200: break
            except OSError: time.sleep(.25)
        else: raise RuntimeError('Test server not ready')
        for script in scripts:
            subprocess.run([sys.executable,script+'.py'],env=env,check=True,timeout=300 if script=='scenarios_test' else 150)
    finally:
        service.terminate()
        service.wait(timeout=15)

from concurrent.futures import ThreadPoolExecutor
groups=[
 ['audit_ui','branding_test','welcome_test','browser','judge_test','scenarios_test','animation_test'],
 ['scan_test','export_test','events_test','poster_test'],
 ['focus_test','privacy_test','fix_all_test'],
 ['studio_test','live_test','reliability_test','ai_test']]
if sys.argv[1:]==['--security']:
    groups=[['privacy_test'],['live_test']]
elif os.getenv("DECODE_QR"): groups.append(["offline_test"])
with ThreadPoolExecutor(max_workers=2) as pool:
    list(pool.map(run_group,range(4201,4201+len(groups)),groups))

subprocess.run([sys.executable, "hosted/browser_test.py"], check=True, timeout=150)
