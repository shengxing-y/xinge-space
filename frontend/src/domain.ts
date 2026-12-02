export const CATEGORIES = { work: '工作札记', art: '画画手册', life: '生活碎片', music: '音乐手帖' } as const;
export type Category = keyof typeof CATEGORIES;
export type View = 'home' | Category;
export interface Entry {
  id: string; category: Category; title: string; day: string; body: string;
  tags: string; image: string; audio: string; pinned: boolean; featured: boolean;
}
export interface Profile { bio: string; bilibili: string; xiaohongshu: string; netease: string }
export interface JournalState { entries: Entry[]; profile: Profile }
const record = (value: unknown): value is Record<string, unknown> => !!value && typeof value === 'object' && !Array.isArray(value);
const text = (value: unknown): string => typeof value === 'string' ? value : '';
export const isCategory = (value: unknown): value is Category => typeof value === 'string' && Object.hasOwn(CATEGORIES, value);
export function safeUrl(value: unknown, base: string, media = false): string {
  const source = text(value).trim();
  if (!source) return '';
  if (media && /^data:(image\/(png|jpeg|webp|gif)|audio\/[a-z0-9.+-]+);base64,[a-z0-9+/=\s]+$/i.test(source)) return source;
  if (source.startsWith('//') || /^[\\]/.test(source)) return '';
  try {
    const url = new URL(source, base);
    if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password) return '';
    if (media && !/^[a-z]+:/i.test(source) && url.origin !== new URL(base).origin) return '';
    return url.href;
  } catch { return ''; }
}
export function sanitizeState(raw: unknown, mediaBase: string): JournalState {
  if (!record(raw) || !Array.isArray(raw.entries) || !record(raw.settings)) throw new Error('数据格式不正确，请检查公开导出或本地服务版本。');
  const ids = new Set<string>();
  const entries: Entry[] = raw.entries.flatMap(value => {
    if (!record(value) || !isCategory(value.category)) return [];
    const id = text(value.id), title = text(value.title), day = text(value.day);
    if (!id.trim() || /[\u0000-\u001f\u007f]/.test(id) || ids.has(id) || !title.trim() || !/^\d{4}-\d{2}-\d{2}$/.test(day)) return [];
    ids.add(id);
    return [{ id, category: value.category, title, day, body: text(value.body), tags: text(value.tags),
      image: safeUrl(value.image, mediaBase, true), audio: safeUrl(value.audio, mediaBase, true),
      pinned: value.pinned === true || value.pinned === 1, featured: value.featured === true || value.featured === 1 }];
  });
  const settings = raw.settings;
  return { entries, profile: { bio: text(settings.bio), bilibili: safeUrl(settings.bilibili, mediaBase),
    xiaohongshu: safeUrl(settings.xiaohongshu, mediaBase), netease: safeUrl(settings.netease, mediaBase) } };
}
export interface ListSelection { view: View; filter: 'all' | Category; search: string; month: string }
export function selectEntries(entries: Entry[], selection: ListSelection): Entry[] {
  const query = selection.search.trim().toLocaleLowerCase();
  return entries.filter(entry => (selection.view === 'home' ? selection.filter === 'all' || entry.category === selection.filter : entry.category === selection.view)
    && (!selection.month || entry.day.startsWith(selection.month))
    && (!query || `${entry.title} ${entry.body} ${entry.tags}`.toLocaleLowerCase().includes(query)))
    .map((entry, index) => ({ entry, index }))
    .sort((a, b) => selection.view === 'home' ? Number(b.entry.pinned) - Number(a.entry.pinned) || a.index - b.index : a.index - b.index)
    .map(item => item.entry);
}
export function parseHash(hash: string): { view: View; entryId: string | null; invalid: boolean } {
  if (!hash || hash === '#' || hash === '#home' || hash === '#/home') return { view: 'home', entryId: null, invalid: false };
  const plain = hash.slice(1).replace(/^\//, '');
  if (isCategory(plain)) return { view: plain, entryId: null, invalid: false };
  const match = /^entry\/([^/?#]+)(?:\?from=([^&#=?]+))?$/.exec(plain);
  if (match) {
    try {
      const entryId = decodeURIComponent(match[1]), from = match[2] ? decodeURIComponent(match[2]) : 'home';
      if (!entryId.trim() || /[\u0000-\u001f\u007f]/.test(entryId) || !(from === 'home' || isCategory(from))) throw Error();
      return { view: from, entryId, invalid: false };
    } catch { /* Malformed links must not crash the preview. */ }
  }
  return { view: 'home', entryId: null, invalid: true };
}
export function entryHref(legacyBase: string | null, id: string, from: View): string {
  if (!legacyBase) return '';
  const url = new URL(legacyBase, typeof location === 'undefined' ? 'http://localhost/' : location.href);
  url.hash = `entry/${encodeURIComponent(id)}?from=${from}`;
  return url.href;
}
