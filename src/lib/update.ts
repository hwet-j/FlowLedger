/** 앱 업데이트 확인: GitHub 릴리스 태그 apk-<번호> 중 가장 큰 번호와 내 빌드 번호를 비교한다 (순수 로직, 테스트 가능) */
export interface LatestApk { n: number; tag: string; apkUrl: string | null; page: string; publishedAt: string | null }

export const RELEASES_API = 'https://api.github.com/repos/hwet-j/flowledger/releases?per_page=30';
export const RELEASES_PAGE = 'https://github.com/hwet-j/flowledger/releases';

/** 이 빌드의 번호 (CI 가 EXPO_PUBLIC_BUILD_NUMBER 로 넣는다. 개발 빌드는 0) */
export const ownBuildNumber = (): number => Number(process.env.EXPO_PUBLIC_BUILD_NUMBER ?? 0) || 0;

export function latestApk(releases: unknown): LatestApk | null {
  if (!Array.isArray(releases)) return null;
  let best: LatestApk | null = null;
  for (const r of releases as Record<string, unknown>[]) {
    const m = typeof r?.tag_name === 'string' ? /^apk-(\d+)$/.exec(r.tag_name) : null;
    if (!m || r.draft === true) continue;
    const n = Number(m[1]);
    if (best && n <= best.n) continue;
    const asset = (Array.isArray(r.assets) ? (r.assets as Record<string, unknown>[]) : []).find((a) => typeof a?.name === 'string' && (a.name as string).endsWith('.apk') && typeof a.browser_download_url === 'string' && (a.browser_download_url as string).startsWith('https://'));
    best = { n, tag: r.tag_name as string, apkUrl: asset ? (asset.browser_download_url as string) : null, page: typeof r.html_url === 'string' && r.html_url.startsWith('https://') ? r.html_url : RELEASES_PAGE, publishedAt: typeof r.published_at === 'string' ? r.published_at : null };
  }
  return best;
}

/** 내 번호를 알고(개발 빌드 제외) 최신이 더 클 때만 새 버전 */
export const hasNewer = (own: number, latest: LatestApk | null): boolean => own > 0 && !!latest && latest.n > own;

/** 최신 릴리스를 가져온다. 실패하면 null */
export async function fetchLatestApk(): Promise<LatestApk | null> {
  try {
    const res = await fetch(RELEASES_API, { headers: { Accept: 'application/vnd.github+json' } });
    return res.ok ? latestApk(await res.json()) : null;
  } catch { return null; }
}
