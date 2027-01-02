
const RECOVERY_SECRET_LENGTH = 32;
const RECOVERY_SECRET_ENCODED_LENGTH = 43;

/**
 * Generate a cryptographically random 256-bit recovery secret.
 *
 * The caller is responsible for clearing the returned bytes
 * when they are no longer needed.
 */
export function generateRecoverySecret(): Uint8Array {
  return crypto.getRandomValues(
    new Uint8Array(RECOVERY_SECRET_LENGTH),
  );
}

/**
 * Encode recovery-secret bytes as unpadded Base64url.
 */
export function encodeRecoverySecret(
  secret: Uint8Array,
): string {
  if (secret.length !== RECOVERY_SECRET_LENGTH) {
    throw new Error("Recovery secret must be exactly 32 bytes.");
  }

  const binary = Array.from(
    secret,
    (byte) => String.fromCharCode(byte),
  ).join("");

  return btoa(binary)
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/g, "");
}

/**
 * Decode and validate an unpadded Base64url recovery secret.
 */
export function decodeRecoverySecret(
  encoded: string,
): Uint8Array {
  if (
    typeof encoded !== "string" ||
    encoded.length !== RECOVERY_SECRET_ENCODED_LENGTH ||
    !/^[A-Za-z0-9_-]+$/.test(encoded)
  ) {
    throw new Error("Invalid recovery secret encoding.");
  }

  const base64 = encoded
    .replace(/-/g, "+")
    .replace(/_/g, "/");

  try {
    const binary = atob(base64 + "=");

    const secret = Uint8Array.from(
      binary,
      (character) => character.charCodeAt(0),
    );

    if (
      secret.length !== RECOVERY_SECRET_LENGTH ||
      encodeRecoverySecret(secret) !== encoded
    ) {
      throw new Error("Invalid recovery secret.");
    }

    return secret;
  } catch {
    throw new Error("Invalid recovery secret encoding.");
  }
}
