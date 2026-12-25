import { getDb } from '../db';
import { loadExtras } from '../db/insightsRepo';
import { kvGet, kvSet, loadAll } from '../db/repo';
import { runAutoBackup, type AutoResult, type AutoSource, type AutoStore } from './autoBackup';
import { makeBackup } from './backup';
import { ymd } from './dates';
import { collectReceipts } from './receiptFiles';

/** 자동 백업 상태는 kv 에 둔다 (백업 내용에는 kv 가 들어가지 않는다) */
export const autoStore: AutoStore = {
  get: async () => kvGet(await getDb(), 'auto_backup'),
  set: async (v) => kvSet(await getDb(), 'auto_backup', v),
};

const EPOCH = new Date(0); // 비교용 글에는 만든 시각이 들어가지 않게 고정한다

async function source(): Promise<AutoSource | null> {
  const db = await getDb();
  const { txs, ...rest } = await loadAll(db);
  if (!txs.length) return null;
  const data = { ...rest, transactions: txs, ...(await loadExtras(db)) };
  return {
    sig: makeBackup(data, EPOCH),
    text: async () => {
      const { receipts } = await collectReceipts(txs);
      return makeBackup({ ...data, ...(Object.keys(receipts).length ? { receipts } : {}) });
    },
  };
}

export async function autoBackup(force = false): Promise<AutoResult> {
  const today = ymd(new Date());
  const r = await runAutoBackup(autoStore, source, { name: `flowledger-auto-${today}.json`, mime: 'application/json' }, today, force);
  if (r === 'saved') await kvSet(await getDb(), 'last_backup', today);
  return r;
}
