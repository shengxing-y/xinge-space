import { useSyncExternalStore } from 'react';
import { parseHash, type Category, type View } from './domain';

export interface ListContext { view: View; filter: 'all' | Category; search: string; month: string; scrollY: number }
export interface RouteSnapshot {
  route: ReturnType<typeof parseHash>;
  context: ListContext;
  revision: number;
}
const KEY = '__xjReactRoute';
const defaultContext = (view: View): ListContext => ({ view, filter: 'all', search: '', month: '', scrollY: 0 });
export const entryHash = (id: string, from: View) => `#entry/${encodeURIComponent(id)}?from=${from}`;

// A store owns only URLs issued by this instance, never an arbitrary history.length.
// subscribe/dispose are symmetrical so React StrictMode cannot leak listeners.
export function createRouteStore(win: Window) {
  const token = `${Date.now()}-${Math.random()}`;
  const contexts = new Map<number, ListContext>();
  const issued = new Map<number, { id: string; from: View; listId: number }>();
  const listeners = new Set<() => void>();
  let serial = 0, revision = 0, backing = false, listening = false;
  let lastIdentity = '';
  let snapshot: RouteSnapshot;
  interface Marker { token: string; kind: 'list' | 'entry'; listId: number; entryKey?: number }
  function marker(): Marker | null {
    const state = win.history.state as Record<string, unknown> | null;
    const value = state?.[KEY] as Partial<Marker> | undefined;
    return value?.token === token && typeof value.listId === 'number' && contexts.has(value.listId)
      && (value.kind === 'list' || value.kind === 'entry') ? value as Marker : null;
  }
  function resolved() {
    const route = parseHash(win.location.hash), mark = marker();
    let trusted = mark;
    if (route.entryId) {
      const item = mark?.entryKey ? issued.get(mark.entryKey) : null;
      if (!item || item.id !== route.entryId || item.from !== route.view || item.listId !== mark?.listId) trusted = null;
    } else if (mark?.kind !== 'list') trusted = null;
    const context = trusted ? contexts.get(trusted.listId)! : defaultContext(route.view);
    return { route, context: context.view === route.view ? context : defaultContext(route.view), trusted };
  }
  function publish() {
    const value = resolved();
    const identity = JSON.stringify([win.location.hash, value.trusted?.kind, value.trusted?.listId, value.trusted?.entryKey]);
    if (identity === lastIdentity && snapshot) return;
    lastIdentity = identity; backing = false;
    snapshot = { route: value.route, context: value.context, revision: ++revision };
    listeners.forEach(notify => notify());
  }
  function write(method: 'pushState' | 'replaceState', hash: string, value: Marker) {
    win.history[method]({ ...(win.history.state || {}), [KEY]: value }, '', hash);
  }
  publish();
  const onHistory = () => publish();
  return {
    getSnapshot: () => snapshot,
    subscribe(notify: () => void) {
      listeners.add(notify);
      if (!listening) {
        win.addEventListener('popstate', onHistory); win.addEventListener('hashchange', onHistory); listening = true;
      }
      publish();
      return () => {
        listeners.delete(notify);
        if (!listeners.size && listening) {
          win.removeEventListener('popstate', onHistory); win.removeEventListener('hashchange', onHistory); listening = false;
        }
      };
    },
    navigate(view: View, context: ListContext) {
      const current = resolved();
      if (!current.route.entryId && !current.route.invalid && current.route.view === view) return;
      if (!current.route.entryId && !current.route.invalid) {
        const oldList = ++serial;
        contexts.set(oldList, { ...context });
        write('replaceState', `#${context.view}`, { token, kind: 'list', listId: oldList });
      }
      const listId = ++serial;
      contexts.set(listId, defaultContext(view));
      write('pushState', `#${view}`, { token, kind: 'list', listId });
      publish();
    },
    open(id: string, context: ListContext) {
      if (!id.trim() || /[\u0000-\u001f\u007f]/.test(id)) return;
      const current = resolved();
      const existing = current.route.entryId ? current.trusted : null;
      const listId = existing?.listId || ++serial;
      if (!existing) {
        contexts.set(listId, { ...context });
        write('replaceState', `#${context.view}`, { token, kind: 'list', listId });
      }
      const from = existing ? current.context.view : context.view;
      const entryKey = ++serial;
      issued.set(entryKey, { id, from, listId });
      write(existing ? 'replaceState' : 'pushState', entryHash(id, from), { token, kind: 'entry', listId, entryKey });
      publish();
    },
    close() {
      if (backing) return;
      const current = resolved();
      if (!current.route.entryId && !current.route.invalid) return;
      if (current.route.entryId && current.trusted?.kind === 'entry') {
        backing = true; win.history.back();
      } else {
        const listId = ++serial;
        contexts.set(listId, defaultContext(current.route.view));
        write('replaceState', `#${current.route.view}`, { token, kind: 'list', listId });
        publish();
      }
    },
  };
}
export type RouteStore = ReturnType<typeof createRouteStore>;
const stores = new WeakMap<Window, RouteStore>();
function currentStore(): RouteStore {
  let store = stores.get(window);
  if (!store) { store = createRouteStore(window); stores.set(window, store); }
  return store;
}
export function useEntryRoute() {
  const store = currentStore();
  const snapshot = useSyncExternalStore(store.subscribe, store.getSnapshot, store.getSnapshot);
  return { ...snapshot, openEntry: store.open, closeEntry: store.close, navigate: store.navigate };
}
export function useHash() { return useEntryRoute().route; }
