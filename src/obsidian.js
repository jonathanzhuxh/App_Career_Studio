import { decode, encode } from '/private/vault.js?v=4';

const api = 'https://api.github.com/repos/jonathanzhuxh/backup_obsidian';
const directory = '3-Project/3.2 Career Studio';
const storageKey = 'career-studio-obsidian-v1';
const sections = ['experience', 'projects', 'philosophy'];
const encoder = new TextEncoder();
const decoder = new TextDecoder();

const en = {
  title: 'Obsidian connection',
  setup: 'Create a fine-grained GitHub token for backup_obsidian with Contents: read-only.',
  token: 'Fine-grained GitHub token',
  create: 'Create token on GitHub',
  connect: 'Connect and sync',
  sync: 'Sync now',
  disconnect: 'Disconnect',
  close: 'Close',
  missing: 'Connect Obsidian to load your career notes.',
  syncing: 'Reading your private Obsidian notes…',
  ready: 'Obsidian is up to date.',
  invalid: 'Enter a fine-grained GitHub token.',
  access: 'GitHub denied access. Check the token expiry and read access to backup_obsidian.',
  blocked: 'The Obsidian connection could not be restored. Reconnect with a new token.',
  failed: 'Could not sync Obsidian. Previously loaded records are still available.',
  removed: 'Obsidian disconnected. Existing local records are still available.',
};
const zh = {
  title: 'Obsidian 连接',
  setup: '为 backup_obsidian 创建 GitHub 细粒度令牌，将 Contents 设为只读。',
  token: 'GitHub 细粒度令牌',
  create: '前往 GitHub 创建令牌',
  connect: '连接并同步',
  sync: '立即同步',
  disconnect: '断开连接',
  close: '关闭',
  missing: '连接 Obsidian 后即可载入职业资料。',
  syncing: '正在读取 Obsidian 私有笔记…',
  ready: 'Obsidian 已同步。',
  invalid: '请输入 GitHub 细粒度令牌。',
  access: 'GitHub 拒绝访问。请检查令牌是否过期，以及是否有 backup_obsidian 的读取权限。',
  blocked: '无法恢复 Obsidian 连接，请使用新的令牌重新连接。',
  failed: '暂时无法同步 Obsidian。已载入的资料仍可使用。',
  removed: '已断开 Obsidian，现有本地资料仍可使用。',
};

export async function deriveObsidianKey(rawKey) {
  const source = await crypto.subtle.importKey('raw', rawKey, 'HKDF', false, ['deriveKey']);
  return crypto.subtle.deriveKey({
    name: 'HKDF', hash: 'SHA-256', salt: encoder.encode('career-studio'),
    info: encoder.encode(storageKey),
  }, source, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
}

async function readRepository(token, signal) {
  async function get(path, accept = 'application/vnd.github+json') {
    const response = await fetch(api + path, {
      signal, cache: 'no-store', credentials: 'omit', redirect: 'error',
      headers: { Accept: accept, Authorization: 'Bearer ' + token },
    });
    if (!response.ok) {
      const error = new Error('GitHub request failed');
      error.status = response.status;
      throw error;
    }
    return response;
  }

  const revision = await (await get('/git/ref/heads/main')).json();
  if (!/^[a-f0-9]{40}$/.test(revision.object?.sha)) throw new Error('Invalid branch revision');
  const folder = '/contents/' + directory.split('/').map(encodeURIComponent).join('/');
  const ref = '?ref=' + revision.object.sha;
  const root = await (await get(folder + ref)).json();
  const profile = root.find(item => item.name === 'profile.md' && item.type === 'file');
  if (!profile) throw new Error('Missing career profile');
  const folders = sections.map(section => root.find(item => item.name === section && item.type === 'dir'));
  const revisionKey = [profile.sha, ...folders.map(item => item?.sha || '')].join(':');
  const validRevision = [profile, ...folders.filter(Boolean)].every(item => /^[a-f0-9]{40}$/.test(item.sha));
  if (validRevision && hasCareerSource(revisionKey)) return null;

  const lists = await Promise.all(folders.map(async item => {
    if (!item) return [];
    const section = item.name;
    const entries = await (await get(folder + '/' + section + ref)).json();
    return entries
      .filter(item => item.type === 'file' && /^[^/_][^/]*\.md$/i.test(item.name))
      .map(item => [section, item.name]);
  }));

  const paths = [['profile.md'], ...lists.flat()];
  const files = [];
  for (let offset = 0; offset < paths.length; offset += 6) {
    const batch = await Promise.all(paths.slice(offset, offset + 6).map(async parts => {
      const response = await get(folder + '/' + parts.map(encodeURIComponent).join('/') + ref, 'application/vnd.github.raw+json');
      const blob = await response.blob();
      return { name: parts.join('/'), size: blob.size, text: () => blob.text() };
    }));
    files.push(...batch);
  }
  const bundle = await CareerMarkdown.importFolder(files);
  return { ...bundle, obsidianRevision: validRevision ? revisionKey : '' };
}

export function createObsidianConnection(key, signal) {
  const dialog = document.getElementById('obsidian-dialog');
  const form = document.getElementById('obsidian-form');
  const input = document.getElementById('obsidian-token');
  const notice = document.getElementById('obsidian-notice');
  const feedback = document.getElementById('obsidian-feedback');
  const connect = document.getElementById('obsidian-connect');
  const sync = document.getElementById('obsidian-sync');
  const disconnect = document.getElementById('obsidian-disconnect');
  let configured = Boolean(localStorage.getItem(storageKey));
  let busy = false;
  let message = configured ? '' : 'missing';
  const words = () => document.documentElement.lang === 'zh-CN' ? zh : en;

  function refresh() {
    const labels = words();
    dialog.querySelectorAll('[data-label]').forEach(node => {
      node.textContent = labels[node.dataset.label];
    });
    feedback.textContent = labels[message] || '';
    notice.textContent = labels[message] || '';
    notice.hidden = !message || message === 'ready';
    sync.hidden = disconnect.hidden = !configured;
    connect.disabled = sync.disabled = disconnect.disabled = busy;
  }

  function aes(iv) {
    return { name: 'AES-GCM', iv, additionalData: encoder.encode(storageKey) };
  }

  async function savedToken() {
    const raw = localStorage.getItem(storageKey);
    if (!raw) return '';
    const box = JSON.parse(raw);
    return decoder.decode(await crypto.subtle.decrypt(aes(decode(box.iv)), key, decode(box.ciphertext)));
  }

  async function saveToken(token) {
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const encrypted = await crypto.subtle.encrypt(aes(iv), key, encoder.encode(token));
    if (signal.aborted) return;
    localStorage.setItem(storageKey, JSON.stringify({ iv: encode(iv), ciphertext: encode(new Uint8Array(encrypted)) }));
    configured = true;
  }

  async function synchronize(newToken) {
    if (busy || signal.aborted) return;
    busy = true;
    message = 'syncing';
    refresh();
    const request = new AbortController();
    const abort = () => request.abort();
    signal.addEventListener('abort', abort, { once: true });
    const timer = setTimeout(abort, 15000);
    let restoreFailed = false;
    try {
      const token = newToken || await savedToken().catch(() => {
        restoreFailed = true;
        throw new Error('Unable to restore connection');
      });
      if (!/^github_pat_[a-zA-Z0-9_]+$/.test(token)) {
        message = token ? 'invalid' : 'missing';
        return;
      }
      const bundle = await readRepository(token, request.signal);
      if (signal.aborted) return;
      if (request.signal.aborted) throw new Error('Request timed out');
      if (bundle && !applyCareerSource(bundle)) throw new Error('Unable to store career records');
      if (newToken) await saveToken(token);
      message = 'ready';
      if (newToken) dialog.close();
    } catch (error) {
      if (!signal.aborted) {
        message = restoreFailed ? 'blocked' : [401, 403, 404].includes(error.status) ? 'access' : 'failed';
      }
    } finally {
      clearTimeout(timer);
      signal.removeEventListener('abort', abort);
      busy = false;
      if (!signal.aborted) refresh();
    }
  }

  document.getElementById('obsidian-open').addEventListener('click', () => {
    refresh();
    dialog.showModal();
  });
  document.getElementById('obsidian-close').addEventListener('click', () => dialog.close());
  dialog.addEventListener('close', () => { input.value = ''; });
  document.getElementById('language').addEventListener('click', refresh);
  form.addEventListener('submit', event => {
    event.preventDefault();
    const token = input.value.trim();
    input.value = '';
    if (token) synchronize(token);
  });
  sync.addEventListener('click', () => synchronize());
  disconnect.addEventListener('click', () => {
    localStorage.removeItem(storageKey);
    configured = false;
    message = 'removed';
    refresh();
  });
  signal.addEventListener('abort', () => {
    input.value = '';
    if (dialog.open) dialog.close();
  }, { once: true });
  refresh();
  return { restore: () => configured ? synchronize() : undefined };
}
