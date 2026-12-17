// Isolated browser contexts and in-memory SQLite. No production credentials or network calls.
const {chromium}=require(process.env.PLAYWRIGHT_PATH || 'playwright');
const {DatabaseSync}=require('node:sqlite');
const fs=require('node:fs'), assert=require('node:assert/strict');
const db=new DatabaseSync(':memory:');
db.exec('CREATE TABLE zk_accounts(uid_hash TEXT PRIMARY KEY, auth_salt TEXT, auth_verifier TEXT, device_hash TEXT, vault_iv TEXT, vault_ct TEXT, created_at INTEGER, updated_at INTEGER)');
const env={OWNER_TOKEN:'local-test',DB:{prepare(sql){
  const s=db.prepare(sql);
  return {bind:(...a)=>({first:()=>s.get(...a),run:()=>({meta:s.run(...a)})})};
}}};
const bucket=new Map();
global.caches={default:{match:async()=>null,put:async()=>{}}};
const service=require('../cloudflare-worker/worker.js').default;
const host='https://med-quiz.github.io';
async function device(browser,configured=true){
 const p=await browser.newPage();
 p.setDefaultTimeout(5000);
 p.on('pageerror',console.error);
 await p.route('**/*',async r=>{
   const req=r.request(),u=new URL(req.url());
   if(u.origin===host) {
     const file=u.pathname.slice(1)||'account.html';
     if(!configured && file==='zk-auth.js')return r.fulfill({contentType:'application/javascript',
       body:fs.readFileSync(file,'utf8').replace(/const DRIVE_CLIENT_ID = .*?;/,"const DRIVE_CLIENT_ID = '';")});
     return fs.existsSync(file)?r.fulfill({path:file}):r.abort();
   }
   if(process.env.PDFJS_DIR && u.hostname==='cdnjs.cloudflare.com' && u.pathname.endsWith('.js')){
     const file=require('node:path').join(process.env.PDFJS_DIR,require('node:path').basename(u.pathname));
     if(fs.existsSync(file))return r.fulfill({path:file});
   }
   if(u.href==='https://accounts.google.com/gsi/client')return r.fulfill({contentType:'application/javascript',body:`
     window.google={accounts:{oauth2:{initTokenClient:opts=>({requestAccessToken(){
       if(!/^[0-9]+-[a-z0-9]+[.]apps[.]googleusercontent[.]com$/.test(opts.client_id))throw Error('Invalid Drive client ID');
       if(opts.scope!=='https://www.googleapis.com/auth/drive.appdata'||opts.include_granted_scopes!==false)throw Error('Wrong scope');
       opts.callback({access_token:'drive-only',scope:opts.scope,expires_in:3600});
     }})}}};`});
   if(u.hostname==='www.googleapis.com'){
     assert.equal(req.headers().authorization,'Bearer drive-only');
     const headers={'access-control-allow-origin':host,'access-control-expose-headers':'Location'};
     if(req.method()==='POST'){
       const meta=req.postDataJSON();
       assert.deepEqual(meta.parents,['appDataFolder']);
       assert.equal(u.searchParams.get('uploadType'),'resumable');
       return r.fulfill({headers:{...headers,location:u.origin+'/upload/'+meta.name}});
     }
     const id=u.pathname.split('/').pop();
     if(req.method()==='PUT'){
       bucket.set(id,req.postDataBuffer());
       return r.fulfill({headers,json:{id}});
     }
     if(u.searchParams.get('alt')==='media')return r.fulfill({headers,body:bucket.get(id)});
     assert.equal(u.searchParams.get('spaces'),'appDataFolder');
     return r.fulfill({headers,json:{files:[...bucket.keys()].map(name=>({name,id:name})).concat({name:'foreign-L02',id:'other'})}});
   }
   if(!u.pathname.startsWith('/auth/') && u.pathname!='/sync')return r.abort();
   const res=await service.fetch(new Request(u,{method:req.method(),headers:{...req.headers(),origin:host},body:req.postData()}),env,{});
   let body=await res.text();
   if(process.env.LEGACY_RESPONSE && res.ok){
     const payload=JSON.parse(body);
     delete payload.syncProtocol;
     body=JSON.stringify(payload);
   }
   return r.fulfill({status:res.status,headers:Object.fromEntries(res.headers),body});
 });
 await p.goto(host+'/account.html');
 return p;
}
async function login(p,register=false,pw='fixture-one',user='fixture'){
 return p.evaluate(async ({register,pw,user})=>{
  const z=window.MED_QUIZ_ZK,k=await z.deriveZkKeys(user,pw);
  const vault=z.collectLocalVaultPayload({displayName:'Test'});
  const body={uidHash:k.uidHash,authKey:k.authKey,deviceHash:(user==='fixture'?'a':'b').repeat(64),...await z.encryptVault(vault,k.encKey)};
  const r=await fetch(z.PROXY_BASE+'/auth/'+(register?'register':'login'),{method:'POST',body:JSON.stringify(body)});
  if(!r.ok)return r.status;
  const data=await r.json();
  z.acceptLogin(k.uidHash,register?vault:await z.decryptVault(data.vaultIv,data.vaultCt,k.encKey));
  z.saveZkSession({token:data.token,encJwk:k.encJwk,profile:vault.profile,lastSyncedAt:data.updatedAt});
  return r.status;
 },{register,pw,user});
}
const update=(p,id)=>p.evaluate(id=>{
 const key='iuhw_id_quiz_progress_v3',s=JSON.parse(localStorage.getItem(key)||'{"answers":{}}');
 s.answers[id]={selected:[0],checked:true};
 localStorage.setItem(key,JSON.stringify(s));
},id);
const sync=p=>p.evaluate(()=>MED_QUIZ_ZK.pushEncryptedVaultNow());
const ids=p=>p.evaluate(()=>Object.keys(JSON.parse(localStorage.iuhw_id_quiz_progress_v3).answers).sort());
(async()=>{
 const b=await chromium.launch({channel:'msedge'});
 try{
  const a=await device(b),c=await device(b);
  assert.equal(await login(a,true),201);assert.equal(await login(c),200);
  const offline=await device(b,false);
  assert.equal(await login(offline),200);
  await assert.rejects(offline.evaluate(()=>MED_QUIZ_ZK.libraryClient().prepare()),/not configured/);
  await offline.close();
  await update(a,'A');await update(c,'B');
  for(const result of await Promise.all([sync(a),sync(c)]))assert(result.ok,result.error);
  await sync(a);await sync(c);
  for(const p of [a,c])assert.deepEqual(await ids(p),['A','B']);
  // Distinct session lists and attempts should survive concurrent offline edits.
  for (const [page,id] of [[a,'one'],[c,'two']]) {
    await page.evaluate(id=>{
      localStorage.setItem('iuhw_sessions_v1',JSON.stringify([{id,qIds:['A','B'],createdAt:Date.now()}]));
      localStorage.setItem('iuhw_analysis_log_v1',JSON.stringify([{qid:id,ts:Date.now()}]));
    },id);
  }
  await sync(a);await sync(c);await sync(a);
  for(const page of [a,c]) {
    assert.deepEqual(await page.evaluate(()=>JSON.parse(localStorage.iuhw_sessions_v1).map(x=>x.id).sort()),['one','two']);
    assert.equal(await page.evaluate(()=>JSON.parse(localStorage.iuhw_analysis_log_v1).length),2);
  }
  await a.evaluate(()=>localStorage.setItem('iuhw_sessions_v1',JSON.stringify(JSON.parse(localStorage.iuhw_sessions_v1).filter(x=>x.id==='two'))));
  await sync(a);await sync(c);
  assert.equal(await c.evaluate(()=>JSON.parse(localStorage.iuhw_sessions_v1).length),1);
  for(const [p,ts] of [[a,300],[c,100]])await p.evaluate(ts=>{
    const data=JSON.parse(localStorage.iuhw_id_quiz_progress_v3);
    data.answers.A={checked:true,selected:[1],ts};
    localStorage.setItem('iuhw_id_quiz_progress_v3',JSON.stringify(data));
  },ts);
  await sync(a);await sync(c);
  assert.equal(await c.evaluate(()=>JSON.parse(localStorage.iuhw_id_quiz_progress_v3).answers.A.ts),300);
  a.setDefaultTimeout(20000);
  await a.evaluate(async()=>{
    const bytes=new Uint8Array(1533193-28).fill(77);
    const client=MED_QUIZ_ZK.libraryClient();
    await client.prepare();await client.connect();
    await client.put('L37',bytes);
  });
  assert.equal(bucket.size,1);
  assert(![...bucket.values()][0].includes(Buffer.alloc(100,77)));
  const libraryCheck=async p=>p.evaluate(async()=>{
    const client=MED_QUIZ_ZK.libraryClient();
    await client.prepare();await client.connect();await client.list();
    const file=new Uint8Array(await client.get('L37'));
    return [await client.list(),file.length,file.every(b=>b===77)];
  });
  assert.deepEqual(await libraryCheck(c),[['L37'],1533193-28,true]);
  assert.equal(await c.evaluate(()=>JSON.stringify(localStorage).includes('drive-only')),false);
  await a.reload();
  await a.evaluate(()=>{
    for(const [id,v] of Object.entries({cpUid:'fixture',cpOldPw:'fixture-one',cpNewPw:'fixture-two',cpNewPw2:'fixture-two'}))document.getElementById(id).value=v;
    document.getElementById('cpForm').requestSubmit();
  });
  await a.waitForFunction(()=>document.getElementById('cpErr').textContent||document.getElementById('profMsg').textContent);
  assert.equal(await a.textContent('#cpErr'),'');
  await update(c,'C');assert.equal((await sync(c)).ok,false);
  assert.equal(await login(c,false,'fixture-two'),200);
  assert((await sync(c)).ok);assert((await sync(a)).ok);
  assert.deepEqual(await ids(a),['A','B','C']);
  // Simulate a vault last written with the previous encryption key.
  const before=db.prepare('SELECT * FROM zk_accounts').get();
  const stale=await a.evaluate(async row=>{
    const z=MED_QUIZ_ZK;
    const now=await z.deriveZkKeys('fixture','fixture-two');
    const prior=await z.deriveZkKeys('fixture','fixture-one');
    return z.encryptVault(await z.decryptVault(row.vault_iv,row.vault_ct,now.encKey),prior.encKey);
  },{vault_iv:before.vault_iv,vault_ct:before.vault_ct});
  db.prepare('UPDATE zk_accounts SET vault_iv=?,vault_ct=?,updated_at=updated_at+1').run(stale.vaultIv,stale.vaultCt);
  const fresh=await device(b);
  assert.equal(await fresh.isVisible('#recoveryPw'),false);
  await fresh.fill('#uidInput','fixture');
  await fresh.fill('#pwInput','fixture-two');
  await fresh.click('#authSubmitBtn');
  await fresh.waitForSelector('#recoveryPw');
  await fresh.fill('#recoveryPw','unrelated-test-value');
  await fresh.click('#authSubmitBtn');
  await fresh.waitForFunction(()=>document.querySelector('#authErr').textContent.includes('Nothing was changed'));
  assert.equal(db.prepare('SELECT vault_ct FROM zk_accounts').get().vault_ct,stale.vaultCt);
  await fresh.fill('#recoveryPw','fixture-one');
  await fresh.click('#authSubmitBtn');
  await fresh.waitForURL(host+'/');
  assert.deepEqual(await ids(fresh),['A','B','C']);
  assert.equal(await login(await device(b),false,'fixture-two'),200);
  assert.deepEqual(await libraryCheck(fresh),[['L37'],1533193-28,true]);
  if(process.env.PDFJS_DIR && process.env.LOCAL_PDF_43){
    async function openQuiz(p){
      p.setDefaultTimeout(20000);
      await p.evaluate(()=>localStorage.iuhw_sessions_v1=JSON.stringify([{id:'pdf',qIds:['L43-Q01'],quizMode:'study'}]));
      await p.goto(host+'/infectious-diseases-quiz.html#session/pdf');
      await p.waitForSelector('.opt-btn');
    }
    await openQuiz(fresh);
    await fresh.locator('#localMatomeFallbackInput').evaluate(el=>el.removeAttribute('webkitdirectory'));
    await fresh.setInputFiles('#localMatomeFallbackInput',process.env.LOCAL_PDF_43);
    await fresh.waitForFunction(()=>document.querySelector('#libraryStats').textContent.includes('1 on this device'));
    await fresh.click('#localMatomeBtn');
    await fresh.click('#libraryDrive');
    await fresh.click('#librarySync');
    await fresh.waitForFunction(()=>document.querySelector('#libraryStatus').textContent.includes('Sync complete'));
    const other=await device(b);
    assert.equal(await login(other,false,'fixture-two'),200);
    await openQuiz(other);
    await other.click('#localMatomeBtn');
    await other.click('#libraryDrive');
    await other.waitForFunction(()=>document.querySelector('#libraryStats').textContent.includes('0 on this device · 2 synced'));
    await other.click('#libraryClose');
    await other.click('#checkBtn');
    await other.waitForSelector('.pdf-reader-card[data-lec="L43"] canvas');
    assert.match(await other.innerText('.pdf-page-ind'),/1 \/ 4/);
    await other.click('#localMatomeBtn');
    await other.click('#libraryDrive');
    await other.waitForSelector('.pdf-reader-card[data-lec="L43"] canvas',{state:'detached'});
    assert.equal(bucket.size,2);
    await other.route('https://www.googleapis.com/**',r=>r.fulfill({status:401,headers:{'access-control-allow-origin':host}}));
    await other.click('#libraryDrive');
    await other.waitForFunction(()=>document.querySelector('#libraryStatus').textContent.includes('Reconnect'));
    assert(await other.isDisabled('#librarySync'));
    assert(await other.isEnabled('#libraryLink'));
    await fresh.goto(host+'/account.html');
    await fresh.evaluate(()=>{localStorage.clear();sessionStorage.clear()});
    assert.equal(await login(fresh,true,'fixture-new','second'),201);
    await openQuiz(fresh);
    await fresh.click('#localMatomeBtn');
    await fresh.click('#libraryDrive');
    await fresh.waitForFunction(()=>document.querySelector('#libraryStatus').textContent.includes('Drive connected'));
    assert.match(await fresh.innerText('#libraryStats'),/0 on this device .* 0 synced/);
    console.log('Separate users on one browser with the same mock Drive passed');
    console.log('My Library upload and PDF rendering on a fresh device passed');
  }
  console.log('Private library, second browser and password rotation passed');
  console.log('Recovery from an old encrypted snapshot passed');
  console.log('Concurrent progress, password change, stale session and re-login passed');
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
