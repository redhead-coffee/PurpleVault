
import test from "node:test";
import assert from "node:assert/strict";

import {
  createRecoveryEnvelope,
  unwrapRecoveryEnvelope,
  validateRecoveryEnvelope,
} from "../recovery-envelope.ts";

import {
  importOperationalVmk,
} from "../key-wrap.ts";

const createInputs = () => ({
  vmk: new Uint8Array(32).fill(11),
  recoverySecret: new Uint8Array(32).fill(42),
  vaultId: new Uint8Array(16).fill(9),
});

const cloneEnvelope = (envelope) =>
  structuredClone(envelope);

async function deriveComparisonBits(key) {
  const salt = new Uint8Array(16).fill(7);
  const info = new TextEncoder().encode(
    "purplevault-recovery-test",
  );

  return new Uint8Array(
    await crypto.subtle.deriveBits(
      {
        name: "HKDF",
        hash: "SHA-256",
        salt,
        info,
      },
      key,
      256,
    ),
  );
}

test("creates a valid version 1 recovery envelope", async () => {
  const { vmk, recoverySecret, vaultId } = createInputs();

  try {
    const envelope = await createRecoveryEnvelope(
      vmk,
      recoverySecret,
      vaultId,
    );

    validateRecoveryEnvelope(envelope);

    assert.equal(envelope.version, 1);
    assert.equal(envelope.kdf.algorithm, "HKDF-SHA-256");
    assert.equal(envelope.kdf.outputLength, 32);
    assert.equal(envelope.wrapping.algorithm, "AES-256-KW");

    assert.equal(
      Buffer.from(envelope.kdf.salt, "base64url").length,
      32,
    );

    assert.equal(
      Buffer.from(envelope.wrapping.wrappedVmk, "base64url").length,
      40,
    );
  } finally {
    vmk.fill(0);
    recoverySecret.fill(0);
    vaultId.fill(0);
  }
});

test("generates a fresh recovery salt for each envelope", async () => {
  const { vmk, recoverySecret, vaultId } = createInputs();

  try {
    const first = await createRecoveryEnvelope(
      vmk,
      recoverySecret,
      vaultId,
    );

    const second = await createRecoveryEnvelope(
      vmk,
      recoverySecret,
      vaultId,
    );

    assert.notEqual(first.kdf.salt, second.kdf.salt);
  } finally {
    vmk.fill(0);
    recoverySecret.fill(0);
    vaultId.fill(0);
  }
});

test("does not include the recovery secret in the envelope", async () => {
  const { vmk, recoverySecret, vaultId } = createInputs();

  try {
    const envelope = await createRecoveryEnvelope(
      vmk,
      recoverySecret,
      vaultId,
    );

    const serialized = JSON.stringify(envelope);
    const encodedSecret = Buffer.from(recoverySecret).toString(
      "base64url",
    );

    assert.equal(
      Object.prototype.hasOwnProperty.call(
        envelope,
        "recoverySecret",
      ),
      false,
    );

    assert.equal(serialized.includes(encodedSecret), false);
  } finally {
    vmk.fill(0);
    recoverySecret.fill(0);
    vaultId.fill(0);
  }
});

test("recovers the original operational VMK", async () => {
  const { vmk, recoverySecret, vaultId } = createInputs();

  try {
    const envelope = await createRecoveryEnvelope(
      vmk,
      recoverySecret,
      vaultId,
    );

    const recoveredVmk = await unwrapRecoveryEnvelope(
      envelope,
      recoverySecret,
      vaultId,
    );

    const originalVmk = await importOperationalVmk(vmk);

    assert.equal(recoveredVmk.algorithm.name, "HKDF");
    assert.equal(recoveredVmk.extractable, false);

    assert.deepEqual(
      recoveredVmk.usages,
      ["deriveKey", "deriveBits"],
    );

        const originalBits = await deriveComparisonBits(originalVmk);
    const recoveredBits = await deriveComparisonBits(recoveredVmk);

    try {
      assert.deepEqual(recoveredBits, originalBits);
    } finally {
      originalBits.fill(0);
      recoveredBits.fill(0);
    }
  } finally {
    vmk.fill(0);
    recoverySecret.fill(0);
    vaultId.fill(0);
  }
});

test("rejects an incorrect recovery secret", async () => {
  const { vmk, recoverySecret, vaultId } = createInputs();
  const wrongSecret = new Uint8Array(32).fill(99);

  try {
    const envelope = await createRecoveryEnvelope(
      vmk,
      recoverySecret,
      vaultId,
    );

    await assert.rejects(
      unwrapRecoveryEnvelope(
        envelope,
        wrongSecret,
        vaultId,
      ),
    );
  } finally {
    vmk.fill(0);
    recoverySecret.fill(0);
    wrongSecret.fill(0);
    vaultId.fill(0);
  }
});

test("rejects an incorrect vault ID", async () => {
  const { vmk, recoverySecret, vaultId } = createInputs();
  const wrongVaultId = new Uint8Array(16).fill(8);

  try {
    const envelope = await createRecoveryEnvelope(
      vmk,
      recoverySecret,
      vaultId,
    );

    await assert.rejects(
      unwrapRecoveryEnvelope(
        envelope,
        recoverySecret,
        wrongVaultId,
      ),
    );
  } finally {
    vmk.fill(0);
    recoverySecret.fill(0);
    vaultId.fill(0);
    wrongVaultId.fill(0);
  }
});

test("rejects a modified wrapped VMK", async () => {
  const { vmk, recoverySecret, vaultId } = createInputs();

  try {
    const envelope = await createRecoveryEnvelope(
      vmk,
      recoverySecret,
      vaultId,
    );

    const modified = cloneEnvelope(envelope);
    const bytes = Buffer.from(
      modified.wrapping.wrappedVmk,
      "base64url",
    );

    bytes[10] ^= 0x01;

    modified.wrapping.wrappedVmk = bytes.toString("base64url");

    await assert.rejects(
      unwrapRecoveryEnvelope(
        modified,
        recoverySecret,
        vaultId,
      ),
    );
  } finally {
    vmk.fill(0);
    recoverySecret.fill(0);
    vaultId.fill(0);
  }
});

test("rejects a modified recovery salt", async () => {
  const { vmk, recoverySecret, vaultId } = createInputs();

  try {
    const envelope = await createRecoveryEnvelope(
      vmk,
      recoverySecret,
      vaultId,
    );

    const modified = cloneEnvelope(envelope);
    const bytes = Buffer.from(
      modified.kdf.salt,
      "base64url",
    );

    bytes[0] ^= 0x01;

    modified.kdf.salt = bytes.toString("base64url");

    await assert.rejects(
      unwrapRecoveryEnvelope(
        modified,
        recoverySecret,
        vaultId,
      ),
    );
  } finally {
    vmk.fill(0);
    recoverySecret.fill(0);
    vaultId.fill(0);
  }
});

test("rejects unsupported envelope versions", () => {
  const envelope = {
    version: 2,
    kdf: {
      algorithm: "HKDF-SHA-256",
      salt: Buffer.alloc(32).toString("base64url"),
      outputLength: 32,
    },
    wrapping: {
      algorithm: "AES-256-KW",
      wrappedVmk: Buffer.alloc(40).toString("base64url"),
    },
  };

  assert.throws(
    () => validateRecoveryEnvelope(envelope),
    /Unsupported recovery envelope version/,
  );
});

test("rejects unsupported KDF algorithms", () => {
  const envelope = {
    version: 1,
    kdf: {
      algorithm: "HKDF-SHA-512",
      salt: Buffer.alloc(32).toString("base64url"),
      outputLength: 32,
    },
    wrapping: {
      algorithm: "AES-256-KW",
      wrappedVmk: Buffer.alloc(40).toString("base64url"),
    },
  };

  assert.throws(
    () => validateRecoveryEnvelope(envelope),
    /Unsupported recovery KDF configuration/,
  );
});

test("rejects unsupported wrapping algorithms", () => {
  const envelope = {
    version: 1,
    kdf: {
      algorithm: "HKDF-SHA-256",
      salt: Buffer.alloc(32).toString("base64url"),
      outputLength: 32,
    },
    wrapping: {
      algorithm: "AES-128-KW",
      wrappedVmk: Buffer.alloc(40).toString("base64url"),
    },
  };

  assert.throws(
    () => validateRecoveryEnvelope(envelope),
    /Unsupported recovery wrapping algorithm/,
  );
});

test("rejects malformed Base64url fields", () => {
  const envelope = {
    version: 1,
    kdf: {
      algorithm: "HKDF-SHA-256",
      salt: "invalid+base64",
      outputLength: 32,
    },
    wrapping: {
      algorithm: "AES-256-KW",
      wrappedVmk: Buffer.alloc(40).toString("base64url"),
    },
  };

  assert.throws(
    () => validateRecoveryEnvelope(envelope),
    /Invalid Base64url encoding/,
  );
});

test("rejects incorrect decoded field lengths", () => {
  const envelope = {
    version: 1,
    kdf: {
      algorithm: "HKDF-SHA-256",
      salt: Buffer.alloc(16).toString("base64url"),
      outputLength: 32,
    },
    wrapping: {
      algorithm: "AES-256-KW",
      wrappedVmk: Buffer.alloc(40).toString("base64url"),
    },
  };

  assert.throws(
    () => validateRecoveryEnvelope(envelope),
    /Invalid Base64url data length or encoding/,
  );
});

test("rejects missing envelope fields", () => {
  assert.throws(
    () => validateRecoveryEnvelope({
      version: 1,
      kdf: {},
    }),
    /Invalid recovery envelope structure/,
  );
});

test("rejects unexpected envelope fields", () => {
  const envelope = {
    version: 1,
    recoverySecret: "unexpected",
    kdf: {
      algorithm: "HKDF-SHA-256",
      salt: Buffer.alloc(32).toString("base64url"),
      outputLength: 32,
    },
    wrapping: {
      algorithm: "AES-256-KW",
      wrappedVmk: Buffer.alloc(40).toString("base64url"),
    },
  };

  assert.throws(
    () => validateRecoveryEnvelope(envelope),
    /Invalid recovery envelope structure/,
  );
});

test("rejects invalid VMK length during envelope creation", async () => {
  const { recoverySecret, vaultId } = createInputs();

  try {
    await assert.rejects(
      createRecoveryEnvelope(
        new Uint8Array(16),
        recoverySecret,
        vaultId,
      ),
      /VMK must be exactly 32 bytes/,
    );
  } finally {
    recoverySecret.fill(0);
    vaultId.fill(0);
  }
});

test("rejects invalid recovery secret length during creation", async () => {
  const { vmk, vaultId } = createInputs();

  try {
    await assert.rejects(
      createRecoveryEnvelope(
        vmk,
        new Uint8Array(16),
        vaultId,
      ),
      /Recovery secret must be exactly 32 bytes/,
    );
  } finally {
    vmk.fill(0);
    vaultId.fill(0);
  }
});

test("rejects invalid vault ID length during creation", async () => {
  const { vmk, recoverySecret } = createInputs();

  try {
    await assert.rejects(
      createRecoveryEnvelope(
        vmk,
        recoverySecret,
        new Uint8Array(8),
      ),
      /Vault ID must be exactly 16 bytes/,
    );
  } finally {
    vmk.fill(0);
    recoverySecret.fill(0);
  }
});
test("does not modify the original VMK during envelope creation", async () => {
  const { vmk, recoverySecret, vaultId } = createInputs();
  const originalVmk = new Uint8Array(vmk);

  try {
    await createRecoveryEnvelope(
      vmk,
      recoverySecret,
      vaultId,
    );

    assert.deepEqual(vmk, originalVmk);
  } finally {
    vmk.fill(0);
    originalVmk.fill(0);
    recoverySecret.fill(0);
    vaultId.fill(0);
  }
});