import { Preferences } from '@capacitor/preferences';
import { doc, getDoc, setDoc, updateDoc } from 'firebase/firestore';
import { db } from './firebase';
import type {
  ChatFileAttachment,
  ChatVoiceNote,
  E2eeBackupVaultDoc,
  EncryptedPayload,
  UserE2eePublic,
} from '../types';

/**
 * Morsiv End-to-End Encryption Service (Web Crypto API)
 * -----------------------------------------------------
 * - Identity keys: ECDH (P-256)
 * - Durable 3-tier persistence on device:
 *     1. `@capacitor/preferences` (native Android SharedPreferences — survives WebView cache clears!)
 *     2. `localStorage` (instant synchronous backup)
 *     3. `IndexedDB` (`morsiv_e2ee_keystore`)
 * - NEVER rotates/generates a new keypair if a key exists locally OR in Firestore `privateVault/e2eeBackup`.
 * - Shared chat key: ECDH -> HKDF-SHA256 (salt = chatId, info = "morsiv-e2ee-v1") -> AES-256-GCM,
 *   cached in memory per `chatId + myKeyFp + peerKeyFp + peerPublicKey.x`.
 * - Backup vault: PBKDF2-SHA256 (150,000 iters, 16-byte random salt) -> AES-256-GCM.
 */

const IDB_NAME = 'morsiv_e2ee_keystore';
const IDB_STORE = 'keys';
const PREF_KEY_PREFIX = 'morsiv_e2ee_identity_v1_';
const HKDF_INFO = 'morsiv-e2ee-v1';
const PBKDF2_ITERS = 150000;

export interface StoredIdentityRecord {
  uid: string;
  privateKeyJwk: JsonWebKey;
  publicKeyJwk: JsonWebKey;
  keyFingerprint: string;
  keyVersion: number;
  updatedAt: number;
}

export interface DecryptedChatContent {
  text: string;
  imageUrl?: string;
  videoUrl?: string;
  fileAttachment?: ChatFileAttachment;
  voiceNote?: ChatVoiceNote;
  replyTo?: { id: string; senderName: string; text: string };
  sentAt: number;
}

const sharedKeyCache = new Map<string, CryptoKey>();
const memoryIdentityCache = new Map<string, StoredIdentityRecord>();

function prefKey(uid: string): string {
  return `${PREF_KEY_PREFIX}${uid}`;
}

function isValidIdentity(raw: unknown, uid: string): raw is StoredIdentityRecord {
  if (!raw || typeof raw !== 'object') return false;
  const r = raw as Partial<StoredIdentityRecord>;
  return Boolean(
    r.uid === uid &&
      r.privateKeyJwk &&
      r.publicKeyJwk &&
      typeof r.privateKeyJwk === 'object' &&
      typeof r.publicKeyJwk === 'object' &&
      r.privateKeyJwk.d &&
      r.publicKeyJwk.x &&
      r.publicKeyJwk.y &&
      r.keyFingerprint
  );
}

function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.byteLength; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return window.btoa(binary);
}

function base64ToBytes(b64: string): Uint8Array<ArrayBuffer> {
  const binary = window.atob(b64);
  const buffer = new ArrayBuffer(binary.length);
  const bytes = new Uint8Array(buffer);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

function openKeystore(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = window.indexedDB.open(IDB_NAME, 1);
    req.onupgradeneeded = () => {
      const idb = req.result;
      if (!idb.objectStoreNames.contains(IDB_STORE)) {
        idb.createObjectStore(IDB_STORE, { keyPath: 'uid' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('IndexedDB unavailable'));
  });
}

async function idbGetIdentity(uid: string): Promise<StoredIdentityRecord | null> {
  try {
    const idb = await openKeystore();
    return await new Promise((resolve) => {
      const tx = idb.transaction(IDB_STORE, 'readonly');
      const req = tx.objectStore(IDB_STORE).get(uid);
      req.onsuccess = () => {
        const res = req.result;
        resolve(isValidIdentity(res, uid) ? res : null);
      };
      req.onerror = () => resolve(null);
    });
  } catch {
    return null;
  }
}

async function idbPutIdentity(record: StoredIdentityRecord): Promise<void> {
  try {
    const idb = await openKeystore();
    await new Promise<void>((resolve, reject) => {
      const tx = idb.transaction(IDB_STORE, 'readwrite');
      tx.objectStore(IDB_STORE).put(record);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error ?? new Error('Failed to persist key in IndexedDB'));
    });
  } catch {
    // Other tiers (Preferences + localStorage) remain intact
  }
}

function lsGetIdentity(uid: string): StoredIdentityRecord | null {
  try {
    const raw = window.localStorage.getItem(prefKey(uid));
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return isValidIdentity(parsed, uid) ? parsed : null;
  } catch {
    return null;
  }
}

function lsPutIdentity(record: StoredIdentityRecord): void {
  try {
    window.localStorage.setItem(prefKey(record.uid), JSON.stringify(record));
  } catch {
    // Ignore quota errors
  }
}

async function prefsGetIdentity(uid: string): Promise<StoredIdentityRecord | null> {
  try {
    const { value } = await Preferences.get({ key: prefKey(uid) });
    if (!value) return null;
    const parsed = JSON.parse(value);
    return isValidIdentity(parsed, uid) ? parsed : null;
  } catch {
    return null;
  }
}

async function prefsPutIdentity(record: StoredIdentityRecord): Promise<void> {
  try {
    await Preferences.set({ key: prefKey(record.uid), value: JSON.stringify(record) });
  } catch {
    // Ignore on restricted environments
  }
}

/** Saves identity durably to memory + @capacitor/preferences + localStorage + IndexedDB */
async function persistIdentityEverywhere(record: StoredIdentityRecord): Promise<void> {
  memoryIdentityCache.set(record.uid, record);
  lsPutIdentity(record);
  await Promise.all([prefsPutIdentity(record), idbPutIdentity(record)]);
}

/** Synchronous fast-path read for frame-0 boot */
export function getLocalE2eeIdentitySync(uid: string): StoredIdentityRecord | null {
  return memoryIdentityCache.get(uid) ?? lsGetIdentity(uid);
}

/**
 * Restores E2EE keypair permanently across restarts & WebView cache clears:
 *   @capacitor/preferences -> localStorage -> IndexedDB
 * Backfills any missing tier automatically whenever found.
 */
export async function getLocalE2eeIdentity(uid: string): Promise<StoredIdentityRecord | null> {
  const inMem = memoryIdentityCache.get(uid);
  if (inMem) return inMem;

  const fromPrefs = await prefsGetIdentity(uid);
  if (fromPrefs) {
    memoryIdentityCache.set(uid, fromPrefs);
    lsPutIdentity(fromPrefs);
    void idbPutIdentity(fromPrefs);
    return fromPrefs;
  }

  const fromLs = lsGetIdentity(uid);
  if (fromLs) {
    memoryIdentityCache.set(uid, fromLs);
    void prefsPutIdentity(fromLs);
    void idbPutIdentity(fromLs);
    return fromLs;
  }

  const fromIdb = await idbGetIdentity(uid);
  if (fromIdb) {
    await persistIdentityEverywhere(fromIdb);
    return fromIdb;
  }

  return null;
}

export async function idbDeleteIdentity(uid: string): Promise<void> {
  memoryIdentityCache.delete(uid);
  sharedKeyCache.clear();
  try {
    window.localStorage.removeItem(prefKey(uid));
  } catch {
    // Ignore
  }
  try {
    await Preferences.remove({ key: prefKey(uid) });
  } catch {
    // Ignore
  }
  try {
    const idb = await openKeystore();
    await new Promise<void>((resolve) => {
      const tx = idb.transaction(IDB_STORE, 'readwrite');
      tx.objectStore(IDB_STORE).delete(uid);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    });
  } catch {
    // Ignore
  }
}

export async function computeKeyFingerprint(publicKeyJwk: JsonWebKey): Promise<string> {
  const canonical = JSON.stringify({
    crv: publicKeyJwk.crv,
    kty: publicKeyJwk.kty,
    x: publicKeyJwk.x,
    y: publicKeyJwk.y,
  });
  const digest = await window.crypto.subtle.digest(
    'SHA-256',
    new TextEncoder().encode(canonical)
  );
  const bytes = new Uint8Array(digest);
  return Array.from(bytes.slice(0, 8))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

async function generateEcdhIdentity(uid: string, keyVersion = 1): Promise<StoredIdentityRecord> {
  const pair = await window.crypto.subtle.generateKey(
    { name: 'ECDH', namedCurve: 'P-256' },
    true,
    ['deriveBits']
  );
  const publicKeyJwk = await window.crypto.subtle.exportKey('jwk', pair.publicKey);
  const privateKeyJwk = await window.crypto.subtle.exportKey('jwk', pair.privateKey);
  const keyFingerprint = await computeKeyFingerprint(publicKeyJwk);
  const record: StoredIdentityRecord = {
    uid,
    privateKeyJwk,
    publicKeyJwk,
    keyFingerprint,
    keyVersion,
    updatedAt: Date.now(),
  };
  await persistIdentityEverywhere(record);
  return record;
}

/**
 * Ensures the signed-in user has a durable local ECDH identity.
 * CRITICAL: NEVER generates a fresh keypair if one exists locally (Preferences/localStorage/IndexedDB)
 * OR in Firestore `users/{uid}/privateVault/e2eeBackup`.
 */
export async function ensureE2eeIdentity(
  uid: string,
  opts?: { forceNewKey?: boolean; existingPublic?: UserE2eePublic }
): Promise<{ identity: StoredIdentityRecord | null; needsRestorePrompt: boolean }> {
  let local = opts?.forceNewKey ? null : await getLocalE2eeIdentity(uid);

  // If no local key exists, check Firestore privateVault backup BEFORE ever creating a new key!
  if (!local && !opts?.forceNewKey && db) {
    try {
      const backupSnap = await getDoc(doc(db, 'users', uid, 'privateVault', 'e2eeBackup'));
      if (backupSnap.exists()) {
        // Do NOT overwrite or generate a fresh key — prompt user to restore real key with PIN
        return { identity: null, needsRestorePrompt: true };
      }
    } catch {
      // Offline / transient Firestore error — if we have an existingPublic key, avoid rotating blindly!
      if (opts?.existingPublic?.publicKeyJwk) {
        return { identity: null, needsRestorePrompt: false };
      }
    }
  }

  // Only generate a new keypair for a brand-new account (or explicit forceNewKey reset)
  if (!local) {
    const nextVersion = (opts?.existingPublic?.keyVersion ?? 0) + 1;
    local = await generateEcdhIdentity(uid, nextVersion);
  }

  if (db) {
    const publicPayload: UserE2eePublic = {
      publicKeyJwk: local.publicKeyJwk,
      keyFingerprint: local.keyFingerprint,
      keyVersion: local.keyVersion,
      updatedAt: local.updatedAt,
    };
    if (
      opts?.forceNewKey ||
      !opts?.existingPublic ||
      opts.existingPublic.keyFingerprint !== local.keyFingerprint
    ) {
      await updateDoc(doc(db, 'users', uid), { e2ee: publicPayload }).catch(() => {});
    }
  }

  return { identity: local, needsRestorePrompt: false };
}

export async function deriveChatAesKey(
  chatId: string,
  myPrivateKeyJwk: JsonWebKey,
  peerPublicKeyJwk: JsonWebKey,
  peerKeyFingerprint: string,
  myKeyFingerprint = ''
): Promise<CryptoKey> {
  const cacheKey = `${chatId}:${myKeyFingerprint}:${peerKeyFingerprint}:${peerPublicKeyJwk.x ?? ''}`;
  const cached = sharedKeyCache.get(cacheKey);
  if (cached) return cached;

  const myPrivate = await window.crypto.subtle.importKey(
    'jwk',
    myPrivateKeyJwk,
    { name: 'ECDH', namedCurve: 'P-256' },
    false,
    ['deriveBits']
  );
  const peerPublic = await window.crypto.subtle.importKey(
    'jwk',
    peerPublicKeyJwk,
    { name: 'ECDH', namedCurve: 'P-256' },
    false,
    []
  );

  const sharedBits = await window.crypto.subtle.deriveBits(
    { name: 'ECDH', public: peerPublic },
    myPrivate,
    256
  );

  const hkdfKey = await window.crypto.subtle.importKey(
    'raw',
    sharedBits,
    'HKDF',
    false,
    ['deriveKey']
  );

  const aesKey = await window.crypto.subtle.deriveKey(
    {
      name: 'HKDF',
      hash: 'SHA-256',
      salt: new TextEncoder().encode(chatId),
      info: new TextEncoder().encode(HKDF_INFO),
    },
    hkdfKey,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt']
  );

  sharedKeyCache.set(cacheKey, aesKey);
  return aesKey;
}

export async function encryptChatPayload(opts: {
  chatId: string;
  senderId: string;
  myIdentity: StoredIdentityRecord;
  peerE2ee: UserE2eePublic;
  payload: DecryptedChatContent;
}): Promise<EncryptedPayload> {
  const aesKey = await deriveChatAesKey(
    opts.chatId,
    opts.myIdentity.privateKeyJwk,
    opts.peerE2ee.publicKeyJwk,
    opts.peerE2ee.keyFingerprint,
    opts.myIdentity.keyFingerprint
  );
  const iv = window.crypto.getRandomValues(new Uint8Array(12));
  const encoded = new TextEncoder().encode(JSON.stringify(opts.payload));
  const cipherBuf = await window.crypto.subtle.encrypt(
    { name: 'AES-GCM', iv },
    aesKey,
    encoded
  );
  return {
    v: 1,
    ciphertext: bytesToBase64(new Uint8Array(cipherBuf)),
    iv: bytesToBase64(iv),
    senderId: opts.senderId,
    senderKeyFp: opts.myIdentity.keyFingerprint,
    recipientKeyFp: opts.peerE2ee.keyFingerprint,
    createdAt: opts.payload.sentAt || Date.now(),
  };
}

export async function decryptChatPayload(opts: {
  chatId: string;
  myIdentity: StoredIdentityRecord;
  peerE2ee: UserE2eePublic;
  encrypted: Pick<EncryptedPayload, 'ciphertext' | 'iv'>;
}): Promise<DecryptedChatContent | null> {
  try {
    const aesKey = await deriveChatAesKey(
      opts.chatId,
      opts.myIdentity.privateKeyJwk,
      opts.peerE2ee.publicKeyJwk,
      opts.peerE2ee.keyFingerprint,
      opts.myIdentity.keyFingerprint
    );
    const iv = base64ToBytes(opts.encrypted.iv);
    const cipherBytes = base64ToBytes(opts.encrypted.ciphertext);
    const plainBuf = await window.crypto.subtle.decrypt(
      { name: 'AES-GCM', iv },
      aesKey,
      cipherBytes
    );
    return JSON.parse(new TextDecoder().decode(plainBuf)) as DecryptedChatContent;
  } catch {
    return null;
  }
}

/** Deterministic 60-digit SHA-256 safety code formatted as 12 groups of 5 digits */
export async function computeSafetyCode(
  pubA?: JsonWebKey,
  pubB?: JsonWebKey
): Promise<string> {
  if (!pubA || !pubB) return '';
  const canon = (jwk: JsonWebKey) => `${jwk.x ?? ''}.${jwk.y ?? ''}`;
  const sorted = [canon(pubA), canon(pubB)].sort().join('|');
  const first = new Uint8Array(
    await window.crypto.subtle.digest('SHA-256', new TextEncoder().encode(sorted))
  );
  const second = new Uint8Array(
    await window.crypto.subtle.digest('SHA-256', new TextEncoder().encode(`${sorted}:v2`))
  );
  const combined = new Uint8Array(first.length + second.length);
  combined.set(first, 0);
  combined.set(second, first.length);

  let digits = '';
  for (let i = 0; i < 12; i++) {
    const n =
      ((combined[i * 2] << 8) | combined[i * 2 + 1]) +
      (combined[i * 2 + 24] ?? 0) * 997;
    digits += String(Math.abs(n) % 100000).padStart(5, '0');
  }
  return digits.match(/.{1,5}/g)?.join(' ') ?? digits;
}

// ---------------------------------------------------------------------------
// Encrypted Chat Backup PIN (PBKDF2 SHA-256 150k iters -> AES-256-GCM)
// ---------------------------------------------------------------------------

async function derivePinWrapKey(pin: string, salt: Uint8Array<ArrayBuffer>): Promise<CryptoKey> {
  const baseKey = await window.crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(pin),
    'PBKDF2',
    false,
    ['deriveKey']
  );
  return window.crypto.subtle.deriveKey(
    {
      name: 'PBKDF2',
      salt,
      iterations: PBKDF2_ITERS,
      hash: 'SHA-256',
    },
    baseKey,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt']
  );
}

export async function saveE2eePinBackup(uid: string, pin: string): Promise<void> {
  if (!db) throw new Error('Firestore not ready.');
  const identity = await getLocalE2eeIdentity(uid);
  if (!identity) throw new Error('No local encryption key found on this device.');
  const salt = window.crypto.getRandomValues(new Uint8Array(16));
  const iv = window.crypto.getRandomValues(new Uint8Array(12));
  const wrapKey = await derivePinWrapKey(pin, salt);
  const cipherBuf = await window.crypto.subtle.encrypt(
    { name: 'AES-GCM', iv },
    wrapKey,
    new TextEncoder().encode(JSON.stringify(identity.privateKeyJwk))
  );
  const vaultDoc: E2eeBackupVaultDoc = {
    wrappedPrivateKey: bytesToBase64(new Uint8Array(cipherBuf)),
    salt: bytesToBase64(salt),
    iv: bytesToBase64(iv),
    publicKeyJwk: identity.publicKeyJwk,
    keyFingerprint: identity.keyFingerprint,
    keyVersion: identity.keyVersion,
    updatedAt: Date.now(),
  };
  await setDoc(doc(db, 'users', uid, 'privateVault', 'e2eeBackup'), vaultDoc);
}

export async function restoreE2eeFromPinBackup(uid: string, pin: string): Promise<StoredIdentityRecord> {
  if (!db) throw new Error('Firestore not ready.');
  const snap = await getDoc(doc(db, 'users', uid, 'privateVault', 'e2eeBackup'));
  if (!snap.exists()) {
    throw new Error('No encrypted backup found for this account.');
  }
  const vault = snap.data() as E2eeBackupVaultDoc;
  const salt = base64ToBytes(vault.salt);
  const iv = base64ToBytes(vault.iv);
  const wrapped = base64ToBytes(vault.wrappedPrivateKey);
  const wrapKey = await derivePinWrapKey(pin, salt);
  let plainBuf: ArrayBuffer;
  try {
    plainBuf = await window.crypto.subtle.decrypt({ name: 'AES-GCM', iv }, wrapKey, wrapped);
  } catch {
    throw new Error('Incorrect backup PIN. Please try again.');
  }
  const privateKeyJwk = JSON.parse(new TextDecoder().decode(plainBuf)) as JsonWebKey;
  const restored: StoredIdentityRecord = {
    uid,
    privateKeyJwk,
    publicKeyJwk: vault.publicKeyJwk,
    keyFingerprint: vault.keyFingerprint,
    keyVersion: vault.keyVersion,
    updatedAt: Date.now(),
  };
  await persistIdentityEverywhere(restored);
  sharedKeyCache.clear();
  await updateDoc(doc(db, 'users', uid), {
    e2ee: {
      publicKeyJwk: restored.publicKeyJwk,
      keyFingerprint: restored.keyFingerprint,
      keyVersion: restored.keyVersion,
      updatedAt: restored.updatedAt,
    },
  }).catch(() => {});
  return restored;
}

export async function hasE2eeBackup(uid: string): Promise<boolean> {
  if (!db) return false;
  try {
    const snap = await getDoc(doc(db, 'users', uid, 'privateVault', 'e2eeBackup'));
    return snap.exists();
  } catch {
    return false;
  }
}
