// Run from repo root with PDFJS_DIR (PDF.js 3.11.174) and LOCAL_PDF_43.
// Only local requests are allowed. No personal PDF is included in this repository.
const {chromium}=require(process.env.PLAYWRIGHT_PATH || 'playwright');
const fs=require('node:fs'), path=require('node:path'), assert=require('node:assert/strict');
(async()=>{
  const {PDFJS_DIR,LOCAL_PDF_43}=process.env;
  if (!PDFJS_DIR || !LOCAL_PDF_43) throw Error('Set PDFJS_DIR and LOCAL_PDF_43');
  const browser=await chromium.launch({channel:'msedge'});
  try {
    const p=await browser.newPage({viewport:{width:1600,height:960}});
    p.setDefaultTimeout(8000);
    const errors=[];
    p.on('pageerror',e=>errors.push(e.message));
    await p.route('**/*',r=>{
      const u=new URL(r.request().url()),file=u.pathname.slice(1);
      if(u.hostname==='mq.test' && fs.existsSync(file))return r.fulfill({path:file});
      if(u.hostname==='cdnjs.cloudflare.com' && ['pdf.min.js','pdf.worker.min.js'].includes(path.basename(file)))
        return r.fulfill({path:path.join(PDFJS_DIR,path.basename(file))});
      return r.abort();
    });
    await p.addInitScript(()=>localStorage.iuhw_sessions_v1=JSON.stringify([{id:'pdf',qIds:['L43-Q01'],quizMode:'study'}]));
    await p.goto('https://mq.test/infectious-diseases-quiz.html#session/pdf');
    await p.waitForSelector('.opt-btn');
    assert.match(await p.innerText('body'),/Typhimurium/);
    await p.locator('#localMatomeFallbackInput').evaluate(el=>el.removeAttribute('webkitdirectory'));
    await p.setInputFiles('#localMatomeFallbackInput',LOCAL_PDF_43);
    await p.waitForFunction(()=>document.querySelector('#libraryStats').textContent.includes('1 on this device'));
    assert.equal(await p.textContent('#localMatomeLbl'),'My Library');
    await p.click('#localMatomeBtn');
    assert.match(await p.innerText('#libraryStats'),/1 on this device/);
    assert(await p.isDisabled('#librarySync'));
    await p.click('#libraryClose');
    await p.click('#checkBtn');
    const canvas=p.locator('.pdf-reader-card[data-lec="L43"] canvas').first();
    await canvas.waitFor();
    assert.match(await p.innerText('.pdf-page-ind'),/1 \/ 4/);
    for(const width of [1600,390,844,1280]){
      await p.setViewportSize({width,height:850});
      await p.waitForFunction(()=>{
        const c=document.querySelector('.pdf-canvas');
        return c && Math.abs(c.width-c.parentElement.clientWidth)<=1;
      });
      const [offset,extra,actual]=await canvas.evaluate(c=>{
        const a=c.getBoundingClientRect(), b=c.parentElement.getBoundingClientRect();
        return [Math.abs(a.left+a.right-b.left-b.right),document.documentElement.scrollWidth-innerWidth,a.width];
      });
      assert(offset<=1 && extra===0 && actual>0,JSON.stringify({offset,extra,actual}));
      if(width===1600)assert(actual>820);
      if(width===390 || width===1280){
        await p.click('.pdf-zoom-in');
        await p.waitForFunction(()=>{
          const c=document.querySelector('.pdf-canvas');
          return c.parentElement.scrollWidth>c.parentElement.clientWidth && Math.abs(c.width-c.clientWidth)<=1;
        });
        assert.equal(await p.inputValue('.pdf-zoom-value'),'125');
        assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth),width);
        await p.click('.pdf-zoom-fit');
        await p.waitForFunction(()=>{const c=document.querySelector('.pdf-canvas');return c.clientWidth===c.parentElement.clientWidth});
        await p.click('.pdf-zoom-out');
        assert.equal(await p.inputValue('.pdf-zoom-value'),'75');
        await p.waitForFunction(()=>{const c=document.querySelector('.pdf-canvas');return Math.abs(c.clientWidth-c.parentElement.clientWidth*.75)<1});
        const size = () => canvas.evaluate(c=>[c.parentElement.offsetWidth,c.parentElement.offsetHeight]);
        const beforeZoom = await size();
        await p.fill('.pdf-zoom-value','137.5');
        await p.press('.pdf-zoom-value','Enter');
        await p.waitForFunction(()=>{const c=document.querySelector('.pdf-canvas');return Math.abs(c.clientWidth-c.parentElement.clientWidth*1.375)<2});
        assert.deepEqual(await size(),beforeZoom);
        const sizes=await canvas.evaluate(async c=>{
          const wheel=(dy,ctrlKey=true)=>c.dispatchEvent(new WheelEvent('wheel',{deltaY:dy,ctrlKey,bubbles:true,cancelable:true,clientX:200,clientY:300}));
          const before=c.clientWidth, normal=wheel(10,false);
          for(let i=0;i<10;i++) wheel(-2);
          await new Promise(requestAnimationFrame);
          const bigger=c.clientWidth;
          wheel(20);
          await new Promise(requestAnimationFrame);
          return {normal,before,bigger,after:c.clientWidth};
        });
        assert(sizes.normal && sizes.bigger>sizes.before && sizes.after===sizes.before,JSON.stringify(sizes));
        await p.click('.pdf-zoom-fit');
      }
      console.log(width,actual,'px centered');
    }
    await p.click('.pdf-next');
    await p.waitForFunction(()=>document.querySelector('.pdf-page-ind').textContent.includes('2 / 4'));
    assert.equal(await p.locator('.pdf-canvas').count(),4);
    await p.locator('.pdf-reader-body').evaluate(el=>{el.scrollTop=el.scrollHeight;el.focus()});
    await p.waitForFunction(()=>document.querySelector('.pdf-page-ind').textContent.includes('4 / 4'));
    await p.keyboard.press('Control+f');
    await p.fill('.pdf-findbar input','Salmonella');
    await p.waitForSelector('.pdf-match');
    await p.waitForFunction(()=>document.querySelector('.pdf-page-ind').textContent.includes('1 / 4'));
    await p.keyboard.press('Escape');
    assert(await p.isHidden('.pdf-findbar'));
    if(process.env.LOCAL_PDF_17 && process.env.LOCAL_PDF_32){
      const dir=fs.mkdtempSync(path.join(require('node:os').tmpdir(),'mq-pdf-'));
      try{
        for(const n of [17,32]) fs.copyFileSync(process.env['LOCAL_PDF_'+n],path.join(dir,n+'.pdf'));
        await p.addInitScript(()=>localStorage.iuhw_sessions_v1=JSON.stringify([{id:'pair',qIds:['L17-Q12'],quizMode:'study'}]));
        await p.goto('https://mq.test/infectious-diseases-quiz.html?pair#session/pair');
        await p.waitForSelector('.opt-btn');
        await p.click('#checkBtn');
        await p.click('#localMatomeBtn');
        await p.setInputFiles('#localMatomeFallbackInput',dir);
        await p.waitForFunction(()=>document.querySelector('#libraryStats').textContent.includes('2 matched'));
        await p.click('#libraryClose');
        await p.waitForFunction(()=>document.querySelectorAll('.pdf-reader-card canvas').length===10);
        assert.match(await p.innerText('[data-lec="L17"] .pdf-page-ind'),/3 \/ 6/);
        assert.match(await p.innerText('[data-lec="L32"] .pdf-page-ind'),/1 \/ 4/);
        console.log('Local folder and two independent references passed');
      }finally{
        for(const n of [17,32])fs.rmSync(path.join(dir,n+'.pdf'),{force:true});
        fs.rmdirSync(dir);
      }
    }
    assert.deepEqual(errors,[]);
  } finally {await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
