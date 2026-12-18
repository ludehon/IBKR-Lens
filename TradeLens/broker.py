"""Parse text-based English IBKR Trade Confirmation Reports. Never store the PDF."""
import collections, datetime as dt, hashlib, io, re, sys
from decimal import Decimal
from pathlib import Path
sys.path.insert(0,str(Path(__file__).with_name('pypdf.zip')))
from pypdf import PdfReader

class ImportIssue(Exception):
    pass

def amount(v):
    if not re.fullmatch(r'[+-]?(?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d+)?',v):
        raise ImportIssue('Unrecognized number format. Use a standard English confirmation report.')
    return Decimal(v.replace(',',''))

def read_pdf(data):
    if not data.startswith(b'%PDF-'):
        raise ImportIssue('This file is not a PDF.')
    reader=PdfReader(io.BytesIO(data))
    if reader.is_encrypted and not reader.decrypt(''):
        raise ImportIssue('Export an unlocked copy of the report first.')
    if len(reader.pages)>600:
        raise ImportIssue('Choose a shorter report of up to 600 pages.')
    return [' '.join(l.split()) for page in reader.pages for l in page.extract_text(extraction_mode='layout').replace('−','-').splitlines() if l.strip()]

def contract(s):
    m=re.fullmatch(r'([A-Z0-9.\-]{1,12}) (\d{1,2})([A-Z]{3})(\d{2}) (\d+(?:\.\d+)?) ([CP])',s)
    if not m:raise ImportIssue('Unsupported option description. Use the standard equity and index options format.')
    root,d,month,yr,px,right=m.groups()
    mo='JAN FEB MAR APR MAY JUN JUL AUG SEP OCT NOV DEC'.split().index(month)+1
    expiry=dt.date(2000+int(yr),mo,int(d))
    strike=amount(px)
    if strike*1000!=int(strike*1000) or strike>=100000: raise ImportIssue('Unsupported strike precision.')
    code=expiry.strftime('%y%m%d')+right+f'{int(strike*1000):08d}'
    key=f'{root} {int(d):02d}{month}{yr} {format(strike.normalize(),"f")} {right}'
    return key,root+' '+code,dict(group='Options',root=root,expiry=expiry.isoformat(),strike=float(strike),right=right,code=root+code)

def parse(lines,salt):
    if not any('Trade Confirmation Report' in l for l in lines[:30]):
        raise ImportIssue('Use the English IBKR Trade Confirmation Report with selectable text. Activity statements and scans use a different layout.')
    orders=[]; info={}; total={}; summed=collections.defaultdict(Decimal)
    section='';currency=None; table=False
    for line in lines:
        if line=='Financial Instrument Information':
            section='info';continue
        if section=='info':
            o=re.match(r'([A-Z0-9.\-]+) (\d{6}[CP]\d{8}) .+? \d+ (\S+) (\S+) (\d+(?:\.\d+)?) (\d{4}-\d{2}-\d{2}) ',line)
            if o:
                root,code,under,exchange,mult,expiry=o.groups()
                for item in info.values():
                    if item.get('code')==root+code:
                        if item['expiry']!=expiry:raise ImportIssue('Inconsistent option expiration dates.')
                        item.update(multiplier=float(mult),exchange=exchange)
                continue
            m=re.fullmatch(r'([A-Z0-9][A-Z0-9.\- ]{0,14}?) (.+?) (\d{3,}) ([A-Z]{2}[A-Z0-9]{10}) (\S+) (\S+) 1 (\S+).*',line)
            if m:
                sym,name,conid,isin,_,exchange,kind=m.groups()
                info[sym]=dict(name=name[:85],isin=isin,exchange=exchange,group='ETFs' if kind in ('ETF','ETP','ETN') else 'Stocks')
            continue
        if line=='Trades':
            table=True;continue
        if not table: continue
        if line=='Stocks':
            section='stocks';currency=None;continue
        if line in ('Equity and Index Options','Equity Options','Index Options','Stock Options'):
            section='options';currency=None;continue
        if line in ('Forex','Bonds','Futures','Mutual Funds','Warrants','CFDs','Metals','Cryptocurrencies','Rights') or line.endswith('Options'):
            section='other';continue
        if section not in ('stocks','options'):continue
        if re.fullmatch('[A-Z]{3}',line):
            currency=line;continue
        m=re.match(r'Total (.+?) \((Bought|Sold)\) (\S+)',line)
        if m:
            s,d,q=m.groups()
            total[s,currency,'BUY' if d=='Bought' else 'SELL']=abs(amount(q))
            continue
        if not re.search(r'\b(BUY|SELL)\b',line) or line.startswith('Total '):continue
        m=re.fullmatch(r'([A-Za-z0-9.\-]+) (.+?) (\d{4}-\d\d-\d\d),? (\d\d:\d\d:\d\d) (?:\d{4}-\d\d-\d\d|-) (\S+) (BUY|SELL) (.+)',line)
        if not m or not currency:
            raise ImportIssue('Unrecognized order row. The file was skipped to avoid importing incomplete trades.')
        account,s,date,time,venue,side,tail=m.groups()
        if venue!='-': continue  # details of fills, already included in the parent order
        alias=s
        if section=='options':
            s,alias,contract_info=contract(s)
            info[s]=contract_info
        elif not re.fullmatch(r'[A-Z0-9][A-Z0-9.\- ]{0,18}',s):
            raise ImportIssue('Unsupported stock symbol. No orders imported from this file.')
        dt.datetime.strptime(date+' '+time,'%Y-%m-%d %H:%M:%S')
        parts=tail.split()
        if len(parts)<5:raise ImportIssue('Incomplete trade amounts.')
        qty,px,gross,cost,fee=map(amount,parts[:5])
        if qty==0 or px<=0 or (side=='BUY')!=(qty>0) or not 1980<=int(date[:4])<=dt.date.today().year+1:
            raise ImportIssue('Check trade dates, order sides and prices in this report.')
        kind=parts[5] if len(parts)>5 and re.fullmatch(r'[A-Z0-9]+',parts[5]) else 'OTHER'
        acct=hashlib.sha256((salt+account).encode()).hexdigest()[:24]
        orders.append(dict(acct=acct,s=s,date=date,time=time,side=side,q=str(abs(qty)),p=str(px),value=str(abs(gross)),fee=str(abs(cost+fee)),kind=kind,currency=currency))
        summed[alias,currency,side]+=abs(qty)
        codes=set(parts[-1].split(';'))
        orders[-1]['effect']='Open' if 'O' in codes else 'Close' if 'C' in codes else ''
    if not orders:raise ImportIssue('No stock, ETF or option order summaries found. Include the Trades section with order totals.')
    if total and (set(total)!=set(summed) or any(summed[k]!=v for k,v in total.items())):
        raise ImportIssue('Share quantities did not match IBKR totals. This report was not imported.')
    return orders,info

def key(t):
    return (t['acct'],t['s'],t['currency'],t['date'],t['time'],t['side'],Decimal(t['q']),Decimal(t['p']))

suffix={'IBIS2':'.DE','IBIS':'.DE','GETTEX2':'.DE','XETRA':'.DE','AEB':'.AS','SBF':'.PA','BVME.ETF':'.MI','BVME':'.MI','EBS':'.SW','LSEETF':'.L','LSE':'.L','TSE':'.TO','SEHK':'.HK','ASX':'.AX','TSEJ':'.T','BM':'.MC','FWB':'.F','EBR':'.BR'}
def instrument(s,currency,meta):
    exchange=meta.get('exchange','')
    root=s.replace(' ','-').replace('.','-')
    post=suffix.get(exchange,'' if currency=='USD' else None)
    if post=='.HK':root=root.zfill(4)
    symbol=root+post if post is not None else ''
    if meta.get('group')=='Options':
        symbol=meta['code'] if currency=='USD' else ''
    return dict(**meta,currency=currency,symbol=symbol,prices={},vol={})

def merge(db,orders,info):
    assets=db['assets']
    existing=collections.Counter(map(key,db['orders']))
    adds=[];fresh={}
    for t in orders:
        s=t['s'];meta=info.get(s,{})
        asset=assets.get(s) or fresh.get(s)
        if not asset:
            fresh[s]=instrument(s,t['currency'],meta)
        elif asset['currency']!=t['currency'] or (asset.get('isin') and meta.get('isin') and asset['isin']!=meta['isin']):
            raise ImportIssue('Conflicting listing for '+s+'. The report was skipped to keep currencies and securities separate.')
        k=key(t)
        if existing[k]:existing[k]-=1
        else:adds.append(t)
    assets.update(fresh)
    db['orders'].extend(adds)
    db['orders'].sort(key=lambda t:(t['date'],t['time']),reverse=True)
    return dict(added=len(adds),duplicates=len(orders)-len(adds),symbols=list(dict.fromkeys(t['s'] for t in adds)),earliest=min((t['date'] for t in adds),default=None))
