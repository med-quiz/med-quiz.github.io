'use strict';
const el = id => document.getElementById(id);
const links = {
  7: [['Malaria', 'malaria'], ['Toxoplasmosis','toxoplasmosis']],
  8: [['Taeniasis','taeniasis'], ['Fish tapeworm','diphyllobothriasis']],
  24: [['Schistosomiasis','schistosomiasis'], ['Ascariasis','ascariasis']]
};
const notes = {
  "35":"HBV serology · In a recovering patient, IgM anti-HBc can be detectable before anti-HBs appears. Anti-HBs together with anti-HBc and absent HBsAg supports recovery from natural infection. Vaccination alone does not produce anti-HBc.",
  "4": "Deeper review · Archaea form their own domain alongside Bacteria and Eukaryotes. Fungi and animals belong to the eukaryotic branch.",
  "7": "Further distinctions · The four classical human malaria parasites are P. malariae, P. ovale, P. vivax and P. falciparum. The course also lists P. knowlesi. In the comparison of protozoa, Toxoplasma illustrates internal budding (endodyogeny).",
  "13": "Distinguish infection from disease · People with latent TB infection do not spread TB to others. An absence of symptoms by itself does not establish the diagnosis.",
  "14": "Retroviral enzymes · Reverse transcriptase makes DNA from an RNA template. Integrase acts on viral DNA, while protease processes proteins.",
  "30": "Genome type · The segments are negative-sense single-stranded RNA, not DNA.",
  "31": "Compare genomes · Mumps, measles and rubella viruses contain RNA. Varicella-zoster virus is a DNA virus.",
  "32": "Reading a susceptibility report · A zone diameter is a distance, whereas an MIC is a concentration. In the lecture example an MIC of 4 μg/mL falls in the resistant category when the stated threshold is ≥4 μg/mL. Breakpoints vary by drug and organism.",
  "34": "Cell structure · Fungi are eukaryotes with membrane-bound nuclei. Bacteria are prokaryotes and viruses are acellular.",
  "39": "Terminology · Cryptococcus is a budding yeast. The course groups Pneumocystis with yeast-like fungi. Aspergillus and Mucor are examples of moulds.",
  "40": "Common causes · Staphylococcus aureus and Streptococcus pyogenes are associated with impetigo.",
  "44": "Distinguish the two sides · The spike protein carries the receptor-binding domain. ACE2 is the receptor on the host cell."
};
const pictures = {
  34:[4803,'Tinea pedis on the sole of the foot. This example shows plantar scaling.'],
  40:[14923,'Illustration of impetigo affecting the cheek and temple.']
};
const arrow = '<path d="M-8 -4L0 0L-8 4" stroke="#13766b" fill="none" stroke-width="2"/>';
function diagram(id, labels) {
  const frame = (h, drawing) => '<svg viewBox="0 0 660 '+h+'" role="img" aria-label="'+labels.join(', ')+'">'+drawing+'</svg>';
  const label = (x,y,s) => '<text x="'+x+'" y="'+y+'" text-anchor="middle" font-size="16" font-weight="600" fill="#173847">'+s+'</text>';
  const box = (x,y,s) => '<rect x="'+(x-99)+'" y="'+(y-23)+'" width="198" height="46" fill="white" rx="12" stroke="#acc9c5"/>'+label(x,y+5,s);
  const path = d => '<path d="'+d+'" stroke="#13766b" fill="none" stroke-width="2"/>';
  if (id===8) return frame(204,box(330,30,'Adult tapeworm')+box(136,102,'Eggs in environment')+box(523,102,'Human host')+
    box(330,174,'Larvae in livestock')+path('M230 30 Q136 30 136 77 M136 126 Q136 174 230 174 M430 174 Q523 174 523 126 M523 78 Q523 30 430 30')+
    [[136,77,90],[230,174,0],[523,126,-90],[430,30,180]].map(([x,y,d])=>'<g transform="translate('+x+' '+y+') rotate('+d+')">'+arrow+'</g>').join('')+label(330,100,'Taenia')+label(330,121,'simplified cycle'));
  if(id===40 || id===34) return frame(132,['Epidermis','Dermis','Subcutaneous tissue'].map((s,i)=>'<rect x="35" y="'+(10+i*37)+'" width="290" height="35" rx="5" fill="'+['#168477','#b0d5d0','#f5ce96'][i]+'"/>'+path('M326 '+(27+i*37)+'h42')+label(490,32+i*37,s)).join(''));
  if(id===39) return frame(166,
    '<g fill="#bde9e2" stroke="#13766b" stroke-width="2">'+
    [[97,67,24],[119,48,10],[176,54,20],[193,71,9],[246,69,24],[253,43,9]].map(([x,y,r])=>'<circle cx="'+x+'" cy="'+y+'" r="'+r+'"/>').join('')+
    '</g><path d="M380 100Q428 64 559 74 M428 77L410 41L390 25 M410 41L435 20 M469 72L499 40L549 21 M499 40L500 17 M522 72L566 109 M558 75L604 56" stroke="#13766b" stroke-width="8" stroke-linejoin="round" stroke-linecap="round" fill="none"/>'+
    label(173,139,'Budding yeast')+label(495,139,'Branching hyphae'));
  if(id===4) return frame(148, path('M330 48V75H107V95 M330 75V95 M330 75H553V95')+box(330,27,'Cellular life')+labels.map((x,i)=>box(107+223*i,119,x)).join(''));
  if(id===31) return frame(170,'<path d="M174 151V123Q139 118 136 93L115 88L134 63C137 0 255 -4 261 63Q263 108 236 115V151" fill="#f8dfc5" stroke="#986843" stroke-width="2"/><ellipse cx="217" cy="66" rx="12" ry="16" fill="#fff0dd" stroke="#986843"/><path d="M193 62Q181 78 193 96L210 113Q225 109 227 87L207 82L204 61Z" fill="#118479"/>'+path('M211 94H347')+label(456,98,'Parotid gland'));
  if(id===30) return frame(154,'<ellipse cx="156" cy="75" rx="106" ry="63" fill="#d3ece9" stroke="#147468" stroke-width="3"/>'+Array.from({length:8},(_,i)=>path('M'+(88+i*19)+' 49q14 12 0 26t0 26')).join('')+label(459,61,'Influenza A')+label(459,87,'8 RNA segments')+path('M264 75h78'));
  if(id===1) return frame(164,path('M122 122 L330 29 L538 122 Z')+box(122,127,'Site')+box(538,127,'Microorganism')+box(330,29,'Antimicrobial')+box(330,101,'Patient'));
  if(id===39 || id===35 || id===42 || id===33 || id===29){
    if(id===33)labels=[labels[2],labels[0],labels[1]];
    return frame(146,path('M330 52 V73 H170 V92 M330 73 H490 V92')+box(330,28,labels[0])+box(170,115,labels[1])+box(490,115,labels[2]));
  }
  const sequence = [2,6,16,17,14,23,27,41].includes(id);
  return frame(106,[107,330,553].map((x,i)=>box(x,53,labels[i])).join('')+
    (sequence ? path('M206 53h24 M429 53h24')+'<g transform="translate(230 53)">'+arrow+'</g><g transform="translate(453 53)">'+arrow+'</g>' : ''));
}
let index = 0;
const choices = new Map();
lessons.forEach(([id,,name],i)=>el('topic').add(new Option(id+' · '+name,i)));
function render(i, print=false) {
  index = (i+lessons.length)%lessons.length;
  const [key,pages,title,prompt,right,b,c,labels,explanation] = lessons[index];
  const id = Number(key);
  el('topic').value=index;
  el('kicker').textContent='INFECTIOUS DISEASES   /   '+key.padStart(2,'0');
  el('title').textContent=title;
  el('prompt').textContent=prompt;
  el('count').textContent=(index+1)+' / '+lessons.length;
  el('options').replaceChildren();
  el('feedback').textContent='';
  el('solution').hidden=true;
  el('diagram').innerHTML=diagram(id,labels.split(' / '));
  el('reason').textContent=explanation;
  el('extraReview')?.remove();
  if (notes[id]) {
    const note=document.createElement('p');
    note.textContent=notes[id];
    el('reason').after(note);
    note.id='extraReview';
  }
  el('source').textContent='Lecture '+(id===21?'21–22':key)+' · Original PDF p. '+pages;
  el('pdf').href='pdfs/L'+key.padStart(2,'0')+'.pdf';
  el('pdf').hidden=print;
  el('media').replaceChildren();
  el('sourceLinks').replaceChildren();
  function link(name,url) {
    const a=document.createElement('a');
    a.textContent=name; a.href=url; a.target='_blank'; a.rel='noopener noreferrer';
    el('sourceLinks').append(a);
  }
  if(pictures[id]){
    const [pid,caption]=pictures[id];
    const image=document.createElement('img');image.src='assets/cdc-'+pid+'.jpg';image.alt=caption;
    const note=document.createElement('small');note.textContent=caption;
    el('media').append(image,note);
    link('Source: CDC PHIL #'+pid,'https://wwwn.cdc.gov/PHIL/Details.aspx?pid='+pid);
  }
  for(const [name,slug] of links[id]||[])link('CDC DPDx · '+name,'https://www.cdc.gov/dpdx/'+slug+'/');
  if(id===14)link('CDC · PEP','https://www.cdc.gov/hiv/prevention/pep.html');
  if(id===41)link('CDC · Norovirus','https://www.cdc.gov/norovirus/about/');
  const options=[b,c];options.splice((id*7+Math.floor(id/4))%3,0,right);
  options.forEach((text,j)=>{
    const button=document.createElement('button');
    button.textContent='ABC'[j]+'.   '+text;
    button.onclick=()=>{choices.set(index,j);render(index)};
    if(print||choices.has(index)){
      button.disabled=true;
      if(text===right)button.className='yes';
      else if(choices.get(index)===j)button.className='no';
    }
    el('options').append(button);
  });
  if(print||choices.has(index)){
    el('feedback').textContent=(print?'Answer':options[choices.get(index)]===right?'Correct':'Correct answer')+' · '+'ABC'[options.indexOf(right)];
    el('solution').hidden=false;
  }
}
el('topic').onchange=e=>render(Number(e.target.value));
el('prev').onclick=()=>render(index-1);
el('next').onclick=()=>render(index+1);
render(0);
