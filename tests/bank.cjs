// Run from the repository root with node tests/bank.cjs
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const read = path => fs.readFileSync(path, 'utf8');
const html = read('infectious-diseases-quiz.html');
// Fail early on syntax errors before launching the browser suite.
for (const page of [html,read('index.html')]) {
  for (const [,code] of page.matchAll(/<script>([\s\S]*?)<\/script>/g)) new vm.Script(code);
}
const meta = JSON.parse(html.match(/window\.DOMAIN_META = (.*?);/)[1]);
const bank = new Map();
const prompts = new Set();
for (const [domain, count] of Object.entries(meta.domains)) {
  const lectures = JSON.parse(read('data/' + domain + '.json'));
  const questions = lectures.flatMap(l => l.questions);
  assert.equal(questions.length, count, domain);
  for (const q of questions) {
    const key = q.prompt.toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
    assert(key && !prompts.has(key) && !bank.has(q.id), q.id);
    prompts.add(key);
    bank.set(q.id, q);
    assert(!q.imgKey && !q.imgCaption, q.id);
    assert.equal(q.options.length, new Set(q.options).size, q.id);
    assert.equal(q.optionDetails.length, q.options.length, q.id);
    assert(q.coreTakeaway && q.explanation && q.studyRef, q.id);
    for (const [i, detail] of q.optionDetails.entries()) {
      assert(detail.why, q.id);
      const label = detail.why.match(/^(correct|incorrect)\b/i);
      if (label) assert.equal(label[1].toLowerCase() === 'correct', q.answer.includes(i), q.id);
    }
    assert(q.answer.length && q.answer.every(i => Number.isInteger(i) && q.options[i]), q.id);
    if (q.format === 'multi2') assert.equal(q.answer.length, 2, q.id);
    if (q.format === 'single') assert.equal(q.answer.length, 1, q.id);
  }
}
assert.equal(bank.size, meta.totalQuestions);
const kb = JSON.parse(read('rag/quiz_kb.json'));
assert.deepEqual(kb.map(q => q.id).sort(), [...bank.keys()].sort());
const ids = vm.runInNewContext(read('question-ids.js') + '\nretiredQuestions');
for (const [old, id] of Object.entries(ids)) assert(!bank.has(old) && bank.has(id), old);
for (const old of ['L16-Q18', 'L16-Q19']) {
  assert.match(bank.get(ids[old]).studyRef, /^32 - Antimicrobial Resistance/);
}
assert.doesNotMatch(bank.get('L07-Q16').prompt, /zoonotic|resembling/i);
assert.doesNotMatch(bank.get('L24-P07').prompt, /forceps|extraction/i);
assert.doesNotMatch(JSON.stringify(bank.get('L29-Q07')), /rule of 3s/i);
assert.match(bank.get('L24-P07').coreTakeaway, /60°C for at least one minute/);
for (const id of ['L39-P03', 'L39-P04']) {
  assert.doesNotMatch(bank.get(id).options.join(' '), /yeast|mould/i);
}
console.log(bank.size, 'questions checked,', Object.keys(ids).length, 'retired IDs mapped');

const selectCourse = vm.runInNewContext(read('course.js') + '\ncourseQuestions');
const course = JSON.parse(html.match(/window\.COURSE_META = (.*?);/)[1]);
const manifest = JSON.parse(read('pdfs/manifest.json'));
const active = new Set();
for (const [domain, count] of Object.entries(course.domains)) {
  const blocks = JSON.parse(read('data/' + domain + '.json'));
  assert.equal(blocks.flatMap(selectCourse).length, count);
  for (const block of blocks) for (const q of selectCourse(block)) {
    assert(!active.has(q.id) && !q.outsideScope, q.id);
    active.add(q.id);
    const visible = [q.prompt, ...q.options, q.explanation, q.coreTakeaway, ...q.optionDetails.map(d => d.why)];
    for (const text of visible) {
      assert.doesNotMatch(text, /\b(?:slides?\s*[★#]?\s*\d+|lectures?|mnemonics?|red.boxed|highlighted|self.assessment|the slide places|V-T-A-L-D-T|IUHW|quiz|memorize|Fig\. \d+|Table \d+)\b|まとめ/i, q.id);
    }
    if (['L36-P02','L36-P12','L36-P13'].includes(q.id)) assert.equal(domain,'bacterial');
    if (['L18-Q17','L32-Q28'].includes(q.id)) assert.equal(domain,'stewardship');
    assert.doesNotMatch(q.prompt, /\b(?:lecture|mnemonic)\b/i);
    if (q.id === 'L43-Q01') {
      assert.equal(domain,'bacterial');
      assert.equal(block.id,'L06');
      assert.deepEqual(q.readerPages,{L43:[1]});
      assert.equal(kb.find(row=>row.id===q.id).d,domain);
    }
    if (q.id === 'L11-P07') {
      assert.equal(block.id, 'L35');
      assert.deepEqual(q.readerPages, {L35:[3]});
      assert.equal(q.slideRef, '35:17');
    }
    for (const [key, pages] of Object.entries(q.readerPages)) {
      assert(pages.every(p => p > 0 && p <= manifest[key].count), q.id);
    }
    assert(!q.publicReader && !/study guides?/i.test(JSON.stringify(q)), q.id);
  }
}
assert.equal(active.size, course.totalQuestions);
assert(active.has('L43-Q01'));
const legacy = [...bank.values()].filter(q => q.isPastExam);
assert.equal(legacy.length, 208);
const withdrawn = vm.runInNewContext(read('course.js') + '\nwithdrawnIds');
assert.deepEqual([...withdrawn].sort(),['L11-S01','L17-Q01','L21-S01']);
assert([...withdrawn].every(id => !active.has(id)));
assert(legacy.every(q => active.has(q.id) === !withdrawn.has(q.id)));
assert.equal(legacy.filter(q=>active.has(q.id)).length,207);
assert(!active.has('L11-S01') && active.has('L04-Q17'));
assert.doesNotMatch(html + read('index.html'), /public-clean|pickMatomeFiles|matomeFiles|study guides?|\+ PDF/i);
assert(active.has('L11-P07') && active.has('L11-P03'));
assert.doesNotMatch(html + read('index.html'), /qSourceBadge|data-preset="PAST_ALL"|data-sb-status="past"|Past Exams/i);
console.log(active.size, 'active questions, including', legacy.filter(q=>active.has(q.id)).length, 'retained without source labels');

const indexById = new Map(kb.map(row=>[row.id,row]));
const getBlock = vm.runInNewContext(read('question-ids.js') + '\nquestionBlock');
for (const domain of Object.keys(course.domains)) {
  for (const block of JSON.parse(read('data/' + domain + '.json'))) {
    for (const q of selectCourse(block)) {
      assert.equal(getBlock(q.id),block.id,q.id);
      const row=indexById.get(q.id);
      if (row) assert.deepEqual([row.d,row.b],[domain,block.id],q.id);
    }
  }
}
for (const id of ['L14-Q14','L14-Q15']) assert.equal(getBlock(id),'L39');
assert.equal(getBlock('L30-Q24'),'L18');
assert(!bank.get('L35-P09').options.some(x=>x.includes('(')));
const mr=bank.get('L31-Q15');
assert.equal(mr.options[mr.answer[0]],'2 months');
assert.match(mr.prompt,/Japan/);

for (const [id,block] of Object.entries({
  'L17-Q04':'L41','L17-Q07':'L41','L21-Q04':'L16','L21-P07':'L21',
  'L19-Q14':'L18','L12-Q25':'L18','L27-Q13':'L08','L09-Q20':'L07',
  'L09-Q07':'L09','L39-P01':'L03','L16-S01':'L01','L40-P21':'L28'
})) assert.equal(getBlock(id),block,id);

assert.doesNotMatch(bank.get('L09-P01').prompt,/Case [12]|ETEC|Shigella/i);
assert.doesNotMatch(bank.get('L12-Q20').prompt,/cured|lupus|no syphilis history/i);
assert.doesNotMatch(bank.get('L12-Q17').options.join(' '),/painful|painless/i);

for (const q of bank.values()) {
  for (const lesson of Object.keys(q.readerPages)) {
    assert(!['L21','L22'].includes(lesson),q.id);
    assert.match(manifest[lesson].sha256,/^[a-f0-9]{64}$/);
  }
}
assert.deepEqual(bank.get('L17-Q12').readerPages,{L17:[3],L32:[1]});
assert.deepEqual(bank.get('L17-Q05').readerPages,{L41:[2]});
assert.deepEqual(bank.get('L27-Q06').readerPages,{L43:[2,3]});
assert.deepEqual(bank.get('L16-Q20').readerPages,{L32:[4]});

assert.deepEqual(bank.get('L17-Q02').readerPages,{L17:[5,6]});
