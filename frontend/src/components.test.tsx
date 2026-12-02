// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Entry, JournalState } from './domain';
import App from './App';

const mocks = vi.hoisted(() => ({
  loadJournal: vi.fn(),
  legacyBase: 'https://legacy.example/journal/' as string | null,
  mode: 'public' as 'local' | 'public',
}));

vi.mock('./data', () => ({ loadJournal: mocks.loadJournal }));
vi.mock('./config', () => ({
  get LEGACY_BASE() { return mocks.legacyBase || null; },
  get MODE() { return mocks.mode; },
}));
// jsdom has no native dialog lifecycle; keep the shim local to this suite.
const dialogMethods = {
  showModal: Object.getOwnPropertyDescriptor(HTMLDialogElement.prototype, 'showModal'),
  close: Object.getOwnPropertyDescriptor(HTMLDialogElement.prototype, 'close'),
};
beforeAll(() => {
  Object.defineProperties(HTMLDialogElement.prototype, {
    showModal: { configurable: true, writable: true, value(this: HTMLDialogElement) { this.open = true; } },
    close: { configurable: true, writable: true, value(this: HTMLDialogElement) {
      if (!this.open) return;
      this.open = false;
      this.dispatchEvent(new Event('close'));
    } },
  });
});
afterAll(() => {
  for (const method of ['showModal', 'close'] as const) {
    const descriptor = dialogMethods[method];
    if (descriptor) Object.defineProperty(HTMLDialogElement.prototype, method, descriptor);
    else Reflect.deleteProperty(HTMLDialogElement.prototype, method);
  }
});

function entry(overrides: Partial<Entry> = {}): Entry {
  return {
    id: 'work-page', category: 'work', title: '暮色里的工作札记', day: '2026-11-20',
    body: '把今天的小事慢慢记下来。', tags: '记录,练习', image: '', audio: '',
    pinned: false, featured: false, ...overrides,
  };
}

function journal(entries: Entry[] = [entry()]): JournalState {
  return {
    entries,
    profile: { bio: '做一点事，画一点画，记下自己的日子。', bilibili: 'https://space.bilibili.com/123', xiaohongshu: '', netease: '' },
  };
}

async function navigate(hash: string) {
  await act(async () => {
    window.history.replaceState(null, '', hash);
    window.dispatchEvent(new Event('hashchange'));
  });
}

beforeEach(() => {
  mocks.loadJournal.mockReset();
  mocks.loadJournal.mockResolvedValue(journal());
  mocks.legacyBase = 'https://legacy.example/journal/';
  mocks.mode = 'public';
  window.history.replaceState(null, '', '#home');
  window.localStorage.clear();
  vi.spyOn(window, 'scrollTo').mockImplementation(() => {});
  // Leave matchMedia absent: useReducedMotion supplies the conservative fallback.
});
afterEach(() => { cleanup(); vi.restoreAllMocks(); vi.unstubAllGlobals(); vi.useRealTimers(); });

describe('second-stage journal UI', () => {
  it('keeps the original identity, reads text in place and leaves images on the legacy site', async () => {
    mocks.loadJournal.mockResolvedValue(journal([
      entry(), entry({ id: 'image-page', category: 'art', title: '窗边水彩', image: '/images/art.jpg' }),
    ]));
    render(<App />);
    expect(screen.getByRole('heading', { level: 1 }).textContent).toContain('心有所感');
    const link = await screen.findByRole('link', { name: '阅读：暮色里的工作札记' });
    expect(link.getAttribute('target')).toBeNull();
    expect(link.getAttribute('href')).toBe('#entry/work-page?from=home');
    const imageLink = screen.getByRole('link', { name: '在原版查看作品：窗边水彩' });
    expect(imageLink.getAttribute('target')).toBe('_blank');
    expect(imageLink.getAttribute('rel')).toContain('noopener');
    expect(imageLink.getAttribute('href')).toBe(`${mocks.legacyBase}#entry/image-page?from=home`);
    expect(screen.getByRole('link', { name: /查看原版/ }).getAttribute('href')).toBe(mocks.legacyBase);
    expect(screen.getByText('REACT 迁移预览 · 第2阶段')).toBeTruthy();
    expect(screen.getByText('文字阅读已迁移，图片灯箱与音乐仍在原版进行。')).toBeTruthy();
    expect(screen.getByRole('link', { name: /我的 B 站主页/ })).toBeTruthy();
    expect(screen.queryByRole('button', { name: /播放/ })).toBeNull();
    fireEvent.click(link);
    const reader = await screen.findByRole('dialog', { name: '暮色里的工作札记' });
    expect(within(reader).getByText('把今天的小事慢慢记下来。')).toBeTruthy();
    expect(reader.querySelector('[data-reduced-motion="true"]')).toBeTruthy();
    expect(window.location.hash).toBe('#entry/work-page?from=home');
    fireEvent.click(within(reader).getByRole('button', { name: '关闭阅读器' }));
    await waitFor(() => {
      expect(window.location.hash).toBe('#home');
      expect(screen.queryByRole('dialog')).toBeNull();
    });
  });

  it('separates featured pages and preserves home pinned ordering', async () => {
    mocks.loadJournal.mockResolvedValue(journal([
      entry({ id: 'recent', title: '新一页', day: '2026-11-29' }),
      entry({ id: 'pinned', title: '置顶一页', day: '2026-10-01', pinned: true }),
      entry({ id: 'featured', title: '精选一页', featured: true }),
    ]));
    render(<App />);
    await screen.findByRole('heading', { name: '值得停留的几页' });
    const collection = screen.getByRole('region', { name: '最近留下的几页' });
    expect(within(collection).getAllByRole('heading', { level: 3 })[0].textContent).toBe('置顶一页');
    expect(within(screen.getByRole('region', { name: '值得停留的几页' })).getByRole('heading', { name: '精选一页' })).toBeTruthy();
  });

  it('combines category, text and month filters and can clear them', async () => {
    mocks.loadJournal.mockResolvedValue(journal([
      entry(),
      entry({ id: 'art-page', category: 'art', title: '窗边水彩', day: '2026-10-02', tags: '颜料' }),
    ]));
    render(<App />);
    await screen.findByRole('heading', { name: '窗边水彩' });
    fireEvent.click(within(screen.getByRole('group', { name: '按分类筛选' })).getByRole('button', { name: '画画手册' }));
    expect(screen.queryByRole('heading', { name: '暮色里的工作札记' })).toBeNull();
    fireEvent.change(screen.getByLabelText('搜索标题、正文与标签'), { target: { value: '颜料' } });
    fireEvent.change(screen.getByLabelText('按月份筛选'), { target: { value: '2026-11' } });
    expect(screen.getByRole('heading', { name: '未寻到这一页' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: '清除筛选' }));
    expect(screen.getByRole('heading', { name: '暮色里的工作札记' })).toBeTruthy();
    expect(screen.getByRole('heading', { name: '窗边水彩' })).toBeTruthy();
  });

  it('responds to category hash changes without building a player', async () => {
    mocks.loadJournal.mockResolvedValue(journal([
      entry(), entry({ id: 'music-page', category: 'music', title: '一段旋律', audio: '/audio/song.mp3' }),
    ]));
    render(<App />);
    await screen.findByRole('heading', { name: '暮色里的工作札记' });
    await navigate('#music');
    expect(screen.getByRole('link', { name: '音乐手帖' }).getAttribute('aria-current')).toBe('page');
    expect(screen.queryByRole('heading', { level: 1 })).toBeNull();
    expect(screen.queryByRole('heading', { name: '暮色里的工作札记' })).toBeNull();
    expect(screen.getByRole('link', { name: /前往原版播放/ }).getAttribute('href')).toBe(`${mocks.legacyBase}#music`);
    expect(document.querySelector('audio')).toBeNull();
  });

  it('opens a deep-linked text reader while retaining the originating list', async () => {
    window.history.replaceState(null, '', '#entry/work-page?from=work');
    render(<App />);
    const reader = await screen.findByRole('dialog', { name: '暮色里的工作札记' });
    expect(within(reader).getByRole('heading', { name: '暮色里的工作札记' })).toBeTruthy();
    expect(within(reader).getByText('把今天的小事慢慢记下来。')).toBeTruthy();
    expect(within(reader).queryByRole('link', { name: /在原版阅读/ })).toBeNull();
    expect(within(screen.getByRole('region', { name: '工作札记' })).getByRole('heading', { name: '暮色里的工作札记' })).toBeTruthy();
    fireEvent.click(within(reader).getByRole('button', { name: '关闭阅读器' }));
    await waitFor(() => {
      expect(window.location.hash).toBe('#work');
      expect(screen.queryByRole('dialog')).toBeNull();
    });
  });

  it('reports missing deep-linked entries instead of pretending to read them', async () => {
    window.history.replaceState(null, '', '#entry/missing?from=home');
    render(<App />);
    const reader = await screen.findByRole('dialog', { name: '这一页不存在或尚未公开' });
    expect(within(reader).getByRole('heading', { name: '这一页不存在或尚未公开' })).toBeTruthy();
    expect(within(screen.getByRole('region', { name: '最近留下的几页' })).getByRole('heading', { name: '暮色里的工作札记' })).toBeTruthy();
  });

  it('renders markup-like entry content as plain text', async () => {
    mocks.loadJournal.mockResolvedValue(journal([entry({ title: '<script>bad()</script>', body: '<img src=x onerror=bad()>' })]));
    render(<App />);
    fireEvent.click(await screen.findByRole('link', { name: '阅读：<script>bad()</script>' }));
    const reader = await screen.findByRole('dialog', { name: '<script>bad()</script>' });
    expect(within(reader).getByRole('heading', { name: '<script>bad()</script>' })).toBeTruthy();
    expect(within(reader).getByText('<img src=x onerror=bad()>')).toBeTruthy();
    expect(document.querySelector('script, img[onerror]')).toBeNull();
    fireEvent.click(within(reader).getByRole('button', { name: '关闭阅读器' }));
    await waitFor(() => expect(window.location.hash).toBe('#home'));
  });

  it('distinguishes a failed load from an empty journal and supports retry', async () => {
    mocks.loadJournal.mockRejectedValueOnce(new Error('offline')).mockResolvedValueOnce(journal([]));
    render(<App />);
    await screen.findByRole('alert');
    expect(screen.queryByText('此处尚有留白')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: '重新载入' }));
    await screen.findByRole('heading', { name: '此处尚有留白' });
    expect(mocks.loadJournal).toHaveBeenCalledTimes(2);
  });

  it('aborts an outstanding request on unmount', () => {
    mocks.loadJournal.mockImplementation(() => new Promise(() => {}));
    const { unmount } = render(<App />);
    expect(screen.getByText('正在翻开手记…')).toBeTruthy();
    const signal = mocks.loadJournal.mock.calls[0][0] as AbortSignal;
    expect(signal.aborted).toBe(false);
    unmount();
    expect(signal.aborted).toBe(true);
  });

  it('keeps text readable but disables legacy image and playback actions without an origin', async () => {
    mocks.legacyBase = null;
    mocks.loadJournal.mockResolvedValue(journal([
      entry({ audio: '/audio/song.mp3' }),
      entry({ id: 'image-page', title: '窗边水彩', image: '/images/art.jpg' }),
    ]));
    render(<App />);
    const link = await screen.findByRole('link', { name: '阅读：暮色里的工作札记' });
    expect(screen.getByText('原版作品查看暂不可用')).toBeTruthy();
    expect(screen.getByText('原版播放暂不可用')).toBeTruthy();
    expect(screen.getByText('原版暂不可用')).toBeTruthy();
    expect(screen.queryByRole('link', { name: /在原版查看作品|前往原版播放|查看原版/ })).toBeNull();
    fireEvent.click(link);
    const reader = await screen.findByRole('dialog', { name: '暮色里的工作札记' });
    expect(within(reader).getByText('把今天的小事慢慢记下来。')).toBeTruthy();
    expect(within(reader).getByText('当前构建未配置原版播放入口。')).toBeTruthy();
    expect(within(reader).queryByRole('button', { name: /播放/ })).toBeNull();
    expect(document.querySelector('audio')).toBeNull();
    fireEvent.click(within(reader).getByRole('button', { name: '关闭阅读器' }));
    await waitFor(() => expect(window.location.hash).toBe('#home'));
  });

  it('offers a selectable text link when clipboard copying fails', async () => {
    const writeText = vi.fn().mockRejectedValue(new Error('Clipboard denied'));
    vi.stubGlobal('navigator', Object.create(navigator, { clipboard: { value: { writeText } } }));
    window.history.replaceState(null, '', '#entry/work-page?from=home');
    render(<App />);
    const reader = await screen.findByRole('dialog', { name: '暮色里的工作札记' });
    fireEvent.click(within(reader).getByRole('button', { name: '复制链接' }));
    const input = await within(reader).findByRole('textbox', { name: '文章链接' }) as HTMLInputElement;
    expect(writeText).toHaveBeenCalledWith(window.location.href);
    expect(input.value).toBe(window.location.href);
    expect(input.readOnly).toBe(true);
    expect(input.selectionStart).toBe(0);
    expect(input.selectionEnd).toBe(input.value.length);
    expect(within(reader).getByRole('status').textContent).toContain('手动复制');
  });

  it('closes a direct home deep link without going back to unrelated history', async () => {
    window.history.replaceState(null, '', '#entry/work-page?from=home');
    const back = vi.spyOn(window.history, 'back');
    render(<App />);
    const reader = await screen.findByRole('dialog', { name: '暮色里的工作札记' });
    fireEvent.click(within(reader).getByRole('button', { name: '关闭阅读器' }));
    await waitFor(() => {
      expect(window.location.hash).toBe('#home');
      expect(screen.queryByRole('dialog')).toBeNull();
    });
    expect(back).not.toHaveBeenCalled();
    expect(screen.getByRole('link', { name: '阅读：暮色里的工作札记' })).toBeTruthy();
  });

  it('uses an honest local editing link rather than a nonfunctional editor', async () => {
    mocks.mode = 'local';
    render(<App />);
    await screen.findByRole('heading', { name: '暮色里的工作札记' });
    expect(screen.getByRole('link', { name: /在原版编辑/ }).getAttribute('href')).toBe(mocks.legacyBase);
    expect(screen.queryByRole('button', { name: /编辑|记一笔/ })).toBeNull();
  });

  it('honors manual themes but ignores a stale stored theme in automatic mode', async () => {
    window.localStorage.setItem('xj-theme', 'dawn');
    window.localStorage.setItem('xj-theme-manual', '1');
    const first = render(<App />);
    expect(first.container.querySelector('.react-journal')?.getAttribute('data-theme')).toBe('dawn');
    await waitFor(() => expect(screen.getByRole('heading', { name: '暮色里的工作札记' })).toBeTruthy());
    first.unmount();
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 10, 30, 14));
    window.localStorage.setItem('xj-theme-manual', '0');
    const second = render(<App />);
    expect(second.container.querySelector('.react-journal')?.getAttribute('data-theme')).toBe('vesper');
    await act(async () => {});
  });
});
