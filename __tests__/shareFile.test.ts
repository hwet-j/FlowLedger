import { shareText } from '../src/lib/shareFile';

const mockFiles = new Map<string, string>();
let mockShared: string | undefined;
let mockFail = false;

jest.mock('expo-file-system', () => ({
  Paths: { cache: 'cache' },
  File: class {
    uri: string;
    constructor(dir: string, name: string) { this.uri = `${dir}/${name}`; }
    create() { mockFiles.set(this.uri, ''); }
    // 실제 기기처럼 저장은 조금 뒤에 끝난다
    async write(text: string) {
      await new Promise((r) => setTimeout(r, 20));
      if (mockFail) throw new Error('ENOSPC');
      mockFiles.set(this.uri, text);
    }
    get size() { return mockFiles.get(this.uri)?.length ?? 0; }
  },
}));
jest.mock('expo-sharing', () => ({
  isAvailableAsync: async () => true,
  shareAsync: async (uri: string) => { mockShared = mockFiles.get(uri); },
}));

beforeEach(() => { mockFiles.clear(); mockShared = undefined; mockFail = false; });

test('저장이 끝난 전체 내용을 공유한다', async () => {
  await shareText('b.json', '{"transactions":[1,2,3]}', 'application/json');
  expect(mockShared).toBe('{"transactions":[1,2,3]}');
});

test('저장에 실패하면 공유하지 않고 오류를 알린다', async () => {
  mockFail = true;
  await expect(shareText('b.json', '{}', 'application/json')).rejects.toThrow('ENOSPC');
  expect(mockShared).toBeUndefined();
});
