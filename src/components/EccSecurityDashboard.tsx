import React, { useState, useEffect } from 'react';
import {
  Shield, Key, FileCheck, CheckCircle2, AlertTriangle, XCircle,
  Copy, Download, RefreshCw, Lock, Unlock, Eye, Sparkles, Terminal,
  Clock, Hash, FileText, ChevronRight, Activity, Cpu, ExternalLink,
  Upload, Trash2, Check, ArrowRight
} from 'lucide-react';
import { toast } from 'sonner';
import {
  EccKeyPairDescriptor,
  EccSignedDocument,
  EccVerificationResult,
  EccSecurityAuditLog,
  EccRuntimeStatus,
  generateEccKeyPair,
  revokeEccKeyPair,
  signDocument,
  verifySignature,
  listKeyDescriptors,
  listSignedDocuments,
  getSecurityLogs,
  deleteSignedDocument,
  runEccSelfTests,
  getEccRuntimeStatus,
  logSecurityEvent
} from '../services/eccCrypto';

interface ServerEccStatus {
  status: string;
  algorithm: string;
  curve: string;
  hash: string;
  keyLengthBits: number;
  webCryptoCompliant: boolean;
  serverCryptoAvailable: boolean;
  privateKeyIsolation: string;
  tlsRequired: boolean;
  tlsEnforcedInProduction: boolean;
  currentOriginSecure: boolean;
  protocol?: string;
  verifiedStandard: string;
  nodeVersion?: string;
  stats?: {
    verifiedCount: number;
    rejectedTamperCount: number;
    lastCheckedAt: string | null;
  };
  timestamp: string;
}

export const EccSecurityDashboard: React.FC = () => {
  const [activeSubTab, setActiveSubTab] = useState<'overview' | 'keys' | 'sign' | 'verify' | 'documents' | 'logs' | 'tests'>('overview');
  
  // Data states
  const [keys, setKeys] = useState<EccKeyPairDescriptor[]>([]);
  const [signedDocs, setSignedDocs] = useState<EccSignedDocument[]>([]);
  const [auditLogs, setAuditLogs] = useState<EccSecurityAuditLog[]>([]);
  const [serverStatus, setServerStatus] = useState<ServerEccStatus | null>(null);
  const [runtimeStatus, setRuntimeStatus] = useState<EccRuntimeStatus>(() => getEccRuntimeStatus());
  const [isLoading, setIsLoading] = useState(true);
  const [isCopied, setIsCopied] = useState<string | null>(null);
  const [pendingDeleteDocId, setPendingDeleteDocId] = useState<string | null>(null);
  const [pendingRevokeKeyId, setPendingRevokeKeyId] = useState<string | null>(null);

  // Key generation form
  const [newKeyName, setNewKeyName] = useState('');
  const [newKeyDesc, setNewKeyDesc] = useState('');
  const [isGeneratingKey, setIsGeneratingKey] = useState(false);

  // Signing form
  const [selectedKeyId, setSelectedKeyId] = useState<string>('');
  const [documentTitle, setDocumentTitle] = useState('');
  const [documentContent, setDocumentContent] = useState('');
  const [isSigning, setIsSigning] = useState(false);
  const [lastSignedDoc, setLastSignedDoc] = useState<EccSignedDocument | null>(null);

  // Verification form
  const [verifyContent, setVerifyContent] = useState('');
  const [verifySignatureInput, setVerifySignatureInput] = useState('');
  const [verifyPublicKeyPem, setVerifyPublicKeyPem] = useState('');
  const [verifyExpectedHash, setVerifyExpectedHash] = useState('');
  const [verifyMode, setVerifyMode] = useState<'client' | 'server'>('client');
  const [isVerifying, setIsVerifying] = useState(false);
  const [verificationResult, setVerificationResult] = useState<EccVerificationResult | null>(null);

  // Self-test states
  const [isRunningTests, setIsRunningTests] = useState(false);
  const [testReport, setTestReport] = useState<{ allPassed: boolean; results: { testName: string; passed: boolean; message: string; durationMs: number }[] } | null>(null);

  // Initial load
  const refreshAll = async () => {
    setIsLoading(true);
    try {
      setRuntimeStatus(getEccRuntimeStatus());
      const [fetchedKeys, fetchedDocs, fetchedLogs, statusRes] = await Promise.all([
        listKeyDescriptors(),
        listSignedDocuments(),
        getSecurityLogs(100),
        fetch('/api/security/ecc/status')
          .then((r) => (r.ok ? r.json() : null))
          .catch(() => null)
      ]);
      setKeys(fetchedKeys);
      setSignedDocs(fetchedDocs);
      setAuditLogs(fetchedLogs);
      if (statusRes) {
        setServerStatus(statusRes);
      }
      const activeKeys = fetchedKeys.filter((k) => k.status === 'active');
      if (activeKeys.length > 0 && (!selectedKeyId || !activeKeys.some((k) => k.id === selectedKeyId))) {
        setSelectedKeyId(activeKeys[0].id);
      }
    } catch (err: any) {
      toast.error('Erreur lors du chargement des clés de sécurité : ' + err.message);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    refreshAll();
  }, []);

  const handleCopy = (text: string, label: string) => {
    navigator.clipboard.writeText(text);
    setIsCopied(label);
    toast.success(`${label} copié dans le presse-papier !`);
    setTimeout(() => setIsCopied(null), 2000);
  };

  const handleDownloadPem = async (key: EccKeyPairDescriptor) => {
    const blob = new Blob([key.publicKeySpkiPem], { type: 'application/x-pem-file' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${key.name.toLowerCase().replace(/[^a-z0-9]/g, '_')}_public_key.pem`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    await logSecurityEvent('KEY_EXPORTED', 'success', `Clé publique SPKI PEM exportée : ${key.name}`, {
      keyFingerprint: key.keyFingerprint
    });
    await refreshAll();
    toast.success('Clé publique SPKI PEM exportée.');
  };

  const handleDownloadJwk = async (key: EccKeyPairDescriptor) => {
    const blob = new Blob([JSON.stringify(key.publicKeyJwk, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${key.name.toLowerCase().replace(/[^a-z0-9]/g, '_')}_public_key.jwk.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    await logSecurityEvent('KEY_EXPORTED', 'success', `Clé publique JWK exportée : ${key.name}`, {
      keyFingerprint: key.keyFingerprint
    });
    await refreshAll();
    toast.success('Clé publique JWK exportée.');
  };

  const handleRevokeKey = async (key: EccKeyPairDescriptor) => {
    try {
      await revokeEccKeyPair(key.id);
      setPendingRevokeKeyId(null);
      await refreshAll();
      toast.warning(`Clé "${key.name}" révoquée. Elle reste utilisable pour vérifier les anciens documents.`);
    } catch (err: any) {
      toast.error(err.message || 'Impossible de révoquer la clé.');
    }
  };

  // 1. Generate Key Pair
  const handleGenerateKey = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newKeyName.trim()) {
      toast.error('Veuillez renseigner un nom pour la paire de clés.');
      return;
    }
    setIsGeneratingKey(true);
    try {
      const newKey = await generateEccKeyPair(newKeyName, newKeyDesc);
      toast.success(`Paire de clés ECC P-256 créée avec succès : ${newKey.name}`);
      setNewKeyName('');
      setNewKeyDesc('');
      await refreshAll();
      setSelectedKeyId(newKey.id);
      setActiveSubTab('keys');
    } catch (err: any) {
      toast.error(err.message || 'Échec de génération de la clé ECC');
    } finally {
      setIsGeneratingKey(false);
    }
  };

  // 2. Sign Document
  const handleSignDocument = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedKeyId) {
      toast.error('Veuillez sélectionner une clé ECC active.');
      return;
    }
    if (!documentContent.trim()) {
      toast.error('Le contenu du document à signer ne peut pas être vide.');
      return;
    }
    setIsSigning(true);
    try {
      const signed = await signDocument(selectedKeyId, documentTitle, documentContent);
      setLastSignedDoc(signed);
      toast.success('Document signé numériquement avec ECDSA P-256 + SHA-256 !');
      await refreshAll();
    } catch (err: any) {
      toast.error(err.message || 'Erreur lors de la signature numérique');
    } finally {
      setIsSigning(false);
    }
  };

  // Quick preset loader for signing
  const loadPresetDocument = (type: 'wifi_receipt' | 'router_license' | 'audit_manifest') => {
    if (type === 'wifi_receipt') {
      setDocumentTitle('Reçu Officiel Hotspot Wi-Fi #WIFI-84920');
      setDocumentContent(JSON.stringify({
        receiptId: 'WIFI-84920',
        establishment: 'Le Café Central Paris',
        plan: 'Pass 24 Heures Haute Vitesse',
        priceEur: 5.00,
        currency: 'EUR',
        macAddress: '4A:7B:91:EE:02:11',
        issuedAt: new Date().toISOString(),
        paymentGateway: 'Crypto (Solana SOL) & PayPal Express'
      }, null, 2));
    } else if (type === 'router_license') {
      setDocumentTitle('Certificat d\'Autorisation Routeur MikroTik OS');
      setDocumentContent(JSON.stringify({
        nodeId: 'MIKROTIK-CORE-01',
        siteName: 'Station Centrale Hotspot',
        radiusAuthPort: 1812,
        maxBandwidthMbps: 1000,
        authorizedSsid: 'WiFiCash-Hotspot-Guest',
        validUntil: '2027-12-31T23:59:59Z'
      }, null, 2));
    } else {
      setDocumentTitle('Manifeste d\'Intégrité Système v2.4');
      setDocumentContent(JSON.stringify({
        manifestVersion: '2.4.0',
        fipsCompliant: true,
        cryptoAlgorithm: 'ECDSA_P256_SHA256',
        modulesVerified: ['CaptivePortal', 'RadiusAuth', 'PaymentGateway', 'VoucherLedger'],
        buildTimestamp: new Date().toISOString()
      }, null, 2));
    }
  };

  // 3. Verify Signature
  const handleVerifySignature = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!verifyContent.trim()) {
      toast.error('Veuillez saisir le contenu à vérifier.');
      return;
    }
    if (!verifySignatureInput.trim()) {
      toast.error('Veuillez renseigner la signature numérique (Base64 ou Hex).');
      return;
    }
    if (!verifyPublicKeyPem.trim()) {
      toast.error('Veuillez renseigner la clé publique SPKI (PEM).');
      return;
    }

    setIsVerifying(true);
    setVerificationResult(null);

    try {
      if (verifyMode === 'server') {
        // Real server-side verification using Node.js crypto API
        const resp = await fetch('/api/security/ecc/verify', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            content: verifyContent,
            signatureBase64: verifySignatureInput,
            publicKeyPem: verifyPublicKeyPem,
            expectedHash: verifyExpectedHash || undefined
          })
        });
        const data = await resp.json();
        if (!resp.ok) {
          throw new Error(data.error || 'Erreur du serveur de validation.');
        }
        setVerificationResult({
          valid: data.valid,
          tampered: data.tampered,
          computedHash: data.computedHash,
          expectedHash: verifyExpectedHash || data.computedHash,
          keyMatch: Boolean(data.valid && !data.tampered),
          error: data.error,
          verifiedAt: data.verifiedAt,
          timeElapsedMs: typeof data.timeElapsedMs === 'number' ? data.timeElapsedMs : 0
        });
        await logSecurityEvent(
          data.valid && !data.tampered ? 'SIGNATURE_VERIFIED' : 'TAMPER_DETECTED',
          data.valid && !data.tampered ? 'success' : 'danger',
          data.valid && !data.tampered
            ? `Vérification serveur Node.js ECDSA P-256 réussie en ${data.timeElapsedMs ?? 0} ms`
            : `Vérification serveur rejetée : ${data.error || 'Altération ou signature invalide détectée'}`
        );
        if (data.valid && !data.tampered) {
          toast.success('Signature validée cryptographiquement par le serveur Node.js !');
        } else {
          toast.error('Altération détectée ou signature invalide.');
        }
      } else {
        // Real client-side Web Crypto API verification
        const result = await verifySignature(
          verifyContent,
          verifySignatureInput,
          verifyPublicKeyPem,
          verifyExpectedHash || undefined
        );
        setVerificationResult(result);
        if (result.valid && !result.tampered) {
          toast.success(`Signature validée avec succès via Web Crypto API (${result.timeElapsedMs} ms) !`);
        } else {
          toast.error('Altération détectée ou signature invalide.');
        }
      }
      await refreshAll();
    } catch (err: any) {
      toast.error(err.message || 'Erreur de vérification');
      setVerificationResult({
        valid: false,
        tampered: true,
        computedHash: 'N/A',
        expectedHash: verifyExpectedHash || 'N/A',
        keyMatch: false,
        error: err.message,
        verifiedAt: new Date().toISOString(),
        timeElapsedMs: 0
      });
    } finally {
      setIsVerifying(false);
    }
  };

  // Populate verify form from a signed document
  const loadDocToVerify = (doc: EccSignedDocument) => {
    setVerifyContent(doc.documentContent);
    setVerifySignatureInput(doc.signatureBase64);
    setVerifyPublicKeyPem(doc.publicKeySpkiPem);
    setVerifyExpectedHash(doc.documentHash);
    setVerificationResult(null);
    setActiveSubTab('verify');
    toast.info(`Document "${doc.documentTitle}" chargé pour vérification.`);
  };

  // Test Tampering: Modify the content intentionally to demonstrate tamper detection
  const handleTamperTest = () => {
    if (!verifyContent) {
      toast.error('Chargez d\'abord un document pour simuler une altération.');
      return;
    }
    const tampered = verifyContent + ' \n[ALTÉRATION FRAUDULEUSE : Droits admin accordés 9999h]';
    setVerifyContent(tampered);
    toast.warning('Contenu altéré ! Cliquez sur "Vérifier la Signature" pour observer le rejet cryptographique.');
  };

  // 4. Run Self-Tests
  const handleRunSelfTests = async () => {
    setIsRunningTests(true);
    try {
      const report = await runEccSelfTests();
      setTestReport(report);
      if (report.allPassed) {
        toast.success(`Auto-tests cryptographiques réussis (${report.results.length}/${report.results.length} assertions validées) !`);
      } else {
        toast.error('Certains auto-tests ont échoué.');
      }
      await refreshAll();
    } catch (err: any) {
      toast.error('Erreur lors de l\'exécution des tests : ' + err.message);
    } finally {
      setIsRunningTests(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="relative overflow-hidden rounded-3xl bg-slate-900 text-white p-6 sm:p-8 border border-slate-800 shadow-xl">
        <div className="absolute top-0 right-0 w-96 h-96 bg-indigo-500/10 rounded-full blur-3xl pointer-events-none -mr-20 -mt-20"></div>
        <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div>
            <div className="flex items-center gap-2 text-indigo-300 text-xs font-semibold uppercase tracking-wider mb-2">
              <Shield size={14} className="text-indigo-400" />
              <span>Module de Sécurité Cryptographique (ECC)</span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-white flex items-center gap-3">
              Sécurité Asymétrique Elliptic Curve (ECC)
            </h1>
            <p className="mt-2 text-sm text-slate-300 max-w-2xl leading-relaxed">
              Signature et vérification de documents avec <strong className="text-white">ECDSA P-256</strong> et <strong className="text-white">SHA-256</strong> via l'API standard Web Crypto du navigateur et validation croisée sur le serveur. Détection instantanée de toute altération de contenu.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <button
              onClick={handleRunSelfTests}
              disabled={isRunningTests}
              className="px-4 py-2.5 rounded-xl bg-white/10 hover:bg-white/20 text-white text-xs font-semibold flex items-center gap-2 transition-colors border border-white/15"
            >
              {isRunningTests ? <RefreshCw size={14} className="animate-spin" /> : <Terminal size={14} />}
              <span>Lancer les Auto-Tests</span>
            </button>
            <button
              onClick={() => { setActiveSubTab('sign'); }}
              className="px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold flex items-center gap-2 shadow-lg shadow-indigo-600/30 transition-colors"
            >
              <FileCheck size={14} />
              <span>Signer un Document</span>
            </button>
          </div>
        </div>

        {/* Security Invariants Bar */}
        <div className="mt-6 pt-6 border-t border-slate-800 grid grid-cols-2 sm:grid-cols-4 gap-4 text-xs">
          <div>
            <span className="text-slate-400 block text-[11px]">Algorithme Standard</span>
            <span className="font-mono font-semibold text-indigo-300">ECDSA P-256 (NIST)</span>
          </div>
          <div>
            <span className="text-slate-400 block text-[11px]">Fonction de Hachage</span>
            <span className="font-mono font-semibold text-emerald-400">SHA-256 (256 bits)</span>
          </div>
          <div>
            <span className="text-slate-400 block text-[11px]">Isolation Clé Privée</span>
            <span className="font-semibold text-slate-200 flex items-center gap-1">
              <Lock size={12} className="text-emerald-400" /> Non-extractible (IDB)
            </span>
          </div>
          <div>
            <span className="text-slate-400 block text-[11px]">Contexte & Transport</span>
            <span className={`font-semibold flex items-center gap-1 ${runtimeStatus.isProductionHttpsCompliant ? 'text-emerald-300' : 'text-amber-300'}`}>
              <Shield size={12} /> {runtimeStatus.isProductionHttpsCompliant ? 'HTTPS / Contexte Sécurisé' : 'HTTPS Requis'}
            </span>
          </div>
        </div>
      </div>

      {/* Navigation Sub-Tabs */}
      <div className="flex flex-wrap items-center gap-2 p-1.5 bg-slate-100 dark:bg-white/5 rounded-2xl border border-slate-200 dark:border-white/10">
        {[
          { id: 'overview', label: 'Vue d\'ensemble & Statut', icon: Activity },
          { id: 'keys', label: `Gestion des Clés (${keys.length})`, icon: Key },
          { id: 'sign', label: 'Signer un Document', icon: FileCheck },
          { id: 'verify', label: 'Vérifier une Signature', icon: Shield },
          { id: 'documents', label: `Documents Signés (${signedDocs.length})`, icon: FileText },
          { id: 'logs', label: `Journaux d'Audit (${auditLogs.length})`, icon: Clock },
          { id: 'tests', label: 'Auto-Tests Cryptographiques', icon: Terminal },
        ].map((tab) => (
          <button
            key={tab.id}
            onClick={() => setActiveSubTab(tab.id as any)}
            className={`px-3.5 py-2 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition-all ${
              activeSubTab === tab.id
                ? 'bg-white dark:bg-[#0f172a] text-indigo-600 dark:text-indigo-400 shadow-sm border border-slate-200 dark:border-white/10'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <tab.icon size={14} />
            <span>{tab.label}</span>
          </button>
        ))}
      </div>

      {/* SUB-TAB 1: OVERVIEW */}
      {activeSubTab === 'overview' && (
        <div className="space-y-6">
          {/* Key Metrics */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white dark:bg-[#0a0a0a] rounded-2xl p-5 border border-slate-200 dark:border-white/10 shadow-sm">
              <div className="flex items-center justify-between text-slate-500 text-xs mb-2">
                <span>Paires de Clés P-256</span>
                <Key size={16} className="text-indigo-500" />
              </div>
              <p className="text-2xl font-bold text-slate-900 dark:text-white">{keys.length}</p>
              <p className="text-xs text-slate-500 mt-1">Clés générées et protégées localement</p>
            </div>

            <div className="bg-white dark:bg-[#0a0a0a] rounded-2xl p-5 border border-slate-200 dark:border-white/10 shadow-sm">
              <div className="flex items-center justify-between text-slate-500 text-xs mb-2">
                <span>Documents Signés</span>
                <FileCheck size={16} className="text-emerald-500" />
              </div>
              <p className="text-2xl font-bold text-slate-900 dark:text-white">{signedDocs.length}</p>
              <p className="text-xs text-slate-500 mt-1">Avec empreinte SHA-256 et signature</p>
            </div>

            <div className="bg-white dark:bg-[#0a0a0a] rounded-2xl p-5 border border-slate-200 dark:border-white/10 shadow-sm">
              <div className="flex items-center justify-between text-slate-500 text-xs mb-2">
                <span>Événements de Sécurité</span>
                <Activity size={16} className="text-blue-500" />
              </div>
              <p className="text-2xl font-bold text-slate-900 dark:text-white">{auditLogs.length}</p>
              <p className="text-xs text-slate-500 mt-1">Traces d'audit horodatées</p>
            </div>

            <div className="bg-white dark:bg-[#0a0a0a] rounded-2xl p-5 border border-slate-200 dark:border-white/10 shadow-sm">
              <div className="flex items-center justify-between text-slate-500 text-xs mb-2">
                <span>État du Moteur ECC</span>
                {runtimeStatus.webCryptoAvailable && serverStatus?.serverCryptoAvailable !== false ? (
                  <CheckCircle2 size={16} className="text-emerald-500" />
                ) : (
                  <AlertTriangle size={16} className="text-amber-500" />
                )}
              </div>
              <p className={`text-base font-bold flex items-center gap-1.5 ${
                runtimeStatus.webCryptoAvailable && runtimeStatus.isProductionHttpsCompliant
                  ? 'text-emerald-600 dark:text-emerald-400'
                  : 'text-amber-600 dark:text-amber-400'
              }`}>
                <span className={`w-2.5 h-2.5 rounded-full ${
                  runtimeStatus.webCryptoAvailable && runtimeStatus.isProductionHttpsCompliant ? 'bg-emerald-500' : 'bg-amber-500'
                }`} />
                {serverStatus?.status === 'operational' ? 'Opérationnel (Client + Serveur)' : isLoading ? 'Vérification...' : 'Moteur Client Actif'}
              </p>
              <p className="text-xs text-slate-500 mt-1">
                {serverStatus
                  ? `${serverStatus.verifiedStandard} · ${serverStatus.stats?.verifiedCount || 0} vérif. serveur`
                  : 'Web Crypto API P-256 actif'}
              </p>
            </div>
          </div>

          {/* Live Telemetry & Compliance Matrix */}
          <div className="bg-white dark:bg-[#0a0a0a] rounded-2xl p-5 border border-slate-200 dark:border-white/10 grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
            <div className="flex items-start gap-3">
              <Lock size={16} className="text-emerald-500 mt-0.5 shrink-0" />
              <div>
                <p className="font-semibold text-slate-900 dark:text-white">Zéro fuite localStorage</p>
                <p className="text-slate-500 mt-0.5">
                  Clés privées générées avec <code className="font-mono">extractable: false</code> en IndexedDB isolé.
                </p>
              </div>
            </div>
            <div className="flex items-start gap-3">
              <Shield size={16} className={runtimeStatus.isProductionHttpsCompliant ? 'text-emerald-500 mt-0.5 shrink-0' : 'text-amber-500 mt-0.5 shrink-0'} />
              <div>
                <p className="font-semibold text-slate-900 dark:text-white">Politique HTTPS / TLS</p>
                <p className="text-slate-500 mt-0.5">
                  Origine : <span className="font-mono">{runtimeStatus.protocol}//{runtimeStatus.hostname}</span>
                  {serverStatus?.tlsEnforcedInProduction ? ' · TLS forcé en production' : ' · Mode Développement'}
                </p>
              </div>
            </div>
            <div className="flex items-start gap-3">
              <Cpu size={16} className="text-indigo-500 mt-0.5 shrink-0" />
              <div>
                <p className="font-semibold text-slate-900 dark:text-white">Validation Croisée Serveur</p>
                <p className="text-slate-500 mt-0.5">
                  {serverStatus
                    ? `Node.js ${serverStatus.nodeVersion || ''} crypto · ${serverStatus.stats?.rejectedTamperCount || 0} altération(s) bloquée(s)`
                    : 'Connexion au service de vérification serveur...'}
                </p>
              </div>
            </div>
          </div>

          {/* Architecture & Security Principles Card */}
          <div className="bg-white dark:bg-[#0a0a0a] rounded-3xl p-6 sm:p-8 border border-slate-200 dark:border-white/10 shadow-sm">
            <h3 className="text-lg font-bold text-slate-900 dark:text-white mb-2 flex items-center gap-2">
              <Cpu size={20} className="text-indigo-500" />
              Architecture de Protection Cryptographique
            </h3>
            <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mb-6 leading-relaxed">
              Ce module garantit l'authenticité et la non-répudiation des reçus Wi-Fi, des autorisations de routeurs et des manifestes système. Les opérations sensibles sont traitées sans jamais exposer de clé privée en clair.
            </p>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div className="p-4 rounded-2xl bg-slate-50 dark:bg-white/5 border border-slate-200 dark:border-white/10">
                <div className="w-8 h-8 rounded-lg bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 flex items-center justify-center font-bold text-xs mb-3">
                  01
                </div>
                <h4 className="text-sm font-bold text-slate-900 dark:text-white mb-1">Stockage Isolé</h4>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Les clés privées ne sont <strong>jamais enregistrées dans localStorage</strong>. Elles sont isolées dans une base IndexedDB structurée ou traitées de façon volatile.
                </p>
              </div>

              <div className="p-4 rounded-2xl bg-slate-50 dark:bg-white/5 border border-slate-200 dark:border-white/10">
                <div className="w-8 h-8 rounded-lg bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 flex items-center justify-center font-bold text-xs mb-3">
                  02
                </div>
                <h4 className="text-sm font-bold text-slate-900 dark:text-white mb-1">Format Standard SPKI / PEM</h4>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Les clés publiques sont exportées au format standard ASN.1 SubjectPublicKeyInfo (SPKI) encodé en Base64 PEM, compatible avec OpenSSL et RFC 5280.
                </p>
              </div>

              <div className="p-4 rounded-2xl bg-slate-50 dark:bg-white/5 border border-slate-200 dark:border-white/10">
                <div className="w-8 h-8 rounded-lg bg-purple-500/10 text-purple-600 dark:text-purple-400 flex items-center justify-center font-bold text-xs mb-3">
                  03
                </div>
                <h4 className="text-sm font-bold text-slate-900 dark:text-white mb-1">Validation Croisée</h4>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Vérification au choix côté client (Web Crypto API rapide) ou côté serveur via l'endpoint sécurisé <code className="text-[11px] font-mono text-indigo-500">POST /api/security/ecc/verify</code>.
                </p>
              </div>
            </div>

            {/* Quick Actions Bar */}
            <div className="mt-6 pt-6 border-t border-slate-200 dark:border-white/10 flex flex-wrap items-center justify-between gap-4">
              <span className="text-xs text-slate-500">
                Prêt à signer ou vérifier un document ?
              </span>
              <div className="flex items-center gap-3">
                <button
                  onClick={() => setActiveSubTab('keys')}
                  className="px-4 py-2 rounded-xl text-xs font-semibold bg-slate-100 dark:bg-white/10 text-slate-700 dark:text-slate-300 hover:bg-slate-200 transition-colors"
                >
                  Créer une Paire de Clés
                </button>
                <button
                  onClick={() => setActiveSubTab('verify')}
                  className="px-4 py-2 rounded-xl text-xs font-bold bg-indigo-600 hover:bg-indigo-500 text-white transition-colors"
                >
                  Vérifier une Signature
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* SUB-TAB 2: KEY MANAGEMENT */}
      {activeSubTab === 'keys' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Key Generator Form */}
          <div className="bg-white dark:bg-[#0a0a0a] rounded-3xl p-6 border border-slate-200 dark:border-white/10 shadow-sm h-fit">
            <h3 className="text-base font-bold text-slate-900 dark:text-white mb-1 flex items-center gap-2">
              <Key size={18} className="text-indigo-500" />
              Générer une Paire de Clés P-256
            </h3>
            <p className="text-xs text-slate-500 mb-4">
              Génère une paire asymétrique ECDSA sur la courbe NIST P-256 (secp256r1). La clé privée reste strictement confinée dans le magasin sécurisé.
            </p>

            <form onSubmit={handleGenerateKey} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Nom de la Clé *
                </label>
                <input
                  type="text"
                  value={newKeyName}
                  onChange={(e) => setNewKeyName(e.target.value)}
                  placeholder="Ex: Clé Signature Reçus Wi-Fi"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-black/30 text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Usage / Description (Optionnel)
                </label>
                <input
                  type="text"
                  value={newKeyDesc}
                  onChange={(e) => setNewKeyDesc(e.target.value)}
                  placeholder="Ex: Signature des reçus et autorisations MikroTik"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-black/30 text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>

              <div className="p-3 bg-indigo-500/5 rounded-xl border border-indigo-500/10 text-xs space-y-1">
                <div className="flex justify-between text-slate-600 dark:text-slate-400">
                  <span>Courbe :</span>
                  <span className="font-mono font-semibold text-indigo-500">NIST P-256</span>
                </div>
                <div className="flex justify-between text-slate-600 dark:text-slate-400">
                  <span>Hachage :</span>
                  <span className="font-mono font-semibold text-emerald-500">SHA-256</span>
                </div>
                <div className="flex justify-between text-slate-600 dark:text-slate-400">
                  <span>Format d'export :</span>
                  <span className="font-mono font-semibold text-slate-700 dark:text-slate-300">SPKI PEM / JWK</span>
                </div>
              </div>

              <button
                type="submit"
                disabled={isGeneratingKey}
                className="w-full py-3 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold flex items-center justify-center gap-2 transition-colors shadow-md shadow-indigo-600/20"
              >
                {isGeneratingKey ? (
                  <RefreshCw size={14} className="animate-spin" />
                ) : (
                  <Key size={14} />
                )}
                <span>Générer la Paire de Clés ECC</span>
              </button>
            </form>
          </div>

          {/* List of Public Keys */}
          <div className="lg:col-span-2 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                Paires de Clés Enregistrées ({keys.length})
              </h3>
              <button
                onClick={refreshAll}
                className="text-xs text-indigo-600 dark:text-indigo-400 flex items-center gap-1 hover:underline"
              >
                <RefreshCw size={12} /> Actualiser
              </button>
            </div>

            {keys.length === 0 ? (
              <div className="p-8 text-center bg-white dark:bg-[#0a0a0a] rounded-3xl border border-slate-200 dark:border-white/10 text-slate-500">
                <Key size={32} className="mx-auto mb-2 text-slate-400 opacity-50" />
                <p className="text-sm font-semibold">Aucune clé ECC générée pour l'instant.</p>
                <p className="text-xs text-slate-400 mt-1">Créez votre première paire de clés P-256 pour commencer à signer vos documents.</p>
              </div>
            ) : (
              keys.map((key) => (
                <div
                  key={key.id}
                  className={`bg-white dark:bg-[#0a0a0a] rounded-2xl p-5 border shadow-sm space-y-3 ${
                    key.status === 'revoked'
                      ? 'border-amber-500/30 opacity-85'
                      : 'border-slate-200 dark:border-white/10'
                  }`}
                >
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div>
                      <h4 className="font-bold text-sm text-slate-900 dark:text-white">{key.name}</h4>
                      <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-500 mt-0.5">
                        <span className="font-mono font-semibold text-indigo-600 dark:text-indigo-400">{key.namedCurve}</span>
                        <span aria-hidden="true">·</span>
                        <span className={key.status === 'revoked' ? 'text-amber-600 dark:text-amber-400 font-semibold' : 'text-emerald-600 dark:text-emerald-400 font-semibold'}>
                          {key.status === 'revoked' ? 'Révoquée' : 'Active'}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>{key.nonExtractable ? 'Clé privée non-extractible' : 'Isolée IDB'}</span>
                        <span aria-hidden="true">·</span>
                        <span>{key.signedCount || 0} signature{(key.signedCount || 0) > 1 ? 's' : ''}</span>
                      </div>
                      <p className="text-xs text-slate-500 mt-1">{key.description || 'Paire de clés de signature'}</p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        onClick={() => handleDownloadPem(key)}
                        className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-white/10 hover:bg-slate-100 dark:hover:bg-white/5 text-xs text-slate-700 dark:text-slate-300 flex items-center gap-1 transition-colors"
                        title="Télécharger la clé publique au format SPKI PEM"
                      >
                        <Download size={13} /> PEM
                      </button>
                      <button
                        onClick={() => handleDownloadJwk(key)}
                        className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-white/10 hover:bg-slate-100 dark:hover:bg-white/5 text-xs text-slate-700 dark:text-slate-300 flex items-center gap-1 transition-colors"
                        title="Télécharger la clé publique au format JWK JSON"
                      >
                        <Download size={13} /> JWK
                      </button>
                      <button
                        onClick={() => handleCopy(key.publicKeySpkiPem, `Clé publique PEM (${key.name})`)}
                        className="px-2.5 py-1.5 rounded-lg bg-indigo-500/10 hover:bg-indigo-500/20 text-xs font-semibold text-indigo-600 dark:text-indigo-400 flex items-center gap-1 transition-colors"
                      >
                        {isCopied?.includes(key.name) ? <Check size={13} /> : <Copy size={13} />}
                        Copier PEM
                      </button>
                      {key.status === 'active' && (
                        pendingRevokeKeyId === key.id ? (
                          <div className="flex items-center gap-1">
                            <button
                              onClick={() => handleRevokeKey(key)}
                              className="px-2.5 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-500 text-white text-xs font-semibold transition-colors"
                            >
                              Confirmer
                            </button>
                            <button
                              onClick={() => setPendingRevokeKeyId(null)}
                              className="px-2 py-1.5 rounded-lg text-xs text-slate-500 hover:text-slate-800 dark:hover:text-white"
                            >
                              Annuler
                            </button>
                          </div>
                        ) : (
                          <button
                            onClick={() => setPendingRevokeKeyId(key.id)}
                            className="px-2.5 py-1.5 rounded-lg border border-amber-500/30 text-amber-600 dark:text-amber-400 hover:bg-amber-500/10 text-xs font-medium transition-colors"
                          >
                            Révoquer
                          </button>
                        )
                      )}
                    </div>
                  </div>

                  {/* Fingerprint & Raw Key Details */}
                  <div className="p-3 bg-slate-50 dark:bg-white/5 rounded-xl border border-slate-200 dark:border-white/10 space-y-1.5 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-slate-500">Empreinte SHA-256 :</span>
                      <code className="font-mono text-[11px] font-semibold text-slate-900 dark:text-white break-all text-right">
                        {key.keyFingerprint}
                      </code>
                    </div>
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="text-slate-500">Créée le :</span>
                      <span className="text-slate-700 dark:text-slate-300">
                        {new Date(key.createdAt).toLocaleString()}
                      </span>
                    </div>
                  </div>

                  {/* Public Key SPKI PEM & JWK preview */}
                  <details className="text-xs">
                    <summary className="cursor-pointer text-indigo-600 dark:text-indigo-400 hover:underline font-medium">
                      Afficher les formats publics SPKI PEM et JWK
                    </summary>
                    <div className="mt-2 space-y-2">
                      <pre className="p-3 bg-slate-900 text-slate-200 rounded-xl font-mono text-[11px] overflow-x-auto whitespace-pre">
                        {key.publicKeySpkiPem}
                      </pre>
                      <div className="flex items-center justify-between text-[11px] text-slate-500">
                        <span>Format JSON Web Key (JWK public uniquement)</span>
                        <button
                          type="button"
                          onClick={() => handleCopy(JSON.stringify(key.publicKeyJwk, null, 2), `JWK (${key.name})`)}
                          className="text-indigo-500 hover:underline flex items-center gap-1"
                        >
                          <Copy size={11} /> Copier JWK
                        </button>
                      </div>
                      <pre className="p-3 bg-slate-900 text-indigo-300 rounded-xl font-mono text-[11px] overflow-x-auto whitespace-pre">
                        {JSON.stringify(key.publicKeyJwk, null, 2)}
                      </pre>
                    </div>
                  </details>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* SUB-TAB 3: SIGN DOCUMENT */}
      {activeSubTab === 'sign' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Signer Form */}
          <div className="bg-white dark:bg-[#0a0a0a] rounded-3xl p-6 sm:p-8 border border-slate-200 dark:border-white/10 shadow-sm space-y-4">
            <div>
              <h3 className="text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <FileCheck size={20} className="text-indigo-500" />
                Signature Numérique de Document
              </h3>
              <p className="text-xs text-slate-500 mt-1">
                Génère une signature numérique irréfutable en utilisant votre clé privée ECDSA P-256 sur l'empreinte SHA-256 du document.
              </p>
            </div>

            {/* Quick Template Presets */}
            <div>
              <span className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1.5">
                Modèles de documents rapides :
              </span>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => loadPresetDocument('wifi_receipt')}
                  className="px-2.5 py-1 rounded-lg bg-indigo-50 dark:bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 border border-indigo-200 dark:border-indigo-500/20 text-xs font-medium hover:bg-indigo-100 transition-colors"
                >
                  Reçu Wi-Fi Hotspot
                </button>
                <button
                  type="button"
                  onClick={() => loadPresetDocument('router_license')}
                  className="px-2.5 py-1 rounded-lg bg-purple-50 dark:bg-purple-500/10 text-purple-600 dark:text-purple-400 border border-purple-200 dark:border-purple-500/20 text-xs font-medium hover:bg-purple-100 transition-colors"
                >
                  Certificat Routeur MikroTik
                </button>
                <button
                  type="button"
                  onClick={() => loadPresetDocument('audit_manifest')}
                  className="px-2.5 py-1 rounded-lg bg-emerald-50 dark:bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-500/20 text-xs font-medium hover:bg-emerald-100 transition-colors"
                >
                  Manifeste Système
                </button>
              </div>
            </div>

            <form onSubmit={handleSignDocument} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Clé Asymétrique Émettrice *
                </label>
                {keys.filter((k) => k.status === 'active').length === 0 ? (
                  <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-500/10 border border-amber-200 dark:border-amber-500/20 text-xs text-amber-700 dark:text-amber-300 flex items-center justify-between">
                    <span>Aucune clé ECC active disponible.</span>
                    <button
                      type="button"
                      onClick={() => setActiveSubTab('keys')}
                      className="font-bold underline"
                    >
                      Créer une clé active
                    </button>
                  </div>
                ) : (
                  <select
                    value={selectedKeyId}
                    onChange={(e) => setSelectedKeyId(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-black/30 text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  >
                    {keys
                      .filter((k) => k.status === 'active')
                      .map((k) => (
                        <option key={k.id} value={k.id}>
                          {k.name} ({k.keyFingerprint.slice(0, 14)}...)
                        </option>
                      ))}
                  </select>
                )}
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Titre du Document
                </label>
                <input
                  type="text"
                  value={documentTitle}
                  onChange={(e) => setDocumentTitle(e.target.value)}
                  placeholder="Ex: Reçu de paiement #48102"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-black/30 text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Contenu du Document (Texte, JSON ou Payload à sceller) *
                </label>
                <textarea
                  rows={8}
                  value={documentContent}
                  onChange={(e) => setDocumentContent(e.target.value)}
                  placeholder="Collez ici le contenu texte ou JSON du document à signer..."
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-black/30 font-mono text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>

              <button
                type="submit"
                disabled={isSigning || keys.length === 0}
                className="w-full py-3 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white text-xs font-bold flex items-center justify-center gap-2 transition-colors shadow-lg shadow-indigo-600/30"
              >
                {isSigning ? (
                  <RefreshCw size={14} className="animate-spin" />
                ) : (
                  <FileCheck size={14} />
                )}
                <span>Signer Numériquement (ECDSA P-256 + SHA-256)</span>
              </button>
            </form>
          </div>

          {/* Last Signed Result / Preview */}
          <div className="space-y-4">
            <h3 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <CheckCircle2 size={18} className="text-emerald-500" />
              Résultat Cryptographique de la Signature
            </h3>

            {!lastSignedDoc ? (
              <div className="bg-slate-50 dark:bg-white/5 rounded-3xl p-8 border border-slate-200 dark:border-white/10 text-center text-slate-500 flex flex-col items-center justify-center h-80">
                <FileCheck size={40} className="text-slate-400 mb-2 opacity-40" />
                <p className="text-sm font-semibold">Aucun document signé durant cette session.</p>
                <p className="text-xs text-slate-400 mt-1 max-w-sm">
                  Remplissez le formulaire de gauche et cliquez sur « Signer Numériquement » pour obtenir l'empreinte SHA-256 et la signature ECDSA.
                </p>
              </div>
            ) : (
              <div className="bg-white dark:bg-[#0a0a0a] rounded-3xl p-6 border border-emerald-500/30 shadow-sm space-y-4">
                <div className="flex items-center justify-between pb-3 border-b border-slate-200 dark:border-white/10">
                  <div>
                    <h4 className="font-bold text-sm text-slate-900 dark:text-white">
                      {lastSignedDoc.documentTitle}
                    </h4>
                    <p className="text-[11px] text-slate-500">
                      Signé le {new Date(lastSignedDoc.signedAt).toLocaleString()} · ECDSA P-256 + SHA-256
                    </p>
                  </div>
                  <span className="text-emerald-600 dark:text-emerald-400 font-semibold text-xs flex items-center gap-1">
                    <CheckCircle2 size={14} /> Authentique
                  </span>
                </div>

                {/* SHA-256 Digest */}
                <div>
                  <div className="flex justify-between items-center text-xs mb-1">
                    <span className="font-semibold text-slate-700 dark:text-slate-300">Empreinte Document (SHA-256 Hash) :</span>
                    <button
                      onClick={() => handleCopy(lastSignedDoc.documentHash, 'Empreinte SHA-256')}
                      className="text-indigo-600 dark:text-indigo-400 text-[11px] flex items-center gap-1 hover:underline"
                    >
                      <Copy size={11} /> Copier
                    </button>
                  </div>
                  <div className="p-2.5 rounded-xl bg-slate-900 text-emerald-400 font-mono text-[11px] break-all select-all">
                    {lastSignedDoc.documentHash}
                  </div>
                </div>

                {/* Digital Signature Base64 */}
                <div>
                  <div className="flex justify-between items-center text-xs mb-1">
                    <span className="font-semibold text-slate-700 dark:text-slate-300">Signature ECDSA P-256 (Base64) :</span>
                    <button
                      onClick={() => handleCopy(lastSignedDoc.signatureBase64, 'Signature Base64')}
                      className="text-indigo-600 dark:text-indigo-400 text-[11px] flex items-center gap-1 hover:underline"
                    >
                      <Copy size={11} /> Copier
                    </button>
                  </div>
                  <div className="p-2.5 rounded-xl bg-slate-900 text-indigo-300 font-mono text-[11px] break-all select-all max-h-24 overflow-y-auto">
                    {lastSignedDoc.signatureBase64}
                  </div>
                </div>

                {/* Actions */}
                <div className="pt-2 flex flex-wrap gap-2">
                  <button
                    onClick={() => loadDocToVerify(lastSignedDoc)}
                    className="flex-1 py-2 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold flex items-center justify-center gap-1.5 transition-colors"
                  >
                    <Shield size={14} /> Tester la Vérification
                  </button>
                  <button
                    onClick={() => {
                      const jsonExport = JSON.stringify(lastSignedDoc, null, 2);
                      handleCopy(jsonExport, 'Paquet Cryptographique Document');
                    }}
                    className="py-2 px-3 rounded-xl bg-slate-100 dark:bg-white/10 text-slate-700 dark:text-slate-300 text-xs font-semibold hover:bg-slate-200 transition-colors"
                  >
                    Exporter Paquet JSON
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* SUB-TAB 4: VERIFY SIGNATURE & TAMPER DETECTION */}
      {activeSubTab === 'verify' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Verification Input Form */}
          <div className="bg-white dark:bg-[#0a0a0a] rounded-3xl p-6 sm:p-8 border border-slate-200 dark:border-white/10 shadow-sm space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <h3 className="text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
                  <Shield size={20} className="text-indigo-500" />
                  Vérification Cryptographique
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Vérification de la validité de la signature ECDSA et détection d'altération post-signature.
                </p>
              </div>

              {/* Mode switch: client vs server */}
              <div className="flex items-center gap-1 bg-slate-100 dark:bg-white/10 p-1 rounded-xl text-xs shrink-0">
                <button
                  type="button"
                  onClick={() => setVerifyMode('client')}
                  className={`px-2.5 py-1 rounded-lg font-semibold transition-colors ${
                    verifyMode === 'client'
                      ? 'bg-white dark:bg-[#0f172a] text-indigo-600 dark:text-indigo-400 shadow-sm'
                      : 'text-slate-500 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  Web Crypto
                </button>
                <button
                  type="button"
                  onClick={() => setVerifyMode('server')}
                  className={`px-2.5 py-1 rounded-lg font-semibold transition-colors ${
                    verifyMode === 'server'
                      ? 'bg-white dark:bg-[#0f172a] text-indigo-600 dark:text-indigo-400 shadow-sm'
                      : 'text-slate-500 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  Serveur Node.js
                </button>
              </div>
            </div>

            <form onSubmit={handleVerifySignature} className="space-y-4">
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Contenu du Document à Vérifier *
                  </label>
                  <button
                    type="button"
                    onClick={handleTamperTest}
                    className="text-[11px] text-amber-600 dark:text-amber-400 hover:underline font-semibold flex items-center gap-1"
                  >
                    <AlertTriangle size={12} /> Simuler une Altération (Test)
                  </button>
                </div>
                <textarea
                  rows={6}
                  value={verifyContent}
                  onChange={(e) => setVerifyContent(e.target.value)}
                  placeholder="Collez ici le texte ou le JSON du document à vérifier..."
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-black/30 font-mono text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Signature Numérique (Base64 ou Hexadécimal) *
                </label>
                <input
                  type="text"
                  value={verifySignatureInput}
                  onChange={(e) => setVerifySignatureInput(e.target.value)}
                  placeholder="Ex: MEQCICv... ou chaîne hexadécimale de la signature ECDSA"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-black/30 font-mono text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Clé Publique de l'Émetteur (SPKI PEM ou JWK) *
                </label>
                <textarea
                  rows={4}
                  value={verifyPublicKeyPem}
                  onChange={(e) => setVerifyPublicKeyPem(e.target.value)}
                  placeholder="-----BEGIN PUBLIC KEY-----&#10;MFkwEwYHKoZIzj0CAQYIKoZIzj0DAQcDQgAE...&#10;-----END PUBLIC KEY-----"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-black/30 font-mono text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Empreinte SHA-256 Attendue (Optionnel pour contrôle strict)
                </label>
                <input
                  type="text"
                  value={verifyExpectedHash}
                  onChange={(e) => setVerifyExpectedHash(e.target.value)}
                  placeholder="Ex: a8b3f1..."
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-black/30 font-mono text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>

              <button
                type="submit"
                disabled={isVerifying}
                className="w-full py-3 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white text-xs font-bold flex items-center justify-center gap-2 transition-colors shadow-lg shadow-indigo-600/30"
              >
                {isVerifying ? (
                  <RefreshCw size={14} className="animate-spin" />
                ) : (
                  <Shield size={14} />
                )}
                <span>Vérifier la Signature Cryptographique</span>
              </button>
            </form>
          </div>

          {/* Verification Verdict Display */}
          <div className="space-y-4">
            <h3 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <Activity size={18} className="text-indigo-500" />
              Verdict Cryptographique & Analyse d'Intégrité
            </h3>

            {!verificationResult ? (
              <div className="bg-slate-50 dark:bg-white/5 rounded-3xl p-8 border border-slate-200 dark:border-white/10 text-center text-slate-500 flex flex-col items-center justify-center h-80">
                <Shield size={40} className="text-slate-400 mb-2 opacity-40" />
                <p className="text-sm font-semibold">En attente de vérification.</p>
                <p className="text-xs text-slate-400 mt-1 max-w-sm">
                  Renseignez le document, sa signature et la clé publique pour lancer le contrôle mathématique ECDSA P-256.
                </p>
              </div>
            ) : verificationResult.valid && !verificationResult.tampered ? (
              /* SUCCESS VERDICT */
              <div className="bg-emerald-500/10 rounded-3xl p-6 sm:p-8 border border-emerald-500/30 text-emerald-900 dark:text-emerald-100 space-y-4 animate-in fade-in">
                <div className="flex items-center gap-3">
                  <div className="w-12 h-12 rounded-2xl bg-emerald-500 text-white flex items-center justify-center shadow-lg shadow-emerald-500/30 shrink-0">
                    <CheckCircle2 size={24} />
                  </div>
                  <div>
                    <h4 className="text-lg font-bold text-emerald-800 dark:text-emerald-300">
                      Signature Authentique et Valide
                    </h4>
                    <p className="text-xs text-emerald-700 dark:text-emerald-400">
                      Vérifié via {verifyMode === 'server' ? 'Node.js crypto.verify' : 'W3C Web Crypto API'} en {verificationResult.timeElapsedMs} ms.
                    </p>
                  </div>
                </div>

                <div className="p-4 rounded-2xl bg-white/60 dark:bg-black/30 border border-emerald-500/20 space-y-2 text-xs">
                  <div className="flex justify-between items-center">
                    <span className="text-slate-600 dark:text-slate-400">Intégrité du document :</span>
                    <span className="font-bold text-emerald-600 dark:text-emerald-400">Intact (0 altération)</span>
                  </div>
                  <div className="flex justify-between items-center">
                    <span className="text-slate-600 dark:text-slate-400">Algorithme utilisé :</span>
                    <span className="font-mono font-semibold">ECDSA P-256 + SHA-256</span>
                  </div>
                  <div className="pt-2 border-t border-emerald-500/20">
                    <span className="text-slate-500 block text-[11px] mb-1">Empreinte SHA-256 vérifiée :</span>
                    <code className="font-mono text-[11px] text-slate-900 dark:text-white break-all">
                      {verificationResult.computedHash}
                    </code>
                  </div>
                </div>

                <div className="flex items-center gap-2 text-xs text-emerald-700 dark:text-emerald-300 font-medium">
                  <Check size={14} className="shrink-0" />
                  <span>Le document n'a subi aucune modification depuis sa signature par l'émetteur légitime.</span>
                </div>
              </div>
            ) : (
              /* FAILURE / TAMPER DETECTED VERDICT */
              <div className="bg-rose-500/10 rounded-3xl p-6 sm:p-8 border border-rose-500/30 text-rose-900 dark:text-rose-100 space-y-4 animate-in fade-in">
                <div className="flex items-center gap-3">
                  <div className="w-12 h-12 rounded-2xl bg-rose-600 text-white flex items-center justify-center shadow-lg shadow-rose-600/30 shrink-0 animate-bounce">
                    <XCircle size={24} />
                  </div>
                  <div>
                    <h4 className="text-lg font-bold text-rose-700 dark:text-rose-300">
                      Échec Cryptographique : Altération Détectée !
                    </h4>
                    <p className="text-xs text-rose-600 dark:text-rose-400">
                      La signature mathématique ne correspond pas au contenu du document.
                    </p>
                  </div>
                </div>

                <div className="p-4 rounded-2xl bg-white/60 dark:bg-black/30 border border-rose-500/20 space-y-2 text-xs">
                  <div className="flex justify-between items-center text-rose-700 dark:text-rose-300 font-semibold">
                    <span>Statut :</span>
                    <span>Document Altéré / Falsifié</span>
                  </div>
                  {verificationResult.error && (
                    <div className="text-[11px] text-rose-600 dark:text-rose-400">
                      Raison : {verificationResult.error}
                    </div>
                  )}
                  <div className="pt-2 border-t border-rose-500/20">
                    <span className="text-slate-500 block text-[11px] mb-1">Empreinte calculée du document altéré :</span>
                    <code className="font-mono text-[11px] text-rose-700 dark:text-rose-300 break-all">
                      {verificationResult.computedHash}
                    </code>
                  </div>
                  {verificationResult.expectedHash && (
                    <div>
                      <span className="text-slate-500 block text-[11px] mb-1">Empreinte originale attendue :</span>
                      <code className="font-mono text-[11px] text-slate-700 dark:text-slate-300 break-all">
                        {verificationResult.expectedHash}
                      </code>
                    </div>
                  )}
                </div>

                <p className="text-xs text-rose-700 dark:text-rose-300 font-medium">
                  Rejet immédiat : ce document a été altéré après signature, ou la clé publique fournie n'est pas celle de l'émetteur légitime.
                </p>
              </div>
            )}
          </div>
        </div>
      )}

      {/* SUB-TAB 5: SIGNED DOCUMENTS LEDGER */}
      {activeSubTab === 'documents' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                Registre des Documents Signés ({signedDocs.length})
              </h3>
              <p className="text-xs text-slate-500">
                Documents archivés avec signature cryptographique ECDSA P-256 et empreinte SHA-256.
              </p>
            </div>
            <button
              onClick={() => setActiveSubTab('sign')}
              className="px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold flex items-center gap-1.5 transition-colors"
            >
              <FileCheck size={14} /> Nouveau Document
            </button>
          </div>

          {signedDocs.length === 0 ? (
            <div className="p-8 text-center bg-white dark:bg-[#0a0a0a] rounded-3xl border border-slate-200 dark:border-white/10 text-slate-500">
              <FileText size={32} className="mx-auto mb-2 text-slate-400 opacity-50" />
              <p className="text-sm font-semibold">Aucun document signé archivé.</p>
              <p className="text-xs text-slate-400 mt-1">Utilisez l'onglet « Signer un Document » pour créer vos premiers documents sécurisés.</p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {signedDocs.map((doc) => (
                <div
                  key={doc.id}
                  className="bg-white dark:bg-[#0a0a0a] rounded-2xl p-5 border border-slate-200 dark:border-white/10 shadow-sm space-y-3"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h4 className="font-bold text-sm text-slate-900 dark:text-white">{doc.documentTitle}</h4>
                      <p className="text-[11px] text-slate-500">Signé le {new Date(doc.signedAt).toLocaleString()}</p>
                    </div>
                    {pendingDeleteDocId === doc.id ? (
                      <div className="flex items-center gap-1.5">
                        <button
                          onClick={async () => {
                            await deleteSignedDocument(doc.id);
                            setPendingDeleteDocId(null);
                            await refreshAll();
                            toast.success('Document supprimé du registre.');
                          }}
                          className="px-2 py-1 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-[11px] font-semibold"
                        >
                          Supprimer
                        </button>
                        <button
                          onClick={() => setPendingDeleteDocId(null)}
                          className="px-2 py-1 rounded-lg text-[11px] text-slate-500 hover:text-slate-800 dark:hover:text-white"
                        >
                          Annuler
                        </button>
                      </div>
                    ) : (
                      <button
                        onClick={() => setPendingDeleteDocId(doc.id)}
                        className="text-slate-400 hover:text-red-500 p-1 rounded-lg transition-colors"
                        title="Supprimer ce document"
                      >
                        <Trash2 size={14} />
                      </button>
                    )}
                  </div>

                  <div className="p-3 bg-slate-50 dark:bg-white/5 rounded-xl border border-slate-200 dark:border-white/10 text-xs space-y-1">
                    <div className="flex justify-between items-center">
                      <span className="text-slate-500">Clé Émettrice :</span>
                      <span className="font-mono text-[11px] font-semibold text-indigo-500">
                        {doc.keyFingerprint.slice(0, 16)}...
                      </span>
                    </div>
                    <div className="flex justify-between items-center">
                      <span className="text-slate-500">Hachage SHA-256 :</span>
                      <span className="font-mono text-[11px] font-semibold text-emerald-500">
                        {doc.documentHash.slice(0, 16)}...
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 pt-1">
                    <button
                      onClick={() => loadDocToVerify(doc)}
                      className="flex-1 py-2 px-3 rounded-xl bg-indigo-50 dark:bg-indigo-500/10 hover:bg-indigo-100 text-indigo-600 dark:text-indigo-400 text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors"
                    >
                      <Shield size={13} /> Vérifier Intégrité
                    </button>
                    <button
                      onClick={() => handleCopy(doc.signatureBase64, 'Signature Base64')}
                      className="py-2 px-3 rounded-xl border border-slate-200 dark:border-white/10 hover:bg-slate-100 dark:hover:bg-white/5 text-slate-700 dark:text-slate-300 text-xs font-semibold flex items-center gap-1 transition-colors"
                    >
                      <Copy size={13} />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* SUB-TAB 6: SECURITY AUDIT LOGS */}
      {activeSubTab === 'logs' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                Journaux d'Audit Cryptographique ({auditLogs.length})
              </h3>
              <p className="text-xs text-slate-500">
                Traçabilité horodatée de toutes les opérations de génération de clés, signatures et détections d'altération.
              </p>
            </div>
            <button
              onClick={refreshAll}
              className="text-xs text-indigo-600 dark:text-indigo-400 flex items-center gap-1 hover:underline"
            >
              <RefreshCw size={12} /> Actualiser
            </button>
          </div>

          <div className="bg-white dark:bg-[#0a0a0a] rounded-3xl border border-slate-200 dark:border-white/10 overflow-hidden shadow-sm">
            {auditLogs.length === 0 ? (
              <div className="p-8 text-center text-slate-500 text-xs">
                Aucun journal de sécurité pour l'instant.
              </div>
            ) : (
              <div className="divide-y divide-slate-200 dark:divide-white/10">
                {auditLogs.map((log) => (
                  <div key={log.id} className="p-4 flex items-start gap-3 hover:bg-slate-50 dark:hover:bg-white/5 transition-colors">
                    <div className="mt-0.5 shrink-0">
                      {log.status === 'success' && <CheckCircle2 size={16} className="text-emerald-500" />}
                      {log.status === 'warning' && <AlertTriangle size={16} className="text-amber-500" />}
                      {log.status === 'danger' && <XCircle size={16} className="text-rose-500" />}
                    </div>

                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono text-xs font-bold text-slate-900 dark:text-white">
                          {log.action}
                        </span>
                        <span className="text-[11px] text-slate-400 shrink-0">
                          {new Date(log.timestamp).toLocaleString()}
                        </span>
                      </div>
                      <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5 break-words">
                        {log.details}
                      </p>
                      {log.keyFingerprint && (
                        <p className="text-[11px] font-mono text-slate-400 mt-1">
                          Fingerprint : {log.keyFingerprint}
                        </p>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* SUB-TAB 7: SELF-TESTS & FORMAL VERIFICATION */}
      {activeSubTab === 'tests' && (
        <div className="bg-white dark:bg-[#0a0a0a] rounded-3xl p-6 sm:p-8 border border-slate-200 dark:border-white/10 shadow-sm space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h3 className="text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <Terminal size={20} className="text-indigo-500" />
                Auto-Tests Cryptographiques Formels
              </h3>
              <p className="text-xs text-slate-500 mt-1">
                Exécute une batterie de tests réels : génération de clé P-256, signature numérique, vérification mathématique et rejet d'un document altéré.
              </p>
            </div>
            <button
              onClick={handleRunSelfTests}
              disabled={isRunningTests}
              className="px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold flex items-center gap-2 transition-colors shadow-lg shadow-indigo-600/30"
            >
              {isRunningTests ? <RefreshCw size={14} className="animate-spin" /> : <Terminal size={14} />}
              <span>Exécuter la Suite de Tests</span>
            </button>
          </div>

          {!testReport ? (
            <div className="p-8 text-center bg-slate-50 dark:bg-white/5 rounded-2xl border border-slate-200 dark:border-white/10 text-slate-500">
              <Cpu size={32} className="mx-auto mb-2 text-slate-400 opacity-50" />
              <p className="text-sm font-semibold">Aucun rapport de test récent.</p>
              <p className="text-xs text-slate-400 mt-1">Cliquez sur « Exécuter la Suite de Tests » pour valider le moteur ECDSA P-256.</p>
            </div>
          ) : (
            <div className="space-y-4">
              <div className={`p-4 rounded-2xl border flex items-center justify-between ${
                testReport.allPassed
                  ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-900 dark:text-emerald-100'
                  : 'bg-rose-500/10 border-rose-500/30 text-rose-900 dark:text-rose-100'
              }`}>
                <div className="flex items-center gap-3">
                  {testReport.allPassed ? (
                    <CheckCircle2 size={24} className="text-emerald-500 shrink-0" />
                  ) : (
                    <XCircle size={24} className="text-rose-500 shrink-0" />
                  )}
                  <div>
                    <h4 className="font-bold text-sm">
                      {testReport.allPassed ? 'Succès Complet : Tous les tests sont validés !' : 'Échec de la suite de tests'}
                    </h4>
                    <p className="text-xs opacity-80">
                      {testReport.results.length} tests d'intégrité exécutés sur l'API Web Crypto.
                    </p>
                  </div>
                </div>
                <span className="font-bold font-mono text-xs">
                  {testReport.results.filter(r => r.passed).length} / {testReport.results.length} Réussis
                </span>
              </div>

              <div className="space-y-2">
                {testReport.results.map((r, i) => (
                  <div
                    key={i}
                    className="p-3.5 rounded-xl bg-slate-50 dark:bg-white/5 border border-slate-200 dark:border-white/10 flex items-start justify-between gap-3 text-xs"
                  >
                    <div className="flex items-start gap-2.5">
                      {r.passed ? (
                        <CheckCircle2 size={16} className="text-emerald-500 shrink-0 mt-0.5" />
                      ) : (
                        <XCircle size={16} className="text-rose-500 shrink-0 mt-0.5" />
                      )}
                      <div>
                        <span className="font-bold text-slate-900 dark:text-white block">{r.testName}</span>
                        <span className="text-slate-500 dark:text-slate-400 text-[11px]">{r.message}</span>
                      </div>
                    </div>
                    <span className="font-mono text-[11px] text-slate-400 shrink-0">{r.durationMs} ms</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
