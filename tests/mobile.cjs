// Run with Playwright and Edge installed. No login or external requests.
const {chromium}=require(process.env.PLAYWRIGHT_PATH || 'playwright');
const fs=require('node:fs'), path=require('node:path'),assert=require('node:assert/strict');
(async()=>{
 const browser=await chromium.launch({channel:'msedge'});
 try {
  const p=await browser.newPage({hasTouch:true,isMobile:true}),errors=[];
  p.on('pageerror',e=>errors.push(e.message));
  p.on('dialog',d=>d.accept());
  await p.route('**/*',r=>{
    const u=new URL(r.request().url()), file=u.pathname.slice(1);
    if(u.hostname==='mq.test' && fs.existsSync(file)) return r.fulfill({path:file});
    return r.abort();
  });
  await p.goto('https://mq.test/index.html');
  p.setDefaultTimeout(4500);
  const sizes=[[320,568],[390,844],[844,390],[768,1024],[1024,768]];
  async function check(page){
    for(const [width,height] of sizes){
      await p.setViewportSize({width,height});
      const extra=await p.evaluate(()=>[document.documentElement.scrollWidth-innerWidth,...Array.from(document.querySelectorAll('button,input,select,a')).filter(e=>e.offsetWidth&&e.getBoundingClientRect().right>innerWidth+2&&!e.closest('.quiz-tools,.hidden,[aria-hidden=true],#aiChatDrawer')).map(e=>e.id||e.className).slice(0,4)]);
      assert.deepEqual(extra,[0],page+' '+width+' overflow '+JSON.stringify(extra));
    }
  }
  await check('home');
  await p.locator('#qbCreateBtn').evaluate(e=>e.click());
  await p.waitForSelector('#sbStartBtn');
  await check('builder');
  await p.goto('https://mq.test/account.html');await check('account');
  await p.evaluate(()=>localStorage.iuhw_sessions_v1=JSON.stringify([{id:'test',qIds:['L14-Q14','L14-Q15','L30-Q24','L35-P09'],quizMode:'study'}]));
  await p.goto('https://mq.test/infectious-diseases-quiz.html#session/test');
  await p.waitForSelector('.opt-btn');
  assert.match(await p.innerText('#qCounter'),/4$/);
  const first=await p.innerText('#qPrompt');
  await p.click('#shuffleBtn');
  assert.equal(await p.getAttribute('#shuffleBtn','aria-label'),'Undo shuffle');
  assert.equal(await p.getAttribute('#shuffleBtn','aria-pressed'),'true');
  const shuffled=await p.innerText('#qPrompt');
  await p.reload();await p.waitForSelector('.opt-btn');
  assert.equal(await p.innerText('#qPrompt'),shuffled);
  assert.equal(await p.getAttribute('#shuffleBtn','aria-label'),'Undo shuffle');
  assert.equal(await p.getAttribute('#shuffleBtn','aria-pressed'),'true');
  await p.click('#shuffleBtn');for(let i=0;i<3 && await p.isEnabled('#prevBtn');i++)await p.click('#prevBtn');
  assert.equal(await p.innerText('#qPrompt'),first);
  await check('quiz');
  await p.setViewportSize({width:390,height:844});
  await p.tap('#mobileMenuBtn');await p.waitForSelector('#closeSidebarBtn');await p.tap('#closeSidebarBtn');
  await p.tap('.opt-btn');await p.tap('#checkBtn');
  await p.tap('#toggleAllExpBtn');await p.tap('#toggleAllExpBtn');
  assert(await p.isHidden('#qCoreTakeawayBox'));
  await check('feedback');
  await p.goto('https://mq.test/infectious-diseases-quiz.html#viral/1');
  await p.waitForFunction(()=>document.querySelector('#activeTitle')?.textContent.includes('Viral'));
  assert.equal((await p.textContent('#activeStarredSummary')).trim(),'');
  const firstDomain=await p.innerText('#qPrompt');
  await p.tap('#shuffleBtn');
  const afterShuffle=await p.innerText('#qPrompt');
  await p.reload();await p.waitForSelector('.opt-btn');
  assert.equal(await p.innerText('#qPrompt'),afterShuffle);
  await p.tap('#shuffleBtn');
  await p.goto('https://mq.test/infectious-diseases-quiz.html#viral/1');
  await p.reload();await p.waitForSelector('.opt-btn');
  assert.equal(await p.innerText('#qPrompt'),firstDomain);
  assert.deepEqual(errors,[]);console.log('Mobile interactions and shuffle pass');
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});