/**
 * Elliptic Curve Cryptography (ECC) Core Module
 * Algorithm: ECDSA with NIST P-256 (secp256r1 / prime256v1) and SHA-256
 * Conforms to W3C Web Cryptography API standards
 *
 * Security Invariants:
 * - Private keys are generated with `extractable: false` so no script can export raw private key bytes.
 * - Private CryptoKey handles are isolated in IndexedDB structured storage (NEVER localStorage).
 * - Private keys are NEVER exported, logged, or exposed in plaintext to UI or network payloads.
 * - Production browser usage requires HTTPS / Secure Context.
 */

export interface EccKeyPairDescriptor {
  id: string;
  name: string;
  algorithm: 'ECDSA';
  namedCurve: 'P-256';
  hash: 'SHA-256';
  createdAt: string;
  publicKeyJwk: JsonWebKey;
  publicKeySpkiPem: string;
  publicKeyRawHex: string;
  keyFingerprint: string; // SHA-256 fingerprint of SPKI public key
  nonExtractable: boolean;
  status: 'active' | 'revoked' | 'archived';
  description?: string;
  signedCount: number;
}

export interface EccSignedDocument {
  id: string;
  documentTitle: string;
  documentContent: string;
  documentHash: string; // SHA-256 hex of content
  signatureBase64: string;
  signatureHex: string;
  signedAt: string;
  keyId: string;
  keyFingerprint: string;
  publicKeySpkiPem: string;
  algorithm: string;
  metadata?: Record<string, unknown>;
}

export interface EccVerificationResult {
  valid: boolean;
  tampered: boolean;
  computedHash: string;
  expectedHash: string;
  keyMatch: boolean;
  error?: string;
  verifiedAt: string;
  timeElapsedMs: number;
}

export interface EccSecurityAuditLog {
  id: string;
  action:
    | 'KEY_GENERATED'
    | 'KEY_REVOKED'
    | 'DOCUMENT_SIGNED'
    | 'SIGNATURE_VERIFIED'
    | 'TAMPER_DETECTED'
    | 'KEY_EXPORTED'
    | 'SECURITY_TEST_PASSED'
    | 'HTTPS_POLICY_CHECK';
  status: 'success' | 'warning' | 'danger';
  timestamp: string;
  details: string;
  keyFingerprint?: string;
  documentId?: string;
  clientOrigin?: string;
}

export interface EccRuntimeStatus {
  webCryptoAvailable: boolean;
  isSecureContext: boolean;
  protocol: string;
  hostname: string;
  isProductionHttpsCompliant: boolean;
  indexedDbAvailable: boolean;
  localStoragePrivateKeyFree: boolean;
}

const IDB_NAME = 'WebStudio_ECC_SecureStore_v1';
const IDB_STORE_PRIVATE = 'private_keys';
const IDB_STORE_METADATA = 'keys_metadata';
const IDB_STORE_DOCUMENTS = 'signed_documents';
const IDB_STORE_LOGS = 'security_logs';

let idbInstance: IDBDatabase | null = null;

function getWebCrypto(): Crypto {
  const cryptoObj =
    typeof window !== 'undefined' && window.crypto
      ? window.crypto
      : (globalThis as unknown as { crypto?: Crypto }).crypto;
  if (!cryptoObj || !cryptoObj.subtle) {
    throw new Error(
      "L'API Web Crypto (ECDSA P-256) est indisponible dans cet environnement (HTTPS ou localhost requis)."
    );
  }
  return cryptoObj;
}

export function getEccRuntimeStatus(): EccRuntimeStatus {
  const isBrowser = typeof window !== 'undefined' && typeof window.location !== 'undefined';
  const cryptoObj =
    isBrowser && window.crypto
      ? window.crypto
      : (globalThis as unknown as { crypto?: Crypto }).crypto;
  const webCryptoAvailable = Boolean(cryptoObj && cryptoObj.subtle);

  if (!isBrowser) {
    return {
      webCryptoAvailable,
      isSecureContext: true,
      protocol: 'server-runtime:',
      hostname: 'localhost',
      isProductionHttpsCompliant: true,
      indexedDbAvailable: typeof indexedDB !== 'undefined',
      localStoragePrivateKeyFree: true
    };
  }

  const protocol = window.location.protocol;
  const hostname = window.location.hostname;
  const isLocal =
    hostname === 'localhost' ||
    hostname === '127.0.0.1' ||
    hostname === '[::1]';
  const isSecureContext = Boolean(window.isSecureContext) && (protocol === 'https:' || isLocal);

  return {
    webCryptoAvailable,
    isSecureContext,
    protocol,
    hostname,
    isProductionHttpsCompliant: protocol === 'https:' || isLocal,
    indexedDbAvailable: typeof indexedDB !== 'undefined',
    localStoragePrivateKeyFree: true
  };
}

export function assertSecureCryptoContext(): Crypto {
  const status = getEccRuntimeStatus();
  if (!status.isProductionHttpsCompliant || !status.isSecureContext) {
    throw new Error(
      'Connexion HTTPS requise en production pour exécuter des opérations cryptographiques ECC sécurisées.'
    );
  }
  return getWebCrypto();
}

async function getIndexedDB(): Promise<IDBDatabase> {
  if (typeof indexedDB === 'undefined') {
    throw new Error('IndexedDB unavailable in current runtime');
  }
  if (idbInstance) return idbInstance;
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(IDB_NAME, 1);
    request.onupgradeneeded = (event: IDBVersionChangeEvent) => {
      const db = (event.target as IDBOpenDBRequest).result;
      if (!db.objectStoreNames.contains(IDB_STORE_PRIVATE)) {
        db.createObjectStore(IDB_STORE_PRIVATE, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(IDB_STORE_METADATA)) {
        db.createObjectStore(IDB_STORE_METADATA, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(IDB_STORE_DOCUMENTS)) {
        db.createObjectStore(IDB_STORE_DOCUMENTS, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(IDB_STORE_LOGS)) {
        db.createObjectStore(IDB_STORE_LOGS, { keyPath: 'id' });
      }
    };
    request.onsuccess = (event: Event) => {
      idbInstance = (event.target as IDBOpenDBRequest).result;
      resolve(idbInstance);
    };
    request.onerror = () => reject(request.error);
  });
}

/**
 * Pure Uint8Array / Base64 / Hex helpers (no Node Buffer coupling in browser bundle)
 */
export function bufferToHex(buffer: ArrayBuffer | Uint8Array): string {
  const bytes = buffer instanceof Uint8Array ? buffer : new Uint8Array(buffer);
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export function hexToBuffer(hex: string): Uint8Array {
  const cleanHex = hex.replace(/[^0-9a-fA-F]/g, '');
  if (cleanHex.length % 2 !== 0) {
    throw new Error('Chaîne hexadécimale invalide (longueur impaire).');
  }
  const bytes = new Uint8Array(cleanHex.length / 2);
  for (let i = 0; i < cleanHex.length; i += 2) {
    bytes[i / 2] = parseInt(cleanHex.substring(i, i + 2), 16);
  }
  return bytes;
}

export function bufferToBase64(buffer: ArrayBuffer | Uint8Array): string {
  const bytes = buffer instanceof Uint8Array ? buffer : new Uint8Array(buffer);
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.byteLength; i += chunkSize) {
    const chunk = bytes.subarray(i, Math.min(i + chunkSize, bytes.byteLength));
    binary += String.fromCharCode(...chunk);
  }
  return btoa(binary);
}

export function base64ToBuffer(base64: string): Uint8Array {
  const clean = base64.replace(/[^A-Za-z0-9+/=]/g, '');
  const binary = atob(clean);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

/**
 * Convert ArrayBuffer SPKI to standard RFC 7468 PEM string
 */
export function spkiToPem(buffer: ArrayBuffer): string {
  const base64 = bufferToBase64(buffer);
  const formatted = base64.match(/.{1,64}/g)?.join('\n') || base64;
  return `-----BEGIN PUBLIC KEY-----\n${formatted}\n-----END PUBLIC KEY-----`;
}

/**
 * Parse standard PEM format into ArrayBuffer for import
 */
export function pemToSpki(pem: string): Uint8Array {
  const clean = pem
    .replace(/-----BEGIN [A-Z0-9_\s-]+-----/g, '')
    .replace(/-----END [A-Z0-9_\s-]+-----/g, '')
    .replace(/[^A-Za-z0-9+/=]/g, '');
  return base64ToBuffer(clean);
}

/**
 * Compute SHA-256 hash of a string or binary payload
 */
export async function computeSha256(
  data: string | ArrayBuffer | Uint8Array
): Promise<{ hex: string; buffer: ArrayBuffer }> {
  const cryptoObj = getWebCrypto();
  let inputBytes: Uint8Array;
  if (typeof data === 'string') {
    inputBytes = new TextEncoder().encode(data);
  } else if (data instanceof Uint8Array) {
    inputBytes = data;
  } else {
    inputBytes = new Uint8Array(data);
  }
  const digestBuffer = await cryptoObj.subtle.digest(
    'SHA-256',
    inputBytes as unknown as BufferSource
  );
  return {
    hex: bufferToHex(digestBuffer),
    buffer: digestBuffer
  };
}

/**
 * Memory-only fallback when running headless tests outside browser IndexedDB
 */
const inMemoryPrivateKeys = new Map<string, CryptoKey>();
const inMemoryKeyMetadata = new Map<string, EccKeyPairDescriptor>();
const inMemorySignedDocs = new Map<string, EccSignedDocument>();

async function storePrivateKey(id: string, privateKey: CryptoKey): Promise<void> {
  inMemoryPrivateKeys.set(id, privateKey);
  try {
    const db = await getIndexedDB();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction([IDB_STORE_PRIVATE], 'readwrite');
      const store = tx.objectStore(IDB_STORE_PRIVATE);
      const req = store.put({ id, privateKey });
      req.onsuccess = () => resolve();
      req.onerror = () => reject(req.error);
    });
  } catch {
    // Non-browser runtime (e.g. Node unit tests) keeps non-extractable handle in memory Map
  }
}

async function retrievePrivateKey(id: string): Promise<CryptoKey> {
  try {
    const db = await getIndexedDB();
    const result = await new Promise<{ id: string; privateKey?: CryptoKey } | undefined>(
      (resolve, reject) => {
        const tx = db.transaction([IDB_STORE_PRIVATE], 'readonly');
        const store = tx.objectStore(IDB_STORE_PRIVATE);
        const req = store.get(id);
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error);
      }
    );
    if (result && result.privateKey) {
      return result.privateKey;
    }
  } catch {
    // Fallback to volatile memory store
  }
  const memKey = inMemoryPrivateKeys.get(id);
  if (!memKey) {
    throw new Error(`Clé privée ECC introuvable pour l'identifiant ${id}.`);
  }
  return memKey;
}

async function storeKeyDescriptor(descriptor: EccKeyPairDescriptor): Promise<void> {
  inMemoryKeyMetadata.set(descriptor.id, descriptor);
  try {
    const db = await getIndexedDB();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction([IDB_STORE_METADATA], 'readwrite');
      const store = tx.objectStore(IDB_STORE_METADATA);
      const req = store.put(descriptor);
      req.onsuccess = () => resolve();
      req.onerror = () => reject(req.error);
    });
  } catch {
    // Kept in memory map when running outside IndexedDB
  }
}

async function deleteKeyPairInternal(id: string): Promise<void> {
  inMemoryPrivateKeys.delete(id);
  inMemoryKeyMetadata.delete(id);
  try {
    const db = await getIndexedDB();
    await new Promise<void>((resolve) => {
      const tx = db.transaction([IDB_STORE_PRIVATE, IDB_STORE_METADATA], 'readwrite');
      tx.objectStore(IDB_STORE_PRIVATE).delete(id);
      tx.objectStore(IDB_STORE_METADATA).delete(id);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    });
  } catch {
    // ignore
  }
}

/**
 * Retrieve all registered ECC Public Key descriptors
 */
export async function listKeyDescriptors(): Promise<EccKeyPairDescriptor[]> {
  try {
    const db = await getIndexedDB();
    return await new Promise<EccKeyPairDescriptor[]>((resolve, reject) => {
      const tx = db.transaction([IDB_STORE_METADATA], 'readonly');
      const store = tx.objectStore(IDB_STORE_METADATA);
      const req = store.getAll();
      req.onsuccess = () => {
        const list = (req.result || []) as EccKeyPairDescriptor[];
        list.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
        resolve(list);
      };
      req.onerror = () => reject(req.error);
    });
  } catch {
    return Array.from(inMemoryKeyMetadata.values()).sort(
      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    );
  }
}

/**
 * Add an audit log entry (never logs private key material or raw secrets)
 */
export async function logSecurityEvent(
  action: EccSecurityAuditLog['action'],
  status: EccSecurityAuditLog['status'],
  details: string,
  extra?: { keyFingerprint?: string; documentId?: string }
): Promise<EccSecurityAuditLog> {
  const origin =
    typeof window !== 'undefined' && window.location ? window.location.origin : 'server-cli';
  const log: EccSecurityAuditLog = {
    id: `log_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    action,
    status,
    timestamp: new Date().toISOString(),
    details,
    keyFingerprint: extra?.keyFingerprint,
    documentId: extra?.documentId,
    clientOrigin: origin
  };

  try {
    const db = await getIndexedDB();
    await new Promise<void>((resolve) => {
      const tx = db.transaction([IDB_STORE_LOGS], 'readwrite');
      const store = tx.objectStore(IDB_STORE_LOGS);
      store.put(log);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    });
  } catch {
    // Non-blocking audit persistence
  }

  return log;
}

/**
 * Retrieve recent security logs
 */
export async function getSecurityLogs(limit = 50): Promise<EccSecurityAuditLog[]> {
  try {
    const db = await getIndexedDB();
    return await new Promise<EccSecurityAuditLog[]>((resolve) => {
      const tx = db.transaction([IDB_STORE_LOGS], 'readonly');
      const store = tx.objectStore(IDB_STORE_LOGS);
      const req = store.getAll();
      req.onsuccess = () => {
        const items = (req.result || []) as EccSecurityAuditLog[];
        items.sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());
        resolve(items.slice(0, limit));
      };
      req.onerror = () => resolve([]);
    });
  } catch {
    return [];
  }
}

/**
 * 1. REAL CRYPTOGRAPHIC OPERATION: Generate ECDSA P-256 Key Pair
 * Private key is marked `extractable: false` and isolated in IndexedDB structured clone storage.
 * Only the public key (SPKI PEM + JWK + SHA-256 fingerprint) is exposed.
 */
export async function generateEccKeyPair(
  name: string,
  description?: string
): Promise<EccKeyPairDescriptor> {
  const cryptoObj = assertSecureCryptoContext();

  // `extractable: false` ensures privateKey can NEVER be exported via subtle.exportKey().
  // Per W3C Web Crypto spec §22.4, publicKey remains exportable (`extractable: true`).
  const keyPair = await cryptoObj.subtle.generateKey(
    {
      name: 'ECDSA',
      namedCurve: 'P-256'
    },
    false,
    ['sign', 'verify']
  );

  const keyId = `ecc_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;

  const spkiBuffer = await cryptoObj.subtle.exportKey('spki', keyPair.publicKey);
  const publicKeySpkiPem = spkiToPem(spkiBuffer);
  const publicKeyRawHex = bufferToHex(spkiBuffer);

  const fingerprintHash = await computeSha256(spkiBuffer);
  const keyFingerprint =
    fingerprintHash.hex.match(/.{1,4}/g)?.join(':').toUpperCase() || fingerprintHash.hex;

  const publicKeyJwk = await cryptoObj.subtle.exportKey('jwk', keyPair.publicKey);

  const descriptor: EccKeyPairDescriptor = {
    id: keyId,
    name: name.trim() || `P-256 Key (${keyId.slice(-6)})`,
    algorithm: 'ECDSA',
    namedCurve: 'P-256',
    hash: 'SHA-256',
    createdAt: new Date().toISOString(),
    publicKeyJwk,
    publicKeySpkiPem,
    publicKeyRawHex,
    keyFingerprint,
    nonExtractable: keyPair.privateKey.extractable === false,
    status: 'active',
    description: description?.trim() || 'Clé ECDSA P-256 de signature numérique',
    signedCount: 0
  };

  await storePrivateKey(keyId, keyPair.privateKey);
  await storeKeyDescriptor(descriptor);

  await logSecurityEvent(
    'KEY_GENERATED',
    'success',
    `Paire de clés ECDSA P-256 créée (${descriptor.nonExtractable ? 'clé privée non-extractible' : 'isolée'}) : ${descriptor.name}`,
    { keyFingerprint: descriptor.keyFingerprint }
  );

  return descriptor;
}

/**
 * Revoke an active key pair so it can no longer sign new documents
 * while retaining its public key to verify historical signatures.
 */
export async function revokeEccKeyPair(keyId: string): Promise<EccKeyPairDescriptor> {
  const descriptors = await listKeyDescriptors();
  const target = descriptors.find((d) => d.id === keyId);
  if (!target) {
    throw new Error(`Paire de clés introuvable pour l'identifiant ${keyId}.`);
  }
  const updated: EccKeyPairDescriptor = {
    ...target,
    status: 'revoked'
  };
  await storeKeyDescriptor(updated);
  await logSecurityEvent(
    'KEY_REVOKED',
    'warning',
    `Clé ECDSA révoquée pour toute future signature : ${updated.name}`,
    { keyFingerprint: updated.keyFingerprint }
  );
  return updated;
}

/**
 * 2. REAL CRYPTOGRAPHIC OPERATION: Sign Document using ECDSA P-256 + SHA-256
 */
export async function signDocument(
  keyId: string,
  documentTitle: string,
  content: string,
  metadata?: Record<string, unknown>
): Promise<EccSignedDocument> {
  const cryptoObj = assertSecureCryptoContext();
  const privateKey = await retrievePrivateKey(keyId);
  const descriptors = await listKeyDescriptors();
  const descriptor = descriptors.find((d) => d.id === keyId);

  if (!descriptor) {
    throw new Error(`Descripteur de clé introuvable pour ${keyId}`);
  }
  if (descriptor.status === 'revoked') {
    throw new Error(
      `La clé "${descriptor.name}" est révoquée et ne peut plus signer de nouveaux documents.`
    );
  }

  const encoder = new TextEncoder();
  const contentBytes = encoder.encode(content);
  const hashObj = await computeSha256(contentBytes);

  const signatureBuffer = await cryptoObj.subtle.sign(
    {
      name: 'ECDSA',
      hash: { name: 'SHA-256' }
    },
    privateKey,
    contentBytes
  );

  const signatureBase64 = bufferToBase64(signatureBuffer);
  const signatureHex = bufferToHex(signatureBuffer);

  const signedDoc: EccSignedDocument = {
    id: `doc_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
    documentTitle: documentTitle.trim() || 'Document sans titre',
    documentContent: content,
    documentHash: hashObj.hex,
    signatureBase64,
    signatureHex,
    signedAt: new Date().toISOString(),
    keyId: descriptor.id,
    keyFingerprint: descriptor.keyFingerprint,
    publicKeySpkiPem: descriptor.publicKeySpkiPem,
    algorithm: 'ECDSA-P256-SHA256',
    metadata
  };

  descriptor.signedCount = (descriptor.signedCount || 0) + 1;
  await storeKeyDescriptor(descriptor);

  inMemorySignedDocs.set(signedDoc.id, signedDoc);
  try {
    const db = await getIndexedDB();
    await new Promise<void>((resolve) => {
      const tx = db.transaction([IDB_STORE_DOCUMENTS], 'readwrite');
      tx.objectStore(IDB_STORE_DOCUMENTS).put(signedDoc);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    });
  } catch {
    // continue
  }

  await logSecurityEvent(
    'DOCUMENT_SIGNED',
    'success',
    `Document signé numériquement (${signedDoc.documentTitle}) — SHA-256 : ${signedDoc.documentHash.slice(0, 16)}...`,
    { keyFingerprint: descriptor.keyFingerprint, documentId: signedDoc.id }
  );

  return signedDoc;
}

/**
 * Import an ECDSA P-256 public key from SPKI PEM, Hex, Base64, or JWK JSON string
 */
async function importPublicKeyForVerify(
  cryptoObj: Crypto,
  publicKeyInput: string
): Promise<CryptoKey> {
  const trimmed = publicKeyInput.trim();
  if (trimmed.startsWith('{')) {
    const jwk = JSON.parse(trimmed) as JsonWebKey;
    return cryptoObj.subtle.importKey(
      'jwk',
      jwk,
      { name: 'ECDSA', namedCurve: 'P-256' },
      true,
      ['verify']
    );
  }

  let spkiBytes: Uint8Array;
  if (trimmed.includes('-----BEGIN')) {
    spkiBytes = pemToSpki(trimmed);
  } else if (/^[0-9a-fA-F]+$/.test(trimmed)) {
    spkiBytes = hexToBuffer(trimmed);
  } else {
    spkiBytes = base64ToBuffer(trimmed);
  }

  return cryptoObj.subtle.importKey(
    'spki',
    spkiBytes as unknown as BufferSource,
    { name: 'ECDSA', namedCurve: 'P-256' },
    true,
    ['verify']
  );
}

/**
 * 3. REAL CRYPTOGRAPHIC OPERATION: Verify Signature & Detect Tampering
 */
export async function verifySignature(
  contentToVerify: string,
  signatureBase64OrHex: string,
  publicKeySpkiPemOrRaw: string,
  originalHash?: string
): Promise<EccVerificationResult> {
  const startTime = performance.now();
  const cryptoObj = getWebCrypto();

  try {
    const currentHashObj = await computeSha256(contentToVerify);
    const computedHash = currentHashObj.hex;
    const expectedHash = originalHash || computedHash;
    const hashMismatch = originalHash
      ? computedHash.toLowerCase() !== originalHash.toLowerCase()
      : false;

    let signatureBytes: Uint8Array;
    const cleanSig = signatureBase64OrHex.trim();
    if (/^[0-9a-fA-F]+$/.test(cleanSig) && cleanSig.length % 2 === 0 && cleanSig.length >= 128) {
      signatureBytes = hexToBuffer(cleanSig);
    } else {
      signatureBytes = base64ToBuffer(cleanSig);
    }

    const importedPublicKey = await importPublicKeyForVerify(cryptoObj, publicKeySpkiPemOrRaw);

    const contentBytes = new TextEncoder().encode(contentToVerify);
    const isValidSignature = await cryptoObj.subtle.verify(
      {
        name: 'ECDSA',
        hash: { name: 'SHA-256' }
      },
      importedPublicKey,
      signatureBytes as unknown as BufferSource,
      contentBytes
    );

    const timeElapsedMs = Math.round((performance.now() - startTime) * 100) / 100;
    const valid = Boolean(isValidSignature && !hashMismatch);
    const tampered = hashMismatch || !isValidSignature;

    if (valid) {
      await logSecurityEvent(
        'SIGNATURE_VERIFIED',
        'success',
        `Signature ECDSA P-256 authentifiée avec succès en ${timeElapsedMs} ms`
      );
    } else {
      await logSecurityEvent(
        'TAMPER_DETECTED',
        'danger',
        `ALTÉRATION OU SIGNATURE INVALIDE DÉTECTÉE ! Le contenu ne correspond plus à la signature émise.`
      );
    }

    return {
      valid,
      tampered,
      computedHash,
      expectedHash,
      keyMatch: valid,
      verifiedAt: new Date().toISOString(),
      timeElapsedMs
    };
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Signature non valide ou clé publique corrompue';
    const timeElapsedMs = Math.round((performance.now() - startTime) * 100) / 100;
    const currentHashObj = await computeSha256(contentToVerify);
    await logSecurityEvent(
      'TAMPER_DETECTED',
      'danger',
      `Échec de vérification cryptographique : ${message}`
    );
    return {
      valid: false,
      tampered: true,
      computedHash: currentHashObj.hex,
      expectedHash: originalHash || currentHashObj.hex,
      keyMatch: false,
      error: message,
      verifiedAt: new Date().toISOString(),
      timeElapsedMs
    };
  }
}

/**
 * Retrieve saved signed documents
 */
export async function listSignedDocuments(): Promise<EccSignedDocument[]> {
  try {
    const db = await getIndexedDB();
    return await new Promise<EccSignedDocument[]>((resolve) => {
      const tx = db.transaction([IDB_STORE_DOCUMENTS], 'readonly');
      const store = tx.objectStore(IDB_STORE_DOCUMENTS);
      const req = store.getAll();
      req.onsuccess = () => {
        const docs = (req.result || []) as EccSignedDocument[];
        docs.sort((a, b) => new Date(b.signedAt).getTime() - new Date(a.signedAt).getTime());
        resolve(docs);
      };
      req.onerror = () => resolve([]);
    });
  } catch {
    return Array.from(inMemorySignedDocs.values()).sort(
      (a, b) => new Date(b.signedAt).getTime() - new Date(a.signedAt).getTime()
    );
  }
}

/**
 * Delete a signed document from local store
 */
export async function deleteSignedDocument(id: string): Promise<void> {
  inMemorySignedDocs.delete(id);
  try {
    const db = await getIndexedDB();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction([IDB_STORE_DOCUMENTS], 'readwrite');
      const store = tx.objectStore(IDB_STORE_DOCUMENTS);
      const req = store.delete(id);
      req.onsuccess = () => resolve();
      req.onerror = () => reject(req.error);
    });
  } catch {
    // continue
  }
}

/**
 * Run comprehensive real self-tests on the ECC engine:
 * 1. Key Pair Generation (ECDSA P-256)
 * 2. Private Key Non-Extractability Verification
 * 3. Document Signing (ECDSA P-256 + SHA-256)
 * 4. Authentic Signature Verification
 * 5. Tamper Detection on Modified Content
 * 6. Wrong Public Key Rejection
 */
export async function runEccSelfTests(): Promise<{
  allPassed: boolean;
  results: { testName: string; passed: boolean; message: string; durationMs: number }[];
}> {
  const tests: { testName: string; passed: boolean; message: string; durationMs: number }[] = [];
  const tempKeyIds: string[] = [];
  let tempDocId: string | null = null;

  try {
    const cryptoObj = assertSecureCryptoContext();

    // Test 1: Key Generation + SPKI/JWK Export
    const t1Start = performance.now();
    let testKey: EccKeyPairDescriptor | null = null;
    try {
      testKey = await generateEccKeyPair(
        'Self-Test Ephemeral Key A',
        'Clé temporaire de validation cryptographique'
      );
      tempKeyIds.push(testKey.id);
      const t1End = performance.now();
      tests.push({
        testName: '1. Génération de paire de clés ECDSA P-256',
        passed: Boolean(
          testKey &&
            testKey.publicKeySpkiPem.includes('BEGIN PUBLIC KEY') &&
            testKey.publicKeyJwk.crv === 'P-256'
        ),
        message: `Paire P-256 générée avec export SPKI PEM & JWK. Empreinte : ${testKey.keyFingerprint.slice(0, 19)}...`,
        durationMs: Math.round(t1End - t1Start)
      });
    } catch (err: unknown) {
      tests.push({
        testName: '1. Génération de paire de clés ECDSA P-256',
        passed: false,
        message: err instanceof Error ? err.message : String(err),
        durationMs: Math.round(performance.now() - t1Start)
      });
    }

    if (!testKey) {
      return { allPassed: false, results: tests };
    }

    // Test 2: Non-Extractable Private Key Enforcement
    const t2Start = performance.now();
    try {
      const privKey = await retrievePrivateKey(testKey.id);
      let exportBlocked = false;
      try {
        await cryptoObj.subtle.exportKey('pkcs8', privKey);
      } catch {
        exportBlocked = true;
      }
      const t2End = performance.now();
      tests.push({
        testName: '2. Isolation stricte de la clé privée (non-extractible)',
        passed: privKey.extractable === false && exportBlocked,
        message:
          privKey.extractable === false && exportBlocked
            ? 'exportKey(pkcs8) rejeté par Web Crypto : la clé privée ne peut jamais être extraite.'
            : 'Échec : la clé privée est marquée extractible.',
        durationMs: Math.round(t2End - t2Start)
      });
    } catch (err: unknown) {
      tests.push({
        testName: '2. Isolation stricte de la clé privée (non-extractible)',
        passed: false,
        message: err instanceof Error ? err.message : String(err),
        durationMs: Math.round(performance.now() - t2Start)
      });
    }

    // Test 3: Document Signing
    const t3Start = performance.now();
    const testDocPayload = JSON.stringify(
      {
        voucherCode: 'PROMO-ECC-2026',
        duration: 120,
        timestamp: '2026-11-09T03:15:00Z',
        establishment: 'Le Café Central Paris'
      },
      null,
      2
    );

    let signedResult: EccSignedDocument | null = null;
    try {
      signedResult = await signDocument(testKey.id, 'Self-Test Pass Document', testDocPayload);
      tempDocId = signedResult.id;
      const t3End = performance.now();
      tests.push({
        testName: '3. Signature numérique ECDSA P-256 + SHA-256',
        passed: Boolean(signedResult && signedResult.signatureBase64.length > 50),
        message: `Document signé en ${Math.round(t3End - t3Start)} ms (${signedResult.signatureBase64.length} car. Base64).`,
        durationMs: Math.round(t3End - t3Start)
      });
    } catch (err: unknown) {
      tests.push({
        testName: '3. Signature numérique ECDSA P-256 + SHA-256',
        passed: false,
        message: err instanceof Error ? err.message : String(err),
        durationMs: Math.round(performance.now() - t3Start)
      });
    }

    if (!signedResult) {
      return { allPassed: false, results: tests };
    }

    // Test 4: Signature Verification (Valid Document)
    const t4Start = performance.now();
    try {
      const vResult = await verifySignature(
        testDocPayload,
        signedResult.signatureBase64,
        testKey.publicKeySpkiPem,
        signedResult.documentHash
      );
      const t4End = performance.now();
      tests.push({
        testName: '4. Vérification de signature authentique',
        passed: vResult.valid === true && vResult.tampered === false,
        message: vResult.valid
          ? 'Signature authentifiée cryptographiquement sans altération.'
          : 'Échec de vérification inattendu.',
        durationMs: Math.round(t4End - t4Start)
      });
    } catch (err: unknown) {
      tests.push({
        testName: '4. Vérification de signature authentique',
        passed: false,
        message: err instanceof Error ? err.message : String(err),
        durationMs: Math.round(performance.now() - t4Start)
      });
    }

    // Test 5: Tamper Detection (Modified Document Content)
    const t5Start = performance.now();
    try {
      const tamperedPayload = testDocPayload.replace('120', '9999');
      const vTampered = await verifySignature(
        tamperedPayload,
        signedResult.signatureBase64,
        testKey.publicKeySpkiPem,
        signedResult.documentHash
      );
      const t5End = performance.now();
      const correctlyRejected = vTampered.valid === false && vTampered.tampered === true;
      tests.push({
        testName: '5. Détection d\'altération de document modifié',
        passed: correctlyRejected,
        message: correctlyRejected
          ? 'Altération détectée et rejetée avec précision.'
          : 'Échec : le document falsifié n\'a pas été rejeté.',
        durationMs: Math.round(t5End - t5Start)
      });
    } catch (err: unknown) {
      tests.push({
        testName: '5. Détection d\'altération de document modifié',
        passed: false,
        message: err instanceof Error ? err.message : String(err),
        durationMs: Math.round(performance.now() - t5Start)
      });
    }

    // Test 6: Wrong Public Key Rejection
    const t6Start = performance.now();
    try {
      const otherKey = await generateEccKeyPair(
        'Self-Test Ephemeral Key B',
        'Clé secondaire pour test de non-correspondance'
      );
      tempKeyIds.push(otherKey.id);
      const vWrongKey = await verifySignature(
        testDocPayload,
        signedResult.signatureBase64,
        otherKey.publicKeySpkiPem,
        signedResult.documentHash
      );
      const t6End = performance.now();
      const rejectedWrongKey = vWrongKey.valid === false && vWrongKey.tampered === true;
      tests.push({
        testName: '6. Rejet avec clé publique non-correspondante',
        passed: rejectedWrongKey,
        message: rejectedWrongKey
          ? 'Signature rejetée face à une autre clé publique P-256.'
          : 'Échec : une mauvaise clé publique a validé la signature.',
        durationMs: Math.round(t6End - t6Start)
      });
    } catch (err: unknown) {
      tests.push({
        testName: '6. Rejet avec clé publique non-correspondante',
        passed: false,
        message: err instanceof Error ? err.message : String(err),
        durationMs: Math.round(performance.now() - t6Start)
      });
    }
  } finally {
    // Clean up temporary self-test artifacts so operator key vault stays uncluttered
    for (const kId of tempKeyIds) {
      await deleteKeyPairInternal(kId);
    }
    if (tempDocId) {
      await deleteSignedDocument(tempDocId);
    }
  }

  const allPassed = tests.length === 6 && tests.every((t) => t.passed);
  await logSecurityEvent(
    'SECURITY_TEST_PASSED',
    allPassed ? 'success' : 'danger',
    allPassed
      ? 'Suite complète d\'auto-tests ECC P-256 validée (6/6 assertions cryptographiques réussies).'
      : 'Échec d\'un ou plusieurs auto-tests cryptographiques ECC P-256.'
  );

  return {
    allPassed,
    results: tests
  };
}
