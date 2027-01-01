import test from 'node:test';
import assert from 'node:assert/strict';
import { loadAccount, restoreAccount, exportAccount, createEmptyAccount, commitAccount } from '../lib/storageService.ts';
import { accountSlots } from '../lib/storageKeys.ts';
import { encodeEnvelope, parseAndValidate } from '../lib/storageSchema.ts';
import { emptyData } from '../lib/seed.ts';
import { database, create, current, earnings } from './p0-01-fixture.mjs';

const src='driver1', dst='driver3';
const key=id=>accountSlots(id).versioned;
const restore=(db,records)=>restoreAccount(db,dst,records,current);
const source=async db=>{
  await create(db,src,earnings(10));
  return exportAccount(db,src);
};
const all=db=>db.transact('dashinsight.account.',async tx=>{
  const keys=(await tx.keys('dashinsight.account.')).sort();
  return Promise.all(keys.map(async k=>[k,await tx.readRaw(k)]));
});
async function verify(db){
  const after=await loadAccount(db,dst);
  assert.equal(after.status,'ok');
  assert.equal(parseAndValidate(await db.readRaw(key(dst))).status,'ok');
  assert.deepEqual(after.data.deliveries.map(d=>d.total),[10]);
  return after.data;
}
test('prefix collision cannot leak or break restore',async t=>{
  const db=await database(t);
  await create(db,'driver10',earnings(20));
  const before=await db.readRaw(key('driver10'));
  const dump=await source(db);
  assert.deepEqual(Object.keys(dump),[key(src)]);
  await restore(db,dump);
  await verify(db);
  assert.equal(await db.readRaw(key('driver10')),before);
});
for(const [name,records] of [
  ['broken JSON',{[key(src)]:'{'}],
  ['invalid shape',{[key(src)]:encodeEnvelope({})}],
  ['schema version 2',{[key(src)]:JSON.stringify({schemaVersion:2,payload:emptyData()})}],
  ['legacy-only',{[accountSlots(src).legacy]:JSON.stringify(emptyData())}],
  ['mixed sources',{[key(src)]:encodeEnvelope(emptyData()),[key('driver10')]:encodeEnvelope(emptyData())}],
  ['unknown suffix',{[key(src)]:encodeEnvelope(emptyData()),[key(src)+'.other']:'x'}],
  ['empty dump',{}],
]){
  test('reject '+name+' without any mutation',async t=>{
    const db=await database(t);
    await source(db);
    const before=await all(db);
    await assert.rejects(restore(db,records));
    assert.deepEqual(await all(db),before);
    assert.equal((await loadAccount(db,dst)).status,'missing');
  });
}
test('occupied destination remains byte-identical',async t=>{
  const db=await database(t), dump=await source(db);
  await create(db,dst,earnings(19));
  const before=await all(db);
  await assert.rejects(restore(db,dump));
  assert.deepEqual(await all(db),before);
});
test('pristine auto-created destination accepts restore',async t=>{
  const db=await database(t), dump=await source(db);
  await createEmptyAccount(db,dst,current);
  await restore(db,dump);
  await verify(db);
});
test('goals-only destination retains its custom goals',async t=>{
  const db=await database(t), dump=await source(db);
  const initial=emptyData();
  initial.goals.weeklyEarnings=1234;
  await create(db,dst,initial);
  await restore(db,dump);
  assert.deepEqual((await verify(db)).goals,initial.goals);
});
test('third write fails inside transaction and rolls back every slot',async t=>{
  const db=await database(t);
  const raw=JSON.stringify(earnings(10));
  await db.transact(accountSlots(src).prefix,tx=>tx.put(accountSlots(src).legacy,raw));
  await commitAccount(db,src,current,{kind:'migrate',expectedRaw:raw,confirmed:true});
  const dump=await exportAccount(db,src);
  assert.ok(Object.keys(dump).length>=3);
  const before=await all(db);
  let count=0;
  const injected={...db,transact:(prefix,fn)=>db.transact(prefix,tx=>fn({
    ...tx,put:async(k,v)=>{
      if(++count===3)throw Error('injected third put');
      await tx.put(k,v);
    },
  }))};
  await assert.rejects(restore(injected,dump),/injected third put/);
  assert.equal(count,3);
  assert.deepEqual(await all(db),before);
  assert.equal((await loadAccount(db,dst)).status,'missing');
});
test('export only includes recognized account data slots',async t=>{
  const db=await database(t);
  await source(db);
  await db.transact(accountSlots(src).prefix,async tx=>{
    for(const field of ['session','password','token']) await tx.put('dashinsight.account.driver1.'+field,'fixture');
  });
  assert.deepEqual(Object.keys(await exportAccount(db,src)),[key(src)]);
});
test('restore loads as validated v2',async t=>{
  const db=await database(t);
  await restore(db,await source(db));
  await verify(db);
});
test('export restore export preserves bytes after exact account rekeying',async t=>{
  const db=await database(t), dump=await source(db);
  await restore(db,dump);
  assert.deepEqual(await exportAccount(db,dst),{[key(dst)]:dump[key(src)]});
});
