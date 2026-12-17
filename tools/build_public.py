"""Build a static site from original study cards. Never copy the archive or personal PDFs."""
import json
import re
from pathlib import Path
from zipfile import ZipFile, ZIP_DEFLATED

root = Path(__file__).resolve().parent.parent
def read(path):
    return (root / path).read_text(encoding='utf-8')
def dump(obj):
    return json.dumps(obj,ensure_ascii=False,separators=(',',':'))

cards = json.loads(read('tools/review-questions.json'))
manifest = json.loads(read('pdfs/manifest.json'))
# Local summary pagination is independent of original lecture slide numbers.
local = {1:6,2:4,3:4,4:1,5:7,7:4,8:1,13:6,14:9,15:1,18:3,19:5,20:4,
         27:1,30:5,31:3,32:4,35:1,38:5,39:1,40:2,41:3,43:3,44:6}
supplements = [
 (7,6,'23','Which malaria parasite completes the list beyond the four classical human species?','P. knowlesi','P. ovale','P. vivax','Both P. vivax and P. ovale belong to the classical four. P. knowlesi is listed separately.'),
 (31,1,'2,46','Which infection in this group is caused by a DNA virus?','Chickenpox','Mumps','Rubella','Chickenpox is caused by varicella-zoster virus. Mumps and rubella viruses have RNA genomes.'),
 (39,1,'20,21','Which is a budding yeast?','Cryptococcus','Aspergillus','Mucor','Cryptococcus is a yeast. The two alternative genera illustrate moulds.'),
 (40,2,'28,38,40,42','Which pair is associated with impetigo?','S. aureus and S. pyogenes','E. coli and Enterococcus','Mumps virus and rubella virus','S. aureus and S. pyogenes are typical causes of this superficial infection.'),
 (44,6,'8,9','Which viral protein contains the receptor-binding domain discussed in the SARS-CoV-2 lecture?','Spike','Nucleocapsid','Membrane','Spike carries the binding domain. ACE2 is on the host side.'),
 (30,5,'9,11','Which description fits the genetic material of influenza A?','Negative-sense RNA','Double-stranded DNA','Positive-sense RNA','The genome is segmented, negative-sense single-stranded RNA.'),
 (12,19,'35','Which HPV pair belongs to the low-risk group?','6 and 11','16 and 18','31 and 33','The latter two pairs belong to the high-risk group.')]
wrong = {
1:('The same infection can occur at the same site.','The same organism can affect people with different immune status.'),
2:('Jenner is associated with smallpox vaccination.','Fleming is associated with penicillin.'),
3:('Congenital rubella is linked to infection during pregnancy.','Congenital syphilis primarily involves transmission during pregnancy.'),
4:('Bacterial cells lack a membrane-bound nucleus.','Archaea are prokaryotic.'),
5:('This is a staphylococcus.','This is a different species of streptococcus.'),
7:('Culex is a different mosquito genus from the vector in the malaria example.','Aedes is not the vector in this malaria example.'),
8:('Trematodes are flukes.','Nematodes are roundworms.'),
13:('Active transmission contradicts latent infection.','Symptoms of TB disease are absent in the latent state.'),
14:('This is the upper limit of the initiation window in this example.','One week is shorter than the indicated course.'),
15:('These organisms are fungi.','These are viruses, outside the bacterial group in this comparison.'),
17:('Folate metabolism is a different antimicrobial target.','Penicillins do not primarily target ribosomes.'),
18:('Tetanus is absent from the MR vaccine.','Hepatitis B is absent from the MR vaccine.'),
19:('Enterococcus is not a typical leading community pneumonia pathogen.','This organism is better known for urinary infections.'),
20:('Group B streptococcus is particularly important in neonates.','E. coli is especially relevant to neonatal meningitis.'),
27:('Malaria risk varies with the itinerary. It does not top this frequency comparison.','Severity and frequency are different measures. This illness is uncommon among travelers.'),
30:('Four undercounts the genome segments.','The influenza A genome is segmented.'),
31:('The thyroid is in the anterior neck.','The adrenal glands lie above the kidneys.'),
32:('This is a different staphylococcal species.','This belongs to a different genus.'),
35:('Hepatitis B and D are associated with blood or body fluid exposure.','Hepatitis B and C are primarily bloodborne in this comparison.'),
38:('This organism is better known for enteric disease.','This is a respiratory pathogen rather than a typical resident oral group.'),
39:('The course groups both with yeasts.','The course places both in the yeast or yeast-like group.'),
40:('Fascia is much deeper than the affected layer.','Subcutaneous fat lies below the dermis.'),
41:('Specific antivirals exist for influenza.','Specific antivirals exist for herpes simplex.'),
43:('Marburg virus belongs to the filoviruses.','Ebola virus belongs to the filoviruses.'),
44:('CD4 is a receptor associated with HIV.','The insulin receptor is involved in metabolic signaling.')}
other_wrong=[
 ('P. ovale is among the classical four.','P. vivax is among the classical four.'),
 ('Mumps virus has an RNA genome.','Rubella virus has an RNA genome.'),
 ('Aspergillus is a mould.','Mucor is a mould.'),
 ('This is not the typical pair in the skin infection comparison.','Both agents are viruses. Impetigo is bacterial.'),
 ('Nucleocapsid is associated with viral RNA.','Membrane protein has a structural role distinct from receptor binding.'),
 ('The influenza genome is RNA.','The genome has the opposite polarity.'),
 ('Both are high-risk HPV types.','Both belong to the higher-risk group.')]

bank = {}
def make(n,page,slides,prompt,a,b,c,reason,serial=1,feedback=None):
    lid=f'L{n:02}'
    order=[(i+n+serial)%3 for i in range(3)]
    opts=[[a,b,c][i] for i in order]
    feedback=feedback or wrong[n]
    assert len(set(opts))==3
    return dict(id=f'{lid}-C{serial:02}',prompt=prompt,options=opts,answer=[order.index(0)],
        explanation=reason,coreTakeaway=reason,format='single',isPastExam=False,isStarred=False,
        source='Course review',studyRef=manifest[lid]['title'],slideRef=f'{n}:{slides}',
        topicTag=manifest[lid]['title'],readerPages={lid:[page]} if page else {},
        optionDetails=[dict(why=('Correct.' if i==0 else feedback[i-1])) for i in order])
for key,slides,title,prompt,a,b,c,reason in cards:
    n=int(key)
    bank[f'L{n:02}']=[make(n,local.get(n),slides,prompt,a,b,c,reason)]
additions = json.JSONDecoder().raw_decode(read('course.js').split('const courseAdditions = ')[1])[0]
for lid,q in additions.items():
    group=bank.setdefault(lid,[])
    group.append(dict(q,id=f'{lid}-C{len(group)+1:02}'))
for row,feedback in zip(supplements,other_wrong,strict=True):
    lid=f'L{row[0]:02}'
    bank.setdefault(lid,[]).append(make(*row,serial=len(bank[lid])+1,feedback=feedback))
ids=[q['id'] for group in bank.values() for q in group]
assert len(ids)==len(set(ids))==48
assert all(0<p<=manifest[lid]['count'] for group in bank.values() for q in group for lid,pp in q['readerPages'].items() for p in pp)
meta={'domains':{},'totalQuestions':len(ids)}
with ZipFile(root.parent/'Med-Quiz-Hybrid.zip','w',ZIP_DEFLATED) as out:
    for path in ['index.html','account.html','question-ids.js','zk-auth.js','quiz-markdown.js','medical-rag.js','rag/foundations.json','rag/credits.html','favicon.svg','pdfs/manifest.json']:
        if path == 'index.html':
            out.writestr(path, read(path).replace('818',str(len(ids))).replace('id="slideScope"', 'id="slideScope" style="display:none"'))
        else:
            out.write(root/path,path)
    # Derive the public index only from the review cards packaged here.
    out.writestr('rag/quiz_kb.json',dump([
        dict(id=q['id'],tg=q['topicTag'],t=q['coreTakeaway'])
        for group in bank.values() for q in group
    ]))
    # Read block IDs and ordering only. Build new content and retrieval data from scratch.
    for domain in ['overview','bacterial','parasitic','viral','fungal','syndrome','stewardship']:
        blocks=[]
        notes=[]
        for old in json.loads(read('data/'+domain+'.json')):
            lid=old['id']
            if lid not in bank: continue
            title=manifest[lid]['title']
            blocks.append(dict(id=lid,num=old['num'],shortTitle=title,title=title,questions=bank[lid],
                               starredSummary='',examWeight='',pastExamCount=0))
            notes.append(dict(b=lid,l=title,p=1,t=' '.join(q['explanation'] for q in bank[lid])))
        meta['domains'][domain]=sum(len(block['questions']) for block in blocks)
        out.writestr('data/'+domain+'.json',dump(blocks))
        out.writestr('rag/'+domain+'.json',dump(notes))
    assert sum(meta['domains'].values())==len(ids)
    course=re.sub(r'const courseIds = new Set\(.*?\);','const courseIds = new Set('+dump(ids)+');',read('course.js'))
    # The review questions already belong to their domain files.
    course=re.sub(r'const courseAdditions = .*?;\n\nfunction courseQuestions', 'const courseAdditions = {};\n\nfunction courseQuestions',course,flags=re.S)
    out.writestr('course.js',course)
    quiz=re.sub(r'window\.(DOMAIN|COURSE)_META = .*?;',lambda m:'window.'+m[1]+'_META = '+dump(meta)+';',read('infectious-diseases-quiz.html'))
    out.writestr('infectious-diseases-quiz.html',quiz)
    out.writestr('README.txt','Educational review only. No medical advice or institutional endorsement. Serve via HTTPS. PDFs stay on this device unless you choose encrypted library sync. No original exam questions are included.')
