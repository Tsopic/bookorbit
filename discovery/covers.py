"""Warm a bounded cache of thumbnails from the catalog's three image hosts."""
from concurrent.futures import ThreadPoolExecutor
from hashlib import sha256
from pathlib import Path
import json
import re
import sys
import time
from urllib.parse import urlsplit
from urllib.request import build_opener, HTTPRedirectHandler, Request

def allowed(url):
    u=urlsplit(url)
    return u.scheme=='https' and (u.netloc in {'covers.openlibrary.org','www.gutenberg.org','covers.openlibrary.org.s3.amazonaws.com','archive.org'} or
        re.fullmatch(r'(?:is[0-9]+-ssl\.mzstatic\.com|ia[0-9]+\.us\.archive\.org|[a-z0-9-]+\.archive\.org)',u.netloc))

class CoverRedirect(HTTPRedirectHandler):
    def redirect_request(self,req,fp,code,msg,headers,newurl):
        if not allowed(newurl):
            raise ValueError('unsupported redirect')
        return super().redirect_request(req,fp,code,msg,headers,newurl)

def cache_one(pair):
    url,path=pair
    if path.exists() or not allowed(url):
        return
    try:
        req=Request(url,headers={'User-Agent':'FolioDiscovery/1.0 (personal library)'})
        with build_opener(CoverRedirect()).open(req, timeout=9) as r:
            data=r.read(800001)
        if len(data)<=800000 and data.startswith(b'\xff\xd8\xff'):
            tmp=path.with_suffix('.tmp')
            tmp.write_bytes(data)
            tmp.replace(path)
    except (OSError,ValueError):
        pass
    finally:
        time.sleep(0.35)

def warm(root,shelves):
    folder=root/'covers'
    folder.mkdir(exist_ok=True)
    jobs={}
    for i in range(48):
        for s in shelves:
            if len(s['books'])<=i:continue
            b=s['books'][i]
            url=b['coverUrl']
            jobs[url]=folder/(sha256(url.encode()).hexdigest()[:24]+'.jpg')
    def publish():
        for s in shelves:
            for b in s['books']:
                path=jobs[b['coverUrl']]
                b['thumbnail']='/discovery-data/covers/'+path.name if path.exists() else ''
        tmp=root/'catalog.tmp'
        tmp.write_text(json.dumps(shelves,ensure_ascii=False,separators=(',',':')))
        tmp.replace(root/'catalog.json')
    publish()
    with ThreadPoolExecutor(max_workers=4) as pool:
        for i,_ in enumerate(pool.map(cache_one,jobs.items())):
            if i%52==51:publish()
    publish()
    keep=set(jobs.values())
    for path in folder.glob('*.jpg'):
        if path not in keep and time.time()-path.stat().st_mtime>86400:path.unlink()
    print('Local covers',sum(path.exists() for path in keep),'of',len(keep),flush=True)

if __name__=='__main__':
    root=Path(sys.argv[1])
    warm(root,json.loads((root/'catalog.json').read_text()))
