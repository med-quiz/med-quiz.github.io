// Retired duplicates mapped to the retained question in the bank.
const retiredQuestions = Object.freeze({
  "L35-P02": "L11-Q07",
  "L16-Q02": "L04-Q09",
  "L16-Q11": "L05-Q04",
  "L04-Q03": "L34-Q01",
  "L04-Q04": "L34-Q02",
  "L39-P10": "L34-Q05",
  "L13-Q02": "L07-Q02",
  "L24-Q09": "L08-Q02",
  "L24-Q10": "L08-Q01",
  "L02-Q06": "L18-Q01",
  "L21-Q02": "L16-Q06",
  "L21-Q03": "L06-Q05",
  "L21-Q07": "L16-Q15",
  "L21-Q10": "L32-Q12",
  "L16-Q18": "L32-Q12",
  "L16-Q19": "L32-Q13",
  "L27-Q03": "L03-Q09",
  "L27-Q05": "L07-Q14",
  "L29-Q03": "L03-Q05",
  "L29-Q04": "L03-Q04",
  "L29-Q06": "L03-Q06",
  "L29-Q09": "L05-Q18",
  "L32-Q01": "L17-Q01",
  "L17-Q09": "L32-Q02",
  "L17-Q10": "L32-Q06",
  "L19-Q06": "L15-Q04",
  "L19-Q09": "L29-Q08",
  "L19-Q11": "L29-Q02",
  "L20-Q01": "L04-Q25",
  "L20-Q10": "L01-Q03",
  "L28-Q04": "L05-Q16",
  "L28-Q06": "L01-Q03",
  "L33-Q02": "L01-Q03",
  "L33-Q03": "L05-Q08",
  "L33-Q04": "L28-Q05",
  "L33-Q05": "L05-Q09",
  "L11-Q09": "L18-Q04",
  "L11-Q12": "L27-Q06",
  "L11-Q13": "L03-Q09",
  "L30-Q08": "L03-Q08",
  "L31-Q03": "L18-Q03",
  "L16-Q03": "L04-Q10",
  "L16-Q08": "L04-Q20",
  "L21-Q06": "L04-Q20",
  "L16-Q09": "L04-Q21",
  "L32-Q11": "L04-Q22",
  "L23-Q07": "L04-Q24",
  "L16-Q07": "L05-Q01",
  "L05-Q02": "L16-Q06",
  "L16-Q10": "L05-Q03",
  "L21-Q05": "L05-Q04",
  "L05-Q07": "L32-Q04",
  "L05-Q11": "L19-Q02",
  "L05-Q12": "L19-Q08",
  "L15-Q09": "L19-Q08",
  "L16-Q14": "L06-Q07",
  "L20-Q04": "L06-Q11",
  "L16-Q13": "L06-Q13",
  "L03-Q03": "L06-Q26",
  "L19-Q05": "L15-Q03",
  "L28-Q07": "L15-Q08",
  "L21-Q08": "L16-Q16",
  "L21-Q11": "L16-Q20",
  "L20-Q02": "L34-Q07",
  "L07-Q03": "L01-Q01",
  "L33-Q01": "L01-Q02",
  "L02-Q08": "L18-Q02",
  "L27-Q07": "L03-Q10",
  "L24-Q06": "L07-Q10",
  "L07-Q26": "L12-Q07",
  "L32-Q14": "L17-Q02",
  "L31-Q06": "L17-Q05",
  "L31-Q04": "L18-Q01",
  "L14-Q06": "L29-Q07",
  "L23-Q04": "L12-Q02",
  "L11-Q11": "L12-Q11",
  "L16-Q01": "L04-Q08",
  "L21-Q01": "L04-Q09",
  "L24-Q01": "L07-Q12",
  "L24-Q02": "L07-Q13",
  "L24-Q03": "L08-Q09",
  "L24-Q05": "L07-Q09",
  "L24-Q07": "L07-Q05",
  "L27-Q02": "L07-Q19",
  "L27-Q04": "L07-Q02",
  "L27-Q08": "L01-Q01",
  "L19-Q10": "L06-Q13",
  "L23-Q01": "L05-Q04",
  "L23-Q02": "L06-Q13",
  "L24-Q04": "L08-Q05",
  "L05-Q06": "L32-Q05",
  "L05-Q13": "L19-Q01",
  "L06-Q21": "L19-Q04",
  "L05-Q17": "L20-Q05",
  "L06-Q16": "L23-Q03",
  "L06-Q25": "L23-Q05",
  "L23-Q08": "L19-Q02",
  "L05-Q10": "L28-Q05",
  "L17-Q08": "L11-Q14"
});
const currentId = id => retiredQuestions[id] || id;
const currentIds = ids => [...new Set(ids.map(currentId))];

// A duplicate may have a different choice order. Keep the grade, never guess a distractor.
function currentAnswers(saved = {}) {
  const answers = {...saved};
  for (const [oldId, id] of Object.entries(retiredQuestions)) {
    const old = answers[oldId];
    if (oldId === 'L35-P02' && old && !answers[id]) {
      answers[id] = old;
    } else if (old?.checked && !answers[id]) {
      answers[id] = {...old, selected: [], migrated: true};
    }
    delete answers[oldId];
  }
  return answers;
}

function currentFlags(saved = {}) {
  return Object.fromEntries(Object.keys(saved).filter(id => saved[id]).map(id => [currentId(id), true]));
}

// Keep existing history IDs when a question is assigned to another lecture.
const reassignedBlocks = Object.freeze({
  "L01-Q09": "L08",
  "L02-Q07": "L18",
  "L02-Q10": "L18",
  "L03-Q04": "L42",
  "L03-Q05": "L42",
  "L03-Q06": "L42",
  "L03-Q07": "L42",
  "L03-Q10": "L43",
  "L04-Q07": "L02",
  "L05-P05": "L32",
  "L05-Q08": "L33",
  "L05-Q18": "L09",
  "L05-Q22": "L32",
  "L06-Q14": "L32",
  "L07-Q19": "L27",
  "L09-P02": "L06",
  "L09-P04": "L06",
  "L09-Q01": "L02",
  "L09-Q02": "L27",
  "L09-Q03": "L06",
  "L09-Q09": "L42",
  "L09-Q10": "L03",
  "L09-Q15": "L06",
  "L09-Q16": "L16",
  "L09-Q19": "L07",
  "L09-Q20": "L07",
  "L11-P06": "L35",
  "L11-P07": "L35",
  "L11-Q07": "L35",
  "L11-Q08": "L35",
  "L11-Q10": "L35",
  "L12-Q11": "L11",
  "L12-Q25": "L18",
  "L12-S01": "L11",
  "L13-Q06": "L42",
  "L13-Q08": "L18",
  "L14-Q14": "L39",
  "L14-Q15": "L39",
  "L14-Q18": "L42",
  "L16-Q20": "L32",
  "L16-S01": "L01",
  "L17-Q04": "L41",
  "L17-Q05": "L41",
  "L17-Q06": "L41",
  "L17-Q07": "L41",
  "L17-Q16": "L02",
  "L17-Q19": "L23",
  "L18-Q04": "L35",
  "L18-Q06": "L02",
  "L19-P02": "L05",
  "L19-P03": "L06",
  "L19-P04": "L06",
  "L19-Q02": "L05",
  "L19-Q03": "L04",
  "L19-Q04": "L06",
  "L19-Q07": "L15",
  "L19-Q13": "L06",
  "L19-Q14": "L18",
  "L19-Q15": "L15",
  "L20-Q15": "L06",
  "L21-P01": "L16",
  "L21-P02": "L16",
  "L21-P03": "L16",
  "L21-P04": "L16",
  "L21-P05": "L16",
  "L21-P06": "L16",
  "L21-Q04": "L16",
  "L21-Q09": "L16",
  "L21-Q12": "L16",
  "L23-P01": "L05",
  "L23-P04": "L18",
  "L23-P05": "L13",
  "L23-Q03": "L06",
  "L23-Q05": "L38",
  "L23-Q06": "L38",
  "L23-Q15": "L05",
  "L23-Q19": "L13",
  "L27-P04": "L08",
  "L27-Q06": "L43",
  "L27-Q12": "L07",
  "L27-Q13": "L08",
  "L28-Q12": "L16",
  "L29-Q08": "L06",
  "L29-Q13": "L06",
  "L30-Q24": "L18",
  "L31-Q10": "L18",
  "L31-Q15": "L18",
  "L33-Q11": "L05",
  "L38-P19": "L01",
  "L38-P20": "L09",
  "L38-P21": "L33",
  "L38-P22": "L09",
  "L39-P01": "L03",
  "L40-P05": "L05",
  "L40-P19": "L33",
  "L40-P20": "L09",
  "L40-P21": "L28",
  "L40-P22": "L38",
  "L40-P23": "L05",
  "L43-Q01": "L06",
  "L43-Q04": "L03",
  "L43-Q16": "L03",
  "L44-P07": "L18",
  "L44-P20": "L42",
  "L44-P22": "L42",
  "L44-P23": "L42",
  "L44-P24": "L18"
});
function questionBlock(id) {
  const key = currentId(id);
  return reassignedBlocks[key] || String(key || '').split('-')[0];
}

// Older sessions shared one answer map. Recover only grades attributable to
// this session, never another attempt's selection or the account-wide flags.
function sessionProgress(session, globalAnswers = {}) {
  if (session.progress) return session.progress;
  const answers = {};
  if (session.quizMode === 'batch') return {answers:session.batchSubmitted ? session.batchAnswers : {}};
  try {
    const log = JSON.parse(localStorage.getItem('iuhw_analysis_log_v1') || '[]');
    for (const entry of log) {
      if (entry?.sessionKey !== session.id) continue;
      const id = currentId(entry.qid);
      const grade = globalAnswers[id];
      answers[id] = grade?.checked && grade.ts === entry.ts ? grade :
        {checked:true, selected:[], migrated:true, correct:!!entry.correct,
         usedHint:!!entry.usedHint, ts:entry.ts, timeMs:entry.timeMs};
    }
  } catch (_) {}
  return {answers};
}

// Reconstruct the bank as it appeared before session isolation, without
// replacing existing sessions. Never use a later answer to fill a gap.
function historicalSession(sessions,bank,log,cutoff) {
  const attempts=log.filter(e=>e?.qid && e.ts>0 && e.ts<=cutoff)
    .sort((a,b)=>a.ts-b.ts);
  const last=attempts.at(-1);
  const eligible=sessions.filter(s=>s.createdAt<=cutoff && s.qIds?.length && !s.recoveredAt);
  const source=eligible.find(s=>s.id===last?.sessionKey) ||
    eligible.sort((a,b)=>b.createdAt-a.createdAt)[0];
  const answers={};
  for(const entry of attempts) {
    const id=currentId(entry.qid);
    answers[id]={checked:true,selected:[],migrated:true,correct:!!entry.correct,
      usedHint:!!entry.usedHint,ts:entry.ts,timeMs:entry.timeMs};
  }
  for(const map of [bank.answers,source?.progress?.answers,source?.batchAnswers]){
    for(const [id,rec] of Object.entries(currentAnswers(map))){
      if(rec?.checked && rec.ts>0 && rec.ts<=cutoff && rec.ts>=(answers[id]?.ts||0)) answers[id]=rec;
    }
  }
  const qIds=sessionQuestionIds(source?.qIds || [...courseIds]);
  const latest=Object.keys(answers).filter(id=>qIds.includes(id)).sort((a,b)=>answers[b].ts-answers[a].ts)[0];
  if(!latest) return null;
  const flags=currentFlags(bank.flags);
  const id='restore_'+cutoff.toString(36);
  return {id,title:(source?.title || 'Question Bank')+' · 19:30 JST (recovered)',
    createdAt:Date.now(),recoveredAt:cutoff,quizMode:source?.quizMode==='exam'?'exam':'study',
    qIds,count:qIds.length,lastQId:latest,currentIdx:qIds.indexOf(latest),
    progress:{answers,flags,highlights:bank.highlights||{},eliminated:bank.eliminated||{},
      hintsUsed:Object.fromEntries(Object.entries(answers).filter(([,a])=>a.usedHint).map(([id])=>[id,true]))}};
}
