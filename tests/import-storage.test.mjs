// Node 24. Exercise the repository functions without Expo, a phone or real user data.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { stripTypeScriptTypes } from 'node:module';

const source = path => readFileSync(new URL('../' + path, import.meta.url), 'utf8');
function bind(text, deps, names) {
  const js = stripTypeScriptTypes(text.replace(/^import .*$/gm, '').replace(/^export /gm, ''));
  return Function(...Object.keys(deps), js + '\nreturn {' + names + '}')(...Object.values(deps));
}
const { emptyData } = bind(source('lib/seed.ts'), {}, 'emptyData');
const batch = bind(source('lib/importBatch.ts'), {
  ...bind(source('lib/dashKey.ts'), {}, 'dashDuplicateKey,dashAlreadyLoggedLabel'),
  ...bind(source('lib/format.ts'), {}, 'parseMoney'),
}, 'prepareBatch,alreadyLogged');
function draft(total, ...amounts) {
  return { date:'2027-01-01', total:String(total), startTime:'09:00', endTime:'10:00',
    merchants:amounts.map(amount=>({name:'Test',amount})), basePay:'', tip:'' };
}
function setup(native, initial = null) {
  const state = { raw: initial, writes:0, published:null, blocked:false };
  const read = async () => { await Promise.resolve();
    if (state.failRead) throw Error('read failed');
    return state.raw;
  };
  const write = async (key, raw) => {
    assert.equal(key, 'dashinsight.account.test.v1');
    state.writes++;
    if (state.failWrite) throw Error('write failed');
    if (!state.drop) state.raw = raw;
  };
  const db = {
    getFirstAsync: async () => ({value:await read()}),
    runAsync: async (_, args) => write(...args),
  };
  const storage = bind(source(native ? 'lib/storage.ts' : 'lib/storage.web.ts')
    .replace('let sqliteDb: SqliteDb | null = null;', 'let sqliteDb = db;'),
    {emptyData, db, Platform:{OS:'android'}, AsyncStorage:{getItem:read,setItem:write}}, 'loadData,saveData');
  const provider = source('context/AppProvider.tsx');
  const code = provider.slice(provider.indexOf('  const dataRef ='), provider.indexOf('  const value = useMemo'));
  const api = bind(code, { ...storage, ...batch, anchor:'2027-01-01', accountId:'test', data:null, emptyData,
    useRef:current=>({current}), useCallback:f=>f, useEffect:f=>f(), useState:()=>[false,v=>{state.blocked=v}],
    setReady:()=>{}, setData:d=>{state.published=d},
  }, 'importBatch,clearEarnings,updateGoals');
  return {state,api,storage};
}
const settle = () => new Promise(resolve => setImmediate(resolve));
for (const native of [true,false]) {
  const name = native ? 'SQLite stub' : 'web stub';
  test(name + ' one write, duplicate skipped, existing and corrected totals survive reload', async () => {
    const prior = batch.prepareBatch(emptyData(),[draft(5)]).next;
    const {state,api,storage} = setup(native, JSON.stringify(prior));
    await settle();
    const result = await api.importBatch([draft(10,'99'),draft(20),draft(30,'10','20'),draft(10)]);
    assert.deepEqual(result.saved,[0,1,2]);
    assert.equal(state.writes,1);
    const loaded = await storage.loadData('test');
    assert.deepEqual(loaded.sessions.map(s=>s.total),[30,20,10,5]);
    assert.equal(loaded.deliveries.reduce((sum,d)=>sum+d.total,0),65);
    assert.deepEqual(loaded,JSON.parse(JSON.stringify(state.published)));
    assert.equal((await api.importBatch([draft(20)])).saved.length,0);
    assert.equal(state.writes,1);
  });
  test(name + ' reject mismatched or unreadable splits, allow corrected cents and explicit zero', async () => {
    const {api,state} = setup(native);
    await settle();
    const invalid = await api.importBatch([draft(30,'10',''),draft(30,'10','10'),draft(30,'10','20oops')]);
    assert.equal(invalid.notes.length,3);
    assert.equal(state.writes,0);
    await api.importBatch([draft(30,'10.12','19.88','0')]);
    assert.deepEqual(state.published.deliveries.map(d=>d.total),[10.12,19.88,0]);
  });
  for (const raw of ['', '{', '{}', JSON.stringify({...emptyData(),sampleLoaded:true}), null]) {
    test(name + ' blocks all writes after bad load ' + String(raw).slice(0,8), async () => {
      const {state,api} = setup(native,raw);
      if (raw===null) state.failRead=true;
      await settle();
      assert.ok(state.blocked);
      await assert.rejects(api.importBatch([draft(10)]));
      await assert.rejects(api.clearEarnings());
      await assert.rejects(api.updateGoals({}));
      assert.equal(state.raw,raw);
      assert.equal(state.writes,0);
    });
  }
  for (const reason of ['failWrite','drop','failRead']) {
    test(name + ' no optimistic success on ' + reason, async () => {
      const {state,api} = setup(native);
      await settle();
      state[reason]=true;
      await assert.rejects(api.importBatch([draft(10)]));
      assert.equal(state.published.sessions.length,0);
      assert.ok(state.blocked);
      await assert.rejects(api.importBatch([draft(20)]));
      assert.equal(state.writes,1);
    });
  }
}

test('three distinct dashes on an empty account total $60 after reload', async () => {
  const {api,storage,state} = setup(true);
  await settle();
  const result = await api.importBatch([draft(10),draft(20),draft(30)]);
  assert.equal(result.saved.length,3);
  assert.equal(state.writes,1);
  const loaded = await storage.loadData('test');
  assert.equal(loaded.sessions.length,3);
  assert.equal(loaded.deliveries.reduce((sum,row)=>sum+row.total,0),60);
});
