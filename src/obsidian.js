import { decode, encode } from '/private/vault.js?v=4';

const encoder = new TextEncoder();
const decoder = new TextDecoder();
const keyFile = new URL('../obsidian-key.json', import.meta.url);
const archiveFile = new URL('../obsidian-data.enc.json', import.meta.url);
const purpose = 'career-studio/obsidian/key-v1';

export async function deriveObsidianKey(rawKey) {
  const source = await crypto.subtle.importKey('raw', rawKey, 'HKDF', false, ['deriveKey']);
  return crypto.subtle.deriveKey({
    name: 'HKDF', hash: 'SHA-256', salt: encoder.encode('career-studio'),
    info: encoder.encode(purpose),
  }, source, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
}

function keyBox(iv) {
  return { name: 'AES-GCM', iv, additionalData: encoder.encode(purpose) };
}

async function makeConfig(vaultKey) {
  const pair = await crypto.subtle.generateKey({
    name: 'RSA-OAEP', hash: 'SHA-256', modulusLength: 3072,
    publicExponent: new Uint8Array([1, 0, 1]),
  }, true, ['encrypt', 'decrypt']);
  const { kty, n, e } = await crypto.subtle.exportKey('jwk', pair.publicKey);
  const rawPrivateKey = new Uint8Array(await crypto.subtle.exportKey('pkcs8', pair.privateKey));
  try {
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const encrypted = await crypto.subtle.encrypt(keyBox(iv), vaultKey, rawPrivateKey);
    return { version: 1, publicKey: { kty, n, e },
      privateKeyBox: { iv: encode(iv), ciphertext: encode(new Uint8Array(encrypted)) } };
  } finally {
    rawPrivateKey.fill(0);
  }
}

async function openArchive(vaultKey, config, archive) {
  const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', encoder.encode(config.publicKey.n)));
  const keyId = encode(hash);
  if (config.version !== 1 || archive.version !== 1 || archive.keyId !== keyId ||
      !/^[a-f0-9]{40}$/.test(archive.revision)) throw new Error('Invalid archive or key');
  const { iv, ciphertext } = config.privateKeyBox;
  const rawPrivateKey = new Uint8Array(await crypto.subtle.decrypt(keyBox(decode(iv)), vaultKey, decode(ciphertext)));
  let rawArchiveKey, plaintext;
  try {
    const privateKey = await crypto.subtle.importKey('pkcs8', rawPrivateKey, { name: 'RSA-OAEP', hash: 'SHA-256' }, false, ['decrypt']);
    rawArchiveKey = new Uint8Array(await crypto.subtle.decrypt('RSA-OAEP', privateKey, decode(archive.wrappedKey)));
    const archiveKey = await crypto.subtle.importKey('raw', rawArchiveKey, 'AES-GCM', false, ['decrypt']);
    plaintext = new Uint8Array(await crypto.subtle.decrypt({
      name: 'AES-GCM', iv: decode(archive.iv),
      additionalData: encoder.encode(`career-studio/obsidian/v1/${keyId}/${archive.revision}`),
    }, archiveKey, decode(archive.ciphertext)));
    const files = JSON.parse(decoder.decode(plaintext)).map(([name, content]) => ({
      name, size: new Blob([content]).size, text: async () => content,
    }));
    const bundle = await CareerMarkdown.importFolder(files);
    return { ...bundle, obsidianRevision: keyId + ':' + archive.revision };
  } finally {
    rawPrivateKey.fill(0);
    rawArchiveKey?.fill(0);
    plaintext?.fill(0);
  }
}

const en = {
  title: 'Obsidian sync',
  setup: 'Download the encryption configuration, upload it to the Career Studio repository, then run the sync workflow in backup_obsidian.',
  key: 'Download encryption configuration',
  upload: 'Upload to Career Studio',
  workflow: 'Open sync workflow',
  sync: 'Check for updates',
  close: 'Close',
  missing: 'Finish setting up encrypted Obsidian sync.',
  pending: 'Encryption is configured. Waiting for the first encrypted archive.',
  syncing: 'Checking for Obsidian updates…',
  ready: 'Obsidian is up to date.',
  failed: 'Could not load the encrypted archive. Previously loaded records are still available.',
};
const zh = {
  title: 'Obsidian 同步',
  setup: '下载加密配置，将它上传到 Career Studio 仓库，然后到 backup_obsidian 运行同步工作流。',
  key: '下载加密配置',
  upload: '上传到 Career Studio',
  workflow: '打开同步工作流',
  sync: '检查更新',
  close: '关闭',
  missing: '请完成 Obsidian 加密同步的初始化。',
  pending: '加密已配置，正在等待第一份加密档案。',
  syncing: '正在检查 Obsidian 更新…',
  ready: 'Obsidian 已同步。',
  failed: '无法载入加密档案。已载入的本地资料仍可使用。',
};

export function createObsidianConnection(vaultKey, signal) {
  const dialog = document.getElementById('obsidian-dialog');
  const notice = document.getElementById('obsidian-notice');
  const feedback = document.getElementById('obsidian-feedback');
  const setup = document.getElementById('obsidian-setup');
  const download = document.getElementById('obsidian-key');
  const sync = document.getElementById('obsidian-sync');
  let message = 'syncing';
  let busy = false;
  let generated;
  const words = () => document.documentElement.lang === 'zh-CN' ? zh : en;

  function refresh() {
    const labels = words();
    dialog.querySelectorAll('[data-label]').forEach(node => { node.textContent = labels[node.dataset.label]; });
    feedback.textContent = labels[message];
    notice.textContent = labels[message];
    notice.hidden = message === 'ready';
    setup.hidden = message !== 'missing';
    download.disabled = sync.disabled = busy;
  }

  async function get(url, requestSignal) {
    const response = await fetch(url, { cache: 'no-cache', signal: requestSignal });
    if (response.status === 404) return null;
    if (!response.ok) throw new Error('Unable to fetch archive');
    return response.json();
  }

  async function synchronize() {
    if (busy || signal.aborted) return;
    busy = true;
    message = 'syncing';
    refresh();
    const request = new AbortController();
    const abort = () => request.abort();
    signal.addEventListener('abort', abort, { once: true });
    const timer = setTimeout(abort, 12000);
    try {
      const config = await get(keyFile, request.signal);
      if (signal.aborted) return;
      if (!config) {
        message = 'missing';
        return;
      }
      const archive = await get(archiveFile, request.signal);
      if (signal.aborted) return;
      if (!archive) {
        message = 'pending';
        return;
      }
      if (!hasCareerSource(archive.keyId + ':' + archive.revision)) {
        const bundle = await openArchive(vaultKey, config, archive);
        if (signal.aborted) return;
        if (!applyCareerSource(bundle)) throw new Error('Unable to save archive');
      }
      message = 'ready';
    } catch {
      message = 'failed';
    } finally {
      clearTimeout(timer);
      signal.removeEventListener('abort', abort);
      busy = false;
      if (!signal.aborted) refresh();
    }
  }

  download.addEventListener('click', async () => {
    if (busy || message !== 'missing') return;
    busy = true;
    refresh();
    try {
      generated ??= await makeConfig(vaultKey);
      if (signal.aborted) return;
      const file = new Blob([JSON.stringify(generated) + '\n'], { type: 'application/json' });
      const url = URL.createObjectURL(file);
      const link = document.createElement('a');
      link.href = url;
      link.download = 'obsidian-key.json';
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch {
      message = 'failed';
    } finally {
      busy = false;
      if (!signal.aborted) refresh();
    }
  });

  document.getElementById('obsidian-open').addEventListener('click', () => {
    refresh();
    dialog.showModal();
  });
  document.getElementById('obsidian-close').addEventListener('click', () => dialog.close());
  document.getElementById('language').addEventListener('click', refresh);
  sync.addEventListener('click', synchronize);
  signal.addEventListener('abort', () => {
    generated = undefined;
    if (dialog.open) dialog.close();
  }, { once: true });
  localStorage.removeItem('career-studio-obsidian-v1');
  refresh();
  return { restore: synchronize };
}
