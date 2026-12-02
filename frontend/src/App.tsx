import { useEffect, useState, type MouseEvent } from 'react';
import { CATEGORIES, entryHref, selectEntries, type Category, type Entry, type JournalState } from './domain';
import { loadJournal } from './data';
import { LEGACY_BASE, MODE } from './config';
import { entryHash, useEntryRoute } from './routing';
import { TextReader } from './features/reader/TextReader';
import './styles.css';

type View = 'home' | Category;
type LoadState =
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | { status: 'ready'; journal: JournalState };

const categories = Object.keys(CATEGORIES) as Category[];
const kickers: Record<View, string> = {
  home: 'RECENT PAGES / 近来',
  work: 'WORK NOTES / 所作',
  art: 'SKETCHBOOK / 所绘',
  life: 'LIFE MOMENTS / 所见',
  music: 'MUSIC NOTES / 所寄',
};

function initialTheme(): 'dawn' | 'vesper' {
  try {
    const theme = window.localStorage.getItem('xj-theme');
    const manual = window.localStorage.getItem('xj-theme-manual');
    if ((theme === 'dawn' || theme === 'vesper') && (manual === '1' || manual === null)) return theme;
  } catch {
    // Storage can be blocked; the local clock still supplies a usable theme.
  }
  return new Date().getHours() < 6 ? 'dawn' : 'vesper';
}

function EntryCard({ entry, from, onOpen }: { entry: Entry; from: View; onOpen: (id: string) => void }) {
  const internal = !entry.image;
  const href = internal ? entryHash(entry.id, from) : entryHref(LEGACY_BASE, entry.id, from);
  const content = (
    <>
      {entry.image && <img className="rj-card-image" src={entry.image} alt={`${entry.title}的附图`} loading="lazy" />}
      <div className="rj-card-copy">
        <div className="rj-card-meta">
          <span className={`rj-category rj-category-${entry.category}`}>{CATEGORIES[entry.category]}</span>
          <time dateTime={entry.day}>{entry.day.replaceAll('-', '.')}</time>
        </div>
        <div className="rj-card-title-row">
          <h3>{entry.title}</h3>
          {from === 'home' && entry.pinned && <span className="rj-pin">置顶</span>}
        </div>
        {entry.body && <p className="rj-excerpt">{entry.body.slice(0, 240)}</p>}
        {entry.tags && <p className="rj-tags">{entry.tags}</p>}
        <span className="rj-read-link">{internal ? '阅读全文' : href ? '在原版查看作品' : '原版作品查看暂不可用'}<span aria-hidden="true">{href && !internal ? ' ↗' : ''}</span></span>
      </div>
    </>
  );
  return (
    <article className={`rj-card rj-card-${entry.category}`}>
      {href ? (
        <a className="rj-card-main" href={href} target={internal ? undefined : "_blank"} rel={internal ? undefined : "noopener noreferrer"} aria-label={`${internal ? "阅读" : "在原版查看作品"}：${entry.title}`} onClick={event => { if (internal && event.button === 0 && !event.ctrlKey && !event.metaKey && !event.shiftKey && !event.altKey) { event.preventDefault(); onOpen(entry.id); } }}>
          {content}
        </a>
      ) : <div className="rj-card-main">{content}</div>}
      {entry.audio && (
        <div className="rj-audio-link">
          {LEGACY_BASE ? <a href={`${LEGACY_BASE}#music`} target="_blank" rel="noopener noreferrer">前往原版播放<span aria-hidden="true"> ↗</span></a> : <span>原版播放暂不可用</span>}
        </div>
      )}
    </article>
  );
}

export default function App() {
  const navigation = useEntryRoute();
  const route = navigation.route;
  const [theme] = useState(initialTheme);
  const [load, setLoad] = useState<LoadState>({ status: 'loading' });
  const [attempt, setAttempt] = useState(0);
  const [filter, setFilter] = useState<'all' | Category>('all');
  const [search, setSearch] = useState('');
  const [month, setMonth] = useState('');

  useEffect(() => {
    const controller = new AbortController();
    setLoad({ status: 'loading' });
    loadJournal(controller.signal).then(
      journal => { if (!controller.signal.aborted) setLoad({ status: 'ready', journal }); },
      error => { if (!controller.signal.aborted) setLoad({ status: 'error', message: error instanceof Error ? error.message : '请检查连接后重试。' }); },
    );
    return () => controller.abort();
  }, [attempt]);

  useEffect(() => {
    setFilter(navigation.context.filter);
    setSearch(navigation.context.search);
    setMonth(navigation.context.month);
    if (navigation.route.entryId || navigation.route.invalid) return;
    const frame = requestAnimationFrame(() => {
      if (!document.querySelector('dialog[open]')) window.scrollTo({ top: navigation.context.scrollY, behavior: 'instant' });
    });
    return () => cancelAnimationFrame(frame);
  }, [navigation.revision]);

  const currentContext = () => ({ view: route.view, filter, search, month, scrollY: window.scrollY });
  const openEntry = (id: string) => navigation.openEntry(id, currentContext());
  const navigate = (event: MouseEvent<HTMLAnchorElement>, view: View) => {
    if (event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    navigation.navigate(view, currentContext());
  };

  const journal = load.status === 'ready' ? load.journal : null;
  const entries = journal ? selectEntries(journal.entries, { view: route.view, filter, search, month }) : [];
  const featured = journal && route.view === 'home'
    ? selectEntries(journal.entries, { view: 'home', filter: 'all', search: '', month: '' }).filter(entry => entry.featured)
    : [];
  const requestedEntry = route.entryId && journal ? journal.entries.find(entry => entry.id === route.entryId) : null;
  const readerOpen = load.status === 'ready' && (!!route.entryId || route.invalid);
  const hasFilters = filter !== 'all' || search.trim() !== '' || month !== '';
  const clearFilters = () => { setFilter('all'); setSearch(''); setMonth(''); };

  return (
    <div className="react-journal" data-theme={theme}>
      <a className="rj-skip" href="#journal-content" onClick={event => {
        event.preventDefault();
        const collection = document.getElementById('journal-content');
        collection?.focus();
        collection?.scrollIntoView?.({ block: 'start' });
      }}>跳到随录列表</a>
      <header className="rj-header">
        <a className="rj-brand" href="#home" onClick={event => navigate(event, 'home')} aria-label="心歌随录首页">
          <span className="rj-seal" aria-hidden="true">心<br />歌</span>
          <span>心歌随录<small>XINGE'S JOURNAL</small></span>
        </a>
        <nav aria-label="栏目导航">
          <a href="#home" onClick={event => navigate(event, 'home')} aria-current={route.view === 'home' ? 'page' : undefined}>序 · 首页</a>
          {categories.map(category => <a key={category} href={`#${category}`} onClick={event => navigate(event, category)} aria-current={route.view === category ? 'page' : undefined}>{CATEGORIES[category]}</a>)}
        </nav>
        {LEGACY_BASE ? <a className="rj-legacy-button" href={LEGACY_BASE} target="_blank" rel="noopener noreferrer">{MODE === 'local' ? '在原版编辑' : '查看原版'}<span aria-hidden="true"> ↗</span></a> : <span className="rj-unavailable">原版暂不可用</span>}
      </header>

      <main className="rj-main">
        <p className="rj-migration-note"><span>REACT 迁移预览 · 第2阶段</span><span>文字阅读已迁移，图片灯箱与音乐仍在原版进行。</span></p>
        {route.view === 'home' && (
          <section className="rj-intro" aria-labelledby="intro-title">
            <div>
              <p className="rj-eyebrow">一隅自留地 / {MODE === 'local' ? '本地手记' : '公开手记'}</p>
              <h1 id="intro-title">心有所感，<br />随笔成歌<span>。</span></h1>
              <p className="rj-bio">{journal?.profile.bio || '做一点事，画一点画，记下自己的日子。'}</p>
              <div className="rj-profile-links">
                {journal?.profile.bilibili && <a href={journal.profile.bilibili} target="_blank" rel="noopener noreferrer">我的 B 站主页 ↗</a>}
                {journal?.profile.xiaohongshu && <a href={journal.profile.xiaohongshu} target="_blank" rel="noopener noreferrer">小红书 ↗</a>}
                {journal?.profile.netease && <a href={journal.profile.netease} target="_blank" rel="noopener noreferrer">网易云音乐 ↗</a>}
              </div>
              <div className="rj-pigments" aria-hidden="true"><i /><i /><i /><i /><i /><span>画室 · 矿物颜料</span></div>
            </div>
            <aside className="rj-verse" aria-label="所作有所记，所见有所绘，所思有所存，声有所寄">
              <span className="rj-verse-lines" aria-hidden="true">所作有所记<br />所见有所绘<br />所思有所存<br />声有所寄</span>
              <span className="rj-verse-seal" aria-hidden="true">随录</span>
              <p>不疾不徐 · 日日有记</p>
            </aside>
          </section>
        )}

        {featured.length > 0 && (
          <section className="rj-featured" aria-labelledby="featured-title">
            <div className="rj-section-heading"><div><p className="rj-eyebrow">SELECTED PAGES / 精选</p><h2 id="featured-title">值得停留的几页</h2></div></div>
            <div className="rj-entries">{featured.map(entry => <EntryCard key={entry.id} entry={entry} from="home" onOpen={openEntry} />)}</div>
          </section>
        )}

        <section className="rj-collection" id="journal-content" aria-labelledby="collection-title" tabIndex={-1}>
          <div className="rj-section-heading">
            <div><p className="rj-eyebrow">{kickers[route.view]}</p><h2 id="collection-title">{route.view === 'home' ? '最近留下的几页' : CATEGORIES[route.view]}</h2></div>
            {load.status === 'ready' && <span className="rj-count" aria-live="polite">{entries.length} 页随录</span>}
          </div>
          <div className="rj-tools">
            {route.view === 'home' && <div className="rj-filters" role="group" aria-label="按分类筛选">
              <button type="button" aria-pressed={filter === 'all'} onClick={() => setFilter('all')}>全部</button>
              {categories.map(category => <button type="button" key={category} aria-pressed={filter === category} onClick={() => setFilter(category)}>{CATEGORIES[category]}</button>)}
            </div>}
            <div className="rj-search-tools">
              <label className="rj-month"><span className="rj-sr-only">按月份筛选</span><input type="month" value={month} onChange={event => setMonth(event.target.value)} /></label>
              <label className="rj-search"><span className="rj-sr-only">搜索标题、正文与标签</span><input type="search" value={search} onChange={event => setSearch(event.target.value)} placeholder="寻一段文字…" /></label>
            </div>
          </div>
          {load.status === 'loading' && <div className="rj-state" role="status"><h3>正在翻开手记…</h3><p>稍等片刻，让这一页慢慢展开。</p></div>}
          {load.status === 'error' && <div className="rj-state" role="alert"><h3>手记暂时没有载入</h3><p>这不是空白手记。{load.message}</p><button type="button" onClick={() => setAttempt(value => value + 1)}>重新载入</button></div>}
          {load.status === 'ready' && (entries.length > 0 ? <div className="rj-entries">{entries.map(entry => <EntryCard key={entry.id} entry={entry} from={route.view} onOpen={openEntry} />)}</div> : <div className="rj-state" role="status"><h3>{hasFilters ? '未寻到这一页' : '此处尚有留白'}</h3><p>{hasFilters ? '换个关键词，或清空筛选再找找。' : '所作、所见、所思，都会慢慢留在这里。'}</p>{hasFilters && <button type="button" onClick={clearFilters}>清除筛选</button>}</div>)}
        </section>
        <footer className="rj-footer"><div><strong>心歌随录</strong><span>片言记岁时。</span></div><small>所思有所存 · 预览版仅展示公开栏目</small></footer>
      </main>
      <TextReader open={readerOpen} entry={requestedEntry || null} entryId={route.entryId} from={route.view} invalid={route.invalid} onClose={navigation.closeEntry} />
    </div>
  );
}
