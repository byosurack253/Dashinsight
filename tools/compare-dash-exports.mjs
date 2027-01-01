// Node 24, local files only. Never prints the contents of a backup.
import { readFileSync } from 'node:fs';
import { isDeepStrictEqual } from 'node:util';
function slots(file) {
  const {accountId,records}=JSON.parse(readFileSync(file,'utf8').replace(/^\uFEFF/,''));
  if(typeof accountId!=='string'||!accountId.trim()||!records||typeof records!=='object'||Array.isArray(records))throw Error();
  const prefix='dashinsight.account.'+accountId+'.';
  const data=new Map();
  for(const [key,raw] of Object.entries(records)){
    if(!key.startsWith(prefix)||typeof raw!=='string')throw Error();
    const suffix=key.slice(prefix.length);
    if(!/^(?:v1|v2|migrated\.v1|(?:corrupt|legacy-backup)\.\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z)$/.test(suffix))throw Error();
    data.set(suffix,raw);
  }
  const env=JSON.parse(data.get('v2'));
  if(env.schemaVersion!==1||!Array.isArray(env.payload?.deliveries)||!Array.isArray(env.payload?.sessions))throw Error();
  return {accountId,data};
}
try{
  const files=process.argv.slice(2);
  if(files.length!==3)throw Error();
  const [before,restored,after]=files.map(slots);
  if(before.accountId!==after.accountId||before.accountId===restored.accountId)throw Error();
  if(!isDeepStrictEqual(before.data,restored.data)||!isDeepStrictEqual(before.data,after.data))throw Error();
  console.log('PASS: all slot names and raw values match after account normalization.');
}catch{
  console.error('FAIL: expected original-before, different-account-restored, original-after JSON exports with matching recognized records.');
  process.exitCode=1;
}
