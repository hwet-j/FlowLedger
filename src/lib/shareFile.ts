import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';

/**
 * 글자를 파일로 저장한 뒤 공유 창을 연다.
 * File.write 는 비동기라서 끝나기를 기다려야 한다. 기다리지 않으면 비었거나 잘린 백업이 나가고, 저장 실패도 알 수 없다.
 */
export async function shareText(name: string, text: string, mime: string): Promise<void> {
  const f = new File(Paths.cache, name);
  f.create({ overwrite: true });
  await f.write(text);
  if (text && !f.size) throw new Error('파일을 저장하지 못했어요. 저장 공간을 확인해 주세요');
  if (!(await Sharing.isAvailableAsync())) throw new Error('이 기기에서는 공유할 수 없어요');
  await Sharing.shareAsync(f.uri, { mimeType: mime, dialogTitle: name });
}
