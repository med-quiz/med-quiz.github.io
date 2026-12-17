const assert=require('node:assert/strict');
const {DatabaseSync}=require('node:sqlite');
const service=require('../cloudflare-worker/worker.js').default;
const db=new DatabaseSync(':memory:');
db.exec('CREATE TABLE zk_rag_chunks(src_type TEXT, src_id TEXT, page INTEGER, title TEXT, body TEXT)');
db.exec(require('node:fs').readFileSync('cloudflare-worker/rag-index.sql','utf8'));
const key='a'.repeat(48);
const env={RAG_INGEST_TOKEN:key,OWNER_TOKEN:'b'.repeat(48),DB:{
 prepare(sql){
   if (sql.includes('NOT EXISTS')) {
     const plan=db.prepare('EXPLAIN QUERY PLAN '+sql).all();
     assert(plan.some(r=>r.detail.includes('SEARCH zk_rag_chunks USING COVERING INDEX zk_rag_source_page')));
   }
   const stmt=db.prepare(sql);return {
   bind(...args){return {run:()=>({meta:stmt.run(...(sql.includes('?1')?[Object.fromEntries(args.map((x,i)=>[i+1,x]))]:args))})}},
   first(){return stmt.get()}
 }},
 batch(stmts){return stmts.map(stmt=>stmt.run())}
}};
const item={src_type:'public',src_id:'AP-1',page:1,title:'Study',body:'Example'};
async function call(body,token=key,extra={}){
 return service.fetch(new Request('https://example.org/rag/ingest',{method:'POST',
 headers:{'X-RAG-Ingest-Token':token,'Content-Type':'application/json',...extra},
 body:JSON.stringify(body)}),env,{});
}
(async()=>{
 const payload={chunks:[item]};
 for(const token of ['', 'invalid',env.OWNER_TOKEN])assert.equal((await call(payload,token)).status,403);
 assert.equal((await call(payload,key,{Origin:'https://example.net'})).status,403);
 assert.equal((await call({clearType:'public'})).status,403);
 assert.equal((await call({chunks:[item,{...item,src_type:'lecture'}]})).status,400);
 assert.equal((await call({chunks:Array(51).fill(item)})).status,400);
 assert.equal((await (await call(payload)).json()).inserted,1);
 assert.equal((await (await call(payload)).json()).inserted,0);
 assert.equal((await call({clearType:'public'},'',{'X-Owner-Token':env.OWNER_TOKEN})).status,200);
 assert.equal(db.prepare('SELECT count(*) n FROM zk_rag_chunks').get().n,0);
 console.log('Ingest scope, batch validation, replay and owner access passed');
})();
