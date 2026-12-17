"""Build the public terminology index solely from pinned CC BY 4.0 OpenStax XML."""
from concurrent.futures import ThreadPoolExecutor
import json, urllib.request, xml.etree.ElementTree as ET
from pathlib import Path
from tempfile import TemporaryDirectory

REV='b0058a743bdd2cc08196abaaa7d5469970c0d80c'
BASE='https://raw.githubusercontent.com/openstax/osbooks-anatomy-physiology/'+REV+'/'
def fetch(path):
    with urllib.request.urlopen(BASE+path,timeout=30) as res:
        return res.read()
def text(node):
    return ' '.join(''.join(node.itertext()).split())
def module(mid):
    root=ET.fromstring(fetch('modules/'+mid+'/index.cnxml'))
    title=text(root.find('{*}title'))
    items=[]
    for d in root.findall('.//{*}definition'):
        term=d.find('{*}term')
        meaning=d.find('{*}meaning')
        if term is None or meaning is None: continue
        name,body=text(term),text(meaning)
        if not name or not body: continue
        items.append(dict(b='AP-'+mid+'-'+str(len(items)+1),l=name,t=name+' — '+body,section=title))
    return items
if __name__=='__main__':
    book=ET.fromstring(fetch('collections/anatomy-and-physiology-2e.collection.xml'))
    assert book.find('.//{*}license').get('url')=='http://creativecommons.org/licenses/by/4.0/'
    modules=[m.get('document') for m in book.findall('.//{*}module')]
    with ThreadPoolExecutor(6) as pool:
        rows=[item for group in pool.map(module,modules) for item in group]
    assert len(rows)>3000
    Path('rag/foundations.json').write_text(json.dumps(rows,ensure_ascii=False,separators=(',',':')),encoding='utf8')
    print(len(rows))
