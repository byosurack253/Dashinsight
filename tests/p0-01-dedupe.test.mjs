import test from 'node:test';
import assert from 'node:assert/strict';
import * as keys from '../lib/dashKey.ts';
import { emptyData } from '../lib/seed.ts';
import { reduceImportBatch as batch } from '../lib/importBatch.ts';
import { loadAccount } from '../lib/storageService.ts';
import { database, draft, create } from './p0-01-fixture.mjs';

const a = draft();
const b = draft({startTime:'15:00',endTime:''});
const later = draft({startTime:'17:00',endTime:'18:00'});
const flagged = r => r.next.sessions.filter(s=>s.possibleDuplicate === true);

for (const field of ['sessions','deliveries']) {
  test('exact key in '+field+' alone skips the draft',()=>{
    const input = emptyData();
    input[field] = batch(emptyData(),[a]).next[field];
    const r = batch(input,[a]);
    assert.deepEqual([r.saved,r.duplicates,r.savedIndexes],[0,1,[]]);
  });
}
test('same pay with missing end saves both and flags only the second',()=>{
  const r = batch(emptyData(),[a,b]);
  assert.deepEqual(r.savedIndexes,[0,1]);
  assert.equal(r.duplicates,0);
  assert.deepEqual(flagged(r).map(s=>s.startTime),['15:00']);
});
for (const [name,row] of [['distinct totals', {...b,total:'14.25'}],['distinct complete times',later]]) {
  test(name+' do not cause warnings',()=>{
    const r=batch(emptyData(),[a,row]);
    assert.deepEqual(r.savedIndexes,[0,1]);
    assert.equal(flagged(r).length,0);
  });
}
test('three identical drafts save once',()=>{
  const r=batch(emptyData(),[a,a,a]);
  assert.deepEqual([r.savedIndexes,r.duplicates],[[0],2]);
});
test('replay of a complete batch saves nothing and adds no flags',()=>{
  const first=batch(emptyData(),[a,later]);
  assert.equal(first.saved,2);
  const r=batch(first.next,[a,later]);
  assert.deepEqual([r.saved,r.duplicates,flagged(r).length],[0,2,0]);
  assert.deepEqual(r.next,first.next);
});
test('possibleDuplicate survives SQLite and envelope validation',async t=>{
  const db=await database(t);
  await create(db,'test',batch(emptyData(),[a,b]).next);
  const r=await loadAccount(db,'test');
  assert.equal(r.status,'ok');
  assert.equal(r.data.sessions.find(s=>s.startTime==='15:00')?.possibleDuplicate,true);
});
test('shared classifier gives exact priority over earlier possible matches',()=>{
  assert.equal(typeof keys.findDashDuplicate,'function');
  const input=batch(emptyData(),[a]).next;
  const classify=row=>keys.findDashDuplicate(input,row.date,row.startTime,row.endTime,Number(row.total));
  assert.equal(classify(b),'possible');
  assert.equal(classify(later),'none');
  input.sessions.unshift(batch(emptyData(),[b]).next.sessions[0]);
  assert.equal(classify(a),'exact');
});
test('existing uncertain row does not block later distinct times',()=>{
  const data=batch(emptyData(),[b]).next;
  data.sessions[0].possibleDuplicate=true;
  assert.deepEqual(batch(data,[later]).savedIndexes,[0]);
});
