// Run with Playwright and Edge installed. No login or external requests.
const {chromium}=require(process.env.PLAYWRIGHT_PATH || 'playwright');
const fs=require('node:fs'), path=require('node:path'),assert=require('node:assert/strict');
(async()=>{
 const browser=await chromium.launch({channel:'msedge'});
 try {
  const p=await browser.newPage(),errors=[];
  p.on('pageerror',e=>errors.push(e.message));
  p.on('dialog',d=>d.accept());
  await p.route('**/*',r=>{
    const u=new URL(r.request().url()), file=u.pathname.slice(1);
    if(u.hostname==='mq.test' && fs.existsSync(file)) return r.fulfill({path:file});
    return r.abort();
  });
  await p.goto('https://mq.test/index.html');
  const ids=await p.evaluate(async()=>{
    const data=await Promise.all(['overview','bacterial','parasitic','viral','fungal','syndrome','stewardship'].map(d=>fetch('./data/'+d+'.json').then(r=>r.json())));
    return data.flat().flatMap(courseQuestions).map(q=>q.id);
  });
  assert.equal(new Set(ids).size,ids.length);
  assert(ids.length>=50);
  await p.evaluate(id=>{
    localStorage.iuhw_sessions_v1=JSON.stringify(['first','second','exam'].map(name=>({
      id:name,title:name,qIds:[id],createdAt:Date.now(),quizMode:name==='exam'?'exam':'study',progress:{}
    })));
  },ids[0]);
  const openAttempt=async name=>{
    await p.goto('https://mq.test/infectious-diseases-quiz.html?test='+name+'#session/'+name);
    await p.waitForSelector('.opt-btn');
  };
  await openAttempt('first');
  await p.click('#flagBtn');
  await p.click('#checkBtn');
  await p.waitForSelector('#clearAnsBtn');
  for(const name of ['second','exam']){
    await openAttempt(name);
    assert(await p.isHidden('#clearAnsBtn'));
    assert.equal(await p.getAttribute('#flagBtn','aria-pressed'),'false');
  }
  await p.goto('https://mq.test/index.html');
  for(const name of ['first','second','exam']){
    const row=p.locator('.sess-row').filter({has:p.locator('[data-del-sess="'+name+'"]')}).first();
    assert.equal(await row.locator('.sess-cnt').textContent(),name==='first'?'1/1':'0/1');
  }
  await openAttempt('second');
  await p.click('#checkBtn');
  await p.click('#clearAnsBtn');
  await p.reload();
  await p.waitForSelector('#checkBtn');
  await openAttempt('first');
  await p.waitForSelector('#clearAnsBtn');
  assert.equal(await p.getAttribute('#flagBtn','aria-pressed'),'true');
  await p.evaluate(()=>{
    const list=JSON.parse(localStorage.iuhw_sessions_v1);
    for(const session of list) delete session.progress;
    localStorage.iuhw_sessions_v1=JSON.stringify(list);
  });
  await openAttempt('exam');
  assert(await p.isHidden('#clearAnsBtn'));
  await openAttempt('first');
  await p.waitForSelector('#clearAnsBtn');
  assert.equal(await p.evaluate(()=>Object.keys(JSON.parse(localStorage.iuhw_sessions_v1)[0].progress.answers).length),1);
  console.log('Overlapping sessions, history, retry, flags and resume passed.');
  await p.goto('https://mq.test/index.html');
  // Earlier grades can survive in the aggregate or log even if history looks empty.
  await p.evaluate(ids=>{
    const ts=Date.parse('2026-12-17T19:30:00+09:00');
    localStorage.iuhw_sessions_v1=JSON.stringify([{id:'old',title:'Old',qIds:ids,createdAt:ts-10000,progress:{}}]);
    localStorage.iuhw_id_quiz_progress_v3=JSON.stringify({answers:{
      [ids[0]]:{checked:true,correct:false,ts:ts-200,selected:[0]},
      [ids[1]]:{checked:true,correct:true,ts:ts+1,selected:[1]},
      [ids[2]]:{checked:true,correct:true,ts:ts+2,selected:[1]}
    }});
    localStorage.iuhw_analysis_log_v1=JSON.stringify([{sessionKey:'old',qid:ids[1],ts,correct:false}]);
  },ids.slice(0,3));
  await p.goto('https://mq.test/index.html?restore#restore-20261217-1930');
  await p.waitForSelector('#clearAnsBtn');
  const recovered=await p.evaluate(()=>JSON.parse(localStorage.iuhw_sessions_v1));
  assert.equal(recovered.length,2);
  assert.equal(recovered[1].id,'old');
  assert.equal(recovered[0].progress.answers[ids[1]].correct,false);
  assert(!recovered[0].progress.answers[ids[2]]);
  assert(recovered[0].progress.answers[ids[0]].checked);
  await p.goto('https://mq.test/index.html');
  console.log('19:30 recovery, cutoff and original session preservation passed.');
  await p.evaluate(qIds=>localStorage.iuhw_sessions_v1=JSON.stringify([{id:'test',qIds,quizMode:'batch'}]),['L11-S01','L17-Q01','L21-S01','L04-Q17',...ids.filter(id=>id!=='L04-Q17').slice(0,49)]);
  await p.goto('https://mq.test/infectious-diseases-quiz.html#session/test');
  await p.waitForSelector('.opt-btn');
  assert.equal(await p.locator('#pickMatomeFiles,#matomeFiles,a[href*="public-clean"]').count(),0);
  assert.match(await p.innerText('#qCounter'),/\/ 50$/);
  assert(await p.isVisible('#localMatomeBtn'));
  await p.click('#flagBtn');
  await p.keyboard.press('2');
  assert(!await p.isVisible('#qExplanation'));
  await p.click('#submitAllBtn');
  await p.waitForSelector('#batchScore');
  await p.reload();
  await p.waitForSelector('#batchScore');
  assert.equal(await p.getAttribute('#flagBtn','aria-pressed'),'true');
  assert.match(await p.innerText('#batchScore'),/\/50/);
  const toggle = p.locator('#toggleAllExpBtn');
  const core = p.locator('#qCoreTakeawayBox');
  const visibleReasons = p.locator('#qOptions .amb-opt-exp:visible');
  await toggle.click();
  assert(await core.isVisible());
  assert(await visibleReasons.count() > 0);
  await toggle.click();
  assert(await core.isHidden());
  assert.equal(await visibleReasons.count(), 0);
  assert(await p.isVisible('#qVerdict'));
  await toggle.click();
  assert(await core.isVisible());
  assert(await visibleReasons.count() > 0);
  await toggle.click();
  await p.click('#nextBtn');
  assert(await core.isVisible());
  assert.equal(await toggle.innerText().then(s => s.toLowerCase()), 'show all explanations');
  await p.locator('#navResize').press('ArrowRight');
  assert.equal(await p.evaluate(()=>localStorage.mqNavWidth),'336');
  for(const width of [320,390,768]){
    await p.setViewportSize({width,height:800});
    assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth),width);
  }
  // A pre-migration session should reopen the same question, not the old ordinal.
  await p.evaluate(()=>localStorage.iuhw_sessions_v1=JSON.stringify([{
    id:'moved',qIds:['L17-Q05'],lastMode:'domain',lastDomainId:'stewardship',
    lastQId:'L17-Q05',currentIdx:3,quizMode:'study'
  }]));
  await p.goto('https://mq.test/index.html');
  await p.goto('https://mq.test/infectious-diseases-quiz.html#session/moved');
  await p.waitForSelector('.opt-btn');
  assert.match(await p.innerText('#activeTitle'),/Viral Infections/);
  const moved = JSON.parse(fs.readFileSync('data/viral.json','utf8')).flatMap(b=>b.questions).find(q=>q.id==='L17-Q05');
  assert.equal((await p.innerText('#qPrompt')).trim(),moved.prompt);
  assert.doesNotMatch(moved.prompt,/zoster|shingles/i);
  await p.setViewportSize({width:1440,height:900});
  p.setDefaultTimeout(6000);
  const block=async id=>{
    if(await p.isHidden('#blockDrawerWrap'))await p.click('#toggleBlockDrawerBtn');
    const btn=p.locator('#blockList [data-domain="'+id+'"]');
    const title=await btn.locator('span').nth(1).textContent();
    assert.equal(await btn.locator('p').count(),0);
    await btn.click();
    await p.waitForFunction(t=>document.querySelector('#activeTitle').textContent.includes(t),title);
  };
  const viral=await p.innerText('#qPrompt');
  await block('fungal');
  const shuffle=p.locator('#shuffleBtn');
  await shuffle.hover();
  assert.equal(await shuffle.locator('svg').count(),1);
  assert.equal(await shuffle.evaluate(el=>getComputedStyle(el,'::after').content),'"Shuffle"');
  await shuffle.click();
  assert.equal(await shuffle.getAttribute('aria-label'),'Undo shuffle');
  await p.click('#nextBtn');
  await p.click('#nextBtn');
  const fungal=await p.innerText('#qPrompt');
  await block('viral');
  assert.equal(await p.innerText('#qPrompt'),viral);
  await p.reload();
  await p.waitForSelector('.opt-btn');
  await block('fungal');
  assert.equal(await p.innerText('#qPrompt'),fungal);
  assert.match(await p.innerText('#qCounter'),/^Q3 \//);
  await shuffle.click();
  assert.equal(await p.innerText('#qPrompt'),fungal);
  console.log('Block positions, reload, shuffle tooltip and undo passed.');
  await p.click('#checkBtn');
  await p.waitForSelector('#clearAnsBtn');
  assert.equal(await p.textContent('#clearAnsBtn'),'Retry Question');
  await p.focus('#blockSearch');
  await p.keyboard.press('r');
  assert(await p.isVisible('#clearAnsBtn'));
  await p.locator('#blockSearch').blur();
  await p.keyboard.press('r');
  assert(await p.isHidden('#clearAnsBtn'));
  assert(await p.isVisible('#checkBtn'));
  assert.deepEqual(errors,[]);
  console.log(ids.length,'questions loaded. Batch, reload, flag, resizing and mobile widths passed.');
 } finally {await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
