import { describe, expect, it } from 'vitest';
import { createRouteStore, entryHash } from './routing';
import { shareUrl, isLocalLink } from './hooks/useEntryShare';

function fixture(hash = '#home') {
  const handlers = new Map<string, Set<() => void>>();
  const historyItems: { hash: string; state: unknown }[] = [{ hash, state: { unrelated: 42 } }];
  let index = 0;
  const location = { hash };
  const fire = (type: string) => handlers.get(type)?.forEach(fn => fn());
  const history = {
    get state() { return historyItems[index].state; },
    replaceState(state: unknown, _unused: string, target: string) { location.hash = target; historyItems[index] = { hash: target, state }; },
    pushState(state: unknown, _unused: string, target: string) { historyItems.splice(++index); location.hash = target; historyItems.push({ hash: target, state }); },
    back() { if (index) { index--; location.hash = historyItems[index].hash; fire('popstate'); fire('hashchange'); } },
    forward() { if (index < historyItems.length - 1) { index++; location.hash = historyItems[index].hash; fire('popstate'); fire('hashchange'); } },
  };
  const win = { location, history, addEventListener(type: string, fn: () => void) { if (!handlers.has(type)) handlers.set(type, new Set()); handlers.get(type)!.add(fn); }, removeEventListener(type: string, fn: () => void) { handlers.get(type)?.delete(fn); } };
  return { win: win as unknown as Window, history, location, handlers, fire, get length() { return historyItems.length; } };
}
const context = { view: 'home' as const, filter: 'life' as const, search: '书', month: '2026-11', scrollY: 640 };
describe('React entry route ownership', () => {
  it('pushes an entry and restores filters on Back and article on Forward', () => {
    const f = fixture(), store = createRouteStore(f.win); let changes = 0;
    const off = store.subscribe(() => changes++);
    store.open('a/b', context);
    expect(f.location.hash).toBe('#entry/a%2Fb?from=home');
    expect(store.getSnapshot().context).toEqual(context);
    expect(f.history.state).toMatchObject({ unrelated: 42 });
    const first = changes;
    f.history.back(); expect(store.getSnapshot().route.entryId).toBeNull(); expect(store.getSnapshot().context).toEqual(context);
    expect(changes).toBe(first + 1);
    f.history.forward(); expect(store.getSnapshot().route.entryId).toBe('a/b');
    store.close(); expect(f.location.hash).toBe('#home');
    off(); expect([...f.handlers.values()].every(set => set.size === 0)).toBe(true);
  });
  it('restores list filters after a section round trip without opening a reader', () => {
    const f = fixture(), store = createRouteStore(f.win);
    const off = store.subscribe(() => {});
    store.navigate('work', context);
    expect(store.getSnapshot().route.view).toBe('work');
    f.history.back();
    expect(store.getSnapshot().context).toEqual(context);
    off();
  });
  it('closes direct and refreshed links locally instead of leaving site', () => {
    const f = fixture('#entry/direct?from=work'), store = createRouteStore(f.win);
    store.close(); expect(f.location.hash).toBe('#work'); expect(f.length).toBe(1);
    store.open('a', { ...context, view: 'work' });
    const refreshed = createRouteStore(f.win); refreshed.close();
    expect(f.location.hash).toBe('#work'); expect(f.length).toBe(2);
  });
  it('resubscribes safely and keeps external hash navigation compatible', () => {
    const f = fixture(), store = createRouteStore(f.win); const off = store.subscribe(() => {}); off();
    f.location.hash = '#music'; const dispose = store.subscribe(() => {});
    expect(store.getSnapshot().route.view).toBe('music');
    dispose(); expect([...f.handlers.values()].every(set => !set.size)).toBe(true);
  });
});
it('shares the React deployment path independently of legacy site', () => {
  expect(shareUrl('https://example.test/journal/?v=1#home', '中文/页', 'life')).toBe('https://example.test/journal/?v=1#entry/%E4%B8%AD%E6%96%87%2F%E9%A1%B5?from=life');
  expect(isLocalLink('http://127.0.0.1:5173/#home')).toBe(true);
  expect(isLocalLink('http://192.168.1.2:5173/')).toBe(true);
  expect(isLocalLink('https://example.test/')).toBe(false);
  expect(entryHash('a', 'work')).toBe('#entry/a?from=work');
});
