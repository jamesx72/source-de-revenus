/**
 * Comprehensive Automated Tests for the ECC Security Module
 * Tests:
 * 1. Server-side Node.js crypto verification, tamper detection & invalid signature rejection
 * 2. Web Crypto ECDSA P-256 key generation with non-extractable private key
 * 3. Standard public key export (SPKI PEM & JWK) and re-import
 * 4. Digital document signing via eccCrypto module (SHA-256 + ECDSA P-256)
 * 5. Cross-verification between Web Crypto client signatures and Node.js server verification
 * 6. Tamper detection on modified documents & wrong public key rejection
 * 7. Key revocation prevents subsequent signing while preserving verification
 * 8. Built-in 6-point ECC Self-Test suite
 */

import {
  generateEccKeyPair,
  revokeEccKeyPair,
  signDocument,
  verifySignature,
  spkiToPem,
  pemToSpki,
  runEccSelfTests
} from './src/services/eccCrypto';
import { verifySignatureOnServer } from './src/services/serverEcc';

async function runCliTests() {
  console.log("=================================================");
  console.log("   AUTOMATED ECC P-256 CRYPTOGRAPHIC TEST SUITE   ");
  console.log("=================================================\n");

  let passed = 0;
  let failed = 0;

  function assert(condition: boolean, testName: string, detail?: string) {
    if (condition) {
      console.log(`✅ [PASS] ${testName}`);
      if (detail) console.log(`   └─ ${detail}`);
      passed++;
    } else {
      console.error(`❌ [FAIL] ${testName}`);
      if (detail) console.error(`   └─ ERROR: ${detail}`);
      failed++;
    }
  }

  try {
    // 1. Server-side Node.js crypto ECC P-256 checks
    console.log("1. Testing Server-side Node.js crypto ECC P-256:");
    const crypto = await import("crypto");
    const { publicKey, privateKey } = crypto.generateKeyPairSync("ec", {
      namedCurve: "prime256v1",
      publicKeyEncoding: { type: "spki", format: "pem" },
      privateKeyEncoding: { type: "pkcs8", format: "pem" }
    });

    const testContent = JSON.stringify({
      voucher: "VOUCHER-TEST-9988",
      plan: "Pass 24 Heures",
      issuedTo: "guest-device-01",
      amountEur: 5.0
    });

    const signature = crypto.sign("SHA256", Buffer.from(testContent, "utf8"), {
      key: privateKey,
      dsaEncoding: "ieee-p1363"
    });
    const signatureBase64 = signature.toString("base64");

    const serverVerifyResult = verifySignatureOnServer(testContent, signatureBase64, publicKey);
    assert(
      serverVerifyResult.valid === true && serverVerifyResult.tampered === false,
      "Server verifies authentic ECDSA P-256 signature"
    );

    const tamperedContent = testContent.replace("Pass 24 Heures", "Pass 999 Jours Hack");
    const serverTamperResult = verifySignatureOnServer(tamperedContent, signatureBase64, publicKey);
    assert(
      serverTamperResult.valid === false && serverTamperResult.tampered === true,
      "Server detects tampered content after signing and rejects it"
    );

    const corruptSig = Buffer.from("CorruptedSignatureBytesThatAreInvalidBase64").toString("base64");
    const serverCorruptResult = verifySignatureOnServer(testContent, corruptSig, publicKey);
    assert(serverCorruptResult.valid === false, "Server rejects corrupted signature bytes");

    // 2. Direct Web Crypto API checks (non-extractable private key)
    console.log("\n2. Testing W3C Web Crypto API (ECDSA P-256, non-extractable private key):");
    const webCrypto = globalThis.crypto;
    assert(Boolean(webCrypto && webCrypto.subtle), "Web Crypto API available in runtime environment");

    const keyPair = await webCrypto.subtle.generateKey(
      { name: "ECDSA", namedCurve: "P-256" },
      false, // non-extractable private key!
      ["sign", "verify"]
    );
    assert(
      Boolean(keyPair.publicKey && keyPair.privateKey && keyPair.privateKey.extractable === false),
      "Web Crypto generates P-256 keypair with non-extractable private key"
    );

    let privateExportBlocked = false;
    try {
      await webCrypto.subtle.exportKey("pkcs8", keyPair.privateKey);
    } catch {
      privateExportBlocked = true;
    }
    assert(privateExportBlocked, "Private key export (PKCS8) is strictly blocked by Web Crypto");

    const spkiBuffer = await webCrypto.subtle.exportKey("spki", keyPair.publicKey);
    const pem = spkiToPem(spkiBuffer);
    assert(
      pem.startsWith("-----BEGIN PUBLIC KEY-----") && pem.includes("-----END PUBLIC KEY-----"),
      "Exported Public Key conforms to standard SPKI PEM format"
    );

    const importedKey = await webCrypto.subtle.importKey(
      "spki",
      pemToSpki(pem),
      { name: "ECDSA", namedCurve: "P-256" },
      true,
      ["verify"]
    );
    assert(Boolean(importedKey), "SPKI PEM successfully re-imported into Web Crypto CryptoKey");

    const payloadBytes = new TextEncoder().encode(testContent);
    const clientSig = await webCrypto.subtle.sign(
      { name: "ECDSA", hash: { name: "SHA-256" } },
      keyPair.privateKey,
      payloadBytes
    );
    assert(
      clientSig.byteLength === 64,
      "P-256 signature is exactly 64 bytes in IEEE P1363 (r || s)",
      `Length: ${clientSig.byteLength} bytes`
    );

    const clientSigBase64 = Buffer.from(clientSig).toString("base64");
    const crossVerify = verifySignatureOnServer(testContent, clientSigBase64, pem);
    assert(crossVerify.valid === true, "Server cross-verifies Web Crypto signature via SPKI PEM");

    const jwkPublic = await webCrypto.subtle.exportKey("jwk", keyPair.publicKey);
    const crossVerifyJwk = verifySignatureOnServer(testContent, clientSigBase64, JSON.stringify(jwkPublic));
    assert(crossVerifyJwk.valid === true, "Server cross-verifies Web Crypto signature via JWK");

    const clientTamperCheck = await webCrypto.subtle.verify(
      { name: "ECDSA", hash: { name: "SHA-256" } },
      importedKey,
      clientSig,
      new TextEncoder().encode(tamperedContent)
    );
    assert(clientTamperCheck === false, "Web Crypto rejects tampered payload with 100% precision");

    // 3. End-to-end eccCrypto service module checks
    console.log("\n3. Testing eccCrypto service workflows:");
    const serviceKey = await generateEccKeyPair("Service Integration Key", "Unit test signing key");
    assert(
      serviceKey.nonExtractable === true && serviceKey.status === "active",
      "eccCrypto.generateEccKeyPair creates active non-extractable key descriptor"
    );

    const signedDoc = await signDocument(serviceKey.id, "Test Contract", testContent);
    const validCheck = await verifySignature(
      testContent,
      signedDoc.signatureBase64,
      serviceKey.publicKeySpkiPem,
      signedDoc.documentHash
    );
    assert(
      validCheck.valid === true && validCheck.tampered === false,
      "eccCrypto.verifySignature confirms unmodified signed document"
    );

    const tamperedCheck = await verifySignature(
      tamperedContent,
      signedDoc.signatureBase64,
      serviceKey.publicKeySpkiPem,
      signedDoc.documentHash
    );
    assert(
      tamperedCheck.valid === false && tamperedCheck.tampered === true,
      "eccCrypto.verifySignature detects post-signing modification"
    );

    const wrongKey = await generateEccKeyPair("Wrong Verification Key", "Different keypair");
    const wrongKeyCheck = await verifySignature(
      testContent,
      signedDoc.signatureBase64,
      wrongKey.publicKeySpkiPem,
      signedDoc.documentHash
    );
    assert(
      wrongKeyCheck.valid === false && wrongKeyCheck.tampered === true,
      "eccCrypto.verifySignature rejects signature verified against a different public key"
    );

    // Key revocation enforcement
    await revokeEccKeyPair(serviceKey.id);
    let revokedBlocked = false;
    try {
      await signDocument(serviceKey.id, "After Revoke", "should fail");
    } catch {
      revokedBlocked = true;
    }
    assert(revokedBlocked, "Revoked key cannot sign new documents");

    const verifyAfterRevoke = verifySignatureOnServer(
      testContent,
      signedDoc.signatureBase64,
      serviceKey.publicKeySpkiPem,
      signedDoc.documentHash
    );
    assert(
      verifyAfterRevoke.valid === true,
      "Historical signatures remain verifiable using public key after revocation"
    );

    // 4. Built-in Self-Test Suite
    console.log("\n4. Executing runEccSelfTests():");
    const selfTests = await runEccSelfTests();
    assert(
      selfTests.allPassed === true && selfTests.results.length === 6,
      `runEccSelfTests passed (${selfTests.results.filter((r) => r.passed).length}/${selfTests.results.length} assertions)`
    );

    console.log("\n=================================================");
    console.log(`TOTAL TESTS: ${passed + failed} | PASSED: ${passed} | FAILED: ${failed}`);
    console.log("=================================================");

    if (failed > 0) {
      process.exit(1);
    }
  } catch (err: unknown) {
    console.error("Test execution fatal error:", err);
    process.exit(1);
  }
}

runCliTests();
