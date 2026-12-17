const {chromium}=require(process.env.PLAYWRIGHT_PATH || 'playwright');
const fs=require('node:fs'), assert=require('node:assert/strict');
(async()=>{
 const browser=await chromium.launch({channel:'msedge'});
 try {
  for (const anatomy of [false,true]) for (const hub of [true,false]) {
   const page=await browser.newPage();
   const errors=[], payloads=[];
   page.on('pageerror',e=>errors.push(e.message));
   await page.route('**/*',async route=>{
     const req=route.request(),u=new URL(req.url()),file=u.pathname.slice(1);
     if (u.hostname==='mq.test' && fs.existsSync(file)) return route.fulfill({path:file});
     if (u.hostname.endsWith('workers.dev')){
       if(req.method()==='POST') payloads.push(req.postDataJSON());
       return route.fulfill({json:{text:'According to Slide 17, Mock reply (Lecture 36).\nRef: まとめ.pdf p. 3'},headers:{'access-control-allow-origin':'*'}});
     }
     return route.abort();
   });
   await page.goto('https://mq.test/'+(hub?'index.html':'infectious-diseases-quiz.html#overview/1'));
   if(!hub)await page.waitForSelector('.opt-btn',{timeout:6000});
   for (const lang of ['en','vi','ja','zh-CN','lo','ko']) {
     await page.selectOption(hub?'#aiPageLang':'#chatLangSelect',lang,{timeout:2500,force:true});
     if (!hub) assert(await page.evaluate(lang=>document.getElementById('ragSlideToggle').title===MedicalRag.controls(lang)[2],lang),lang);
   }
   await page.evaluate(({hub,anatomy})=>{
     const input=document.getElementById(hub?'aiPageInput':'aiChatInput');
     input.value=anatomy?'인슐린':'말라리아';
     input.form.requestSubmit();
   },{hub,anatomy});
   const chip=anatomy?'a[href*="openstax/osbooks-anatomy"]':'text=Mock reply.';
   try {await page.waitForSelector(chip,{state:'attached',timeout:5000});}
   catch(e){console.log(errors,payloads.map(p=>p.mode),await page.locator('.ai-bubble-bot').allTextContents());throw e;}
   const prompt=payloads.find(p=>p.mode==='tutor').body.systemInstruction.parts[0].text;
   assert.match(prompt,anatomy?/insulin/i:/plasmodium|malaria/i);
   assert.doesNotMatch(prompt,/L[0-9]{2} pp\.|\[Bank L[0-9]/);
   assert.equal(await page.locator('.ai-rag-chip,.rag-src-chip.slide,.rag-src-chip.bank').count(),0);
   assert.equal(await page.getByText('Mock reply.',{exact:true}).count(),1);
   assert.deepEqual(errors,[]);
   console.log(hub?'AI Mode':'AI Tutor','retrieved context, rendered sources');
   await page.close();
  }
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
