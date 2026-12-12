"""Refresh a public, credential-free catalog. No library or user data leaves BookOrbit."""
from datetime import datetime, timezone
from html import unescape
import json
from covers import warm
import re
import sys
import time
from pathlib import Path
from urllib.request import Request, urlopen
from urllib.parse import urlparse

ROOT = Path(sys.argv[1])
FILE = ROOT / 'catalog.json'
APPLE = 'https://itunes.apple.com/us/rss/toppaidebooks/limit=50/'
SHELVES = [
    ('trending', 'Trending', 'Open Library', 'https://openlibrary.org/trending/daily.json?limit=60'),
    ('bestsellers', 'Bestsellers', 'Apple Books · US', APPLE+'json'),
    ('business', 'Business', 'Apple Books · US', APPLE+'genre=9009/json'),
    ('entrepreneurship', 'Entrepreneurship', 'Apple Books · US', APPLE+'genre=10007/json'),
    ('investing', 'Investing', 'Open Library', 'investments'),
    ('classics', 'Free classics', 'Project Gutenberg via Gutendex', 'https://gutendex.com/books/?languages=en'),
    ('fiction', 'Fiction', 'Apple Books · US', APPLE+'genre=9031/json'),
    ('psychology', 'Psychology', 'Open Library', 'psychology'),
    ('science', 'Science', 'Apple Books · US', APPLE+'genre=9019/json'),
    ('biography', 'Biography', 'Apple Books · US', APPLE+'genre=9008/json'),
    ('mystery', 'Mystery', 'Apple Books · US', APPLE+'genre=9032/json'),
    ('fantasy', 'Fantasy', 'Open Library', 'fantasy'),
    ('audiobooks', 'Top audiobooks', 'Apple Books · US', 'https://rss.marketingtools.apple.com/api/v2/us/audio-books/top/50/audio-books.json'),
]
def clean(value, size=360):
    return ' '.join(unescape(re.sub('<[^>]+>', ' ', str(value or ''))).split())[:size]

def item(provider, key, title, authors, cover, link, description='', genre=''):
    host = urlparse(cover).hostname or ''
    if not (host in ('covers.openlibrary.org','www.gutenberg.org') or host.endswith('.mzstatic.com')):
        return
    if not cover.startswith('https://') or urlparse(link).hostname not in ('books.apple.com','openlibrary.org','www.gutenberg.org'):
        return
    authors = [clean(a, 200) for a in authors[:5] if a]
    if not authors or not clean(title) or not key:
        return
    return dict(provider=provider, providerId=str(key)[:200], title=clean(title), authors=authors,
                coverUrl=cover, sourceUrl=link, description=clean(description, 1400), genre=clean(genre, 50))

def parse(key, data):
    if key == 'classics':
        for b in data['results']:
            if b['copyright'] is not False or 'application/epub+zip' not in b['formats']:
                continue
            authors = [' '.join(reversed(a['name'].split(', ',1))) for a in b['authors']]
            yield item('gutenberg',b['id'],b['title'],authors,b['formats'].get('image/jpeg',''),
                       'https://www.gutenberg.org/ebooks/'+str(b['id']),(b.get('summaries') or [''])[0])
    elif key == 'audiobooks':
        for b in data['feed']['results']:
            yield item('apple-audio',b['id'],re.sub(r' \(Unabridged\)$','',b['name']),[b['artistName']],
                       b['artworkUrl100'].replace('100x100bb.png','400x400bb.jpg'),b['url'],genre=b['genres'][0]['name'])
    elif 'feed' in data:
        for b in data['feed']['entry']:
            cover = b['im:image'][-1]['label'].rsplit('/',1)[0]+'/300x450bb.jpg'
            yield item('itunes',b['id']['attributes']['im:id'],b['im:name']['label'],[b['im:artist']['label']],cover,
                       b['id']['label'],b.get('summary',{}).get('label'),b['category']['attributes']['label'])
    else:
        for b in data.get('works',data.get('docs',[])):
            if not b.get('cover_i') or not re.fullmatch('/works/OL[0-9]+W',b.get('key','')):
                continue
            yield item('openLibrary',b['key'].split('/')[-1],b['title'],b.get('author_name',[]),
                       f"https://covers.openlibrary.org/b/id/{b['cover_i']}-M.jpg?default=false",
                       'https://openlibrary.org'+b['key'],b.get('first_sentence',[''])[0] if b.get('first_sentence') else '')

def load(key, url):
    if not url.startswith('https:'):
        url='https://openlibrary.org/search.json?q=subject%3A'+url+'+language%3Aeng&sort=readinglog&limit=60&fields=key,title,author_name,cover_i,first_sentence'
    req = Request(url, headers={'User-Agent':'FolioDiscovery/1.0 (personal library)', 'Accept':'application/json'})
    with urlopen(req, timeout=22) as response:
        data = json.loads(response.read(5_000_000))
    books = {}
    for book in parse(key,data):
        if book:
            books.setdefault(book['title'].casefold(), book)
    if len(books)<5:
        raise ValueError('incomplete shelf')
    return list(books.values())[:48]

def refresh():
    old = {s['key']:s for s in json.loads(FILE.read_text())} if FILE.exists() else {}
    shelves = []
    for key,label,source,url in SHELVES:
        try:
            books=load(key,url)
            shelves.append(dict(key=key,label=label,source=source,updated=datetime.now(timezone.utc).isoformat(),books=books))
            print(key,len(books),flush=True)
        except Exception as error:
            print(key,type(error).__name__,str(error)[:110],flush=True)
            if key in old:
                shelves.append(old[key])
        time.sleep(1.2)
    if shelves:
        warm(ROOT,shelves)

if __name__ == '__main__':
    while True:
        refresh()
        if '--once' in sys.argv:
            break
        time.sleep(43200)
