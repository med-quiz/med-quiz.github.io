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
const reassignedBlocks = Object.freeze({"L43-Q01":"L06","L14-Q14":"L39","L14-Q15":"L39","L30-Q24":"L18","L31-Q10":"L18","L31-Q15":"L18","L44-P24":"L18","L02-Q07":"L18","L13-Q08":"L18","L23-Q05":"L38","L23-Q06":"L38","L11-P07":"L35","L11-Q07":"L35","L11-Q08":"L35","L11-Q10":"L35","L11-P06":"L35"});
function questionBlock(id) {
  const key = currentId(id);
  return reassignedBlocks[key] || String(key || '').split('-')[0];
}
