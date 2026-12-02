import { describe, expect, it } from 'vitest';
import { sanitizeState, safeUrl, selectEntries, parseHash, entryHref } from './domain';
const raw = { token: 'PRIVATE_TOKEN_SENTINEL', entries: [
  { id: 'old', category: 'life', title: '公开', day: '2026-11-13', body: '<script>text</script>', tags: '生活', image: 'images/a.png', audio: 'audio/a.mp3' },
  { id: 'pin', category: 'work', title: '置顶', day: '2026-01-01', body: '关键词', pinned: true, featured: true },
  { id: 'secret', category: 'diary', title: 'PRIVATE_DIARY_SENTINEL', day: '2026-11-13', body: 'private' },
], settings: { bio: '公开简介', bilibili: 'https://space.bilibili.com/1', secret: 'PRIVATE_SETTINGS_SENTINEL' } };
describe('read-only domain boundary', () => {
  it('removes diary, tokens and non-public fields', () => {
    const state = sanitizeState(raw, 'https://public.test/');
    expect(state.entries).toHaveLength(2);
    expect(JSON.stringify(state)).not.toMatch(/PRIVATE_/);
    expect(state.entries[0].image).toBe('https://public.test/images/a.png');
    expect(state.entries[0].body).toBe('<script>text</script>');
  });
  it('rejects malformed data instead of pretending it is an empty journal', () => {
    expect(() => sanitizeState({}, 'https://public.test/')).toThrow();
    expect(sanitizeState({ entries: [], settings: {} }, 'https://public.test/').entries).toEqual([]);
  });
  it('only accepts safe URL protocols and uncredentialed media addresses', () => {
    for (const value of ['javascript:alert(1)', 'file:///private', '//evil.test/x', 'https://user:password@evil.test/x', '\\evil.test/x']) {
      expect(safeUrl(value, 'https://public.test/', true)).toBe('');
    }
  });
  it('pins homepage only and filters without mutation', () => {
    const state = sanitizeState(raw, 'https://public.test/');
    expect(selectEntries(state.entries, {view:'home',filter:'all',search:'',month:''}).map(e=>e.id)).toEqual(['pin','old']);
    expect(selectEntries(state.entries, {view:'home',filter:'life',search:'公开',month:'2026-11'}).map(e=>e.id)).toEqual(['old']);
    expect(selectEntries(state.entries, {view:'work',filter:'all',search:'关键词',month:''}).map(e=>e.id)).toEqual(['pin']);
    expect(state.entries[0].id).toBe('old');
  });
});
describe('existing hash contract', () => {
  it('keeps existing section and encoded entry links readable', () => {
    expect(parseHash('#music')).toEqual({ view:'music', entryId:null, invalid:false });
    expect(parseHash('#entry/a%2Fb?from=art')).toEqual({ view:'art', entryId:'a/b', invalid:false });
    expect(parseHash('#entry/%wrong').invalid).toBe(true);
    expect(parseHash('#diary').invalid).toBe(true);
    expect(entryHref('https://public.test/path/', 'a/b', 'art')).toBe('https://public.test/path/#entry/a%2Fb?from=art');
  });
});
