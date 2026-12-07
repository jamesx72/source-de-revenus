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
  timeElapsedMs: number;
  error?: string;
}

/**
 * Clean and normalize a public key input (SPKI PEM or JWK JSON string)
 */
export function resolveServerPublicKey(publicKeyInput: string): crypto.KeyObject {
  const clean = publicKeyInput.trim();
  if (clean.startsWith("{")) {
    const jwk = JSON.parse(clean) as crypto.JsonWebKey;
    return crypto.createPublicKey({ key: jwk, format: "jwk" });
  }
  const pem = clean.startsWith("-----BEGIN PUBLIC KEY-----")
    ? clean
    : `-----BEGIN PUBLIC KEY-----\n${(clean.replace(/\s+/g, "").match(/.{1,64}/g)?.join("\n") || clean)}\n-----END PUBLIC KEY-----`;
  return crypto.createPublicKey({ key: pem, format: "pem", type: "spki" });
}

/**
 * Server-side ECDSA P-256 (prime256v1) with SHA-256 signature verification
 * using Node.js built-in `crypto` module.
 *
 * Web Crypto API outputs IEEE P1363 (r || s concatenated 64-byte format).
 * Also accepts Hex signatures and DER-encoded signatures cleanly.
 */
export function verifySignatureOnServer(
  content: string,
  signatureBase64OrHex: string,
  publicKeyPemOrJwk: string,
  expectedHash?: string
): ServerVerifyResponse {
  const start = performance.now();
  try {
    if (typeof content !== "string" || typeof signatureBase64OrHex !== "string" || typeof publicKeyPemOrJwk !== "string") {
      throw new Error("Types d'entrée invalides pour la vérification ECC.");
    }

    const contentBuffer = Buffer.from(content, "utf8");
    const cleanSig = signatureBase64OrHex.trim();
    const signatureBuffer =
      /^[0-9a-fA-F]+$/.test(cleanSig) && cleanSig.length % 2 === 0 && cleanSig.length >= 128
        ? Buffer.from(cleanSig, "hex")
        : Buffer.from(cleanSig, "base64");

    const computedHash = crypto.createHash("sha256").update(contentBuffer).digest("hex");
    const hashMismatch = expectedHash
      ? computedHash.toLowerCase() !== expectedHash.trim().toLowerCase()
      : false;

    const publicKeyObj = resolveServerPublicKey(publicKeyPemOrJwk);
    const keyDetail = publicKeyObj.asymmetricKeyDetails;
    if (publicKeyObj.asymmetricKeyType !== "ec" || keyDetail?.namedCurve !== "prime256v1") {
      throw new Error("La clé publique doit utiliser la courbe NIST P-256 (prime256v1).");
    }

    let isValid = false;
    try {
      isValid = crypto.verify(
        "SHA256",
        contentBuffer,
        {
          key: publicKeyObj,
          dsaEncoding: "ieee-p1363"
        },
        signatureBuffer
      );
    } catch {
      try {
        isValid = crypto.verify(
          "SHA256",
          contentBuffer,
          {
            key: publicKeyObj,
            dsaEncoding: "der"
          },
          signatureBuffer
        );
      } catch {
        isValid = false;
      }
    }

    const timeElapsedMs = Math.round((performance.now() - start) * 100) / 100;
    const valid = Boolean(isValid && !hashMismatch);

    return {
      valid,
      tampered: hashMismatch || !isValid,
      computedHash,
      algorithm: "ECDSA-P256-SHA256",
      verifiedAt: new Date().toISOString(),
      timeElapsedMs
    };
  } catch (err: unknown) {
    const timeElapsedMs = Math.round((performance.now() - start) * 100) / 100;
    const msg = err instanceof Error ? err.message : "Erreur de validation cryptographique sur le serveur";
    return {
      valid: false,
      tampered: true,
      computedHash: crypto.createHash("sha256").update(typeof content === "string" ? content : "").digest("hex"),
      algorithm: "ECDSA-P256-SHA256",
      verifiedAt: new Date().toISOString(),
      timeElapsedMs,
      error: msg
    };
  }
}

/**
 * Generate a server-side public descriptor (private key stays ephemeral / never returned)
 */
export function generateServerEccKeyPair(): {
  publicKeyPem: string;
  fingerprint: string;
  keyId: string;
} {
  const { publicKey } = crypto.generateKeyPairSync("ec", {
    namedCurve: "prime256v1"
  });

  const publicKeyPem = publicKey.export({ type: "spki", format: "pem" }).toString();
  const spkiDer = publicKey.export({ type: "spki", format: "der" });
  const fingerprint = crypto.createHash("sha256").update(spkiDer).digest("hex");
  const formattedFingerprint = fingerprint.match(/.{1,4}/g)?.join(":").toUpperCase() || fingerprint;

  return {
    publicKeyPem,
    fingerprint: formattedFingerprint,
    keyId: `srv_ecc_${Date.now()}`
  };
}
