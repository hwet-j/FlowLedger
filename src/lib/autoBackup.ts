/**
 * 자동 백업: 한 번 고른 폴더에, 앱을 여는 날 하루 한 번 백업 파일을 만든다.
 * 바뀐 것이 없으면 건너뛰고 최근 KEEP 개만 남긴다. 지우는 것은 이 앱이 만든 파일(docs)뿐이다.
 * 폴더 주소는 이 휴대폰에서만 맞으므로 백업 내용에는 담지 않는다.
 * 폴더 권한은 expo-file-system 의 pickDirectoryAsync 가 앱을 다시 켜도 유지되게 받아 둔다(takePersistableUriPermission).
 */
import { Directory, File } from 'expo-file-system';

export const KEEP = 7;
export interface AutoState { uri: string; docs: string[]; day?: string; at?: string; sig?: string; err?: boolean }
export interface AutoStore { get(): Promise<string | null>; set(v: string): Promise<unknown> }
/** 백업할 내용. sig 는 바뀌었는지 비교하는 글(시각 제외), text 는 실제로 저장할 글. 담을 것이 없으면 null */
export interface AutoSource { sig: string; text(): Promise<string> | string }
export type AutoResult = 'off' | 'skip' | 'empty' | 'saved' | 'failed';

export function parseAuto(raw: string | null | undefined): AutoState | null {
  try {
    const j = JSON.parse(raw ?? '') as Partial<AutoState>;
    if (typeof j?.uri !== 'string' || !j.uri) return null;
    return { ...j, uri: j.uri, docs: Array.isArray(j.docs) ? j.docs.filter((d) => typeof d === 'string') : [] };
  } catch { return null; }
}

export function hashOf(s: string): string {
  let h = 5381;
  for (let i = 0; i < s.length; i++) h = ((h * 33) ^ s.charCodeAt(i)) >>> 0;
  return `${h.toString(36)}.${s.length}`;
}

/** 폴더 주소에서 사람이 읽을 이름 */
export function folderName(uri: string): string {
  try { return decodeURIComponent(uri.split('/tree/')[1] ?? '').replace(/\/+$/, '').split('/').pop()?.split(':').pop() || '선택한 폴더'; } catch { return '선택한 폴더'; }
}

const remove = (uri: string) => { try { new File(uri).delete(); } catch { /* 이미 없는 파일 */ } };

let busy = false;
/** force=true 는 "지금 저장"·처음 켤 때: 날짜·변경 여부를 보지 않는다 */
export async function runAutoBackup(store: AutoStore, source: () => Promise<AutoSource | null>, file: { name: string; mime: string }, today: string, force = false): Promise<AutoResult> {
  if (busy) return 'skip';
  busy = true;
  try {
    const s = parseAuto(await store.get());
    if (!s) return 'off';
    if (!force && !s.err && s.day === today) return 'skip';
    let made: string | null = null;
    try {
      const src = await source();
      if (!src) return 'empty'; // 빈 상태로 예전 백업을 밀어내지 않는다
      const sig = hashOf(src.sig);
      if (!force && !s.err && s.sig === sig) { await store.set(JSON.stringify({ ...s, day: today })); return 'skip'; }
      const text = await src.text();
      const f = new Directory(s.uri).createFile(file.name, file.mime);
      made = f.uri;
      await f.write(text);
      const docs = [...s.docs, made];
      const old = docs.splice(0, Math.max(0, docs.length - KEEP));
      await store.set(JSON.stringify({ uri: s.uri, docs, day: today, at: new Date().toISOString(), sig }));
      old.forEach(remove);
      return 'saved';
    } catch {
      if (made) remove(made); // 쓰다 만 파일은 남기지 않는다
      await store.set(JSON.stringify({ ...s, err: true }));
      return 'failed';
    }
  } finally { busy = false; }
}

/** 폴더 고르기. 취소하면 false */
export async function pickAutoFolder(store: AutoStore): Promise<boolean> {
  let uri: string;
  try { uri = (await Directory.pickDirectoryAsync()).uri; } catch (e) {
    if (/cancel/i.test(`${(e as { code?: string })?.code ?? ''} ${e instanceof Error ? e.message : e}`)) return false;
    throw e;
  }
  const cur = parseAuto(await store.get());
  await store.set(JSON.stringify({ uri, docs: cur?.uri === uri ? cur.docs : [] }));
  return true;
}
export const stopAuto = (store: AutoStore) => store.set('');
