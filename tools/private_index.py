"""Build an offline, user-local index. No network or public export."""
from pathlib import Path
from concurrent.futures import ProcessPoolExecutor
import sqlite3, os, fitz, zipfile, xml.etree.ElementTree as ET

def extract(path):
    fitz.TOOLS.mupdf_display_errors(False)
    fitz.TOOLS.mupdf_display_warnings(False)
    try:
        if path.suffix.lower()=='.pdf':
            with fitz.open(path) as doc:
                if doc.needs_pass: return 'locked', []
                return 'ok', [(p.number+1,p.get_text()) for p in doc]
        with zipfile.ZipFile(path) as z:
            parts=[n for n in z.namelist() if n in ('word/document.xml','xl/sharedStrings.xml') or (n.startswith('ppt/slides/slide') and n.endswith('.xml'))]
            return 'ok',[(i,' '.join(ET.fromstring(z.read(n)).itertext())) for i,n in enumerate(parts,1)]
    except Exception as exc:
        return type(exc).__name__,[]

if __name__=='__main__':
    import sys
    base=Path(os.environ['LOCALAPPDATA'])/'MedQuiz'/'private'
    base.mkdir(parents=True,exist_ok=True)
    db=sqlite3.connect(base/'library.sqlite')
    db.executescript("""CREATE TABLE IF NOT EXISTS docs(id INTEGER PRIMARY KEY,path TEXT UNIQUE,stamp TEXT,status TEXT);
    CREATE VIRTUAL TABLE IF NOT EXISTS pages USING fts5(doc UNINDEXED,page UNINDEXED,body);""")
    todo=[]
    for root in sys.argv[1:]:
        for p in Path(root).resolve().rglob('*'):
            if p.name.startswith('~$') or p.suffix.lower() not in ('.pdf','.pptx','.docx','.xlsx'):continue
            stamp=str(p.stat().st_mtime_ns)+'-'+str(p.stat().st_size)
            if not db.execute("SELECT 1 FROM docs WHERE path=? AND stamp=? AND status='ok'",(str(p),stamp)).fetchone():
                todo.append((p,stamp))
    with ProcessPoolExecutor(max_workers=4) as pool:
        for start in range(0,len(todo),8):
            batch=todo[start:start+8]
            for (p,stamp),(status,rows) in zip(batch,pool.map(extract,[p for p,_ in batch])):
                with db:
                    db.execute('INSERT INTO docs(path,stamp,status) VALUES(?,?,?) ON CONFLICT(path) DO UPDATE SET stamp=excluded.stamp,status=excluded.status',(str(p),stamp,status))
                    key=db.execute('SELECT id FROM docs WHERE path=?',(str(p),)).fetchone()[0]
                    db.execute('DELETE FROM pages WHERE doc=?',(key,))
                    db.executemany('INSERT INTO pages VALUES(?,?,?)',((key,n,t) for n,t in rows if t.strip()))
    print(db.execute('SELECT status,count(*) FROM docs GROUP BY status').fetchall(),db.execute('SELECT count(*) FROM pages').fetchone())
