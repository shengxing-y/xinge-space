// @vitest-environment node
import { expect, it } from 'vitest';
import { legacyFile, publicMedia } from './public-snapshot.ts';
it('public builds do not preserve local or private-network media URLs', () => {
  for (const url of ['http://127.0.0.1:18271/x.png','http://192.168.1.2/a.mp3','http://10.1.1.1/x','http://172.20.0.1/x','http://[::1]/x','http://box.local/x','http://100.64.1.1/x']) expect(publicMedia(url)).toBe('');
  expect(publicMedia('https://images.example.com/a.png')).toBe('https://images.example.com/a.png');
});
it('legacy preview never serves repository or arbitrary export paths', async () => {
  for (const file of ['../server.py','data/journal.sqlite3','images/../../server.py','audio/secret.txt','images\\a.png']) await expect(legacyFile(file)).rejects.toThrow();
});
