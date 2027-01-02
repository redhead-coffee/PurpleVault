
import {
  wrapVaultMasterKey,
  unwrapVaultMasterKey,
} from "./key-wrap.ts";

import {
  generateRecoverySalt,
  deriveRecoveryWrappingKey,
} from "./recovery-kdf.ts";

const VMK_LENGTH = 32;
const RECOVERY_SECRET_LENGTH = 32;
const RECOVERY_SALT_LENGTH = 32;
const WRAPPED_VMK_LENGTH = 40;

export interface RecoveryEnvelopeV1 {
  version: 1;
  kdf: {
    algorithm: "HKDF-SHA-256";
    salt: string;
    outputLength: 32;
  };
  wrapping: {
    algorithm: "AES-256-KW";
    wrappedVmk: string;
  };
}

/**
 * Encode bytes as canonical, unpadded Base64url.
 */
function encodeBase64Url(bytes: Uint8Array): string {
  let binary = "";

  for (const byte of bytes) {
    binary += String.fromCharCode(byte);
  }

  return btoa(binary)
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/g, "");
}

/**
 * Decode canonical, unpadded Base64url.
 */
function decodeBase64Url(
  value: string,
  expectedLength: number,
): Uint8Array {
  if (
    typeof value !== "string" ||
    !/^[A-Za-z0-9_-]+$/.test(value)
  ) {
    throw new Error("Invalid Base64url encoding.");
  }

  const base64 = value
    .replace(/-/g, "+")
    .replace(/_/g, "/");

  let binary: string;

  try {
    binary = atob(
      base64 + "=".repeat((4 - (base64.length % 4)) % 4),
    );
  } catch {
    throw new Error("Invalid Base64url encoding.");
  }

  const bytes = Uint8Array.from(
    binary,
    (character) => character.charCodeAt(0),
  );

  if (
    bytes.length !== expectedLength ||
    encodeBase64Url(bytes) !== value
  ) {
    throw new Error("Invalid Base64url data length or encoding.");
  }

  return bytes;
}

/**
 * Check whether a value is a non-array object.
 */
function isRecord(
  value: unknown,
): value is Record<string, unknown> {
  return (
    typeof value === "object" &&
    value !== null &&
    !Array.isArray(value)
  );
}

/**
 * Check whether an object contains exactly the expected keys.
 */
function hasExactKeys(
  value: Record<string, unknown>,
  expectedKeys: string[],
): boolean {
  const actualKeys = Object.keys(value);

  return (
    actualKeys.length === expectedKeys.length &&
    expectedKeys.every((key) =>
      Object.prototype.hasOwnProperty.call(value, key),
    )
  );
}

/**
 * Validate an untrusted recovery envelope.
 */
export function validateRecoveryEnvelope(
  envelope: unknown,
): asserts envelope is RecoveryEnvelopeV1 {
  if (
    !isRecord(envelope) ||
    !hasExactKeys(envelope, ["version", "kdf", "wrapping"])
  ) {
    throw new Error("Invalid recovery envelope structure.");
  }

  if (envelope.version !== 1) {
    throw new Error("Unsupported recovery envelope version.");
  }

  if (
    !isRecord(envelope.kdf) ||
    !hasExactKeys(envelope.kdf, [
      "algorithm",
      "salt",
      "outputLength",
    ])
  ) {
    throw new Error("Invalid recovery KDF parameters.");
  }

  if (
    envelope.kdf.algorithm !== "HKDF-SHA-256" ||
    envelope.kdf.outputLength !== 32
  ) {
    throw new Error("Unsupported recovery KDF configuration.");
  }

  if (
    !isRecord(envelope.wrapping) ||
    !hasExactKeys(envelope.wrapping, [
      "algorithm",
      "wrappedVmk",
    ])
  ) {
    throw new Error("Invalid recovery wrapping parameters.");
  }

  if (envelope.wrapping.algorithm !== "AES-256-KW") {
    throw new Error("Unsupported recovery wrapping algorithm.");
  }

  decodeBase64Url(
    envelope.kdf.salt as string,
    RECOVERY_SALT_LENGTH,
  );

  decodeBase64Url(
    envelope.wrapping.wrappedVmk as string,
    WRAPPED_VMK_LENGTH,
  );
}

/**
 * Create a recovery envelope for an existing VMK.
 *
 * The recovery secret is never stored in the returned envelope.
 */
export async function createRecoveryEnvelope(
  rawVmk: Uint8Array,
  recoverySecret: Uint8Array,
  vaultId: Uint8Array,
): Promise<RecoveryEnvelopeV1> {
  if (rawVmk.length !== VMK_LENGTH) {
    throw new Error("VMK must be exactly 32 bytes.");
  }

  if (recoverySecret.length !== RECOVERY_SECRET_LENGTH) {
    throw new Error("Recovery secret must be exactly 32 bytes.");
  }

  if (vaultId.length !== 16) {
    throw new Error("Vault ID must be exactly 16 bytes.");
  }

  const vmkCopy = new Uint8Array(rawVmk);
  const salt = generateRecoverySalt();

  try {
    const kek = await deriveRecoveryWrappingKey(
      recoverySecret,
      salt,
      vaultId,
    );

    const wrappedVmk = await wrapVaultMasterKey(
      vmkCopy,
      kek,
    );

    const wrappedVmkBytes = new Uint8Array(wrappedVmk);

    try {
      return {
        version: 1,
        kdf: {
          algorithm: "HKDF-SHA-256",
          salt: encodeBase64Url(salt),
          outputLength: 32,
        },
        wrapping: {
          algorithm: "AES-256-KW",
          wrappedVmk: encodeBase64Url(wrappedVmkBytes),
        },
      };
    } finally {
      wrappedVmkBytes.fill(0);
    }
  } finally {
    vmkCopy.fill(0);
    salt.fill(0);
  }
}

/**
 * Recover the operational VMK from an untrusted envelope.
 */
export async function unwrapRecoveryEnvelope(
  envelope: unknown,
  recoverySecret: Uint8Array,
  vaultId: Uint8Array,
): Promise<CryptoKey> {
  validateRecoveryEnvelope(envelope);

  if (recoverySecret.length !== RECOVERY_SECRET_LENGTH) {
    throw new Error("Recovery secret must be exactly 32 bytes.");
  }

  if (vaultId.length !== 16) {
    throw new Error("Vault ID must contain exactly 16 bytes.");
  }

  const salt = decodeBase64Url(
    envelope.kdf.salt,
    RECOVERY_SALT_LENGTH,
  );

  const wrappedVmk = decodeBase64Url(
    envelope.wrapping.wrappedVmk,
    WRAPPED_VMK_LENGTH,
  );

  const wrappedVmkBuffer = new ArrayBuffer(
    wrappedVmk.byteLength,
  );

  new Uint8Array(wrappedVmkBuffer).set(wrappedVmk);

  try {
    const kek = await deriveRecoveryWrappingKey(
      recoverySecret,
      salt,
      vaultId,
    );

    return await unwrapVaultMasterKey(
      wrappedVmkBuffer,
      kek,
    );
  } finally {
    salt.fill(0);
    wrappedVmk.fill(0);
    new Uint8Array(wrappedVmkBuffer).fill(0);
  }
}
