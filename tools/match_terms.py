"""Count exact public glossary matches privately, without publishing any paths or text."""
from pathlib import Path
import os, sqlite3, json
base=Path(os.environ['LOCALAPPDATA'])/'MedQuiz'/'private'
with sqlite3.connect((base/'library.sqlite').as_uri()+'?mode=ro',uri=True) as db:
    matches={}
    for item in json.loads(Path('rag/foundations.json').read_text(encoding='utf8')):
        term=item['l'].strip()
        if len(term)<4:continue
        query='"'+term.replace('"','""')+'"'
        rows=db.execute('SELECT doc,page FROM pages WHERE pages MATCH ? LIMIT 5',(query,)).fetchall()
        if rows:matches[item['b']]=rows
    (base/'matches.json').write_text(json.dumps(matches))
    print('Exact matches (not medical validation):',len(matches))
