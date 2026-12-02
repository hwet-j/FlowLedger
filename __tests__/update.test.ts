import { hasNewer, latestApk } from '../src/lib/update';

const rel = (n: number, over: Record<string, unknown> = {}) => ({ tag_name: `apk-${n}`, html_url: `https://github.com/hwet-j/flowledger/releases/tag/apk-${n}`, published_at: '2026-12-02T00:00:00Z', draft: false, assets: [{ name: `app-${n}.apk`, browser_download_url: `https://github.com/hwet-j/flowledger/releases/download/apk-${n}/app-${n}.apk` }], ...over });

test('가장 큰 번호 릴리스와 APK 주소를 고른다', () => {
  const l = latestApk([rel(9), rel(12), rel(10), { tag_name: 'v1' }, rel(99, { draft: true })]);
  expect(l?.n).toBe(12);
  expect(l?.apkUrl).toBe('https://github.com/hwet-j/flowledger/releases/download/apk-12/app-12.apk');
});
test('APK 자산이 없거나 https 가 아니면 apkUrl 은 null', () => {
  expect(latestApk([rel(3, { assets: [] })])?.apkUrl).toBeNull();
  expect(latestApk([rel(3, { assets: [{ name: 'a.apk', browser_download_url: 'http://x/a.apk' }] })])?.apkUrl).toBeNull();
  expect(latestApk('nope')).toBeNull();
});
test('새 버전 판단: 내 번호가 없으면(개발 빌드) 알리지 않음', () => {
  const l = latestApk([rel(12)]);
  expect(hasNewer(10, l)).toBe(true);
  expect(hasNewer(12, l)).toBe(false);
  expect(hasNewer(0, l)).toBe(false);
});
