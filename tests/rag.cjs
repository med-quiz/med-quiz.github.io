const assert=require('node:assert/strict'), fs=require('node:fs'), vm=require('node:vm');
const code=fs.readFileSync('medical-rag.js','utf8');
let requests=0, offline=true;
const window={};
vm.runInNewContext(code,{window,AbortSignal,fetch:async path=>{
  assert.match(path,/^\.\/rag\/[a-z_]+\.json\?v=88$/);
  requests++;
  if(offline) throw Error('offline');
  return {ok:true,json:async()=>JSON.parse(fs.readFileSync(path.split('?')[0]))};
}});
(async()=>{
  const {search,labels,cleanAnswer}=window.MedicalRag;
  for(const x of ['Theo slide 17, Test','Test (Lecture 36)','Test [L36-P02]','Test (スライド 14)','Test (슬라이드 17)','Test (幻灯片 2)','Test (ສະໄລ້ 2)','Test\nNguồn: まとめ.pdf']) assert.equal(cleanAnswer(x),'Test');
  assert.equal(cleanAnswer('L1 vertebra (T12–L1)'),'L1 vertebra (T12–L1)');
  assert.equal((await search('malaria')).length,0);
  offline=false;
  const languages=['en','vi','ja','ko','zh-CN','lo'];
  for (const [pattern,...queries] of [
    [/insulin/i,'insulin','insulin','インスリン','인슐린','胰岛素','ອິນຊູລິນ'],
    [/neuron/i,'neuron','tế bào thần kinh','神経細胞','뉴런','神经元','ຈຸລັງປະສາດ'],
    [/malaria|plasmodium/i,'malaria','sốt rét','マラリア','말라리아','疟疾','ມາລາເຣຍ'],
    [/hepatitis|HBV/i,'hepatitis B','viêm gan B','B型肝炎','B형 간염','乙型肝炎','ຕັບອັກເສບບີ'],
    [/tuberculosis/i,'tuberculosis','bệnh lao','結核','결핵','结核','ວັນນະໂລກ'],
    [/syphilis/i,'syphilis','giang mai','梅毒','매독','梅毒','ຊີຟີລິສ']
  ]) {
    const results=await Promise.all(queries.map(query=>search(query)));
    results.forEach(([hit],i)=>assert.match(hit.l+' '+hit.t,pattern,languages[i]));
  }
  assert.equal(requests,18);
  assert.equal(new Set(languages.map(l=>labels(l)[0])).size,6);
  assert.equal((await search('zxqvzz')).length,0);
  const [hit]=await search('malaria');
  assert(!(await search('malaria',hit)).some(r=>r.id===hit.id));
  console.log('36 multilingual searches, shared loading, offline retry, exclusions passed');
})().catch(e=>{console.error(e);process.exitCode=1});
