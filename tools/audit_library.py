"""Offline capacity audit. Only counts and hashes leave memory, never book text."""
import collections, hashlib, json, os, sys, zipfile, zlib
from pathlib import Path
import xml.etree.ElementTree as ET
import fitz

out = Path(os.environ['LOCALAPPDATA'])/'MedQuiz'/'audit'
out.mkdir(parents=True, exist_ok=True)
fitz.TOOLS.mupdf_display_errors(False)
fitz.TOOLS.mupdf_display_warnings(False)
seen = set()
for root in map(Path, sys.argv[1:]):
    counts = collections.Counter()
    def count(text):
        raw = ' '.join(text.split()).encode()
        if len(raw)<80:
            counts['low_text_units']+=1
        if not raw: return
        h=hashlib.sha256(raw).digest()
        if h in seen:
            counts['duplicates']+=1
            return
        seen.add(h)
        counts['unique_bytes']+=len(raw)
        counts['compressed_bytes']+=len(zlib.compress(raw))
        counts['chunks_1800_bytes']+=(len(raw)+1799)//1800
    for p in sorted(root.rglob('*')):
        if not p.is_file(): continue
        ext=p.suffix.lower()
        counts[ext]+=1
        try:
            counts['bytes']+=p.stat().st_size
            if ext=='.pdf':
                with fitz.open(p) as doc:
                    if doc.needs_pass:
                        counts['locked']+=1
                        continue
                    for page in doc:
                        counts['pages']+=1
                        count(page.get_text())
            elif ext in ('.docx','.pptx','.xlsx'):
                with zipfile.ZipFile(p) as doc:
                    for entry in doc.namelist():
                        if entry in ('word/document.xml','xl/sharedStrings.xml') or (entry.startswith('ppt/slides/slide') and entry.endswith('.xml')):
                            count(' '.join(ET.fromstring(doc.read(entry)).itertext()))
            else: counts['other_files']+=1
        except Exception:
            counts['errors']+=1
    (out/(root.name+'.json')).write_text(json.dumps(counts,indent=2))
    print(root.name,counts,flush=True)
