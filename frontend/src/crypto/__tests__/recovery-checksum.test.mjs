
import test from "node:test";
import assert from "node:assert/strict";

import {
  generateRecoveryChecksum,
  verifyRecoveryChecksum,
} from "../recovery-checksum.ts";

test("generates a four-byte checksum", async () => {
  const secret = new Uint8Array(32).fill(42);

  const checksum = await generateRecoveryChecksum(secret);

  assert.ok(checksum instanceof Uint8Array);
  assert.equal(checksum.length, 4);
});

test("generates deterministic checksums", async () => {
  const secret = new Uint8Array(32).fill(42);

  const first = await generateRecoveryChecksum(secret);
  const second = await generateRecoveryChecksum(secret);

  assert.deepEqual(first, second);
});

test("different secrets produce different checksums in this test case", async () => {
  const firstSecret = new Uint8Array(32).fill(42);
  const secondSecret = new Uint8Array(32).fill(43);

  const first = await generateRecoveryChecksum(firstSecret);
  const second = await generateRecoveryChecksum(secondSecret);

  assert.notDeepEqual(first, second);
});

test("verifies a correct checksum", async () => {
  const secret = new Uint8Array(32).fill(42);
  const checksum = await generateRecoveryChecksum(secret);

  assert.equal(
    await verifyRecoveryChecksum(secret, checksum),
    true,
  );
});

test("rejects a checksum for a different secret", async () => {
  const secret = new Uint8Array(32).fill(42);
  const modifiedSecret = new Uint8Array(32).fill(43);

  const checksum = await generateRecoveryChecksum(secret);

  assert.equal(
    await verifyRecoveryChecksum(modifiedSecret, checksum),
    false,
  );
});

test("rejects an incorrectly sized recovery secret", async () => {
  await assert.rejects(
    generateRecoveryChecksum(new Uint8Array(16)),
    /32 bytes/,
  );
});

test("rejects an incorrectly sized checksum", async () => {
  await assert.rejects(
    verifyRecoveryChecksum(
      new Uint8Array(32),
      new Uint8Array(8),
    ),
    /4 bytes/,
  );
});
