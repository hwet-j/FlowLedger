/** 영수증 사진 파일 읽기·쓰기 (앱 문서 폴더의 receipts/). 백업·복원·정리에서 쓴다. */
import { Directory, File, Paths } from 'expo-file-system';
import { manipulateAsync, SaveFormat } from 'expo-image-manipulator';

import { BACKUP_PHOTO_WIDTH, MAX_RECEIPT_B64, SMALL_PHOTO_BYTES, type ReceiptMap } from './receipts';
import type { Tx } from './types';

const dir = () => new Directory(Paths.document, 'receipts');

const exists = (uri: string): boolean => {
  try { return new File(uri).exists; } catch { return false; }
};

/** 사진이 있는 거래의 파일 크기 목록 (없어진 파일은 제외) */
export function receiptSizes(txs: Pick<Tx, 'id' | 'receipt_uri'>[]): number[] {
  const out: number[] = [];
  for (const t of txs) {
    if (!t.receipt_uri || !exists(t.receipt_uri)) continue;
    try { out.push(new File(t.receipt_uri).size ?? 0); } catch { /* 건너뜀 */ }
  }
  return out;
}

/** 거래별 사진을 base64 로 모은다. 큰 사진은 가로 1280px·JPEG 60% 로 줄여서 담는다. 못 읽은 사진 수도 돌려준다 */
export async function collectReceipts(
  txs: Pick<Tx, 'id' | 'receipt_uri'>[],
  onProgress?: (done: number, total: number) => void,
): Promise<{ receipts: ReceiptMap; skipped: number }> {
  const list = txs.filter((t) => t.receipt_uri && exists(t.receipt_uri));
  const receipts: ReceiptMap = {};
  let skipped = 0;
  let done = 0;
  for (const t of list) {
    try {
      const f = new File(t.receipt_uri as string);
      let b64: string;
      if ((f.size ?? 0) <= SMALL_PHOTO_BYTES) b64 = await f.base64();
      else {
        const r = await manipulateAsync(f.uri, [{ resize: { width: BACKUP_PHOTO_WIDTH } }], { compress: 0.6, format: SaveFormat.JPEG, base64: true });
        b64 = r.base64 ?? '';
        try { new File(r.uri).delete(); } catch { /* 임시 파일 */ }
      }
      if (!b64 || b64.length > MAX_RECEIPT_B64) skipped++;
      else receipts[t.id] = b64;
    } catch {
      skipped++;
    }
    onProgress?.(++done, list.length);
  }
  return { receipts, skipped };
}

/** 백업의 사진을 새 파일로 저장하고 거래 id → 파일 주소를 돌려준다 */
export async function writeReceipts(receipts: ReceiptMap): Promise<Record<string, string>> {
  const d = dir();
  d.create({ idempotent: true, intermediates: true });
  const uris: Record<string, string> = {};
  for (const [txId, b64] of Object.entries(receipts)) {
    const f = new File(d, `r-${txId}.jpg`);
    f.create({ overwrite: true });
    await f.write(b64, { encoding: 'base64' });
    uris[txId] = f.uri;
  }
  return uris;
}

/** keep 에 없는 영수증 파일을 지운다 (복원·전체 삭제 뒤 남는 파일 정리) */
export function pruneReceiptFiles(keep: Set<string>): number {
  let n = 0;
  try {
    const d = dir();
    if (!d.exists) return 0;
    for (const e of d.list()) {
      if (e instanceof File && !keep.has(e.uri)) { try { e.delete(); n++; } catch { /* 건너뜀 */ } }
    }
  } catch { /* 폴더 없음 */ }
  return n;
}
