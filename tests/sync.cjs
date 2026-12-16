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
global.caches={default:{match:async()=>null,put:async()=>{}}};
const service=require('../cloudflare-worker/worker.js').default;
const host='https://med-quiz.github.io';
async function device(browser){
 const p=await browser.newPage();
 p.setDefaultTimeout(5000);
 p.on('pageerror',console.error);
 await p.route('**/*',async r=>{
   const req=r.request(),u=new URL(req.url());
   if(u.origin===host) return r.fulfill({path:u.pathname==='/zk-auth.js'?'zk-auth.js':'account.html'});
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
async function login(p,register=false,pw='fixture-one'){
 return p.evaluate(async ({register,pw})=>{
  const z=window.MED_QUIZ_ZK,k=await z.deriveZkKeys('fixture',pw);
  const vault=z.collectLocalVaultPayload({displayName:'Test'});
  const body={uidHash:k.uidHash,authKey:k.authKey,deviceHash:'a'.repeat(64),...await z.encryptVault(vault,k.encKey)};
  const r=await fetch(z.PROXY_BASE+'/auth/'+(register?'register':'login'),{method:'POST',body:JSON.stringify(body)});
  if(!r.ok)return r.status;
  const data=await r.json();
  z.acceptLogin(k.uidHash,register?vault:await z.decryptVault(data.vaultIv,data.vaultCt,k.encKey));
  z.saveZkSession({token:data.token,encJwk:k.encJwk,profile:vault.profile,lastSyncedAt:data.updatedAt});
  return r.status;
 },{register,pw});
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
  console.log('Recovery from an old encrypted snapshot passed');
  console.log('Concurrent progress, password change, stale session and re-login passed');
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
