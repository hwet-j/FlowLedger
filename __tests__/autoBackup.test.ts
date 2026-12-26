/** 자동 백업: 하루 한 번, 바뀐 것만, 최근 7개, 실패·빈 데이터 처리 */
const mockFs = { files: new Map<string, string>(), n: 0, fail: false, pick: '' as string | Error };
jest.mock('expo-file-system', () => {
  class File {
    uri: string;
    constructor(uri: string) { this.uri = uri; }
    async write(t: string) { if (mockFs.fail) throw new Error('disk'); mockFs.files.set(this.uri, t); }
    delete() { if (!mockFs.files.delete(this.uri)) throw new Error('none'); }
  }
  class Directory {
    uri: string;
    constructor(uri: string) { this.uri = uri; }
    createFile() { const f = new File(`doc${++mockFs.n}`); mockFs.files.set(f.uri, ''); return f; }
    static async pickDirectoryAsync() { if (mockFs.pick instanceof Error) throw mockFs.pick; return new Directory(mockFs.pick); }
  }
  return { File, Directory };
});
import { folderName, parseAuto, pickAutoFolder, runAutoBackup } from '../src/lib/autoBackup';

const TREE = 'content://com.android.externalstorage.documents/tree/primary%3ADocuments%2Fbackup/';
let raw = '';
const store = { get: async () => raw || null, set: async (v: string) => { raw = v; } };
const FILE = { name: 'a.json', mime: 'application/json' };
const run = (body: string | null, day: string, force = false) => runAutoBackup(store, async () => (body === null ? null : { sig: body, text: () => `full:${body}` }), FILE, day, force);
beforeEach(() => { raw = ''; mockFs.files.clear(); mockFs.n = 0; mockFs.fail = false; mockFs.pick = TREE; });

test('폴더를 고르기 전에는 아무것도 하지 않고, 취소하면 그대로다', async () => {
  expect(await run('x', '2026-01-01')).toBe('off');
  mockFs.pick = new Error('The file picker was cancelled by the user');
  expect(await pickAutoFolder(store)).toBe(false);
  expect(raw).toBe('');
});

test('하루 한 번, 바뀐 것이 있을 때만 저장하고 최근 7개만 남긴다', async () => {
  await pickAutoFolder(store);
  expect(await run('v0', '2026-01-01')).toBe('saved');
  expect(mockFs.files.get('doc1')).toBe('full:v0');
  expect(await run('v1', '2026-01-01')).toBe('skip');
  expect(await run('v0', '2026-01-02')).toBe('skip');
  for (let i = 1; i <= 8; i++) expect(await run(`v${i}`, `2026-02-0${i}`)).toBe('saved');
  expect([...mockFs.files.keys()]).toEqual(['doc3', 'doc4', 'doc5', 'doc6', 'doc7', 'doc8', 'doc9']);
  expect(parseAuto(raw)?.docs).toHaveLength(7);
});

test('비어 있으면 예전 백업을 밀어내지 않고, 실패하면 쓰다 만 파일을 지우고 다음에 다시 시도한다', async () => {
  await pickAutoFolder(store);
  await run('v0', '2026-01-01');
  expect(await run(null, '2026-01-02', true)).toBe('empty');
  mockFs.fail = true;
  expect(await run('v1', '2026-01-03')).toBe('failed');
  expect([...mockFs.files.keys()]).toEqual(['doc1']);
  expect(parseAuto(raw)?.err).toBe(true);
  mockFs.fail = false;
  expect(await run('v1', '2026-01-03')).toBe('saved');
  expect(parseAuto(raw)?.err).toBeUndefined();
});

test('폴더 이름을 읽기 쉽게', () => {
  expect(folderName(TREE)).toBe('backup');
  expect(folderName('content://x/tree/primary%3ADocuments')).toBe('Documents');
  expect(folderName('이상한 값')).toBe('선택한 폴더');
});
