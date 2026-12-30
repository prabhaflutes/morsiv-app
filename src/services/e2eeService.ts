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
 * - Private key storage: IndexedDB ONLY (`morsiv_e2ee_keystore`), NEVER localStorage
 * - Shared chat key: ECDH -> HKDF-SHA256 (salt = chatId, info = "morsiv-e2ee-v1") -> AES-256-GCM
 * - Backup vault: PBKDF2-SHA256 (150,000 iters, 16-byte random salt) -> AES-256-GCM
 */

const IDB_NAME = 'morsiv_e2ee_keystore';
const IDB_STORE = 'keys';
const HKDF_INFO = 'morsiv-e2ee-v1';
const PBKDF2_ITERS = 150000;

interface StoredIdentityRecord {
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
      req.onsuccess = () => resolve((req.result as StoredIdentityRecord) ?? null);
      req.onerror = () => resolve(null);
    });
  } catch {
    return null;
  }
}

async function idbPutIdentity(record: StoredIdentityRecord): Promise<void> {
  const idb = await openKeystore();
  await new Promise<void>((resolve, reject) => {
    const tx = idb.transaction(IDB_STORE, 'readwrite');
    tx.objectStore(IDB_STORE).put(record);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error('Failed to persist key in IndexedDB'));
  });
}

export async function idbDeleteIdentity(uid: string): Promise<void> {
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
  await idbPutIdentity(record);
  return record;
}

export async function getLocalE2eeIdentity(uid: string): Promise<StoredIdentityRecord | null> {
  return idbGetIdentity(uid);
}

/**
 * Ensures the signed-in user has a local ECDH identity in IndexedDB and publishes
 * ONLY the public key metadata to `users/{uid}.e2ee`.
 */
export async function ensureE2eeIdentity(
  uid: string,
  opts?: { forceNewKey?: boolean; existingPublic?: UserE2eePublic }
): Promise<{ identity: StoredIdentityRecord; needsRestorePrompt: boolean }> {
  let local = opts?.forceNewKey ? null : await idbGetIdentity(uid);

  // If user has an existing public key in Firestore & vault backup, signal restore prompt instead of silently rotating
  if (!local && !opts?.forceNewKey && opts?.existingPublic?.publicKeyJwk && db) {
    try {
      const backupSnap = await getDoc(doc(db, 'users', uid, 'privateVault', 'e2eeBackup'));
      if (backupSnap.exists()) {
        // Generate temporary check? No, return a flag so UI asks user for PIN restore
        const temp = await generateEcdhIdentity(uid, (opts.existingPublic.keyVersion ?? 1) + 1);
        return { identity: temp, needsRestorePrompt: true };
      }
    } catch {
      // Fall through to creating fresh identity
    }
  }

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

  sharedKeyCache.clear();
  return { identity: local, needsRestorePrompt: false };
}

export async function deriveChatAesKey(
  chatId: string,
  myPrivateKeyJwk: JsonWebKey,
  peerPublicKeyJwk: JsonWebKey,
  peerKeyFingerprint: string
): Promise<CryptoKey> {
  const cacheKey = `${chatId}:${peerKeyFingerprint}`;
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
    opts.peerE2ee.keyFingerprint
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
      opts.peerE2ee.keyFingerprint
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

  // Produce 60 deterministic digits (12 groups of 5)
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
  const identity = await idbGetIdentity(uid);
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
  await idbPutIdentity(restored);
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
