import { useEffect, useRef, useState } from 'react';
import { entryHash } from '../routing';
import type { View } from '../domain';
export function shareUrl(href: string, id: string, from: View): string {
  const url = new URL(href); url.hash = entryHash(id, from); return url.href;
}
export function isLocalLink(href: string): boolean {
  const url = new URL(href), host = url.hostname.toLowerCase();
  return url.protocol === 'file:' || host === 'localhost' || host.endsWith('.localhost') || host.endsWith('.local')
    || host === '[::1]' || /^(127\.|10\.|192\.168\.|169\.254\.)/.test(host) || /^172\.(1[6-9]|2\d|3[01])\./.test(host);
}
export function useEntryShare(id: string | null, from: View) {
  const generation = useRef(0);
  const [state, setState] = useState<{ fallback: string; message: string }>({ fallback: '', message: '' });
  useEffect(() => {
    generation.current += 1; setState({ fallback: '', message: '' });
    return () => { generation.current += 1; };
  }, [id, from]);
  async function copy() {
    if (!id) return;
    const version = ++generation.current, url = shareUrl(location.href, id, from), local = isLocalLink(url);
    try {
      if (!navigator.clipboard?.writeText) throw new Error('Clipboard unavailable');
      await navigator.clipboard.writeText(url);
      if (generation.current !== version) return;
      setState({ fallback: '', message: local ? '已复制本地链接，仅本机／局域网可用；公网分享请使用部署后的地址。' : '文章链接已复制。' });
    } catch {
      if (generation.current !== version) return;
      setState({ fallback: url, message: local ? '这是本地地址，不能作为公网分享链接。请选中后手动复制。' : '浏览器未允许自动复制，请选中后手动复制。' });
    }
  }
  return { ...state, copy };
}
