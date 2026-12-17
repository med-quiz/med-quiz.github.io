// Only already-published Med-Quiz records. No file handles or private library access.
window.MedicalRag = (() => {
  const domains = ['overview','bacterial','parasitic','viral','fungal','syndrome','stewardship'];
  const stop = new Set('the and for are which when with how what why can this that from explain about between these answer correct incorrect patient question cho toi cua voi tai sao giai thich cau nay dap an nhung cac trong'.split(' '));
  const normalize = s => String(s || '').toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/gu,'').replace(/đ/g,'d');
  const aliases = [
    ['insulin','インスリン','인슐린','胰岛素','ອິນຊູລິນ','ອິນຊູລີນ'],
    ['hemoglobin','huyet sac to','ヘモグロビン','헤모글로빈','血红蛋白','ຮີໂມໂກລບິນ'],
    ['antibody','khang the','抗体','항체','抗體','ພູມຕ້ານທານ'],
    ['neuron','te bao than kinh','ニューロン','神経細胞','뉴런','신경세포','神经元','ຈຸລັງປະສາດ'],
    ['blood pressure','huyet ap','血圧','혈압','血压','ຄວາມດັນເລືອດ'],
    ['cardiac output','cung luong tim','心拍出量','심박출량','心输出量','ປະລິມານເລືອດທີ່ຫົວໃຈສູບ'],
    ['thyroid gland','tuyen giap','甲状腺','갑상선','甲狀腺','ຕ່ອມໄທຣອຍ'],
    ['kidney renal','benh than','腎臓','신장','肾脏','ໝາກໄຂ່ຫຼັງ'],
    ['nephron','don vi than','ネフロン','네프론','肾单位','ໜ່ວຍໄຕ'],
    ['alveolus alveoli','phe nang','肺胞','폐포','肺泡','ຖົງລົມປອດ'],
    ['mitosis','nguyen phan','有糸分裂','유사분열','有丝分裂','ໄມໂຕຊິສ'],
    ['action potential','dien the hoat dong','活動電位','활동전위','动作电位','ສັກໄຟຟ້າກະທຳ'],
    ['liver hepatic','la gan','肝臓','간장','肝脏','ຕັບ'],
    ['heart cardiac','trai tim','心臓','심장','心脏','ຫົວໃຈ'],
    ['glucose','duong huyet','ブドウ糖','포도당','葡萄糖','ກລູໂຄສ'],
    ['cell','te bao','細胞','세포','细胞','ຈຸລັງ'],
    ['hepatitis b hbv','b형 간염','乙型肝炎','乙肝','ຕັບອັກເສບບີ'],
    ['hepatitis','간염','肝炎','ຕັບອັກເສບ'],
    ['malaria plasmodium','말라리아','疟疾','ມາລາເຣຍ','ໄຂ້ຍຸງ'],
    ['tuberculosis','결핵','结核','ວັນນະໂລກ'],
    ['syphilis','매독','梅毒','ຊີຟີລິສ'],
    ['pneumonia','폐렴','肺炎','ປອດອັກເສບ'],
    ['dengue','뎅기열','登革热','ໄຂ້ຍຸງລາຍ','ໄຂ້ເລືອດອອກ'],
    ['measles','홍역','麻疹','ໝາກແດງ'],
    ['meningitis','수막염','脑膜炎','ເຍື່ອຫຸ້ມສະໝອງອັກເສບ'],
    ['sepsis','패혈증','脓毒症','ຕິດເຊື້ອໃນກະແສເລືອດ'],
    ['vaccine vaccination','백신','예방접종','疫苗','ວັກຊີນ'],
    ['antibiotic antimicrobial','항생제','抗生素','ຢາຕ້ານເຊື້ອ','ຢາຕ້ານເຊື້ອແບັກທີເຣຍ'],
    ['resistance resistant','내성','耐药','ດື້ຢາ'],
    ['bacteria bacterial','세균','细菌','ແບັກທີເຣຍ'],
    ['fungal fungi','진균','真菌','ເຊື້ອລາ'],
    ['parasite parasitic','기생충','寄生虫','ແມ່ກາຝາກ'],
    ['rabies','광견병','狂犬病','ພະຍາດວໍ້'],
    ['cholera','콜레라','霍乱','ອະຫິວາ'],
    ['shingles zoster','대상포진','带状疱疹','ງູສະຫວັດ'],
    ['influenza','독감','流感','ໄຂ້ຫວັດໃຫຍ່'],
    ['vancomycin','반코마이신','万古霉素','ແວນໂຄໄມຊິນ'],
    ['hiv aids','에이즈','艾滋病','ເອດ'],
    ['diarrhea diarrhoea','설사','腹泻','ຖອກທ້ອງ'],
    ['virus viral','vi rut','ウイルス','바이러스','病毒','ໄວຣັສ'],
    ['antiviral','khang virus','抗ウイルス','항바이러스','抗病毒','ຕ້ານໄວຣັສ'],
    ['urinary tract infection uti','nhiem trung tieu','尿路感染','요로감염','尿路感染症','ທາງຍ່ຽວ'],
    ['rickettsia rickettsial','リケッチア','리케차','立克次体','ຣິກເກັດເຊຍ'],

    ['hepatitis b hbv','viem gan b','b型肝炎'], ['hepatitis','viem gan','肝炎'],
    ['malaria plasmodium','sot ret','マラリア'], ['tuberculosis','benh lao','結核'],
    ['syphilis','giang mai','梅毒'], ['pneumonia','viem phoi','肺炎'],
    ['dengue','sot xuat huyet','デング熱'], ['measles','benh soi','麻疹'],
    ['meningitis','viem mang nao','髄膜炎'], ['sepsis','nhiem khuan huyet','敗血症'],
    ['vaccine vaccination','vac xin','tiem chung','ワクチン'], ['antibiotic antimicrobial','khang sinh','抗菌薬','抗生物質'],
    ['resistance resistant','khang thuoc','耐性'], ['bacteria bacterial','vi khuan','細菌'],
    ['fungal fungi','nhiem nam','真菌'], ['parasite parasitic','ky sinh trung','寄生虫'],
    ['rabies','benh dai','狂犬病'], ['cholera','benh ta','コレラ'],
    ['shingles zoster','zona','帯状疱疹'], ['influenza','cum','インフルエンザ'],
    ['vancomycin','バンコマイシン'], ['hiv aids','エイズ'], ['diarrhea diarrhoea','tieu chay','下痢']
  ];
  function tokens(text, expand=false) {
    let s = normalize(text);
    if (expand) {
      const matches=[];
      const latin=' '+s.replace(/[^a-z0-9]+/g,' ')+' ';
      for (const [en,...terms] of aliases) {
        for (const term of terms) {
          const t=normalize(term);
          if (/^[a-z ]+$/.test(t) ? latin.includes(' '+t+' ') : s.includes(t)) matches.push({en,t});
        }
      }
      // A specific phrase such as hepatitis B takes precedence over the word liver.
      for (const {en,t} of matches) {
        if (!matches.some(m=>m.t.length>t.length && m.t.includes(t))) s+=' '+en;
      }
    }
    return (s.match(/[a-z][a-z0-9]+/g)||[]).filter(t=>!stop.has(t));
  }
  let pending;
  async function load() {
    const lists = await Promise.all([...domains,'quiz_kb','foundations'].map(async name=>{
      try {
        const r=await fetch('./rag/'+name+'.json?v=88',{signal:AbortSignal.timeout(3000)});
        if (!r.ok) return [];
        const rows=await r.json();
        return rows.filter(x=>x.t && (x.tg || x.l)).map(x=>({id:x.id||x.b,l:x.tg||x.l,t:x.t,bank:!!x.id}));
      } catch { return []; }
    }));
    if (lists.some(a=>!a.length)) pending=null; // retry transient failures next time
    const df=new Map();
    const docs=lists.flat().map(row=>{
      const terms=tokens(row.l+' '+row.l+' '+row.t), tf=new Map();
      for (const t of terms) tf.set(t,(tf.get(t)||0)+1);
      for (const t of tf.keys()) df.set(t,(df.get(t)||0)+1);
      return {row,tf,len:terms.length};
    });
    return {docs,df,avg:docs.reduce((n,d)=>n+d.len,0)/docs.length};
  }
  async function search(query,q,limit=5) {
    const {docs,df,avg}=await (pending ||= load());
    const primary=new Set(tokens(query,true));
    const terms=new Set([...primary,...tokens(q?.topicTag),...tokens(q?.prompt).slice(0,55)]);
    const ranked=[];
    for (const {row,tf,len} of docs) {
      if (row.id===q?.id) continue;
      let score=0;
      for (const term of terms) {
        const f=tf.get(term);
        if (!f) continue;
        const idf=Math.log((docs.length+1)/(df.get(term)+0.5));
        score+=(primary.has(term)?3:1)*idf*f*2.5/(f+1.5*(0.25+0.75*len/avg));
      }
      if (score>0 && primary.size<=4 && row.id.startsWith('AP-')) {
        const label=tokens(row.l);
        if (label.length && label.every(t=>primary.has(t))) score+=30;
      }
      if (score>0) ranked.push({row,score});
    }
    const seen=new Set(), hits=[];
    for (const {row} of ranked.sort((a,b)=>b.score-a.score)) {
      const key=normalize(row.t).slice(0,100);
      if (seen.has(key)) continue;
      seen.add(key);
      hits.push(row);
      if (hits.length>=limit) break;
    }
    return hits;
  }
  const labels = {
    en:['Notes','Questions'], vi:['Ghi chú','Câu hỏi'], ja:['ノート','問題'],
    ko:['노트','문제'], 'zh-CN':['笔记','题目'], lo:['ບັນທຶກ','ຄຳຖາມ']
  };
  const controls = {
    en:['On','Off','Search Med-Quiz notes and questions','Search the web'],
    vi:['Bật','Tắt','Tìm trong ghi chú và câu hỏi Med-Quiz','Tìm trên web'],
    ja:['オン','オフ','Med-Quizのノートと問題を検索','ウェブ検索'],
    ko:['켜짐','꺼짐','Med-Quiz 노트 및 문제 검색','웹 검색'],
    'zh-CN':['开启','关闭','搜索 Med-Quiz 笔记和题目','搜索网络'],
    lo:['ເປີດ','ປິດ','ຄົ້ນຫາບັນທຶກ ແລະ ຄຳຖາມໃນ Med-Quiz','ຄົ້ນຫາໃນເວັບ']
  };
  function sourceLink(id) {
    const m=/^AP-(m[0-9]+)-[0-9]+$/.exec(id);
    if (!m) return '';
    const base='https://github.com/openstax/osbooks-anatomy-physiology/blob/b0058a743bdd2cc08196abaaa7d5469970c0d80c/';
    return `<a target="_blank" rel="noopener noreferrer" href="${base}modules/${m[1]}/index.cnxml">OpenStax · Anatomy &amp; Physiology 2e · ${id}</a> · <a href="./rag/credits.html" target="_blank" rel="noopener">CC BY 4.0</a>`;
  }
  // Remove internal citation markers from generated text, including previous chats.
  function cleanAnswer(value) {
    const ref = /(?:IUHW\s+)?(?:(?:slide[s]?|lecture[s]?|bài giảng|bài học|bài|スライド|講義|슬라이드|강의|幻灯片|讲义|ສະໄລ້|ບົດຮຽນ)\s*#?\d+(?:\s*(?:,|[-–&]|and|và)\s*\d+)*|L\d{2}-[A-Z]\d+|まとめ(?:\.pdf)?)(?:\s*[,·:]?\s*(?:p{1,2}\.?|page|trang)\s*\d+)?/giu;
    const marker = new RegExp('(?:^|\\n) *(?:ref(?:erence)?s?|sources?|nguồn|出典|출처|来源|ແຫຼ່ງທີ່ມາ) *[:：] *[^\\n]*(?:'+ref.source+'|まとめ)[^\\n]*','giu');
    return String(value || '').replace(marker,'')
      .replace(/\[[^\]\n]*(?:まとめ|\bL\d{2}(?:-\w+)?\b|\b(?:slides?|lectures?)\s*\d+)[^\]\n]*\]/giu,'')
      .replace(/\([^()\n]*(?:まとめ|(?:\bslide[s]?|\blecture[s]?|bài giảng|スライド|슬라이드|幻灯片|ສະໄລ້)\s*\d+)[^()\n]*\)/giu,'')
      .replace(new RegExp('^(?:according to |theo |as noted in |as shown in )?'+ref.source+'(?: (?:explains|states|emphasizes|shows|notes) that)?[,：: ]+','gimu'),'')
      .replace(/\s+(?:as )?(?:highlighted|discussed|shown|noted|described) (?:in|on) (?:lecture|slide)s? \d+(?: and \d+)?/gi,'')
      .replace(/[ \t]+([.,。])/gu,'$1').trim();
  }
  return {search, cleanAnswer, sourceLink, controls: lang => controls[lang] || controls.en, labels: lang => labels[lang] || labels.en};
})();
