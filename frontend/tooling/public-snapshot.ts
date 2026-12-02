import { promises as fs } from 'node:fs';
import path from 'node:path';
import { sanitizeState } from '../src/domain.ts';
export const SITE = path.resolve(import.meta.dirname, '../../site');
export function publicMedia(value: string): string {
  if (!value || value.startsWith('data:')) return value;
  try {
    const host = new URL(value).hostname.toLowerCase().replace(/^\[|\]$/g, '');
    if (!host.includes('.') || host === 'localhost' || host.endsWith('.localhost') || host.endsWith('.local') || host.endsWith('.internal') ||
      /^(127\.|10\.|192\.168\.|169\.254\.|0\.)/.test(host) || /^172\.(1[6-9]|2\d|3[01])\./.test(host) ||
      host.includes(':') || /^100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])\./.test(host)) return '';
    return value;
  } catch { return ''; }
}
// Only the existing explicitly public snapshot is read. Never import server.py or the DB.
export async function publicSnapshot(mediaBase: string) {
  const html = await fs.readFile(path.join(SITE, 'index.html'), 'utf8');
  const matches = [...html.matchAll(/<script>\s*window\.__DATA__=([\s\S]*?);\s*<\/script>/g)];
  if (matches.length !== 1) throw new Error('site/index.html 缺少唯一公开数据段。');
  const state = sanitizeState(JSON.parse(matches[0][1]) as unknown, mediaBase);
  for (const entry of state.entries) {
    for (const key of ['image', 'audio'] as const) {
      // Relative files resolved against this preview's explicit public base stay usable.
      if (!entry[key].startsWith(mediaBase)) entry[key] = publicMedia(entry[key]);
    }
  }
  return { entries: state.entries, settings: state.profile };
}
export async function legacyFile(relative: string) {
  const clean = decodeURIComponent(relative || 'index.html');
  if (clean.includes('\\') || clean.includes('\0')) throw new Error('Invalid path');
  if (clean !== 'index.html' && !/^(images|audio)\/[a-zA-Z0-9_-]+\.(png|jpe?g|webp|gif|mp3|wav|ogg|flac|m4a|aac)$/.test(clean)) throw new Error('Not public');
  const root = await fs.realpath(SITE);
  const file = await fs.realpath(path.resolve(root, clean));
  if (!file.startsWith(root + path.sep)) throw new Error('Outside public export');
  return { file, body: await fs.readFile(file) };
}
