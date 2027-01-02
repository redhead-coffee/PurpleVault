
const RECOVERY_SECRET_LENGTH = 32;
const RECOVERY_SALT_LENGTH = 32;
const VAULT_ID_LENGTH = 16;

const RECOVERY_INFO_PREFIX = new TextEncoder().encode(
  "PURPLEVAULT:RECOVERY:V1",
);

/**
 * Generate a fresh 256-bit recovery HKDF salt.
 */
export function generateRecoverySalt(): Uint8Array {
  return crypto.getRandomValues(
    new Uint8Array(RECOVERY_SALT_LENGTH),
  );
}

/**
 * Derive a vault-specific, non-extractable AES-256-KW key
 * from a recovery secret using HKDF-SHA-256.
 *
 * vaultId must contain exactly 16 raw UUID bytes.
 */
export async function deriveRecoveryWrappingKey(
  recoverySecret: Uint8Array,
  salt: Uint8Array,
  vaultId: Uint8Array,
): Promise<CryptoKey> {
  if (recoverySecret.length !== RECOVERY_SECRET_LENGTH) {
    throw new Error("Recovery secret must be exactly 32 bytes.");
  }

  if (salt.length !== RECOVERY_SALT_LENGTH) {
    throw new Error("Recovery salt must be exactly 32 bytes.");
  }

  if (vaultId.length !== VAULT_ID_LENGTH) {
    throw new Error("Vault ID must be exactly 16 bytes.");
  }

  const secretCopy = new Uint8Array(recoverySecret);
  const saltCopy = new Uint8Array(salt);
  const vaultIdCopy = new Uint8Array(vaultId);

  const info = new Uint8Array(
    RECOVERY_INFO_PREFIX.length + 1 + VAULT_ID_LENGTH,
  );

  info.set(RECOVERY_INFO_PREFIX);
  info[RECOVERY_INFO_PREFIX.length] = 0;
  info.set(vaultIdCopy, RECOVERY_INFO_PREFIX.length + 1);

  try {
    const hkdfKey = await crypto.subtle.importKey(
      "raw",
      secretCopy,
      "HKDF",
      false,
      ["deriveKey"],
    );

    return await crypto.subtle.deriveKey(
      {
        name: "HKDF",
        hash: "SHA-256",
        salt: saltCopy,
        info,
      },
      hkdfKey,
      {
        name: "AES-KW",
        length: 256,
      },
      false,
      ["wrapKey", "unwrapKey"],
    );
  } finally {
    secretCopy.fill(0);
    saltCopy.fill(0);
    vaultIdCopy.fill(0);
    info.fill(0);
  }
}
