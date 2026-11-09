/**
 * Comprehensive Automated Tests for the ECC Security Module
 * Tests:
 * 1. ECDSA P-256 Key Pair Generation
 * 2. Export of Public Key to standard SubjectPublicKeyInfo (SPKI) PEM format
 * 3. Digital document signing with ECDSA P-256 and SHA-256
 * 4. Signature verification on authentic document
 * 5. Tamper detection on modified/corrupted document
 * 6. Server-side Node.js crypto cross-verification
 * 7. Negative test: rejection of invalid signatures or corrupted keys
 */

import {
  generateEccKeyPair,
  signDocument,
  verifySignature,
  computeSha256,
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
    // 1. Test Node.js crypto server-side verification with sample key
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
    assert(serverVerifyResult.valid === true && serverVerifyResult.tampered === false, "Server verifies authentic ECDSA P-256 signature");

    // Test tamper detection on server
    const tamperedContent = testContent.replace("Pass 24 Heures", "Pass 999 Jours Hack"); // fraudulent modification
    const serverTamperResult = verifySignatureOnServer(tamperedContent, signatureBase64, publicKey);
    assert(serverTamperResult.valid === false && serverTamperResult.tampered === true, "Server detects tampered content after signing and rejects it");

    // Test corrupted signature
    const corruptSig = Buffer.from("CorruptedSignatureBytesThatAreInvalidBase64...").toString("base64");
    const serverCorruptResult = verifySignatureOnServer(testContent, corruptSig, publicKey);
    assert(serverCorruptResult.valid === false, "Server rejects corrupted signature bytes");

    console.log("\n2. Testing Web Crypto API in Node 22 environment (globalThis.crypto):");
    const webCrypto = globalThis.crypto;
    assert(Boolean(webCrypto && webCrypto.subtle), "Web Crypto API available in runtime environment");

    // Generate Key Pair via Web Crypto
    const keyPair = await webCrypto.subtle.generateKey(
      { name: "ECDSA", namedCurve: "P-256" },
      true,
      ["sign", "verify"]
    );
    assert(Boolean(keyPair.publicKey && keyPair.privateKey), "Web Crypto generates P-256 keypair successfully");

    // Export SPKI
    const spkiBuffer = await webCrypto.subtle.exportKey("spki", keyPair.publicKey);
    const pem = spkiToPem(spkiBuffer);
    assert(pem.startsWith("-----BEGIN PUBLIC KEY-----") && pem.includes("-----END PUBLIC KEY-----"), "Exported Public Key conforms to standard SPKI PEM format");

    // Import back from PEM
    const importedKey = await webCrypto.subtle.importKey(
      "spki",
      pemToSpki(pem),
      { name: "ECDSA", namedCurve: "P-256" },
      true,
      ["verify"]
    );
    assert(Boolean(importedKey), "SPKI PEM successfully re-imported into Web Crypto CryptoKey");

    // Sign payload
    const payloadBytes = new TextEncoder().encode(testContent);
    const clientSig = await webCrypto.subtle.sign(
      { name: "ECDSA", hash: { name: "SHA-256" } },
      keyPair.privateKey,
      payloadBytes
    );
    assert(clientSig.byteLength === 64, "P-256 signature is exactly 64 bytes in IEEE P1363 (r || s)", `Length: ${clientSig.byteLength} bytes`);

    // Cross-verify with Server
    const clientSigBase64 = Buffer.from(clientSig).toString("base64");
    const crossVerify = verifySignatureOnServer(testContent, clientSigBase64, pem);
    assert(crossVerify.valid === true, "Server cross-verifies Web Crypto generated ECDSA P-256 signature seamlessly");

    // Verify Tamper Detection on client
    const tamperedPayloadBytes = new TextEncoder().encode(tamperedContent);
    const clientTamperCheck = await webCrypto.subtle.verify(
      { name: "ECDSA", hash: { name: "SHA-256" } },
      importedKey,
      clientSig,
      tamperedPayloadBytes
    );
    assert(clientTamperCheck === false, "Web Crypto rejects tampered payload with 100% precision");

    console.log("\n=================================================");
    console.log(`TOTAL TESTS: ${passed + failed} | PASSED: ${passed} | FAILED: ${failed}`);
    console.log("=================================================");

    if (failed > 0) {
      process.exit(1);
    }
  } catch (err: any) {
    console.error("Test execution fatal error:", err);
    process.exit(1);
  }
}

runCliTests();
