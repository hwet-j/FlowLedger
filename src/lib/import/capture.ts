import { parseSms, type SmsResult } from './sms';

/** 안드로이드 알림에서 저장해 둔 한 건 */
export interface Captured { id: string; pkg: string; title: string; text: string; ts: number }

const pad = (n: number) => String(n).padStart(2, '0');

/**
 * 알림 여러 건 → 거래 초안. 문자 파서를 그대로 쓰되, 알림마다 따로 읽어 서로 섞이지 않게 한다.
 * 날짜·시각이 글에 없으면 알림이 온 때를 쓴다.
 */
export function capturesToDrafts(items: readonly Captured[]): SmsResult {
  const out: SmsResult = { drafts: [], issues: [] };
  items.forEach((c, i) => {
    const at = new Date(c.ts);
    const body = `${c.title}\n${c.text}`.replace(/\n\s*\n+/g, '\n');
    const r = parseSms(body, at);
    if (r.drafts.length === 0) {
      out.issues.push({ line: i + 1, reason: r.issues[0]?.reason ?? '금액을 찾지 못했어요', raw: body.replace(/\n/g, ' ') });
      return;
    }
    // 알림 한 건은 거래 한 건. 시각이 글에 없으면 알림 시각
    const d = r.drafts[0];
    out.drafts.push({ ...d, line: i + 1, time: d.time ?? `${pad(at.getHours())}:${pad(at.getMinutes())}`, raw: body.replace(/\n/g, ' ') });
  });
  return out;
}

const SUGGEST = /하나|국민|KB|현대|원큐|페이|Pay|뱅크|은행|카드|토스/i;
/** 앱 고르기 목록: 고른 것 → 은행·카드로 보이는 것 → 나머지, 각각 이름순 */
export function sortApps<T extends { pkg: string; label: string }>(apps: readonly T[], selected: ReadonlySet<string>): T[] {
  const rank = (a: T) => (selected.has(a.pkg) ? 0 : SUGGEST.test(a.label) ? 1 : 2);
  return [...apps].sort((a, b) => rank(a) - rank(b) || a.label.localeCompare(b.label, 'ko'));
}
