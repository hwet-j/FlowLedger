/** 영수증 사진 백업의 순수 로직 (파일·네이티브 의존 없음). 사진은 거래 id → base64 JPEG 로 백업 JSON 안에 넣는다. */
import type { Tx } from './types';

export type ReceiptMap = Record<string, string>;

/** 사진 한 장의 base64 최대 길이 (약 1.1MB 원본). 이보다 크면 백업에서 뺀다 */
export const MAX_RECEIPT_B64 = 1_500_000;
export const MAX_RECEIPTS = 3000;
/** 이 크기(바이트) 이하의 사진은 다시 줄이지 않고 그대로 담는다 */
export const SMALL_PHOTO_BYTES = 350_000;
/** 백업에 담을 때 줄일 가로 길이(px) */
export const BACKUP_PHOTO_WIDTH = 1280;

const B64 = /^[A-Za-z0-9+/]+={0,2}$/;

/** 백업 JSON 의 receipts 검증. 없으면 빈 목록. 거래 id 가 없는 사진·base64 가 아닌 값·너무 큰 값은 거부한다 */
export function validateReceipts(raw: unknown, txIds: Set<string>): { ok: true; value: ReceiptMap } | { ok: false; error: string } {
  if (raw == null) return { ok: true, value: {} };
  if (typeof raw !== 'object' || Array.isArray(raw)) return { ok: false, error: '영수증 사진 형식이 올바르지 않아요' };
  const entries = Object.entries(raw as Record<string, unknown>);
  if (entries.length > MAX_RECEIPTS) return { ok: false, error: `영수증 사진이 너무 많아요 (최대 ${MAX_RECEIPTS}장)` };
  const out: ReceiptMap = {};
  for (const [id, v] of entries) {
    if (!txIds.has(id)) return { ok: false, error: '연결된 거래가 없는 영수증 사진이 있어요' };
    if (typeof v !== 'string' || !v || v.length > MAX_RECEIPT_B64 || !B64.test(v)) return { ok: false, error: '영수증 사진 데이터가 올바르지 않아요' };
    out[id] = v;
  }
  return { ok: true, value: out };
}

/** 복원한 사진 파일 주소로 거래의 receipt_uri 를 바꾼다. 사진이 없는 거래는 그대로(예전 경로 유지) */
export function relinkReceipts<T extends Pick<Tx, 'id' | 'receipt_uri'>>(txs: T[], uris: Record<string, string>): T[] {
  return txs.map((t) => (uris[t.id] ? { ...t, receipt_uri: uris[t.id] } : t));
}

/** 백업에 사진을 담을 때의 대략적인 크기(바이트): base64 는 4/3 배, 큰 사진은 줄이므로 상한을 둔다 */
export function estimateBackupBytes(sizes: number[]): number {
  return sizes.reduce((sum, s) => sum + Math.ceil((Math.min(s, 450_000) * 4) / 3), 0);
}

export const fmtMB = (bytes: number) => `${(bytes / 1_048_576).toFixed(bytes < 10_485_760 ? 1 : 0)}MB`;
