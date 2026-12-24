import {
  EncryptedBlob,
  JournalCredential,
  JournalPlatform,
  StoredVault,
  StoredVaultEntry,
} from '../types';
import { normalizeJournalKey } from './submissionUtils';

export const VAULT_STORAGE_KEY = 'pubpilot_journal_vault_v1';
const VERIFIER_PLAINTEXT = 'PUBPILOT_VAULT_VERIFIED_V1';

export const JOURNAL_PLATFORM_OPTIONS: Array<{
  value: JournalPlatform;
  zh: string;
  en: string;
}> = [
  { value: 'Editorial Manager', zh: 'Editorial Manager', en: 'Editorial Manager' },
  { value: 'ScholarOne', zh: 'ScholarOne', en: 'ScholarOne' },
  { value: 'Elsevier/EM', zh: 'Elsevier / EM', en: 'Elsevier / EM' },
  { value: 'Springer Nature', zh: 'Springer Nature', en: 'Springer Nature' },
  { value: 'Wiley', zh: 'Wiley', en: 'Wiley' },
  { value: 'MDPI', zh: 'MDPI', en: 'MDPI' },
  { value: 'Frontiers', zh: 'Frontiers', en: 'Frontiers' },
  { value: '其他', zh: '其他', en: 'Other' },
];

export function getPlatformLabel(platform: JournalPlatform, lang: 'zh' | 'en'): string {
  const found = JOURNAL_PLATFORM_OPTIONS.find((p) => p.value === platform);
  if (!found) return platform;
  return lang === 'en' ? found.en : found.zh;
}

/**
 * Validates and normalizes an external portal URL to prevent javascript:/data: XSS vectors.
 * Returns null if invalid or empty.
 */
export function sanitizeExternalUrl(raw?: string): string | null {
  const trimmed = (raw || '').trim();
  if (!trimmed) return null;
  const candidate = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  try {
    const parsed = new URL(candidate);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
    return null;
  } catch {
    return null;
  }
}

export function findMatchingCredential(
  journalName: string,
  credentials: JournalCredential[]
): JournalCredential | undefined {
  const target = normalizeJournalKey(journalName);
  if (!target) return undefined;
  return credentials.find((cred) => {
    const key = normalizeJournalKey(cred.journalName);
    return (
      key === target ||
      (target.length > 6 && (key.includes(target) || target.includes(key)))
    );
  });
}

function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

function base64ToBytes(b64: string): Uint8Array {
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

export function isWebCryptoAvailable(): boolean {
  return Boolean(typeof window !== 'undefined' && window.crypto?.subtle);
}

export function generateSaltBase64(): string {
  const salt = new Uint8Array(16);
  window.crypto.getRandomValues(salt);
  return bytesToBase64(salt);
}

export async function deriveVaultKey(
  passphrase: string,
  saltBase64: string
): Promise<CryptoKey> {
  const encoder = new TextEncoder();
  const keyMaterial = await window.crypto.subtle.importKey(
    'raw',
    encoder.encode(passphrase),
    'PBKDF2',
    false,
    ['deriveKey']
  );

  const saltBytes = base64ToBytes(saltBase64);
  return window.crypto.subtle.deriveKey(
    {
      name: 'PBKDF2',
      salt: saltBytes.buffer as ArrayBuffer,
      iterations: 120000,
      hash: 'SHA-256',
    },
    keyMaterial,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt']
  );
}

export async function encryptText(
  plaintext: string,
  key: CryptoKey
): Promise<EncryptedBlob> {
  const iv = new Uint8Array(12);
  window.crypto.getRandomValues(iv);
  const encoder = new TextEncoder();
  const cipherBuffer = await window.crypto.subtle.encrypt(
    { name: 'AES-GCM', iv: iv.buffer as ArrayBuffer },
    key,
    encoder.encode(plaintext)
  );
  return {
    iv: bytesToBase64(iv),
    ct: bytesToBase64(new Uint8Array(cipherBuffer)),
  };
}

export async function decryptText(
  blob: EncryptedBlob,
  key: CryptoKey
): Promise<string> {
  const iv = base64ToBytes(blob.iv);
  const ct = base64ToBytes(blob.ct);
  const plainBuffer = await window.crypto.subtle.decrypt(
    { name: 'AES-GCM', iv: iv.buffer as ArrayBuffer },
    key,
    ct.buffer as ArrayBuffer
  );
  return new TextDecoder().decode(plainBuffer);
}

export async function createVerifierBlob(key: CryptoKey): Promise<EncryptedBlob> {
  return encryptText(VERIFIER_PLAINTEXT, key);
}

export async function verifyVaultKey(
  verifier: EncryptedBlob,
  key: CryptoKey
): Promise<boolean> {
  try {
    const plain = await decryptText(verifier, key);
    return plain === VERIFIER_PLAINTEXT;
  } catch {
    return false;
  }
}

export async function encryptCredentialsForStorage(
  entries: JournalCredential[],
  key: CryptoKey
): Promise<StoredVaultEntry[]> {
  const result: StoredVaultEntry[] = [];
  for (const entry of entries) {
    const encryptedPassword =
      entry.password !== ''
        ? await encryptText(entry.password, key)
        : entry.encryptedPassword;
    result.push({
      id: entry.id,
      journalName: entry.journalName,
      portalUrl: entry.portalUrl,
      platform: entry.platform,
      username: entry.username,
      encryptedPassword,
      orcidLogin: entry.orcidLogin,
      notes: entry.notes,
      updatedAt: entry.updatedAt,
    });
  }
  return result;
}

export async function decryptStoredEntries(
  entries: StoredVaultEntry[],
  key: CryptoKey
): Promise<JournalCredential[]> {
  const result: JournalCredential[] = [];
  for (const entry of entries) {
    let password = entry.password ?? '';
    if (entry.encryptedPassword) {
      try {
        password = await decryptText(entry.encryptedPassword, key);
      } catch {
        password = '';
      }
    }
    result.push({
      id: entry.id,
      journalName: entry.journalName,
      portalUrl: entry.portalUrl,
      platform: entry.platform,
      username: entry.username,
      password,
      encryptedPassword: entry.encryptedPassword,
      orcidLogin: Boolean(entry.orcidLogin),
      notes: entry.notes ?? '',
      updatedAt: entry.updatedAt,
    });
  }
  return result;
}

export function createInitialDemoVault(): StoredVault {
  const now = new Date().toISOString();
  return {
    version: 1,
    lockEnabled: false,
    entries: [
      {
        id: 'vault_demo_bae',
        journalName: 'Building and Environment',
        portalUrl: 'https://www.editorialmanager.com/bae/',
        platform: 'Elsevier/EM',
        username: 'author.demo@university.edu',
        password: 'BAE#DemoPassword2026',
        orcidLogin: true,
        notes: '示例记录：Elsevier Editorial Manager 支持 ORCID 快捷登录，查稿时核对稿件号 BAE-D-26-04182。',
        updatedAt: now,
      },
      {
        id: 'vault_demo_ceus',
        journalName: 'Computers, Environment and Urban Systems',
        portalUrl: 'https://www.editorialmanager.com/ceus/',
        platform: 'Elsevier/EM',
        username: 'author.demo@university.edu',
        password: 'CEUS!UrbanAI2026',
        orcidLogin: true,
        notes: '示例记录：备选目标刊账号，注册邮箱为学校邮箱。',
        updatedAt: now,
      },
    ],
  };
}

export function loadStoredVault(): StoredVault {
  try {
    const raw = localStorage.getItem(VAULT_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<StoredVault>;
      if (parsed && Array.isArray(parsed.entries)) {
        return {
          version: 1,
          lockEnabled: Boolean(parsed.lockEnabled),
          salt: parsed.salt,
          verifier: parsed.verifier,
          entries: parsed.entries,
        };
      }
    }
  } catch {
    // Ignore corrupted storage
  }
  return createInitialDemoVault();
}

export function saveStoredVault(vault: StoredVault): void {
  try {
    localStorage.setItem(VAULT_STORAGE_KEY, JSON.stringify(vault));
  } catch {
    // Ignore quota errors
  }
}
