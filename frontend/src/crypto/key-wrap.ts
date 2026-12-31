
const VMK_LENGTH = 32;
const AES_KW_LENGTH = 32;

function isAes256KwKey(kek: CryptoKey): boolean {
  return (
    kek.algorithm.name === "AES-KW" &&
    "length" in kek.algorithm &&
    kek.algorithm.length === 256
  );
}

/**
 * Generate a random 256-bit VMK.
 * The caller is responsible for clearing the bytes when finished.
 */
export function generateVaultMasterKey(): Uint8Array {
  return crypto.getRandomValues(new Uint8Array(VMK_LENGTH));
}

/**
 * Import raw VMK bytes as a non-extractable operational HKDF key.
 */
export async function importOperationalVmk(
  rawVmk: Uint8Array,
): Promise<CryptoKey> {
  if (rawVmk.length !== VMK_LENGTH) {
    throw new Error("VMK must be 32 bytes.");
  }

  const keyBuffer = new ArrayBuffer(rawVmk.length);
  new Uint8Array(keyBuffer).set(rawVmk);

  try {
    return await crypto.subtle.importKey(
      "raw",
      keyBuffer,
      { name: "HKDF" },
      false,
      ["deriveKey", "deriveBits"],
    );
  } finally {
    new Uint8Array(keyBuffer).fill(0);
  }
}

/**
 * Import a raw 256-bit AES-KW wrapping key.
 */
export async function importWrappingKey(
  rawKey: Uint8Array,
): Promise<CryptoKey> {
  if (rawKey.length !== AES_KW_LENGTH) {
    throw new Error("AES-KW wrapping key must be 32 bytes.");
  }

  const keyBuffer = new ArrayBuffer(rawKey.length);
  new Uint8Array(keyBuffer).set(rawKey);

  try {
    return await crypto.subtle.importKey(
      "raw",
      keyBuffer,
      { name: "AES-KW" },
      false,
      ["wrapKey", "unwrapKey"],
    );
  } finally {
    new Uint8Array(keyBuffer).fill(0);
  }
}

/**
 * Wrap raw VMK bytes using AES-KW.
 * AES-GCM is only a temporary Web Crypto transport representation.
 */
export async function wrapVaultMasterKey(
  rawVmk: Uint8Array,
  kek: CryptoKey,
): Promise<ArrayBuffer> {
  if (rawVmk.length !== VMK_LENGTH) {
    throw new Error("VMK must be 32 bytes.");
  }

  if (!isAes256KwKey(kek)) {
  throw new Error("Invalid AES-256-KW wrapping key.");
}

  const keyBuffer = new ArrayBuffer(rawVmk.length);
  new Uint8Array(keyBuffer).set(rawVmk);

  try {
    const temporaryKey = await crypto.subtle.importKey(
      "raw",
      keyBuffer,
      { name: "AES-GCM" },
      true,
      ["encrypt", "decrypt"],
    );

    return await crypto.subtle.wrapKey(
      "raw",
      temporaryKey,
      kek,
      "AES-KW",
    );
  } finally {
    new Uint8Array(keyBuffer).fill(0);
  }
}

export async function unwrapVaultMasterKey(
  wrappedVmk: ArrayBuffer,
  kek: CryptoKey,
): Promise<CryptoKey> {
  if (!isAes256KwKey(kek)) {
  throw new Error("Invalid AES-256-KW wrapping key.");
}

  const temporaryKey = await crypto.subtle.unwrapKey(
    "raw",
    wrappedVmk,
    kek,
    "AES-KW",
    { name: "AES-GCM", length: 256 },
    true,
    ["encrypt", "decrypt"],
  );

  const rawVmk = new Uint8Array(
    await crypto.subtle.exportKey("raw", temporaryKey),
  );

  try {
    return await importOperationalVmk(rawVmk);
  } finally {
    rawVmk.fill(0);
  }
}