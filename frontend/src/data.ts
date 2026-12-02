import { MODE } from './config';
import { sanitizeState, type JournalState } from './domain';
export async function loadJournal(signal?: AbortSignal): Promise<JournalState> {
  const endpoint = MODE === 'local' ? '/api/state' : `${import.meta.env.BASE_URL}journal-public.json`;
  let response: Response;
  try { response = await fetch(endpoint, { signal, cache: 'no-store', credentials: 'same-origin' }); }
  catch (error) {
    if (signal?.aborted) throw error;
    throw new Error(MODE === 'local' ? '无法连接本地服务，请先启动原版，或使用公开预览模式。' : '无法读取公开快照，请检查 site/index.html 是否存在。');
  }
  if (!response.ok) throw new Error(MODE === 'local' ? '本地服务返回错误，请检查 18271 端口。' : '公开快照尚未准备好；请先按原流程导出 site/。');
  const raw: unknown = await response.json();
  const base = MODE === 'local' ? 'http://127.0.0.1:18271/' : new URL(import.meta.env.DEV ? '/legacy-public/' : import.meta.env.BASE_URL, location.href).href;
  return sanitizeState(raw, base);
}
