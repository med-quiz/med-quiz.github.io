"""Import only the pinned public glossary. Never accept user-supplied file paths."""
import getpass
import json
import re
import urllib.request
import urllib.error
from pathlib import Path

class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, *args):
        return None

def upload(token, *, existing_ids=frozenset()):
    if len(token)<32:
        raise ValueError('RAG_INGEST_TOKEN must contain at least 32 characters')
    data=json.loads((Path(__file__).resolve().parents[1]/'rag/foundations.json').read_text('utf8'))
    rows=[]
    for x in data:
        if not re.fullmatch(r'AP-m[0-9]+-[0-9]+',x['b']):
            raise ValueError('Unexpected source')
        if x['b'] in existing_ids:
            continue
        rows.append(dict(src_type='public',src_id=x['b'],page=1,
            title='OpenStax Anatomy and Physiology 2e | '+x['section'][:150],
            body='OpenStax Anatomy and Physiology 2e (CC BY 4.0, glossary entry, not a page citation) — '+x['t']))
    client=urllib.request.build_opener(NoRedirect)
    added=0
    for start in range(0,len(rows),40):
        req=urllib.request.Request('https://med-quiz-ai-proxy.med-quiz-iuhw.workers.dev/rag/ingest',
            data=json.dumps({'chunks':rows[start:start+40]}).encode(),
            headers={'User-Agent':'Med-Quiz-Public-Importer/1.0','Content-Type':'application/json','X-RAG-Ingest-Token':token})
        try:
            with client.open(req,timeout=45) as response:
                result=json.load(response)
        except urllib.error.HTTPError as exc:
            raise SystemExit(f'HTTP {exc.code} after {start} confirmed records. Check D1 limits and source index before retrying.') from None
        else:
            if result.get('ok') is not True:
                raise RuntimeError('Import rejected')
            added+=result['inserted']
            print(f'Confirmed {min(start+40,len(rows))}/{len(rows)}, total D1 rows: {result["totalChunks"]}', flush=True)
    print('Public entries processed:',len(rows),'added:',added)

if __name__=='__main__':
    upload(getpass.getpass('RAG_INGEST_TOKEN: ').strip())
