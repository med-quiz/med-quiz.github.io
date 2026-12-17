// Run with Playwright and Edge. Intercept all requests and simulate 100 ms data latency.
const {chromium}=require(process.env.PLAYWRIGHT_PATH || 'playwright');
const fs=require('node:fs'), assert=require('node:assert/strict');
(async()=>{
 const browser=await chromium.launch({channel:'msedge'});
 try {
  const p=await browser.newPage({viewport:{width:1440,height:900}});
  const counts={},errors=[];
  p.on('pageerror',e=>errors.push(e.message));
  await p.route('**/*',async r=>{
    const u=new URL(r.request().url()),file=u.pathname.slice(1);
    if(u.hostname!=='mq.test'||!fs.existsSync(file))return r.abort();
    if(file.endsWith('.html'))return r.fulfill({contentType:'text/html',body:fs.readFileSync(file,'utf8')
      .replace('let state = {','window.quizState = () => state; let state = {')});
    if(file.startsWith('data/')){
      counts[file]=(counts[file]||0)+1;
      await new Promise(resolve=>setTimeout(resolve,100));
    }
    return r.fulfill({path:file});
  });
  await p.goto('https://mq.test/infectious-diseases-quiz.html#overview/1');
  await p.waitForSelector('.opt-btn');
  await p.click('#toggleBlockDrawerBtn');
  await p.waitForTimeout(1500);
  const timings=await p.evaluate(async()=>{
    const times=[];
    for(const id of ['bacterial','viral','fungal','bacterial','viral','fungal','bacterial','viral','fungal']){
      const button=document.querySelector('#blockList [data-domain="'+id+'"]');
      const title=button.querySelectorAll('span')[1].textContent;
      await new Promise(requestAnimationFrame);
      const start=performance.now();
      button.click();
      do {
        if(performance.now()-start>4000)throw Error(id);
        await new Promise(requestAnimationFrame);
      } while(!document.querySelector('#activeTitle').textContent.includes(title));
      document.querySelector('#qPalette .current').getBoundingClientRect();
      times.push(Math.round(performance.now()-start));
    }
    return times;
  });
  console.log('Click through next layout (ms)',timings.join(', '));
  assert.equal(Object.keys(counts).length,7);
  assert(Object.values(counts).every(n=>n===1));
  assert.equal(await p.getAttribute('[data-domain="syndrome"]','title'),'06 Mixed Infections');
  assert.equal(await p.evaluate(()=>document.querySelector('#shuffleBtn').offsetHeight===document.querySelector('#modeToggleBtn').offsetHeight),true);
  await p.evaluate(()=>document.querySelector('[data-preset="ALL_BLOCKS"]').click());
  await p.waitForFunction(()=>document.querySelector('#activeTitle').textContent==='All Blocks',null,{timeout:5000});
  const all=await p.evaluate(()=>quizState().queue.map(q=>[q.id,q._domainId]));
  assert.equal(new Set(all.map(([id])=>id)).size,818);
  assert.equal(all.length,818);
  const subjects=Object.fromEntries(all);
  for(const id of ['L12-Q01','L12-Q20','L09-P01'])assert.equal(subjects[id],'bacterial');
  assert.equal(subjects['L09-Q07'],'viral');
  assert.equal(subjects['L12-Q16'],'parasitic');
  assert.equal(subjects['L09-Q04'],'syndrome');
  console.log('All Blocks',Object.fromEntries([...new Set(Object.values(subjects))].map(d=>[d,all.filter(a=>a[1]===d).length])));
  await p.reload();
  await p.waitForFunction(()=>quizState().queue.length===818,null,{timeout:5000});
  await p.evaluate(()=>{
    const q=quizState().queue[quizState().currentIdx];
    localStorage.setItem('iuhw_tr_full_v10_'+q.id+'_vi',JSON.stringify({prompt:q.prompt,options:q.options,
      explanation:'Example',optionWhy:q.options.map((_,i)=>q.answer.includes(i)?'Correct \u2014 Yes':'Incorrect \u2014 No')}));
    document.querySelector('#checkBtn').click();
  });
  await p.selectOption('#expLangSelect','vi',{timeout:4000});
  const reasons=await p.locator('[data-option-why]').allTextContents();
  assert(reasons.includes('\u0110\u00fang \u2014 Yes') && reasons.includes('Sai \u2014 No'),JSON.stringify(reasons));
  // Cold start: the user switches twice while the first fetch is pending.
  const cold=await browser.newPage();
  cold.on('pageerror',e=>errors.push(e.message));
  await cold.addInitScript(()=>Object.defineProperty(navigator,'connection',{value:{saveData:true}}));
  let finish,requests=0;
  const pending=new Promise(resolve=>finish=resolve);
  await cold.route('**/*',async r=>{
    const u=new URL(r.request().url()),file=u.pathname.slice(1);
    if(u.hostname!=='mq.test'||!fs.existsSync(file))return r.abort();
    if(file==='data/bacterial.json'){requests++;await pending}
    await r.fulfill({path:file});
  });
  await cold.goto('https://mq.test/infectious-diseases-quiz.html#overview/1');
  await cold.waitForSelector('.opt-btn');
  await cold.click('#toggleBlockDrawerBtn');
  await cold.evaluate(()=>{
    const slow=document.querySelector('[data-domain="bacterial"]');
    slow.click();slow.click();
    document.querySelector('[data-domain="viral"]').click();
  });
  await cold.waitForFunction(()=>document.querySelector('#activeTitle').textContent.includes('Viral'));
  finish();
  await cold.waitForLoadState('networkidle');
  assert.match(await cold.innerText('#activeTitle'),/Viral/);
  assert.equal(requests,1);
  assert.deepEqual(errors,[]);
  console.log('Rapid selection and shared requests passed.');
 } finally {await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
