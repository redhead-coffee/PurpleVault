
import test from "node:test";
import assert from "node:assert/strict";

import {
  generateVaultMasterKey,
  importOperationalVmk,
  importWrappingKey,
  wrapVaultMasterKey,
  unwrapVaultMasterKey,
} from "../key-wrap.ts";;

test("generates a random 256-bit VMK", () => {
  const vmk = generateVaultMasterKey();

  assert.ok(vmk instanceof Uint8Array);
  assert.equal(vmk.length, 32);
  assert.notDeepEqual(vmk, new Uint8Array(32));

  vmk.fill(0);
});


test("imports a valid AES-KW wrapping key", async () => {
  const rawKey = crypto.getRandomValues(new Uint8Array(32));
  const kek = await importWrappingKey(rawKey);

  assert.equal(kek.algorithm.name, "AES-KW");
  assert.equal(kek.extractable, false);
  assert.deepEqual(kek.usages, ["wrapKey", "unwrapKey"]);
});

test("rejects an invalid AES-KW key length", async () => {
  const rawKey = crypto.getRandomValues(new Uint8Array(16));

  await assert.rejects(
    importWrappingKey(rawKey),
    /must be 32 bytes/,
  );
});


test("wraps and unwraps the VMK successfully", async () => {
  const rawKek = crypto.getRandomValues(new Uint8Array(32));
  const kek = await importWrappingKey(rawKek);

  const originalVmk = generateVaultMasterKey();

  try {
    const wrapped = await wrapVaultMasterKey(originalVmk, kek);

    assert.equal(wrapped.byteLength, 40);

    const recoveredVmk = await unwrapVaultMasterKey(wrapped, kek);

    assert.equal(recoveredVmk.algorithm.name, "HKDF");
    assert.equal(recoveredVmk.extractable, false);
    assert.deepEqual(recoveredVmk.usages, ["deriveKey", "deriveBits"]);

    const expectedVmk = await importOperationalVmk(originalVmk);

    const salt = crypto.getRandomValues(new Uint8Array(16));
    const info = new TextEncoder().encode("purplevault-test");

    const derive = (key) =>
      crypto.subtle.deriveBits(
        { name: "HKDF", hash: "SHA-256", salt, info },
        key,
        256,
      );

    const expectedBits = await derive(expectedVmk);
    const recoveredBits = await derive(recoveredVmk);

    assert.deepEqual(
      new Uint8Array(expectedBits),
      new Uint8Array(recoveredBits),
    );
  } finally {
    originalVmk.fill(0);
    rawKek.fill(0);
  }
});

test("rejects unwrapping with the wrong KEK", async () => {
  const kek1 = await importWrappingKey(
    crypto.getRandomValues(new Uint8Array(32)),
  );

  const kek2 = await importWrappingKey(
    crypto.getRandomValues(new Uint8Array(32)),
  );

  const vmk = await generateVaultMasterKey();
  const wrapped = await wrapVaultMasterKey(vmk, kek1);

  await assert.rejects(
    unwrapVaultMasterKey(wrapped, kek2),
  );
});


test("matches the RFC 3394 AES-KW known-answer test vector", async () => {
  const fromHex = (hex) =>
    Uint8Array.from(
      hex.match(/.{2}/g).map((byte) => parseInt(byte, 16)),
    );

  const toHex = (buffer) =>
    Array.from(new Uint8Array(buffer))
      .map((byte) => byte.toString(16).padStart(2, "0"))
      .join("")
      .toUpperCase();

  // RFC 3394, Section 4.1
  const kekBytes = fromHex(
    "000102030405060708090A0B0C0D0E0F",
  );

  const keyData = fromHex(
    "00112233445566778899AABBCCDDEEFF",
  );

  const expectedWrapped =
    "1FA68B0A8112B447AEF34BD8FB5A7B829D3E862371D2CFE5";

  const kek = await crypto.subtle.importKey(
    "raw",
    kekBytes,
    { name: "AES-KW" },
    false,
    ["wrapKey", "unwrapKey"],
  );

  const targetKey = await crypto.subtle.importKey(
    "raw",
    keyData,
    { name: "AES-GCM" },
    true,
    ["encrypt", "decrypt"],
  );

  const wrapped = await crypto.subtle.wrapKey(
    "raw",
    targetKey,
    kek,
    "AES-KW",
  );

  assert.equal(toHex(wrapped), expectedWrapped);
});


test("rejects modified wrapped VMK data", async () => {
  const kek = await importWrappingKey(
    crypto.getRandomValues(new Uint8Array(32)),
  );

  const vmk = await generateVaultMasterKey();
  const wrapped = await wrapVaultMasterKey(vmk, kek);

  // Test modifications at multiple positions.
  for (const position of [0, 10, 20, 39]) {
    const modified = wrapped.slice(0);
    const bytes = new Uint8Array(modified);

    bytes[position] ^= 0x01;

    await assert.rejects(
      unwrapVaultMasterKey(modified, kek),
      undefined,
      `Expected modified byte at position ${position} to be rejected`,
    );
  }
});

test("rejects a 128-bit AES-KW key for VMK wrapping", async () => {
  const kek = await crypto.subtle.importKey(
    "raw",
    crypto.getRandomValues(new Uint8Array(16)),
    { name: "AES-KW" },
    false,
    ["wrapKey", "unwrapKey"],
  );

  const vmk = generateVaultMasterKey();

  await assert.rejects(
    wrapVaultMasterKey(vmk, kek),
    /Invalid AES-256-KW wrapping key/,
  );

  const dummyWrapped = new ArrayBuffer(40);

  await assert.rejects(
    unwrapVaultMasterKey(dummyWrapped, kek),
    /Invalid AES-256-KW wrapping key/,
  );

  vmk.fill(0);
});