import { useEffect, useRef } from 'react';
import { CATEGORIES, entryHref, type Entry, type View } from '../../domain';
import { LEGACY_BASE } from '../../config';
import Modal from '../../components/Modal';
import { useEntryShare } from '../../hooks/useEntryShare';
import { useReducedMotion } from '../../hooks/useReducedMotion';
import './reader.css';

interface Props {
  open: boolean;
  entry: Entry | null;
  from: View;
  entryId: string | null;
  invalid?: boolean;
  onClose: () => void;
}
export function TextReader({ open, entry, from, entryId, invalid = false, onClose }: Props) {
  const closeRef = useRef<HTMLButtonElement>(null), inputRef = useRef<HTMLInputElement>(null);
  const share = useEntryShare(open && entry && !entry.image ? entry.id : null, from);
  const reduced = useReducedMotion();
  useEffect(() => { if (share.fallback) { inputRef.current?.focus(); inputRef.current?.select(); } }, [share.fallback]);
  const legacy = entry?.image ? entryHref(LEGACY_BASE, entry.id, from) : '';
  return (
    <Modal open={open} labelledBy="rj-reader-title" onRequestClose={onClose} className="rj-reader"
      resetKey={entryId || (invalid ? 'invalid' : 'missing')} initialFocusRef={closeRef}
      restoreFocus={() => document.querySelector<HTMLElement>('.rj-header nav [aria-current="page"], .rj-search input')}>
      <div className="rj-reader-surface" data-reduced-motion={reduced ? 'true' : 'false'}>
        <header className="rj-reader-top">
          <p>{entry ? `${CATEGORIES[entry.category]} / ${entry.day.replaceAll('-', '.')}` : '链接暂不可用'}</p>
          <div className="rj-reader-actions">
            {entry && !entry.image && <button type="button" onClick={() => { void share.copy(); }}>复制链接</button>}
            <button ref={closeRef} type="button" className="rj-reader-close" onClick={onClose} aria-label="关闭阅读器">×</button>
          </div>
        </header>
        <article className="rj-reader-content">
          <h2 id="rj-reader-title">{entry ? entry.title : invalid ? '这个链接暂不可用' : '这一页不存在或尚未公开'}</h2>
          {entry ? <>
            {entry.image ? <div className="rj-reader-stage-note"><p>图片灯箱尚未迁移，本轮不改变作品查看方式。</p>{legacy ? <a href={legacy} target="_blank" rel="noopener noreferrer">在原版查看作品 ↗</a> : <p>当前构建未配置原版入口，作品灯箱暂不可用。</p>}</div>
              : <div className="rj-reader-body">{entry.body || (entry.audio ? '这一页，留给一段旋律。' : '这一页暂未填写正文。')}</div>}
            {entry.audio && <div className="rj-reader-stage-note"><p>音乐播放器将在后续阶段迁移，本页不会自动播放。</p>{LEGACY_BASE ? <a href={`${LEGACY_BASE}#music`} target="_blank" rel="noopener noreferrer">前往原版播放 ↗</a> : <p>当前构建未配置原版播放入口。</p>}</div>}
            {entry.tags && <p className="rj-reader-tags">{entry.tags.split(/[,，]/).filter(Boolean).map(tag => `# ${tag.trim()}`).join('　')}</p>}
          </> : <p className="rj-reader-stage-note">它可能已被移除，或尚未导出到当前网站。关闭后可以返回栏目继续浏览。</p>}
          {share.message && <p className="rj-reader-share-status" role="status">{share.message}</p>}
          {share.fallback && <label className="rj-reader-copy">文章链接<input ref={inputRef} readOnly value={share.fallback} onFocus={event => event.target.select()} /></label>}
        </article>
      </div>
    </Modal>
  );
}
