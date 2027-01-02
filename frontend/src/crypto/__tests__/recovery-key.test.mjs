
import test from "node:test";
import assert from "node:assert/strict";

import {
  generateRecoverySecret,
  encodeRecoverySecret,
  decodeRecoverySecret,
} from "../recovery-key.ts";

test("generates a 32-byte recovery secret", () => {
  const secret = generateRecoverySecret();

  assert.ok(secret instanceof Uint8Array);
  assert.equal(secret.length, 32);
});

test("generates different recovery secrets", () => {
  const first = generateRecoverySecret();
  const second = generateRecoverySecret();

  assert.notDeepEqual(first, second);
});

test("encodes a recovery secret as 43-character Base64url", () => {
  const secret = new Uint8Array(32).fill(0);

  const encoded = encodeRecoverySecret(secret);

  assert.equal(encoded.length, 43);
  assert.match(encoded, /^[A-Za-z0-9_-]+$/);
});

test("round-trips recovery secret encoding", () => {
  const original = generateRecoverySecret();

  const encoded = encodeRecoverySecret(original);
  const decoded = decodeRecoverySecret(encoded);

  assert.deepEqual(decoded, original);
});

test("rejects encoding secrets with incorrect lengths", () => {
  assert.throws(
    () => encodeRecoverySecret(new Uint8Array(16)),
    /32 bytes/,
  );
});

test("rejects incorrectly sized encoded secrets", () => {
  assert.throws(
    () => decodeRecoverySecret("abc"),
    /Invalid recovery secret/,
  );
});

test("rejects padded Base64url input", () => {
  const encoded = encodeRecoverySecret(
    new Uint8Array(32),
  );

  assert.throws(
    () => decodeRecoverySecret(`${encoded}=`),
    /Invalid recovery secret/,
  );
});

test("rejects invalid Base64url characters", () => {
  const encoded = `${"A".repeat(42)}!`;

  assert.throws(
    () => decodeRecoverySecret(encoded),
    /Invalid recovery secret/,
  );
});

test("rejects noncanonical Base64url representations", () => {
  const encoded = `${"A".repeat(42)}B`;

  assert.throws(
    () => decodeRecoverySecret(encoded),
    /Invalid recovery secret/,
  );
});
