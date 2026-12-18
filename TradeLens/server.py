"""Loopback-only TradeLens app. Run with Python 3.9+ on macOS."""
import concurrent.futures,datetime as dt,io,json,math,os,re,subprocess,sys,tempfile,threading,webbrowser
from pathlib import Path
from secrets import token_hex
from http.server import BaseHTTPRequestHandler,ThreadingHTTPServer
from urllib.request import urlopen
from zoneinfo import ZoneInfo
from broker import read_pdf,parse,merge,ImportIssue

ROOT=Path(__file__).resolve().parent
PORT=int(os.environ.get('TRADELENS_PORT','8756'))
HOST='127.0.0.1:'+str(PORT)
URL='http://'+HOST
STATE=Path(os.environ.get('TRADELENS_DATA',ROOT/'library.json'))
SEED=ROOT/'seed.json'
EMPTY_LIBRARY_SALT=token_hex(32)
LOCK=threading.RLock()
REFRESH=threading.Lock()
os.umask(0o077)
LOGO_ORIGINS=('https://logoapi.sh', 'https://etf.deutsche-am.com')
CONTENT_SECURITY_POLICY=(
    "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; connect-src 'self'; "
    "img-src data: " + ' '.join(LOGO_ORIGINS) + "; base-uri 'none'; frame-ancestors 'none'; form-action 'none'"
)

def load():
    with LOCK:
        for path in (STATE,SEED):
            try:
                return json.loads(path.read_text())
            except FileNotFoundError:
                continue
        return {'salt':EMPTY_LIBRARY_SALT,'assets':{},'orders':[]}
def visible(db):
    assets={s:{k:v for k,v in x.items() if k not in ('isin','exchange')} for s,x in db['assets'].items()}
    return [assets,[{k:v for k,v in t.items() if k!='acct'} for t in db['orders']],db.get('checked',''),dt.date.today().isoformat()]
def html(db):
    template=(ROOT/'ui.html').read_text()
    data=json.dumps(visible(db),separators=(',',':')).replace('<','\\u003c')
    return template.replace('/*STYLE*/',(ROOT/'ui.css').read_text()).replace('/*SCRIPT*/',(ROOT/'ui.js').read_text()).replace('/*DATA*/',data)
def atomic(path,text):
    with tempfile.NamedTemporaryFile('w',dir=path.parent,encoding='utf-8',delete=False) as out:
        out.write(text)
        out.flush()
        os.fsync(out.fileno())
    os.replace(out.name,path)
def save(db):
    atomic(STATE,json.dumps(db,separators=(',',':')))
    if STATE==ROOT/'library.json':
        try:atomic(ROOT.parent/'TradeLens.html',html(db))
        except OSError:pass

def quotes(asset,year):
    ticker=asset['symbol']
    if not re.fullmatch('[A-Z0-9][A-Z0-9.-]{0,40}',ticker):return None
    begin=int(dt.datetime(year,1,1,tzinfo=dt.timezone.utc).timestamp())
    now=dt.datetime.now(dt.timezone.utc)
    end=int((now.replace(hour=0,minute=0,second=0,microsecond=0)+dt.timedelta(days=1)).timestamp())
    for site in ('query1','query2'):
        url=f'https://{site}.finance.yahoo.com/v8/finance/chart/{ticker}?interval=1d&period1={begin}&period2={end}'
        try:
            raw=subprocess.run(['/usr/bin/curl','-q','-fsS','--max-time','14','--max-filesize','10000000','-A','Mozilla/5.0',url],capture_output=True,timeout=16,check=True)
            data=json.loads(raw.stdout)['chart']['result'][0]
            m=data['meta']
            if m['symbol'].upper()!=ticker or m['currency']!=asset['currency']:return None
            if (m['instrumentType']=='OPTION')!=(asset.get('group')=='Options'):return None
            tz=ZoneInfo(m['exchangeTimezoneName'])
            today=now.astimezone(tz).date()
            closed=m.get('currentTradingPeriod',{}).get('regular',{}).get('end',float('inf'))+900<now.timestamp()
            bars=data['indicators']['quote'][0]
            prices={};vol={};ohlc={}
            for i,(stamp,price) in enumerate(zip(data['timestamp'],bars['close'])):
                if not price or not math.isfinite(price) or price<=0:continue
                date=dt.datetime.fromtimestamp(stamp,tz).date()
                if date.year<year or date>today or (date==today and not closed):continue
                d=date.isoformat()
                if asset.get('expiry') and d>asset['expiry']:continue
                prices[d]=round(price,5 if price<100 else 4)
                vals=[(bars.get(k) or [])[i] if len(bars.get(k) or [])>i else None for k in ('open','high','low')]
                if all(v is not None and math.isfinite(v) and v>0 for v in vals):
                    o,h,l=[round(v,5 if v<100 else 4) for v in vals]
                    c=prices[d]
                    if l<=min(o,c)<=max(o,c)<=h:
                        ohlc[d]=[o,h,l,c]
                volumes=bars.get('volume') or []
                if i<len(volumes) and volumes[i]!=None:vol[d]=int(volumes[i])
            if prices:return prices,vol,ohlc
        except (ValueError,TypeError,KeyError,IndexError,OSError,subprocess.SubprocessError):pass
    return None

def refresh():
    with REFRESH:
        before=load()
        year=min([2026]+[int(t['date'][:4]) for t in before['orders']])
        with concurrent.futures.ThreadPoolExecutor(max_workers=4) as pool:
            jobs={s:pool.submit(quotes,x,year) for s,x in before['assets'].items()}
            results={s:j.result() for s,j in jobs.items()}
        with LOCK:
            db=load();failed=[];added=0
            for s,r in results.items():
                asset=db['assets'][s]
                if not r:
                    failed.append(s);continue
                for field,items in zip(('prices','vol','ohlc'),r):
                    if field=='prices':added+=len(items.keys()-asset[field].keys())
                    asset.setdefault(field,{}).update(items)
                    asset[field]=dict(sorted(asset[field].items()))
            if len(failed)<len(results):
                db['checked']=dt.datetime.now().astimezone().isoformat(timespec='seconds')
                save(db)
            return dict(data=visible(db),updated=len(results)-len(failed),failed=failed,added=added)

class Handler(BaseHTTPRequestHandler):
    def log_message(self,*args):pass
    def send(self,data,code=200,typ='application/json'):
        buf=(json.dumps(data,separators=(',',':')) if typ=='application/json' else data).encode()
        self.send_response(code)
        for k,v in [('Content-Type',typ+'; charset=utf-8'),('Cache-Control','no-store'),('X-Content-Type-Options','nosniff'),('Referrer-Policy','no-referrer'),('Content-Security-Policy',CONTENT_SECURITY_POLICY),('Content-Length',str(len(buf)))]:
            self.send_header(k,v)
        self.end_headers();self.wfile.write(buf)
    def do_GET(self):
        if self.headers.get('Host')!=HOST:return self.send({},403)
        if self.path=='/health':return self.send({'app':'TradeLens'})
        if self.path=='/':return self.send(html(load()),200,'text/html')
        self.send({},404)
    def do_POST(self):
        if self.headers.get('Host')!=HOST or self.headers.get('Origin')!=URL or self.headers.get('X-TradeLens')!='1':
            return self.send({},403)
        try:
            if self.path=='/refresh':return self.send(refresh())
            if self.path!='/import':return self.send({},404)
            length=int(self.headers.get('Content-Length','0'))
            if not 0<length<=35*1024*1024:raise ImportIssue('Use PDFs under 35 MB each.')
            self.connection.settimeout(45)
            data=self.rfile.read(length)
            try:orders,info=parse(read_pdf(data),load()['salt'])
            except ImportIssue:raise
            except Exception:raise ImportIssue('Could not read the PDF. Check that it is an unlocked, English IBKR Trade Confirmation Report.')
            with LOCK:
                db=load();summary=merge(db,orders,info)
                if summary['added']:save(db)
            self.send(dict(**summary,data=visible(db)))
        except ImportIssue as e:self.send(dict(error=str(e)),422)
        except Exception:self.send(dict(error='Operation failed. Check the local app and free disk space, then retry.'),500)

if __name__=='__main__':
    launch='--no-browser' not in sys.argv
    try:server=ThreadingHTTPServer(('127.0.0.1',PORT),Handler)
    except OSError:
        try:
            with urlopen(URL+'/health',timeout=2) as res:running=json.load(res)=={'app':'TradeLens'}
        except Exception:running=False
        if not running:sys.exit('Port is busy. Close the other app on '+HOST+' and retry.')
        if launch:webbrowser.open(URL)
        sys.exit(0)
    load()
    print('TradeLens is running at '+URL+'\nKeep this window open while using the app. Press Control-C to stop.',flush=True)
    if launch:webbrowser.open(URL)
    try:server.serve_forever()
    except KeyboardInterrupt:server.server_close()
