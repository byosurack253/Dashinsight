import { DatabaseSync } from 'node:sqlite';
import { createSqliteBackend } from '../lib/storageSqliteBackend.ts';
import { commitAccount } from '../lib/storageService.ts';
import { emptyData } from '../lib/seed.ts';
import { reduceImportBatch } from '../lib/importBatch.ts';

export const current = () => true;
export const draft = (changes = {}) => ({
  date:'2027-01-01', startTime:'09:00', endTime:'10:00', total:'12.50',
  merchants:[], activeMinutes:'45', dashMinutes:'60', tip:'', basePay:'',
  offers:'', deliveryCount:'', reimbursement:false, inProgress:false, rawText:'', imageUri:'',
  ...changes,
});
export const earnings = total => reduceImportBatch(emptyData(), [draft({total:String(total)})]).next;
export const create = (db,id,data) => commitAccount(db,id,current,{kind:'create',data});

export async function database(t) {
  const sql = new DatabaseSync(':memory:');
  t.after(() => sql.close());
  return createSqliteBackend({
    execAsync: async q => sql.exec(q),
    runAsync: async (q,p=[]) => sql.prepare(q).run(...p),
    getFirstAsync: async (q,p=[]) => sql.prepare(q).get(...p) ?? null,
    getAllAsync: async (q,p=[]) => sql.prepare(q).all(...p),
  });
}
