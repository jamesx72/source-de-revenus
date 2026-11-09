import crypto from "crypto";

export interface ServerVerifyRequest {
  content: string;
  signatureBase64: string;
  publicKeyPem: string;
  expectedHash?: string;
}

export interface ServerVerifyResponse {
  valid: boolean;
  tampered: boolean;
  computedHash: string;
  algorithm: string;
  verifiedAt: string;
  error?: string;
}

/**
 * Clean and normalize a PEM formatted public key string
 */
export function normalizePem(pem: string): string {
  const clean = pem.trim();
  if (clean.startsWith("-----BEGIN PUBLIC KEY-----")) {
    return clean;
  }
  // If raw base64, wrap in standard PEM
  const formatted = clean.match(/.{1,64}/g)?.join("\n") || clean;
  return `-----BEGIN PUBLIC KEY-----\n${formatted}\n-----END PUBLIC KEY-----`;
}

/**
 * Server-side ECDSA P-256 (prime256v1) with SHA-256 signature verification
 * using Node.js built-in `crypto` module.
 * 
 * Web Crypto API outputs IEEE P1363 (r || s concatenated 64-byte format).
 * Node.js crypto.verify supports IEEE P1363 via `{ dsaEncoding: 'ieee-p1363' }`
 * as well as DER format.
 */
export function verifySignatureOnServer(
  content: string,
  signatureBase64: string,
  publicKeyPem: string,
  expectedHash?: string
): ServerVerifyResponse {
  try {
    const pem = normalizePem(publicKeyPem);
    const contentBuffer = Buffer.from(content, "utf8");
    const signatureBuffer = Buffer.from(signatureBase64.trim(), "base64");

    const computedHash = crypto.createHash("sha256").update(contentBuffer).digest("hex");
    const isTampered = expectedHash ? computedHash.toLowerCase() !== expectedHash.toLowerCase() : false;

    // First attempt: IEEE P1363 format (native Web Crypto ECDSA signature output)
    let isValid = false;
    try {
      isValid = crypto.verify(
        "SHA256",
        contentBuffer,
        {
          key: pem,
          dsaEncoding: "ieee-p1363"
        },
        signatureBuffer
      );
    } catch (p1363Err) {
      // Second attempt: DER formatted signature fallback
      try {
        isValid = crypto.verify(
          "SHA256",
          contentBuffer,
          {
            key: pem,
            dsaEncoding: "der"
          },
          signatureBuffer
        );
      } catch (derErr) {
        isValid = false;
      }
    }

    return {
      valid: isValid && !isTampered,
      tampered: isTampered || !isValid,
      computedHash,
      algorithm: "ECDSA-P256-SHA256",
      verifiedAt: new Date().toISOString()
    };
  } catch (err: any) {
    return {
      valid: false,
      tampered: true,
      computedHash: crypto.createHash("sha256").update(content).digest("hex"),
      algorithm: "ECDSA-P256-SHA256",
      verifiedAt: new Date().toISOString(),
      error: err.message || "Erreur de validation cryptographique sur le serveur"
    };
  }
}

/**
 * Generate a cryptographically secure server-managed key pair
 * when users request server-isolated signing keys.
 */
export function generateServerEccKeyPair(): {
  publicKeyPem: string;
  fingerprint: string;
  keyId: string;
} {
  const { publicKey } = crypto.generateKeyPairSync("ec", {
    namedCurve: "prime256v1", // NIST P-256
    publicKeyEncoding: {
      type: "spki",
      format: "pem"
    },
    privateKeyEncoding: {
      type: "pkcs8",
      format: "pem"
    }
  });

  const fingerprint = crypto.createHash("sha256").update(publicKey).digest("hex");
  const formattedFingerprint = fingerprint.match(/.{1,4}/g)?.join(":").toUpperCase() || fingerprint;

  return {
    publicKeyPem: publicKey,
    fingerprint: formattedFingerprint,
    keyId: `srv_ecc_${Date.now()}`
  };
}
