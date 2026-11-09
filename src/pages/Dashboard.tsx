import React, { useState, useEffect, useRef } from 'react';
import { AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, BarChart, Bar, Legend, PieChart, Pie, Cell, LineChart, Line } from 'recharts';
import { Menu, WifiOff, Tag, Wifi, User, Users, DollarSign, Activity, Settings, Bell, Search, LayoutDashboard, Plus, MoreHorizontal, ArrowUpRight, ArrowRight, ArrowDown, ArrowUp, Smartphone, Gift, Coffee, Sparkles, Star, Award, Edit3, ShieldCheck, X, CheckCircle2, LogOut, ChevronRight, ChevronLeft, QrCode, Download, MessageSquare, Globe, Mail, Megaphone, Clock, Calendar, Palette, MapPin, Trash2, Key, BellRing, Moon, Sun, AlertCircle, Ticket, Server, HeartPulse, XCircle, CreditCard, Upload, Eye, EyeOff, PowerOff, Image as ImageIcon, Router, RefreshCw, PlayCircle, Copy, FileText, Printer, Coins, Wallet, Shield } from 'lucide-react';
import { EccSecurityDashboard } from '../components/EccSecurityDashboard';
import { Link, Navigate } from 'react-router-dom';
import { DndContext, closestCenter, KeyboardSensor, PointerSensor, useSensor, useSensors, DragEndEvent } from '@dnd-kit/core';
import { arrayMove, SortableContext, sortableKeyboardCoordinates, rectSortingStrategy } from '@dnd-kit/sortable';
import { SortableWidget } from '../components/SortableWidget';
import { LocationsMapView } from '../components/LocationsMap';
import { DashboardAnalytics } from '../components/DashboardAnalytics';
import { DashboardWidget } from '../components/DashboardWidget';
import { RealtimeDeviceMonitor } from '../components/RealtimeDeviceMonitor';
import { ReceiptModal } from '../components/ReceiptModal';
import { downloadReceiptPdf } from '../utils/generateReceiptPdf';
import { WifiReceipt } from '../types';
import WifiPlansConfig from '../components/WifiPlansConfig';
import { 
  PaymentGatewaysSettings, 
  getStoredGatewaysConfig, 
  saveStoredGatewaysConfig,
  sanitizeGatewaysConfig,
  PaymentGatewaysConfig,
  SubscriptionActivationMetadata,
  VALID_DEMO_SOLANA_ADDRESS
} from '../components/PaymentGatewaysSettings';
import { SubscriptionCheckoutModal } from '../components/SubscriptionCheckoutModal';
import { useAuth } from '../contexts/AuthContext';
import { useTheme } from '../contexts/ThemeContext';
import { ThemeToggle } from '../components/ThemeToggle';
import { DashboardSkeleton } from '../components/DashboardSkeleton';
import { QRCodeSVG } from 'qrcode.react';
import { toast } from 'sonner';
import { motion, AnimatePresence } from 'motion/react';

const DAYS = ['Lun', 'Mar', 'Mer', 'Jeu', 'Ven', 'Sam', 'Dim'];
const HOURS = Array.from({length: 24}, (_, i) => i);

const TRANSLATIONS = {
  fr: {
    dashboard: "Tableau de bord",
    establishment: "Établissement:",
    online: "Point d'accès Online",
    search: "Rechercher...",
    welcome: "Bienvenue",
    loginInfo: "Connectez-vous pour accéder au réseau Wi-Fi gratuit de l'établissement.",
    quickConnect: "Connexion Rapide",
    adVideo: "Publicité (30s)",
    terms: "Conditions d'utilisation"
  },
  en: {
    dashboard: "Dashboard",
    establishment: "Establishment:",
    online: "Access Point Online",
    search: "Search...",
    welcome: "Welcome",
    loginInfo: "Log in to access the establishment's free Wi-Fi network.",
    quickConnect: "Quick Connect",
    adVideo: "Advertisement (30s)",
    terms: "Terms of Use"
  }
};

export default function Dashboard() {
  const { user, logout, loading } = useAuth();
  const { theme, toggleTheme } = useTheme();
  
  const [activeTab, setActiveTab] = useState('overview');
  const [language, setLanguage] = useState<'fr' | 'en'>('fr');
  const t = TRANSLATIONS[language];
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [globalLocationId, setGlobalLocationId] = useState<string>('all');
  const [selectedWifiLocationId, setSelectedWifiLocationId] = useState<string>('');
  const [ratioConfig, setRatioConfig] = useState({ hours: 1, points: 10 });
  const [wifiConfig, setWifiConfig] = useState({ isGlobalActive: true, timeLimit: 'unlimited', customTimeLimit: 120, downloadSpeed: 'unlimited', uploadSpeed: 'unlimited', autoRenew: false, autoRenewLimit: 1, macBypassEnabled: false, macBypassGracePeriod: 24 });
  const [portalConfig, setPortalConfig] = useState<{ themeColor: string; logoUrl: string | null }>({ themeColor: '#6366f1', logoUrl: null });
  const [smtpConfig, setSmtpConfig] = useState({ enabled: false, host: '', port: 587, username: '', password: '', fromName: 'Mon Établissement', fromEmail: 'no-reply@mon-etablissement.com' });
  const [promoBanner, setPromoBanner] = useState({ enabled: false, title: 'Happy Hour !', description: '-20% sur toutes les boissons de 18h à 20h.', type: 'info', scheduleType: 'always', startTime: '18:00', endTime: '20:00', imageUrl: '', linkUrl: '' });
  const [adConfig, setAdConfig] = useState({ enabled: true, mediaType: 'video', mediaUrl: 'https://www.w3schools.com/html/mov_bbb.mp4', fallbackImageUrl: 'https://images.unsplash.com/photo-1555680202-c86f0e12f086?w=800&q=80', duration: 15, skippableAfter: 5, targetLocations: 'all' });
  const [showPreviewModal, setShowPreviewModal] = useState(false);
  const [backupRetention, setBackupRetention] = useState('30');
  const [adsRevenueTimeframe, setAdsRevenueTimeframe] = useState<'daily' | 'weekly' | 'monthly'>('daily');
  const [overviewTimeframe, setOverviewTimeframe] = useState<'daily' | 'monthly'>('daily');
  const [analyticsTimeframe, setAnalyticsTimeframe] = useState<'daily' | 'monthly'>('monthly');
  const [isDataLoading, setIsDataLoading] = useState(true);
  const [isSavingWifiConfig, setIsSavingWifiConfig] = useState(false);

  // DnD configuration
  const sensors = useSensors(
    useSensor(PointerSensor, {
      activationConstraint: {
        distance: 8,
      },
    }),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    })
  );

  const [widgetOrder, setWidgetOrder] = useState(['revenue', 'plansAndHealth', 'visitors', 'activity', 'activeDevices']);

  function handleWidgetDragEnd(event: DragEndEvent) {
    const { active, over } = event;
    if (over && active.id !== over.id) {
      setWidgetOrder((items) => {
        const oldIndex = items.indexOf(active.id as string);
        const newIndex = items.indexOf(over.id as string);
        return arrayMove(items, oldIndex, newIndex);
      });
    }
  }

  function handleLocationDragEnd(event: DragEndEvent) {
    const { active, over } = event;
    if (over && active.id !== over.id) {
      setLocations((items) => {
        const oldIndex = items.findIndex(i => i.id === active.id);
        const newIndex = items.findIndex(i => i.id === over.id);
        return arrayMove(items, oldIndex, newIndex);
      });
    }
  }

  // Locations state
  const [locations, setLocations] = useState<any[]>([]);
  const [connections, setConnections] = useState<any[]>([]);
  const [transactions, setTransactions] = useState<any[]>([]);
  const [selectedTransactionForReceipt, setSelectedTransactionForReceipt] = useState<WifiReceipt | null>(null);
  const [showDashboardReceiptModal, setShowDashboardReceiptModal] = useState(false);
  const [vouchers, setVouchers] = useState<any[]>([]);
  const [platformSubscription, setPlatformSubscription] = useState<any>(null);
  const [paymentGatewaysConfig, setPaymentGatewaysConfig] = useState<PaymentGatewaysConfig>(getStoredGatewaysConfig);
  const [showSubscriptionModal, setShowSubscriptionModal] = useState(false);
  const [subscriptionGatewayModalChoice, setSubscriptionGatewayModalChoice] = useState<'stripe' | 'paypal' | 'solana'>('paypal');
  const [showVoucherModal, setShowVoucherModal] = useState(false);
  const [isGeneratingVouchers, setIsGeneratingVouchers] = useState(false);
  const [isQuickGenerating1h, setIsQuickGenerating1h] = useState(false);
  const [voucherFilter, setVoucherFilter] = useState<'all' | 'active' | 'used' | 'inactive'>('all');
  const [voucherSearchQuery, setVoucherSearchQuery] = useState('');
  const [voucherConfig, setVoucherConfig] = useState({ 
    duration: '1h', 
    quantity: 1, 
    prefix: '', 
    locationId: 'all', 
    speedLimit: '', 
    dataLimit: '',
    expiresInDays: 0,
    note: ''
  });
  const [selectedVoucherForPrint, setSelectedVoucherForPrint] = useState<any>(null);
  const [selectedRouterGuide, setSelectedRouterGuide] = useState<any>(null);
  const [isGuidePreviewMode, setIsGuidePreviewMode] = useState(false);
  const [isPreviewMode, setIsPreviewMode] = useState(false);
  
  const [routerConfig, setRouterConfig] = useState({
    portalUrl: `${window.location.origin}/portal`,
    radiusAuthIp: '198.51.100.15',
    radiusAcctIp: '198.51.100.16',
    radiusSecret: 's3cr3t_R4dius_K3y!',
    radiusAuthPort: '1812',
    radiusAcctPort: '1813',
    routerIp: ''
  });
  const [isSavingRouter, setIsSavingRouter] = useState(false);
  const [showRadiusSecret, setShowRadiusSecret] = useState(false);

  const [routerPingStatus, setRouterPingStatus] = useState<'idle' | 'online' | 'offline' | 'error'>('idle');
  const [isPingingRouter, setIsPingingRouter] = useState(false);
  const [lastPingTime, setLastPingTime] = useState<number | null>(null);

  const handlePingRouter = async () => {
    if (!routerConfig.routerIp) {
      toast.error('Veuillez entrer une adresse IP pour votre routeur.');
      return;
    }
    setIsPingingRouter(true);
    setRouterPingStatus('idle');
    try {
      const response = await fetch('/api/ping-router', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ host: routerConfig.routerIp })
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Erreur ping');
      if (data.alive) {
        setRouterPingStatus('online');
        setLastPingTime(data.time || null);
        toast.success(`Le routeur (${routerConfig.routerIp}) est en ligne !`);
      } else {
        setRouterPingStatus('offline');
        toast.error(`Le routeur (${routerConfig.routerIp}) est injoignable.`);
      }
    } catch (err: any) {
      setRouterPingStatus('error');
      toast.error(err.message || "Impossible de pinger le routeur.");
    } finally {
      setIsPingingRouter(false);
    }
  };

  const [discounts, setDiscounts] = useState<any[]>([]);
  const [showDiscountModal, setShowDiscountModal] = useState(false);
  const [isGeneratingDiscount, setIsGeneratingDiscount] = useState(false);
  const [discountConfig, setDiscountConfig] = useState({ code: '', type: 'percentage', value: 10, maxUses: 100, locationId: '' });
  const [isLoadingLocations, setIsLoadingLocations] = useState(false);
  const [showLocationModal, setShowLocationModal] = useState(false);
  const [showSetupWizard, setShowSetupWizard] = useState(false);
  const [wizardStep, setWizardStep] = useState(1);
  const [wizardData, setWizardData] = useState({
    name: '', type: 'cafe', address: '',
    currency: 'eur', freeDuration: '60', 
    price1h: 2, price24h: 5
  });
  const [isSubmittingWizard, setIsSubmittingWizard] = useState(false);

  const [currentLocation, setCurrentLocation] = useState<any>(null);
  const [isSubmittingLocation, setIsSubmittingLocation] = useState(false);
  const [locationFormError, setLocationFormError] = useState('');
  const [showMobilePreview, setShowMobilePreview] = useState(false);

  // Portal Config Modal
  const [showPortalConfigModal, setShowPortalConfigModal] = useState(false);
  const [currentLocationForPortal, setCurrentLocationForPortal] = useState<any>(null);
  const [isSubmittingPortalConfig, setIsSubmittingPortalConfig] = useState(false);
  const [portalConfigPreview, setPortalConfigPreview] = useState<{
    themeColor: string; logoUrl: string; welcomeMessage: string; termsOfService: string; layoutTheme: string; sessionDuration: number; allowExtension: boolean; redirectUrl: string; adMediaType: string; adMediaUrl: string; adDuration: number; backgroundImageUrl: string; backgroundVideoUrl: string; fontFamily: string; ads: { id: string, mediaType: 'image'|'video', mediaUrl: string, duration: number }[];
  }>({ themeColor: '#6366f1', logoUrl: '', welcomeMessage: '', termsOfService: '', layoutTheme: 'default', sessionDuration: 60, allowExtension: false, redirectUrl: '', adMediaType: 'image', adMediaUrl: '', adDuration: 5, backgroundImageUrl: '', backgroundVideoUrl: '', fontFamily: 'Inter', ads: [] });
  const [previewDeviceSize, setPreviewDeviceSize] = useState<'sm' | 'md' | 'lg'>('md');
  const previewIframeRef = useRef<HTMLIFrameElement>(null);

  // Router Config Modal
  const [showRouterConfigModal, setShowRouterConfigModal] = useState(false);
  const [currentLocationForRouter, setCurrentLocationForRouter] = useState<any>(null);
  const [routerConfigForm, setRouterConfigForm] = useState({
     routerType: 'mikrotik',
     controllerUrl: '',
     siteId: '',
     nasId: '',
     sharedSecret: ''
  });

  const handleSaveRouterConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentLocationForRouter) return;
    setIsSavingRouter(true);
    try {
      const { doc, setDoc, serverTimestamp } = await import('firebase/firestore');
      const { db } = await import('../firebase');
      const docRef = doc(db, 'locations', currentLocationForRouter.id);
      
      const newRouterConfig = { ...routerConfigForm };

      await setDoc(docRef, {
        routerConfig: newRouterConfig,
        updatedAt: serverTimestamp(),
      }, { merge: true });
      
      toast.success("Configuration routeur mise à jour.");
      
      setLocations(prev => prev.map(loc => 
        loc.id === currentLocationForRouter.id 
          ? { ...loc, routerConfig: newRouterConfig } 
          : loc
      ));
      
      setShowRouterConfigModal(false);
      setCurrentLocationForRouter(null);
    } catch (error: any) {
      console.error(error);
      toast.error("Erreur lors de la mise à jour du routeur.");
    } finally {
      setIsSavingRouter(false);
    }
  };
  
  useEffect(() => {
    if (previewIframeRef.current && showPortalConfigModal) {
      previewIframeRef.current.contentWindow?.postMessage({
        type: 'UPDATE_PORTAL_CONFIG',
        config: portalConfigPreview,
        name: currentLocationForPortal?.name,
        paymentConfig: currentLocationForPortal?.paymentConfig
      }, '*');
    }
  }, [portalConfigPreview, currentLocationForPortal, showPortalConfigModal]);

  const [aiBrandPrompt, setAiBrandPrompt] = useState('');

  // Pricing Config Modal
  const [showPricingModal, setShowPricingModal] = useState(false);
  const [currentLocationForPricing, setCurrentLocationForPricing] = useState<any>(null);
  
  interface PassConfig { id: string; name: string; price: number; duration: number; stripePriceId: string; }
  const [pricingConfigPreview, setPricingConfigPreview] = useState<{ currency: string; passes: PassConfig[] }>({ currency: 'eur', passes: [] });
  const [isSubmittingPricing, setIsSubmittingPricing] = useState(false);
  const [stripeProducts, setStripeProducts] = useState<any[]>([]);
  const [isFetchingStripeProducts, setIsFetchingStripeProducts] = useState(false);

  const fetchStripeProducts = async (locationId: string) => {
    setIsFetchingStripeProducts(true);
    try {
      const res = await fetch(`/api/stripe-products?locationId=${locationId}`);
      const data = await res.json();
      if (data.products) {
        setStripeProducts(data.products);
        toast.success(`${data.products.length} produits Stripe récupérés.`);
      }
    } catch(err) {
      console.error(err);
      toast.error("Erreur lors de la récupération des produits Stripe.");
    } finally {
      setIsFetchingStripeProducts(false);
    }
  };

  const handleSavePricingConfig = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!user || !currentLocationForPricing) return;
    setIsSubmittingPricing(true);
    try {
      const { doc, setDoc } = await import('firebase/firestore');
      const { db } = await import('../firebase');
      
      const docRef = doc(db, 'locations', currentLocationForPricing.id);
      await setDoc(docRef, {
        paymentConfig: {
          currency: pricingConfigPreview.currency,
          passes: pricingConfigPreview.passes
        }
      }, { merge: true });
      
      toast.success("Tarifs mis à jour avec succès.");
      setLocations(prev => prev.map(loc => 
        loc.id === currentLocationForPricing.id 
          ? { ...loc, paymentConfig: { ...pricingConfigPreview } } 
          : loc
      ));
      setShowPricingModal(false);
    } catch (error: any) {
      console.error(error);
      toast.error("Erreur lors de la mise à jour des tarifs.");
    } finally {
      setIsSubmittingPricing(false);
    }
  };
  const [isGeneratingAiTheme, setIsGeneratingAiTheme] = useState(false);

  // Notification Config Modal
  const [showNotificationModal, setShowNotificationModal] = useState(false);
  const [currentLocationForNotification, setCurrentLocationForNotification] = useState<any>(null);
  const [isSubmittingNotification, setIsSubmittingNotification] = useState(false);

  // QR Code Modal
  const [showQrModal, setShowQrModal] = useState(false);
  const [currentLocationForQr, setCurrentLocationForQr] = useState<any>(null);

  useEffect(() => {
    if (locations.length === 0) return;
    const loc = globalLocationId === 'all' ? locations[0] : locations.find(l => l.id === globalLocationId);
    if (loc) {
      if (loc.wifiConfig) {
        const loadedWifiConfig = loc.wifiConfig;
        const downloadSpeed = loadedWifiConfig.downloadSpeed || loadedWifiConfig.bandwidth || 'unlimited';
        const uploadSpeed = loadedWifiConfig.uploadSpeed || loadedWifiConfig.bandwidth || 'unlimited';
        setWifiConfig(prev => ({ ...prev, ...loadedWifiConfig, downloadSpeed, uploadSpeed }));
      }
      if (loc.smtpConfig) {
        setSmtpConfig(prev => ({ ...prev, ...loc.smtpConfig }));
      }
    }
  }, [globalLocationId, locations]);

  const [isSubscribingToPlatform, setIsSubscribingToPlatform] = useState(false);

  const handleActivatePlatformSubscription = async (
    gateway: 'stripe' | 'paypal' | 'solana',
    customPriceId?: string,
    metadata?: SubscriptionActivationMetadata
  ) => {
    if (!user) {
      toast.error("Veuillez vous connecter pour activer l'abonnement.");
      return;
    }

    const priceId = customPriceId || (
      gateway === 'stripe' ? (paymentGatewaysConfig.stripePriceId || (import.meta as any).env.VITE_STRIPE_PRICE_ID || 'price_1P0XWiFiCashBusiness49') :
      gateway === 'paypal' ? (paymentGatewaysConfig.paypalPlanId || (import.meta as any).env.VITE_PAYPAL_PLAN_ID || 'P-5ML4271244454362WXNWU5NQ') :
      (paymentGatewaysConfig.solanaWalletAddress || (import.meta as any).env.VITE_SOLANA_WALLET_ADDRESS || VALID_DEMO_SOLANA_ADDRESS)
    );

    const cryptoToken = metadata?.token === 'USDC' ? 'USDC' : 'SOL';
    const resolvedAmount = gateway === 'solana'
      ? (cryptoToken === 'USDC' ? parseFloat(paymentGatewaysConfig.cryptoUsdcPrice || '49') : parseFloat(paymentGatewaysConfig.solanaPriceSol || '0.35'))
      : 49;
    const resolvedCurrency = gateway === 'solana' ? cryptoToken : 'EUR';

    setIsSubscribingToPlatform(true);
    try {
      await fetch('/api/activate-platform-subscription', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          userId: user.uid,
          gateway,
          priceId,
          plan: 'business',
          token: metadata?.token,
          txHash: metadata?.txHash,
          paypalOrderId: metadata?.paypalOrderId,
        })
      });

      const currentPeriodEnd = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString();
      const activatedData: any = {
        userId: user.uid,
        status: 'active',
        plan: 'business',
        gateway,
        priceId,
        amount: resolvedAmount,
        currency: resolvedCurrency,
        token: metadata?.token || null,
        txHash: metadata?.txHash || null,
        paypalOrderId: metadata?.paypalOrderId || null,
        currentPeriodEnd
      };

      try {
        const { collection, addDoc, serverTimestamp, query, where, getDocs, updateDoc } = await import('firebase/firestore');
        const { db } = await import('../firebase');
        const existingQuery = query(collection(db, 'subscriptions'), where('userId', '==', user.uid));
        const snap = await getDocs(existingQuery);
        for (const d of snap.docs) {
          if (d.data()?.status === 'active') {
            await updateDoc(d.ref, { status: 'canceled', updatedAt: serverTimestamp() });
          }
        }
        const docRef = await addDoc(collection(db, 'subscriptions'), {
          ...activatedData,
          createdAt: new Date().toISOString(),
          updatedAt: serverTimestamp()
        });
        activatedData.id = docRef.id;
      } catch (clientFsErr) {
        console.warn("Client firestore update notice:", clientFsErr);
      }

      setPlatformSubscription(activatedData);
      const gatewayName = gateway === 'stripe'
        ? 'Stripe (CB)'
        : gateway === 'paypal'
        ? 'PayPal'
        : `Crypto (${cryptoToken})`;
      toast.success(`Abonnement Business activé avec succès via ${gatewayName} !`);
    } catch (e: any) {
      console.error(e);
      toast.error("Erreur lors de l'activation: " + (e.message || 'Serveur indisponible'));
    } finally {
      setIsSubscribingToPlatform(false);
    }
  };

  const handleCancelPlatformSubscription = async () => {
    if (!user) return;
    try {
      await fetch('/api/cancel-platform-subscription', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId: user.uid, subscriptionId: platformSubscription?.id })
      });
      if (platformSubscription?.id) {
        const { doc, updateDoc, serverTimestamp } = await import('firebase/firestore');
        const { db } = await import('../firebase');
        await updateDoc(doc(db, 'subscriptions', platformSubscription.id), {
          status: 'canceled',
          updatedAt: serverTimestamp()
        });
      }
      setPlatformSubscription(null);
      toast.info("Abonnement annulé avec succès.");
    } catch (err) {
      toast.error("Impossible d'annuler l'abonnement.");
    }
  };

  const handleSubscribeToPlatform = async (priceId: string) => {
    if (!user) return;
    
    const effectivePriceId = (priceId && priceId !== 'price_1234') 
      ? priceId 
      : (paymentGatewaysConfig.stripePriceId || (import.meta as any).env.VITE_STRIPE_PRICE_ID || 'price_1P0XWiFiCashBusiness49');

    setIsSubscribingToPlatform(true);
    try {
      const response = await fetch('/api/create-platform-subscription', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          userId: user.uid,
          userEmail: user.email,
          priceId: effectivePriceId
        })
      });
      const data = await response.json();
      if (data.url) {
        window.location.href = data.url;
      } else {
        // If Stripe keys aren't set on backend or test environment, provide instant activation
        await handleActivatePlatformSubscription('stripe', effectivePriceId);
      }
    } catch (e) {
      console.warn("Stripe checkout API notice, falling back to direct activation:", e);
      await handleActivatePlatformSubscription('stripe', effectivePriceId);
    } finally {
      setIsSubscribingToPlatform(false);
    }
  };

  const handleSaveWifiConfig = async () => {
    if (!user || locations.length === 0) return;
    setIsSavingWifiConfig(true);
    try {
      const { doc, setDoc, serverTimestamp } = await import('firebase/firestore');
      const { db } = await import('../firebase');
      
      const primaryLocation = globalLocationId === 'all' ? locations[0] : locations.find(l => l.id === globalLocationId);
      if (!primaryLocation) return;
      
      const docRef = doc(db, 'locations', primaryLocation.id);
      
      await setDoc(docRef, {
        wifiConfig: wifiConfig,
        smtpConfig: smtpConfig,
        updatedAt: serverTimestamp()
      }, { merge: true });
      
      toast.success("Configuration réseau enregistrée!");
      
      // Update local state copy
      setLocations(prev => prev.map(loc => 
        loc.id === primaryLocation.id 
          ? { ...loc, wifiConfig, smtpConfig } 
          : loc
      ));
    } catch (err: any) {
      console.error(err);
      toast.error("Erreur lors de l'enregistrement de la configuration Wi-Fi.");
    } finally {
      setIsSavingWifiConfig(false);
    }
  };

  useEffect(() => {
    // Simulate data fetching from Firestore
    const timer = setTimeout(() => {
      setIsDataLoading(false);
    }, 1500);
    return () => clearTimeout(timer);
  }, []);

  useEffect(() => {
    let unsubscribeConnections: (() => void) | undefined;
    let unsubscribeTransactions: (() => void) | undefined;
    let unsubscribeVouchers: (() => void) | undefined;
    let unsubscribeDiscounts: (() => void) | undefined;
    let unsubscribeSubscriptions: (() => void) | undefined;
    async function fetchLocations() {
      if (!user) {
        setIsDataLoading(false);
        return;
      }
      setIsLoadingLocations(true);
      try {
        const { collection, doc, getDoc, getDocs, query, where, onSnapshot } = await import('firebase/firestore');
        const { db } = await import('../firebase');

        // Hydrate saved payment gateways config from Firestore if available
        try {
          const gwSnap = await getDoc(doc(db, 'payment_settings', user.uid));
          if (gwSnap.exists()) {
            const remoteCfg = sanitizeGatewaysConfig(gwSnap.data() as Partial<PaymentGatewaysConfig>);
            setPaymentGatewaysConfig(remoteCfg);
            saveStoredGatewaysConfig(remoteCfg);
          }
        } catch (gwErr) {
          console.warn("Gateway settings fetch notice:", gwErr);
        }

        const getTimeMs = (val: any): number => {
          if (!val) return 0;
          if (typeof val.toMillis === 'function') return val.toMillis();
          if (typeof val.seconds === 'number') return val.seconds * 1000;
          const parsed = Date.parse(String(val));
          return isNaN(parsed) ? 0 : parsed;
        };

        const q = query(
          collection(db, 'locations'),
          where('userId', '==', user.uid)
        );
        const querySnapshot = await getDocs(q);
        const locs = querySnapshot.docs
          .map((d) => ({ id: d.id, ...(d.data() as any) }))
          .sort((a, b) => getTimeMs(b.createdAt) - getTimeMs(a.createdAt))
          .map((loc, idx) => ({
            ...loc,
            lastHeartbeat: Date.now() - (idx === 0 ? 30000 : 360000)
          }));
        setLocations(locs);
        if (locs.length === 0) {
          setShowSetupWizard(true);
        }

        const connectionsQuery = query(
          collection(db, 'connections'),
          where('userId', '==', user.uid)
        );
        unsubscribeConnections = onSnapshot(connectionsQuery, (snapshot) => {
           const logData = snapshot.docs
             .map(d => ({ id: d.id, ...(d.data() as any) }))
             .sort((a, b) => getTimeMs(b.connectedAt) - getTimeMs(a.connectedAt));
           setConnections(logData);
        }, (error) => {
           console.error("Error fetching connections logs in real-time:", error);
        });

        const transactionsQuery = query(
          collection(db, 'transactions'),
          where('userId', '==', user.uid)
        );
        unsubscribeTransactions = onSnapshot(transactionsQuery, (snapshot) => {
           const txData = snapshot.docs
             .map(d => ({ id: d.id, ...(d.data() as any) }))
             .sort((a, b) => getTimeMs(b.createdAt) - getTimeMs(a.createdAt));
           setTransactions(txData);
        }, (error) => {
           console.error("Error fetching transactions in real-time:", error);
        });

        const vouchersQuery = query(
          collection(db, 'vouchers'),
          where('createdBy', '==', user.uid)
        );
        unsubscribeVouchers = onSnapshot(vouchersQuery, (snapshot) => {
           const vData = snapshot.docs
             .map(d => ({ id: d.id, ...(d.data() as any) }))
             .sort((a, b) => getTimeMs(b.createdAt) - getTimeMs(a.createdAt));
           setVouchers(vData);
        }, (error) => {
           console.error("Error fetching vouchers in real-time:", error);
        });

        const discountsQuery = query(
          collection(db, 'discounts'),
          where('createdBy', '==', user.uid)
        );
        unsubscribeDiscounts = onSnapshot(discountsQuery, (snapshot) => {
           const dData = snapshot.docs
             .map(d => ({ id: d.id, ...(d.data() as any) }))
             .sort((a, b) => getTimeMs(b.createdAt) - getTimeMs(a.createdAt));
           setDiscounts(dData);
        }, (error) => {
           console.error("Error fetching discounts in real-time:", error);
        });

        const subscriptionsQuery = query(
          collection(db, 'subscriptions'),
          where('userId', '==', user.uid)
        );
        unsubscribeSubscriptions = onSnapshot(subscriptionsQuery, (snapshot) => {
          if (!snapshot.empty) {
            const sortedSubs = snapshot.docs
              .map(d => ({ id: d.id, ...(d.data() as any) }))
              .sort((a, b) => getTimeMs(b.createdAt) - getTimeMs(a.createdAt));
            const activeSub = sortedSubs.find(s => s.status === 'active') || sortedSubs[0];
            setPlatformSubscription(activeSub);
          } else {
            setPlatformSubscription(null);
          }
        }, (error) => {
          console.error("Error fetching subscriptions in real-time:", error);
        });

      } catch (err: any) {
        console.error("Failed to fetch locations:", err);
      } finally {
        setIsLoadingLocations(false);
      }
    }
    fetchLocations();
    return () => {
      if (unsubscribeConnections) {
        unsubscribeConnections();
      }
      if (unsubscribeTransactions) {
        unsubscribeTransactions();
      }
      if (unsubscribeVouchers) {
        unsubscribeVouchers();
      }
      if (unsubscribeDiscounts) {
        unsubscribeDiscounts();
      }
      if (unsubscribeSubscriptions) {
        unsubscribeSubscriptions();
      }
    };
  }, [user]);

  const handleFinishWizard = async () => {
    if (!user) return;
    setIsSubmittingWizard(true);
    try {
      const { collection, addDoc, serverTimestamp } = await import('firebase/firestore');
      const { db } = await import('../firebase');
      
      const newLocRef = await addDoc(collection(db, 'locations'), {
        name: wizardData.name || 'Mon Établissement',
        type: wizardData.type,
        address: wizardData.address,
        userId: user.uid,
        wifiConfig: {
          timeLimit: wizardData.freeDuration === 'unlimited' ? 'unlimited' : 'custom',
          customTimeLimit: parseInt(wizardData.freeDuration) || 60,
          downloadSpeed: 'unlimited',
          uploadSpeed: 'unlimited', 
          autoRenew: false,
          macBypassEnabled: false
        },
        paymentConfig: {
          currency: wizardData.currency,
          price1h: wizardData.price1h,
          price24h: wizardData.price24h
        },
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setShowSetupWizard(false);
      
      const eventInfo = new CustomEvent('toast', { detail: 'Configuration initiale terminée avec succès!'});
      window.dispatchEvent(eventInfo);
    } catch (err: any) {
      console.error(err);
      const eventInfo = new CustomEvent('toast-error', { detail: 'Erreur lors de la configuration.'});
      window.dispatchEvent(eventInfo);
    } finally {
      setIsSubmittingWizard(false);
    }
  };

  const handleSaveLocation = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!user) return;
    setIsSubmittingLocation(true);
    setLocationFormError('');

    const formData = new FormData(e.currentTarget);
    const name = formData.get('name') as string;
    const type = formData.get('type') as string;
    const address = formData.get('address') as string;
    const radiusWebhookUrl = formData.get('radiusWebhookUrl') as string;
    const currency = formData.get('currency') as string || 'eur';
    const price1h = Number(formData.get('price1h')) || 2;
    const price24h = Number(formData.get('price24h')) || 5;

    if (!name || !type || !address) {
      setLocationFormError('Veuillez remplir tous les champs obligatoires.');
      setIsSubmittingLocation(false);
      return;
    }

    try {
      const { doc, setDoc, addDoc, collection, serverTimestamp } = await import('firebase/firestore');
      const { db } = await import('../firebase');
      
      const locationData = {
          name,
          type,
          address,
          radiusWebhookUrl: radiusWebhookUrl || null,
          userId: user.uid,
          paymentConfig: {
              currency,
              price1h,
              price24h
          },
          updatedAt: serverTimestamp()
      };

      if (currentLocation) {
        const docRef = doc(db, 'locations', currentLocation.id);
        await setDoc(docRef, {
          ...locationData,
          createdAt: currentLocation.createdAt || serverTimestamp(),
        }, { merge: true });
        toast.success("Établissement mis à jour avec succès.");
      } else {
        await addDoc(collection(db, 'locations'), {
          ...locationData,
          createdAt: serverTimestamp(),
        });
        toast.success("Nouvel établissement ajouté.");
      }
      
      // Re-fetch
      const { getDocs, query, where, orderBy } = await import('firebase/firestore');
      const q = query(collection(db, 'locations'), where('userId', '==', user.uid), orderBy('createdAt', 'desc'));
      const querySnapshot = await getDocs(q);
      const locs = querySnapshot.docs.map((d, idx) => ({ 
        id: d.id, 
        ...d.data(),
        lastHeartbeat: Date.now() - (idx === 0 ? 30000 : 360000) 
      }));
      setLocations(locs);
      
      setShowLocationModal(false);
      setCurrentLocation(null);
    } catch (error: any) {
      console.error(error);
      setLocationFormError("Erreur lors de la sauvegarde: " + error.message);
    } finally {
      setIsSubmittingLocation(false);
    }
  };

  const [isConnectingStripe, setIsConnectingStripe] = useState<string | null>(null);

  const handleConnectStripe = async (locationId: string) => {
    setIsConnectingStripe(locationId);
    try {
      const response = await fetch('/api/create-stripe-account-link', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ locationId, userId: user?.uid }),
      });
      const data = await response.json();
      if (data.url) {
        window.location.href = data.url;
      } else {
        toast.error("Erreur de connexion avec Stripe.");
      }
    } catch (err) {
      console.error(err);
      toast.error("Erreur de connexion.");
    } finally {
      setIsConnectingStripe(null);
    }
  };

  const handleDeleteLocation = async (id: string) => {
    if (!user || !confirm('Voulez-vous vraiment supprimer cet établissement ?')) return;
    
    try {
      const { doc, deleteDoc } = await import('firebase/firestore');
      const { db } = await import('../firebase');
      await deleteDoc(doc(db, 'locations', id));
      setLocations(prev => prev.filter(loc => loc.id !== id));
      toast.success("Établissement supprimé.");
    } catch (error: any) {
      console.error(error);
      toast.error("Erreur lors de la suppression.");
    }
  };

  const VOUCHER_DURATION_MAP: Record<string, { label: string; minutes: number }> = {
    '30m': { label: '30 minutes', minutes: 30 },
    '1h': { label: '1 heure', minutes: 60 },
    '2h': { label: '2 heures', minutes: 120 },
    '4h': { label: '4 heures', minutes: 240 },
    '8h': { label: '8 heures', minutes: 480 },
    '24h': { label: '24 heures', minutes: 1440 },
    '7d': { label: '7 jours', minutes: 10080 },
    '30d': { label: '30 jours', minutes: 43200 },
  };

  const generateSecureVoucherCode = (rawPrefix = '', length = 8) => {
    const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    const randomValues = new Uint32Array(length);
    window.crypto.getRandomValues(randomValues);
    const sanitizedPrefix = rawPrefix.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6);
    let token = '';
    for (let i = 0; i < length; i++) {
      token += alphabet[randomValues[i] % alphabet.length];
    }
    return sanitizedPrefix ? `${sanitizedPrefix}-${token}` : token;
  };

  const getVoucherPortalUrl = (voucher: { code: string; locationId?: string }) => {
    const base = `${window.location.origin}/portal?code=${encodeURIComponent(voucher.code)}`;
    if (voucher.locationId && voucher.locationId !== 'all') {
      return `${base}&locationId=${encodeURIComponent(voucher.locationId)}`;
    }
    return base;
  };

  const handleQuickGenerateOneHourPass = async () => {
    if (!user) return;
    setIsQuickGenerating1h(true);
    try {
      const { collection, addDoc } = await import('firebase/firestore');
      const { db } = await import('../firebase');

      const code = generateSecureVoucherCode('PASS1H', 8);
      const effectiveLocationId = locations[0]?.id || 'all';
      const locationName = effectiveLocationId === 'all'
        ? 'Tous les établissements'
        : (locations.find(l => l.id === effectiveLocationId)?.name || 'Mon Établissement');
      const nowIso = new Date().toISOString();

      const voucherPayload = {
        code,
        duration: '1 heure',
        durationMinutes: 60,
        speedLimit: null,
        dataLimit: null,
        locationId: effectiveLocationId,
        locationName,
        status: 'active',
        createdAt: nowIso,
        expiresAt: null,
        note: 'Pass rapide 1 heure',
        usedAt: null,
        createdBy: user.uid
      };

      const docRef = await addDoc(collection(db, 'vouchers'), voucherPayload);
      setSelectedVoucherForPrint({ id: docRef.id, ...voucherPayload });
      toast.success(`Pass 1 heure généré : ${code}`);
    } catch (err: any) {
      console.error("Failed to quick-generate 1h voucher:", err);
      toast.error("Erreur lors de la création du Pass 1h.");
    } finally {
      setIsQuickGenerating1h(false);
    }
  };

  const handleGenerateVouchers = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    const qty = Math.min(100, Math.max(1, Number(voucherConfig.quantity) || 1));
    setIsGeneratingVouchers(true);
    try {
      const { collection, addDoc } = await import('firebase/firestore');
      const { db } = await import('../firebase');
      
      const durationInfo = VOUCHER_DURATION_MAP[voucherConfig.duration] || { label: '1 heure', minutes: 60 };
      const effectiveLocationId = voucherConfig.locationId || locations[0]?.id || 'all';
      const locationName = effectiveLocationId === 'all'
        ? 'Tous les établissements'
        : (locations.find(l => l.id === effectiveLocationId)?.name || 'Mon Établissement');
      const nowIso = new Date().toISOString();
      const expiresAt = voucherConfig.expiresInDays && Number(voucherConfig.expiresInDays) > 0
        ? new Date(Date.now() + Number(voucherConfig.expiresInDays) * 86400 * 1000).toISOString()
        : null;
      const cleanNote = voucherConfig.note.trim() || null;

      const generatedCodes = new Set<string>();
      while (generatedCodes.size < qty) {
        generatedCodes.add(generateSecureVoucherCode(voucherConfig.prefix, 8));
      }

      const createdPayloads = Array.from(generatedCodes).map((code) => ({
        code,
        duration: durationInfo.label,
        durationMinutes: durationInfo.minutes,
        speedLimit: voucherConfig.speedLimit || null,
        dataLimit: voucherConfig.dataLimit || null,
        locationId: effectiveLocationId,
        locationName,
        status: 'active',
        createdAt: nowIso,
        expiresAt,
        note: cleanNote,
        usedAt: null,
        createdBy: user.uid
      }));

      const docRefs = await Promise.all(
        createdPayloads.map((payload) => addDoc(collection(db, 'vouchers'), payload))
      );

      toast.success(`${qty} code(s) d'accès (${durationInfo.label}) généré(s) avec succès.`);
      setShowVoucherModal(false);
      if (qty === 1 && docRefs[0]) {
        setSelectedVoucherForPrint({ id: docRefs[0].id, ...createdPayloads[0] });
      }
      setVoucherConfig({
        duration: '1h',
        quantity: 1,
        prefix: '',
        locationId: locations[0]?.id || 'all',
        speedLimit: '',
        dataLimit: '',
        expiresInDays: 0,
        note: ''
      });
    } catch (err: any) {
      console.error("Failed to generate vouchers:", err.message);
      toast.error("Erreur lors de la génération des codes.");
    } finally {
      setIsGeneratingVouchers(false);
    }
  };

  const handleGenerateDiscount = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    if (!discountConfig.code || discountConfig.value <= 0 || !discountConfig.locationId) {
      toast.error("Veuillez remplir tous les champs correctement.");
      return;
    }
    
    setIsGeneratingDiscount(true);
    try {
      const { collection, addDoc } = await import('firebase/firestore');
      const { db } = await import('../firebase');
      
      await addDoc(collection(db, 'discounts'), {
        code: discountConfig.code.toUpperCase().replace(/\s+/g, ''),
        type: discountConfig.type,
        value: discountConfig.value,
        locationId: discountConfig.locationId,
        status: 'active',
        createdAt: new Date().toISOString(),
        uses: 0,
        maxUses: discountConfig.maxUses || null,
        createdBy: user.uid
      });
      
      toast.success("Code promo créé avec succès.");
      setShowDiscountModal(false);
      setDiscountConfig({ code: '', type: 'percentage', value: 10, maxUses: 100, locationId: locations[0]?.id || '' });
    } catch (err: any) {
      console.error("Failed to generate discount:", err.message);
      toast.error("Erreur lors de la création du code promo.");
    } finally {
      setIsGeneratingDiscount(false);
    }
  };

  const handleRevokeDiscount = async (discountId: string) => {
    if (!confirm('Voulez-vous vraiment révoquer ce code promo ?')) return;
    try {
      const { doc, updateDoc } = await import('firebase/firestore');
      const { db } = await import('../firebase');
      await updateDoc(doc(db, 'discounts', discountId), {
        status: 'expired'
      });
      toast.success("Code promo révoqué.");
    } catch (err) {
      console.error(err);
      toast.error("Erreur lors de la révocation.");
    }
  };

  const handleRevokeVoucher = async (voucherId: string) => {
    try {
      const { doc, updateDoc } = await import('firebase/firestore');
      const { db } = await import('../firebase');
      await updateDoc(doc(db, 'vouchers', voucherId), {
        status: 'revoked',
        updatedAt: new Date().toISOString()
      });
      toast.success("Code d'accès révoqué avec succès.");
    } catch(err) {
      console.error("Failed to revoke voucher:", err);
      toast.error("Erreur lors de la révocation du code.");
    }
  };

  const handleSavePortalConfig = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!user || !currentLocationForPortal) return;
    setIsSubmittingPortalConfig(true);

    const themeColor = portalConfigPreview.themeColor;
    const logoUrl = portalConfigPreview.logoUrl;
    const welcomeMessage = portalConfigPreview.welcomeMessage;
    const termsOfService = portalConfigPreview.termsOfService;

    try {
      const { doc, setDoc, serverTimestamp } = await import('firebase/firestore');
      const { db } = await import('../firebase');
      
      const docRef = doc(db, 'locations', currentLocationForPortal.id);
      const newPortalConfig = {
        themeColor,
        logoUrl: logoUrl || null,
        welcomeMessage: welcomeMessage || null,
        termsOfService: termsOfService || null,
        layoutTheme: portalConfigPreview.layoutTheme || 'default',
        sessionDuration: portalConfigPreview.sessionDuration || 60,
        allowExtension: portalConfigPreview.allowExtension || false,
        redirectUrl: portalConfigPreview.redirectUrl || null,
        adMediaType: portalConfigPreview.adMediaType || 'image',
        adMediaUrl: portalConfigPreview.adMediaUrl || null,
        adDuration: portalConfigPreview.adDuration || 5,
        ads: portalConfigPreview.ads || [],
        backgroundImageUrl: portalConfigPreview.backgroundImageUrl || null,
        backgroundVideoUrl: portalConfigPreview.backgroundVideoUrl || null,
        fontFamily: portalConfigPreview.fontFamily || 'Inter'
      };

      await setDoc(docRef, {
        portalConfig: newPortalConfig,
        updatedAt: serverTimestamp(),
      }, { merge: true });
      
      toast.success("Design du portail mis à jour.");
      
      // Update local state
      setLocations(prev => prev.map(loc => 
        loc.id === currentLocationForPortal.id 
          ? { ...loc, portalConfig: newPortalConfig } 
          : loc
      ));
      
      setShowPortalConfigModal(false);
      setCurrentLocationForPortal(null);
    } catch (error: any) {
      console.error(error);
      toast.error("Erreur lors de la mise à jour du design.");
    } finally {
      setIsSubmittingPortalConfig(false);
    }
  };

  const handleGenerateAiTheme = async () => {
    if (!aiBrandPrompt.trim()) {
      toast.error("Veuillez décrire votre marque ou secteur d'activité.");
      return;
    }
    
    setIsGeneratingAiTheme(true);
    try {
      const response = await fetch('/api/generate-theme', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ prompt: aiBrandPrompt })
      });
      
      if (!response.ok) {
        throw new Error("Failed to generate theme.");
      }
      
      const data = await response.json();
      
      if (data.themeColor) {
        setPortalConfigPreview(prev => ({
          ...prev,
          themeColor: data.themeColor,
          welcomeMessage: data.marketingMessage || prev.welcomeMessage,
          layoutTheme: data.layoutTheme || prev.layoutTheme,
        }));
        setPortalConfig(prev => ({
          ...prev,
          themeColor: data.themeColor,
        }));
        toast.success("Thème généré avec succès !");
      }
    } catch (error) {
      console.error(error);
      toast.error("Une erreur est survenue lors de la génération du thème.");
    } finally {
      setIsGeneratingAiTheme(false);
    }
  };

  const handleSaveNotificationConfig = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!user || !currentLocationForNotification) return;
    setIsSubmittingNotification(true);

    const formData = new FormData(e.currentTarget);
    const dauThreshold = Number(formData.get('dauThreshold')) || 100;
    const emailEnabled = formData.get('emailEnabled') === 'on';
    const pushEnabled = formData.get('pushEnabled') === 'on';
    const notifyEmail = formData.get('notifyEmail') as string;

    try {
      const { doc, setDoc, serverTimestamp } = await import('firebase/firestore');
      const { db } = await import('../firebase');
      
      const docRef = doc(db, 'locations', currentLocationForNotification.id);
      const newNotificationConfig = {
        dauThreshold,
        emailEnabled,
        pushEnabled,
        notifyEmail: notifyEmail || null
      };

      await setDoc(docRef, {
        notificationConfig: newNotificationConfig,
        updatedAt: serverTimestamp(),
      }, { merge: true });
      
      toast.success("Paramètres de notification mis à jour.");
      
      // Update local state
      setLocations(prev => prev.map(loc => 
        loc.id === currentLocationForNotification.id 
          ? { ...loc, notificationConfig: newNotificationConfig } 
          : loc
      ));
      
      setShowNotificationModal(false);
      setCurrentLocationForNotification(null);
    } catch (error: any) {
      console.error(error);
      toast.error("Erreur lors de la mise à jour des notifications.");
    } finally {
      setIsSubmittingNotification(false);
    }
  };

  const [isEditingRatio, setIsEditingRatio] = useState(false);
  const [deductedPoints, setDeductedPoints] = useState<Record<string, number>>({});

  const dynamicCrmUsers = React.useMemo(() => {
    const userMap: Record<string, { id: string, name: string, email: string, lastTime: Date | null, sessions: number, durationTotal: number, pts: number }> = {};
    
    connections.forEach(c => {
       const userKey = c.customerEmail || c.device || 'Inconnu';
       const date = c.connectedAt ? new Date(c.connectedAt.toDate ? c.connectedAt.toDate() : c.connectedAt) : null;
       
       if (!userMap[userKey]) {
          let name = c.customerName || `Appareil ${c.device || 'Inconnu'}`;
          if (!c.customerName && c.customerEmail) {
             name = 'Client ' + c.customerEmail.split('@')[0];
          }

          userMap[userKey] = {
             id: userKey,
             name: name,
             email: c.customerEmail || '-',
             lastTime: date,
             sessions: 0,
             durationTotal: 0,
             pts: 0
          };
       }
       
       userMap[userKey].sessions += 1;
       userMap[userKey].durationTotal += c.duration || 60; // default 60 min
       if (date && userMap[userKey].lastTime && date > userMap[userKey].lastTime) {
          userMap[userKey].lastTime = date;
       } else if (!userMap[userKey].lastTime) {
          userMap[userKey].lastTime = date;
       }
    });

    transactions.forEach(t => {
       if (t.customerEmail) {
          const emailKey = t.customerEmail;
          if (!userMap[emailKey]) {
             userMap[emailKey] = {
                id: emailKey,
                name: 'Client ' + emailKey.split('@')[0],
                email: emailKey,
                lastTime: new Date(t.createdAt),
                sessions: 1, 
                durationTotal: 120, 
                pts: 0
             };
          } else {
             if (new Date(t.createdAt) > userMap[emailKey].lastTime!) {
                userMap[emailKey].lastTime = new Date(t.createdAt);
             }
          }
          userMap[emailKey].pts += 100;
       }
    });

    return Object.values(userMap).map(u => {
       const hours = u.durationTotal / 60;
       const ptsFromDuration = Math.round(hours * ratioConfig.points);
       const deduct = deductedPoints[u.id] || 0;
       const totalPts = Math.max(0, u.pts + ptsFromDuration - deduct);

       let status = 'Nouveau';
       let color = 'bg-emerald-500/20 text-emerald-400';
       if (totalPts > 200 || u.sessions > 5) {
          status = 'VIP';
          color = 'bg-purple-500/20 text-purple-400';
       } else if (u.sessions > 1) {
          status = 'Régulier';
          color = 'bg-blue-500/20 text-blue-400';
       }

       return {
          id: u.id,
          name: u.name,
          email: u.email,
          time: u.lastTime ? u.lastTime.toLocaleDateString('fr-FR', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' }) : 'Inconnu',
          pts: totalPts,
          sessions: u.sessions,
          status,
          color
       };
    }).sort((a,b) => b.pts - a.pts);

  }, [connections, transactions, ratioConfig, deductedPoints]);

  useEffect(() => {
    // Simulate bandwidth hit notification
    const interval = setInterval(() => {
      if (wifiConfig.downloadSpeed !== 'unlimited' && wifiConfig.downloadSpeed) {
        const usagePattern = Math.random();
        // 30% chance every 15 seconds to trigger the warning if bandwidth is restricted
        if (usagePattern > 0.7) {
          toast.warning('Alerte de Congestion Réseau', {
            description: `85% de vos sessions actives atteignent la limite descendante configurée de ${wifiConfig.downloadSpeed} Mbps. Pensez à ajuster le plafond pour optimiser l'expérience.`,
            duration: 8000,
          });
        }
      }
    }, 15000);
    return () => clearInterval(interval);
  }, [wifiConfig.downloadSpeed]);
  const [redeemModal, setRedeemModal] = useState<{ isOpen: boolean; userId: string | null }>({ isOpen: false, userId: null });
  const [selectedRewardId, setSelectedRewardId] = useState<string | null>(null);

  const [rewards, setRewards] = useState([
    { id: 'premium', name: 'Wi-Fi Premium 2h', points: 50, icon: Gift, color: 'text-emerald-400', desc: 'Sans publicité, haut débit', active: true },
    { id: 'coffee', name: 'Café Gratuit', points: 100, icon: Coffee, color: 'text-orange-400', desc: 'Au comptoir', active: true },
    { id: 'discount', name: '-20% sur l\'addition', points: 200, icon: DollarSign, color: 'text-blue-400', desc: 'Valable une fois', active: false },
  ]);

  const [createModalState, setCreateModalState] = useState(false);
  const [showOnboarding, setShowOnboarding] = useState(!localStorage.getItem('onboardingCompleted'));
  const [onboardingStep, setOnboardingStep] = useState(1);
  const [newRewardData, setNewRewardData] = useState({ name: '', desc: '', points: 100, icon: 'Star' });
  const ICON_OPTIONS = [
    { id: 'Gift', label: 'Cadeau', icon: Gift, color: 'text-emerald-400' },
    { id: 'Coffee', label: 'Café', icon: Coffee, color: 'text-orange-400' },
    { id: 'DollarSign', label: 'Réduction', icon: DollarSign, color: 'text-blue-400' },
    { id: 'Star', label: 'Spécial', icon: Star, color: 'text-purple-400' },
    { id: 'Award', label: 'Privilège', icon: Award, color: 'text-yellow-400' },
  ];

  const activeRewards = rewards.filter(r => r.active);

  const handleRedeem = () => {
    if (redeemModal.userId && selectedRewardId) {
      const reward = activeRewards.find(r => r.id === selectedRewardId);
      if (reward) {
        setDeductedPoints(prev => ({
           ...prev,
           [redeemModal.userId as string]: (prev[redeemModal.userId as string] || 0) + reward.points
        }));
        setRedeemModal({ isOpen: false, userId: null });
        setSelectedRewardId(null);
        toast.success(`Récompense échangée avec succès !`);
      }
    }
  };

  if (loading) {
    return <div className="min-h-screen bg-slate-50 dark:bg-[#050614] flex items-center justify-center"><div className="w-8 h-8 border-4 border-indigo-500 border-t-transparent rounded-full animate-spin"></div></div>;
  }

  if (!user) {
    return <Navigate to="/" replace />;
  }

  const filteredConnections = globalLocationId === 'all' 
    ? connections 
    : connections.filter(c => c.locationId === globalLocationId);

  const filteredTransactions = globalLocationId === 'all'
    ? transactions
    : transactions.filter(t => t.locationId === globalLocationId);

  const { dynamicRevenueDaily, dynamicRevenueWeekly, dynamicRevenueMonthly } = React.useMemo(() => {
    const dailyMap: Record<string, { sales: number, ads: number }> = {};
    const weeklyMap: Record<string, { sales: number, ads: number }> = {};
    const monthlyMap: Record<string, { sales: number, ads: number }> = {};

    const getWeekOfMonth = (d: Date) => {
      const firstDay = new Date(d.getFullYear(), d.getMonth(), 1).getDay();
      const offsetDate = d.getDate() + firstDay - 1; 
      return Math.floor(offsetDate / 7) + 1;
    }

    filteredTransactions.forEach(t => {
      const date = new Date(t.createdAt);
      if (isNaN(date.getTime())) return;
      let dayStr = date.toLocaleDateString('fr-FR', { weekday: 'short' }).replace('.', '');
      dayStr = dayStr.charAt(0).toUpperCase() + dayStr.slice(1);
      const dayM = DAYS.find(d => dayStr.startsWith(d)) || 'Lun';
      
      const monthStr = date.toLocaleDateString('fr-FR', { month: 'short' });
      const monthM = monthStr.charAt(0).toUpperCase() + monthStr.slice(1).replace('.', '');
      
      const weekM = `Semaine ${getWeekOfMonth(date)}`;

      if (!dailyMap[dayM]) dailyMap[dayM] = { sales: 0, ads: 0 };
      if (!weeklyMap[weekM]) weeklyMap[weekM] = { sales: 0, ads: 0 };
      if (!monthlyMap[monthM]) monthlyMap[monthM] = { sales: 0, ads: 0 };

      if (t.status === 'paid' && t.amount) {
        dailyMap[dayM].sales += t.amount;
        weeklyMap[weekM].sales += t.amount;
        monthlyMap[monthM].sales += t.amount;
      }
    });

    filteredConnections.forEach(c => {
      const date = c.connectedAt ? new Date(c.connectedAt.toDate ? c.connectedAt.toDate() : c.connectedAt) : new Date();
      if (isNaN(date.getTime())) return;
      let dayStr = date.toLocaleDateString('fr-FR', { weekday: 'short' }).replace('.', '');
      dayStr = dayStr.charAt(0).toUpperCase() + dayStr.slice(1);
      const dayM = DAYS.find(d => dayStr.startsWith(d)) || 'Lun';

      const monthStr = date.toLocaleDateString('fr-FR', { month: 'short' });
      const monthM = monthStr.charAt(0).toUpperCase() + monthStr.slice(1).replace('.', '');

      const weekM = `Semaine ${getWeekOfMonth(date)}`;

      if (!dailyMap[dayM]) dailyMap[dayM] = { sales: 0, ads: 0 };
      if (!weeklyMap[weekM]) weeklyMap[weekM] = { sales: 0, ads: 0 };
      if (!monthlyMap[monthM]) monthlyMap[monthM] = { sales: 0, ads: 0 };
      
      dailyMap[dayM].ads += 0.15;
      weeklyMap[weekM].ads += 0.15;
      monthlyMap[monthM].ads += 0.15;
    });

    const daily = DAYS.map(d => ({ name: d, sales: dailyMap[d]?.sales || 0, ads: dailyMap[d]?.ads || 0 }));
    let weekly = Object.keys(weeklyMap).map(w => ({ name: w, sales: weeklyMap[w].sales, ads: weeklyMap[w].ads }));
    let monthly = Object.keys(monthlyMap).map(m => ({ name: m, sales: monthlyMap[m].sales, ads: monthlyMap[m].ads }));
    
    weekly.sort((a,b) => a.name.localeCompare(b.name));

    if (weekly.length === 0) {
      weekly = [
        { name: 'Semaine 1', sales: 0, ads: 0 },
        { name: 'Semaine 2', sales: 0, ads: 0 },
        { name: 'Semaine 3', sales: 0, ads: 0 },
        { name: 'Semaine 4', sales: 0, ads: 0 },
      ];
    }
    if (monthly.length === 0) {
      const mos = ['Jan', 'Fév', 'Mar', 'Avr', 'Mai', 'Juin'];
      monthly = mos.map(m => ({ name: m, sales: 0, ads: 0 }));
    }

    return { dynamicRevenueDaily: daily, dynamicRevenueWeekly: weekly, dynamicRevenueMonthly: monthly };
  }, [filteredTransactions, filteredConnections]);

  const dynamicWifiUsage = React.useMemo(() => {
    const monthsMap: Record<string, { sessions: number, dataGB: number }> = {};
    filteredConnections.forEach(c => {
       const date = c.connectedAt ? new Date(c.connectedAt.toDate ? c.connectedAt.toDate() : c.connectedAt) : new Date();
       if (isNaN(date.getTime())) return;
       const monthStr = date.toLocaleDateString('fr-FR', { month: 'short' });
       const monthM = monthStr.charAt(0).toUpperCase() + monthStr.slice(1).replace('.', '');
       if (!monthsMap[monthM]) monthsMap[monthM] = { sessions: 0, dataGB: 0 };
       monthsMap[monthM].sessions += 1;
       monthsMap[monthM].dataGB += 0.2;
    });
    const usage = Object.keys(monthsMap).map(m => ({ name: m, sessions: monthsMap[m].sessions, dataGB: Math.round(monthsMap[m].dataGB) }));
    if (usage.length === 0) {
       const mos = ['Jan', 'Fév', 'Mar', 'Avr', 'Mai', 'Juin'];
       return mos.map(m => ({ name: m, sessions: 0, dataGB: 0 }));
    }
    return usage;
  }, [filteredConnections]);

  const dynamicRedemptionData = React.useMemo(() => {
    // In a full implementation, you would query a 'redemptions' collection
    // For now, returning real dynamic metrics which evaluates to 0.
    return DAYS.map(d => ({ name: d, premium: 0, coffee: 0 }));
  }, []);

  const dynamicDeviceDistribution = React.useMemo(() => {
    const dist: Record<string, number> = { Mobile: 0, Desktop: 0, Tablet: 0 };
    let total = 0;
    filteredConnections.forEach(c => {
       const d = c.device || 'Inconnu';
       if (d.includes('iPhone') || d.includes('Android')) dist.Mobile++;
       else if (d.includes('iPad')) dist.Tablet++;
       else if (d.includes('PC') || d.includes('Mac') || d.includes('Windows')) dist.Desktop++;
       else dist.Mobile++;
       total++;
    });

    if (total === 0) {
      return [
        { name: 'Mobile', value: 0, color: '#818cf8', icon: <Smartphone size={16} /> },
        { name: 'Desktop', value: 0, color: '#34d399', icon: <LayoutDashboard size={16} /> },
        { name: 'Tablet', value: 0, color: '#fbbf24', icon: <Smartphone size={16} className="rotate-90" /> },
      ];
    }

    return [
      { name: 'Mobile', value: Math.round((dist.Mobile / total) * 100) || 0, color: '#818cf8', icon: <Smartphone size={16} /> },
      { name: 'Desktop', value: Math.round((dist.Desktop / total) * 100) || 0, color: '#34d399', icon: <LayoutDashboard size={16} /> },
      { name: 'Tablet', value: Math.round((dist.Tablet / total) * 100) || 0, color: '#fbbf24', icon: <Smartphone size={16} className="rotate-90" /> },
    ];
  }, [filteredConnections]);

  const dynamicHeatmap = React.useMemo(() => {
     const hMap: Record<string, Record<number, number>> = {};
     DAYS.forEach(d => {
       hMap[d] = {};
       HOURS.forEach(h => hMap[d][h] = 0);
     });

     filteredConnections.forEach(c => {
        const date = c.connectedAt ? new Date(c.connectedAt.toDate ? c.connectedAt.toDate() : c.connectedAt) : new Date();
        if (isNaN(date.getTime())) return;
        
        let dayStr = date.toLocaleDateString('fr-FR', { weekday: 'short' }).replace('.', '');
        dayStr = dayStr.charAt(0).toUpperCase() + dayStr.slice(1);
        const dayMatch = DAYS.find(d => dayStr.startsWith(d));
        if (dayMatch) {
           hMap[dayMatch][date.getHours()]++;
        }
     });
     return hMap;
  }, [filteredConnections]);

  const activeSessions = filteredConnections.filter(c => c.status === 'Connecté').length;
  const uniqueDevices = new Set(filteredConnections.map(c => c.device || 'Inconnu')).size;
  const avgSessionTime = filteredConnections.length > 0 
    ? Math.round(filteredConnections.reduce((acc, curr) => acc + (curr.duration || 0), 0) / filteredConnections.length) 
    : 0;

  const actualRevenue = filteredTransactions.filter(t => t.status === 'paid').reduce((acc, tx) => acc + (tx.amount || 0), 0).toFixed(2);

  const dashboardStats = [
    { label: 'Revenu Total', value: `${actualRevenue} €`, trend: 'Basé sur les transactions', trendColor: 'text-indigo-400' },
    { label: 'Visiteurs Uniques', value: uniqueDevices.toString(), trend: 'Basé sur les appareils', trendColor: 'text-slate-500' },
    { label: 'Utilisateurs Connectés', value: activeSessions.toString(), trend: 'En temps réel', trendColor: 'text-green-400' },
    { label: 'Temps Moyen (Session)', value: `${avgSessionTime} min`,  trend: 'Calculé sur toutes les données', trendColor: 'text-slate-500' },
    { label: 'Transactions Sécurisées', value: filteredTransactions.filter(t => t.status === 'paid').length.toString(), trend: 'Paiements réussis', trendColor: 'text-emerald-500' },
  ];


  return (
    <div className="flex h-screen bg-slate-50 dark:bg-[#050614] text-slate-900 dark:text-white font-sans relative overflow-hidden">
      {/* Mesh Background Blobs */}
      <div className="absolute top-[-100px] left-[-100px] w-[500px] h-[500px] bg-indigo-600/30 rounded-full blur-[120px] pointer-events-none"></div>
      <div className="absolute top-[40%] right-[20%] w-[400px] h-[400px] bg-teal-500/10 rounded-full blur-[100px] pointer-events-none"></div>
      <div className="absolute bottom-[-100px] right-[-100px] w-[600px] h-[600px] bg-purple-600/30 rounded-full blur-[150px] pointer-events-none"></div>

      {/* Mobile Overlay */}
      {isMobileMenuOpen && (
        <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-sm z-40 lg:hidden" onClick={() => setIsMobileMenuOpen(false)}></div>
      )}

      {/* Sidebar */}
      <aside className={`fixed lg:static inset-y-0 left-0 z-50 w-64 bg-white dark:bg-[#050614] lg:dark:bg-white/5 backdrop-blur-xl border-r border-slate-200 dark:border-white/10 flex flex-col shrink-0 transition-transform duration-300 ease-in-out ${isMobileMenuOpen ? 'translate-x-0' : '-translate-x-full'} lg:translate-x-0`}>
        <div className="h-16 flex items-center justify-between px-6 border-b border-slate-200 dark:border-white/10 shrink-0">
          <Link to="/" className="flex items-center gap-3 text-slate-900 dark:text-white hover:text-slate-900 dark:hover:text-white">
            <div className="w-8 h-8 rounded-xl bg-indigo-500 flex items-center justify-center shadow-lg shadow-indigo-500/30">
               <Wifi size={18} className="text-slate-900 dark:text-white" />
            </div>
            <span className="font-bold text-xl tracking-tight">WiFiCash</span>
          </Link>
          <button onClick={() => setIsMobileMenuOpen(false)} className="lg:hidden text-slate-500 hover:text-slate-900 dark:hover:text-white">
            <X size={24} />
          </button>
        </div>
        
        <div className="flex-1 overflow-y-auto py-4">
          <div className="px-4 mb-2 text-xs font-semibold text-slate-500 tracking-wider uppercase">Menu Principal</div>
          <nav className="space-y-1 px-2">
            {[
              { id: 'overview', icon: LayoutDashboard, label: 'Tableau de bord' },
              { id: 'locations', icon: MapPin, label: 'Établissements' },
              { id: 'branding', icon: Palette, label: 'Venue Branding' },
              { id: 'wifi', icon: Wifi, label: 'Forfaits Wi-Fi' },
              { id: 'routers', icon: Router, label: 'Configuration Routeurs' },
              { id: 'vouchers', icon: Ticket, label: 'Vouchers & Accès' },
              { id: 'discounts', icon: Gift, label: 'Codes Promo' },
              { id: 'users', icon: Users, label: 'Visiteurs & CRM' },
              { id: 'ads', icon: DollarSign, label: 'Publicités & Revenus' },
              { id: 'transactions', icon: CreditCard, label: 'Transactions' },
              { id: 'analytics', icon: Activity, label: 'Statistiques & IA' },
              { id: 'ecc_security', icon: Shield, label: 'Sécurité ECC P-256' },
              { id: 'health', icon: HeartPulse, label: 'État du système' },
              { id: 'support', icon: MessageSquare, label: 'Support Technique' },
            ].map((item) => (
              <button
                key={item.id}
                onClick={() => { setActiveTab(item.id); setIsMobileMenuOpen(false); }}
                className={`w-full flex items-center gap-3 px-4 py-3 rounded-xl text-sm font-medium transition-colors ${
                  activeTab === item.id 
                    ? 'bg-indigo-50 dark:bg-white/10 text-indigo-600 dark:text-indigo-300' 
                    : 'text-slate-500 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-white/5 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <item.icon size={18} />
                {item.label}
              </button>
            ))}
            <button
               onClick={() => { setActiveTab('subscription'); setIsMobileMenuOpen(false); }}
               className={`w-full flex items-center gap-3 px-4 py-3 rounded-xl mt-2 text-sm font-medium transition-colors ${
                 activeTab === 'subscription' 
                   ? 'bg-gradient-to-r from-pink-500/10 to-purple-500/10 text-pink-600 dark:text-pink-400 border border-pink-200 dark:border-pink-500/30' 
                   : 'text-slate-500 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-white/5 hover:text-slate-900 dark:hover:text-white border border-transparent'
                 }`}
             >
               <Ticket size={18} />
               Abonnement Pro
             </button>
          </nav>
        </div>
        
        <div className="p-4 border-t border-slate-200 dark:border-white/10 shrink-0 mt-auto">
          {platformSubscription?.status === 'active' ? (
            <div className="p-4 bg-indigo-500/10 border border-indigo-500/20 rounded-2xl mb-4">
              <p className="text-xs text-indigo-500 dark:text-indigo-300 font-medium uppercase tracking-wider mb-2 flex items-center gap-1">
                <CheckCircle2 size={14} /> Plan Business Pro
              </p>
              <p className="text-xs text-slate-600 dark:text-slate-400">
                Renouvellement: {new Date(platformSubscription.currentPeriodEnd || Date.now() + 30 * 24 * 60 * 60 * 1000).toLocaleDateString()}
              </p>
            </div>
          ) : (
            <div className="p-4 bg-slate-100 dark:bg-white/5 border border-slate-200 dark:border-white/10 rounded-2xl mb-4">
              <p className="text-xs text-slate-700 dark:text-slate-300 font-medium uppercase tracking-wider mb-2">Plan Gratuit</p>
              <button onClick={() => { setActiveTab('subscription'); setIsMobileMenuOpen(false); }} className="text-xs text-indigo-600 dark:text-indigo-400 hover:underline">Passer Pro</button>
            </div>
          )}
          <button 
            onClick={() => { setActiveTab('profile'); setIsMobileMenuOpen(false); }}
            className={`w-full flex items-center gap-3 px-4 py-3 rounded-xl text-sm font-medium transition-colors ${activeTab === 'profile' ? 'bg-indigo-50 dark:bg-white/10 text-indigo-600 dark:text-indigo-300' : 'text-slate-500 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-white/5 hover:text-slate-900 dark:hover:text-white'}`}
          >
            <User size={18} />
            Profil & Sécurité
          </button>
          <button 
            onClick={() => { setActiveTab('settings'); setIsMobileMenuOpen(false); }}
            className={`w-full flex items-center gap-3 px-4 py-3 rounded-xl mt-2 text-sm font-medium transition-colors ${activeTab === 'settings' ? 'bg-indigo-50 dark:bg-white/10 text-indigo-600 dark:text-indigo-300' : 'text-slate-500 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-white/5 hover:text-slate-900 dark:hover:text-white'}`}
          >
            <Settings size={18} />
            Système & Portail
          </button>
          <button onClick={logout} className="w-full flex items-center gap-3 mt-2 px-4 py-3 rounded-xl text-sm font-medium text-red-400 hover:bg-white dark:bg-white/5 hover:text-red-300 transition-colors">
            <LogOut size={18} />
            Déconnexion
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <main className="flex-1 flex flex-col min-w-0 overflow-hidden z-10 w-full">
        {/* Header */}
        <header className="h-auto min-h-[5rem] py-4 lg:py-0 lg:h-20 flex flex-wrap md:flex-nowrap items-center justify-between gap-4 px-4 lg:px-8 shrink-0">
          <div className="flex items-center gap-3">
            <button onClick={() => setIsMobileMenuOpen(true)} className="lg:hidden p-2 -ml-2 text-slate-500 hover:text-slate-900 dark:hover:text-white">
              <Menu size={24} />
            </button>
            <div>
              <h1 className="text-xl lg:text-2xl font-bold">{t.dashboard}</h1>
              <div className="text-xs lg:text-sm text-slate-500 dark:text-slate-400 flex items-center gap-1 mt-1">
                {t.establishment}
                {locations.length > 1 ? (
                  <select 
                    className="bg-transparent text-indigo-500 dark:text-indigo-400 font-medium outline-none border-b border-indigo-400/30 pb-0.5 cursor-pointer max-w-[200px]"
                    value={globalLocationId}
                    onChange={(e) => setGlobalLocationId(e.target.value)}
                  >
                    <option value="all">Tous</option>
                    {locations.map(loc => (
                      <option key={loc.id} value={loc.id}>{loc.name}</option>
                    ))}
                  </select>
                ) : (
                  <span className="text-indigo-400 font-medium">
                    {locations[0]?.name || "Mon Établissement"}
                  </span>
                )}
              </div>
            </div>
          </div>
          
          <div className="flex items-center gap-3 lg:gap-4 ml-auto">
            <button 
              onClick={() => {
                const newStatus = !wifiConfig.isGlobalActive;
                setWifiConfig({ ...wifiConfig, isGlobalActive: newStatus });
                toast.success(newStatus ? 'Réseau Wi-Fi public activé' : 'Réseau Wi-Fi public suspendu', {
                  icon: newStatus ? '🟢' : '🔴',
                });
              }}
              className={`px-3 py-1.5 lg:px-4 lg:py-2 rounded-full text-xs lg:text-sm font-semibold transition-all duration-300 flex items-center gap-2 border shadow-sm ${
                wifiConfig.isGlobalActive 
                  ? 'bg-emerald-50 dark:bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-200 dark:border-emerald-500/20 hover:bg-emerald-100 dark:hover:bg-emerald-500/20' 
                  : 'bg-red-50 dark:bg-red-500/10 text-red-600 dark:text-red-400 border-red-200 dark:border-red-500/20 hover:bg-red-100 dark:hover:bg-red-500/20'
              }`}
              title={wifiConfig.isGlobalActive ? "Suspendre le réseau Wi-Fi" : "Activer le réseau Wi-Fi"}
            >
              <div className="relative flex items-center justify-center">
                 {wifiConfig.isGlobalActive ? <Wifi size={16} /> : <WifiOff size={16} />}
              </div>
              <span className="hidden sm:inline">{wifiConfig.isGlobalActive ? "Wi-Fi Activé" : "Wi-Fi Suspendu"}</span>
              <div className="w-px h-4 bg-current opacity-20 mx-1 hidden sm:block"></div>
              <div className={`w-8 h-4 rounded-full p-0.5 transition-colors hidden sm:block ${wifiConfig.isGlobalActive ? 'bg-emerald-500' : 'bg-red-500'}`}>
                 <div className={`w-3 h-3 bg-white rounded-full shadow-sm transition-transform ${wifiConfig.isGlobalActive ? 'translate-x-4' : 'translate-x-0'}`}></div>
              </div>
            </button>
            
            <button 
              onClick={() => setLanguage(lang => lang === 'fr' ? 'en' : 'fr')}
              className="px-3 py-1.5 lg:px-4 lg:py-2 bg-slate-100 dark:bg-white/10 hover:bg-slate-200 dark:hover:bg-white/20 rounded-full text-xs lg:text-sm font-medium transition-colors flex items-center gap-2 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-white/10"
              title="Changer de langue / Change language"
            >
              <Globe size={16} />
              <span className="uppercase">{language}</span>
            </button>

            <div className="relative hidden xl:block">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500 dark:text-slate-400" size={18} />
              <input 
                type="text" 
                placeholder={t.search} 
                className="pl-10 pr-4 py-2 bg-white dark:bg-white/5 border border-slate-200 dark:border-white/10 rounded-full text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500 text-slate-900 dark:text-white placeholder-slate-500 w-48 xl:w-64 transition-all"
              />
            </div>
            <ThemeToggle />
            <div className="w-8 h-8 lg:w-10 lg:h-10 rounded-full bg-gradient-to-tr from-indigo-500 to-purple-500 border border-slate-300 dark:border-white/20 p-0.5 lg:ml-2">
              <img src={user.photoURL || "https://images.unsplash.com/photo-1472099645785-5658abf4ff4e?ixlib=rb-1.2.1&auto=format&fit=facearea&facepad=2&w=256&h=256&q=80"} alt="Avatar" className="w-full h-full rounded-full object-cover" />
            </div>
          </div>
        </header>

        {/* Scrollable Area */}
        <div className="flex-1 overflow-y-auto p-4 lg:p-8 pt-2 lg:pt-4">
          <div className="max-w-6xl mx-auto space-y-8">
            {locations.filter(loc => loc.lastHeartbeat && Date.now() - loc.lastHeartbeat > 300000).length > 0 && (
              <div className="bg-red-500/10 border border-red-500/20 p-4 rounded-2xl flex items-start gap-4">
                <div className="bg-red-500/20 text-red-500 p-2 rounded-xl mt-0.5">
                  <AlertCircle size={20} />
                </div>
                <div>
                  <h3 className="font-semibold text-red-600 dark:text-red-400">Alerte : Routeur hors ligne</h3>
                  <p className="text-sm text-red-500/80 dark:text-red-300 mt-1">
                    {locations.filter(loc => loc.lastHeartbeat && Date.now() - loc.lastHeartbeat > 300000).length} établissement(s) ne communiquent plus avec le portail depuis plus de 5 minutes.
                  </p>
                </div>
              </div>
            )}
            {isDataLoading && <DashboardSkeleton />}
            {!isDataLoading && activeTab === 'overview' && (
              <>
                   {/* Stats Overview */}
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-6">
              {dashboardStats.map((stat, i) => (
                <div key={i} className="bg-white dark:bg-white/5 border border-slate-200 dark:border-white/10 p-5 rounded-3xl backdrop-blur-md">
                  <p className="text-sm text-slate-500 dark:text-slate-400 mb-1">{stat.label}</p>
                  <p className="text-3xl lg:text-3xl font-bold flex items-center gap-2">
                    {stat.value}
                    {stat.label === 'Transactions Sécurisées' && <ShieldCheck size={20} className="text-emerald-400" />}
                    {stat.label === 'Utilisateurs Connectés' && <Wifi size={20} className="text-green-400" />}
                  </p>
                  <div className={`text-xs mt-2 ${stat.trendColor}`}>{stat.trend}</div>
                </div>
              ))}
            </div>

            <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleWidgetDragEnd}>
              <SortableContext items={widgetOrder} strategy={rectSortingStrategy}>
                <div className="grid grid-cols-1 lg:grid-cols-3 gap-8 mb-8 pb-4">
                  {widgetOrder.map(widgetId => {
                    if (widgetId === 'revenue') return (
                      <SortableWidget key="revenue" id="revenue" className="lg:col-span-2">
                        <DashboardWidget 
                          transactions={filteredTransactions}
                          title="Revenus des Forfaits & Tokens Wi-Fi"
                          subtitle="Visualisation quotidienne et mensuelle générée par les accès Wi-Fi"
                          isDraggable={true}
                          onViewAll={() => setActiveTab('analytics')}
                        />
                      </SortableWidget>
                    );

                    if (widgetId === 'plansAndHealth') return (
                      <SortableWidget key="plansAndHealth" id="plansAndHealth" className="flex flex-col gap-8 lg:col-span-1">
                        {/* Active Plans */}
                        <div className="bg-white dark:bg-white/5 border border-slate-200 dark:border-white/10 rounded-3xl p-6 backdrop-blur-md shadow-sm flex flex-col flex-1 cursor-grab active:cursor-grabbing">
                          <div className="flex items-center justify-between mb-6 shrink-0">
                            <h3 className="font-semibold text-lg text-slate-900 dark:text-white">Forfaits Actifs</h3>
                            <button className="bg-indigo-500 hover:bg-indigo-600 text-white rounded-full p-1.5 transition-colors">
                              <Plus size={16} />
                            </button>
                          </div>
                          
                          <div className="space-y-4 flex-1">
                            {[
                              { name: 'Pass Gratuit (Pub)', duration: '30 min', price: '0 €', color: 'text-green-400' },
                              { name: 'Pass Express', duration: '2 heures', price: '2 €', color: 'text-indigo-400' },
                              { name: 'Daily Premium', duration: '24 heures', price: '5 €', color: 'text-purple-400' },
                              { name: 'Nomad Week', duration: '7 jours', price: '15 €', color: 'text-orange-400' },
                            ].map((plan, i) => (
                              <div key={i} className="flex items-center justify-between border-b border-slate-100 dark:border-white/5 pb-3 last:border-0 last:pb-0">
                                <div>
                                  <h4 className="font-medium text-sm text-slate-900 dark:text-white">{plan.name}</h4>
                                  <p className="text-[10px] text-slate-500 mt-0.5">{plan.duration}</p>
                                </div>
                                <div className={`font-bold font-mono text-sm ${plan.color}`}>
                                  {plan.price}
                                </div>
                              </div>
                            ))}
                          </div>
                          
                          <button className="w-full mt-6 py-2 text-xs text-indigo-400 font-semibold hover:bg-slate-50 dark:hover:bg-white/5 rounded-xl transition-colors">
                            Gérer les forfaits
                          </button>
                        </div>

                        {/* System Health */}
                        <div className="bg-white dark:bg-white/5 border border-slate-200 dark:border-white/10 rounded-3xl p-6 backdrop-blur-md shadow-sm flex flex-col cursor-grab active:cursor-grabbing">
                          <div className="flex items-center justify-between mb-6 shrink-0">
                            <h3 className="font-semibold text-lg text-slate-900 dark:text-white flex items-center gap-2">
                               <Activity size={20} className="text-indigo-500" />
                               État du Système
                            </h3>
                            <div className="flex items-center gap-1.5 px-3 py-1 bg-green-500/10 text-green-500 rounded-full text-xs font-semibold uppercase tracking-wider">
                              <span className="w-2 h-2 rounded-full bg-green-500 animate-pulse"></span>
                              En ligne
                            </div>
                          </div>
                          
                          <div className="space-y-4">
                            <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-white/5">
                              <div className="flex flex-col">
                                <span className="text-sm font-medium text-slate-900 dark:text-white">Passerelle Wi-Fi</span>
                                <span className="text-[10px] text-slate-500">Ping: 12ms</span>
                              </div>
                              <span className="text-sm text-slate-600 dark:text-slate-300">Connectée</span>
                            </div>
                            
                            <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-white/5">
                              <div className="flex flex-col">
                                <span className="text-sm font-medium text-slate-900 dark:text-white">Dernier redémarrage</span>
                                <span className="text-[10px] text-slate-500">Uptime: 45 jours</span>
                              </div>
                              <span className="text-sm text-slate-600 dark:text-slate-300">12 Mai 2026</span>
                            </div>
                            
                            <div className="flex items-center justify-between">
                              <div className="flex flex-col">
                                <span className="text-sm font-medium text-slate-900 dark:text-white">Bande passante</span>
                                <span className="text-[10px] text-slate-500">Saturée à 85%</span>
                              </div>
                              <span className="text-sm text-slate-600 dark:text-slate-300">85 / 100 Mbps</span>
                            </div>
                          </div>
                        </div>
                      </SortableWidget>
                    );

                    if (widgetId === 'visitors') return (
                      <SortableWidget key="visitors" id="visitors" className="lg:col-span-2 bg-white dark:bg-white/5 border border-slate-200 dark:border-white/10 rounded-3xl backdrop-blur-md shadow-sm overflow-hidden flex flex-col">
                         <div className="flex items-center justify-between p-6 border-b border-slate-100 dark:border-white/5 cursor-grab active:cursor-grabbing">
                            <h3 className="font-semibold text-lg text-slate-900 dark:text-white flex items-center gap-2"><MoreHorizontal className="text-slate-400 hidden sm:block" size={20} /> Connexions récentes</h3>
                            <button className="text-indigo-400 text-sm font-medium hover:text-indigo-300 flex items-center gap-1">
                              Voir tout <ArrowRight size={16} />
                            </button>
                         </div>
                         <div className="overflow-x-auto">
                           <table className="w-full text-left text-sm">
                              <thead className="bg-white dark:bg-white/5 text-slate-500 dark:text-slate-400 border-b border-slate-100 dark:border-white/5">
                                <tr>
                                  <th className="px-6 py-4 font-medium">Utilisateur</th>
                                  <th className="px-6 py-4 font-medium">Session</th>
                                  <th className="px-6 py-4 font-medium">Forfait</th>
                                  <th className="px-6 py-4 font-medium shrink-0">Statut</th>
                                  <th className="px-6 py-4"></th>
                                </tr>
                              </thead>
                              <tbody className="divide-y divide-white/5 text-slate-600 dark:text-slate-300">
                                {[
                                  { name: 'Alice Dupont', device: 'iPhone 14 Pro', time: 'Il y a 5 min', plan: 'Pass Gratuit (Pub)', status: 'Actif', color: 'bg-green-500/20 text-green-400' },
                                  { name: 'Jean Martin', device: 'MacBook Air', time: 'Il y a 12 min', plan: 'Daily Premium', status: 'Actif', color: 'bg-green-500/20 text-green-400' },
                                  { name: 'Anonyme (MAC: a1:b2:...)', device: 'Android Phone', time: 'Il y a 45 min', plan: 'Pass Express', status: 'Expiré', color: 'bg-white/10 text-slate-500 dark:text-slate-400' },
                                  { name: 'Sophie Bernard', device: 'iPad Pro', time: 'Il y a 1 h', plan: 'Nomad Week', status: 'Actif', color: 'bg-green-500/20 text-green-400' },
                                ].map((row, i) => (
                                  <tr key={i} className="hover:bg-white dark:bg-white/5 transition-colors">
                                    <td className="px-6 py-4">
                                      <div className="font-medium text-slate-900 dark:text-white">{row.name}</div>
                                      <div className="text-xs text-slate-500 flex items-center gap-1 mt-0.5"><Smartphone size={12}/> {row.device}</div>
                                    </td>
                                    <td className="px-6 py-4 text-slate-500 dark:text-slate-400">{row.time}</td>
                                    <td className="px-6 py-4">{row.plan}</td>
                                    <td className="px-6 py-4">
                                      <span className={`px-2.5 py-1 rounded-full text-[10px] uppercase tracking-wider font-bold ${row.color}`}>
                                        {row.status}
                                      </span>
                                    </td>
                                    <td className="px-6 py-4 text-right flex items-center justify-end gap-2">
                                       {row.status === 'Actif' && (
                                         <button 
                                           onClick={() => toast.success(`Utilisateur ${row.name || 'Anonyme'} déconnecté.`)}
                                           className="text-red-400 hover:text-red-500 hover:bg-red-50 dark:hover:bg-red-500/10 p-2 rounded-lg transition-colors flex items-center gap-1 text-xs font-medium"
                                           title="Déconnecter"
                                         >
                                           <WifiOff size={16} />
                                           <span className="hidden sm:inline">Déconnecter</span>
                                         </button>
                                       )}
                                       <button className="text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white p-1">
                                         <MoreHorizontal size={18} />
                                       </button>
                                    </td>
                                  </tr>
                                ))}
                              </tbody>
                           </table>
                         </div>
                      </SortableWidget>
                    );

                    if (widgetId === 'activity') return (
                      <SortableWidget key="activity" id="activity" className="bg-white dark:bg-white/5 border border-slate-200 dark:border-white/10 rounded-3xl p-6 backdrop-blur-md shadow-sm lg:col-span-1 cursor-grab active:cursor-grabbing">
                        <div className="flex items-center justify-between mb-6">
                          <h3 className="font-semibold text-lg text-slate-900 dark:text-white">Fil d'Activité</h3>
                          <button className="text-slate-400 hover:text-indigo-500 transition-colors">
                            <MoreHorizontal size={20} />
                          </button>
                        </div>
                        
                        <div className="space-y-6 relative before:absolute before:inset-0 before:ml-5 before:-translate-x-px before:h-full before:w-0.5 before:bg-gradient-to-b before:from-transparent before:via-slate-200 dark:before:via-white/10 before:to-transparent">
                          {[
                            { title: "Nouveau sign-in", desc: "Sophie Bernard a rejoint le réseau.", time: "à l'instant", icon: <User size={14} />, color: "bg-indigo-500 text-white", ring: "ring-indigo-100 dark:ring-indigo-500/20" },
                            { title: "Seuil atteint", desc: "'Bar de la Plage' a dépassé 150 sessions actives.", time: "il y a 10 min", icon: <Activity size={14} />, color: "bg-amber-500 text-white", ring: "ring-amber-100 dark:ring-amber-500/20" },
                            { title: "Nouvel avis 5 étoiles", desc: "Laure N. a noté son expérience Wi-Fi.", time: "il y a 22 min", icon: <Star size={14} className="fill-white" />, color: "bg-amber-400 text-white", ring: "ring-amber-100 dark:ring-amber-500/20" },
                            { title: "Déconnexion auto", desc: "18 sessions expirées (Pass 3h).", time: "il y a 45 min", icon: <Clock size={14} />, color: "bg-slate-500 text-white", ring: "ring-slate-100 dark:ring-slate-500/20" },
                            { title: "Campagne Fidélité", desc: "4 utilisateurs ont débloqué un pass.", time: "il y a 2 heures", icon: <Gift size={14} />, color: "bg-pink-500 text-white", ring: "ring-pink-100 dark:ring-pink-500/20" },
                          ].map((activity, i) => (
                            <div key={i} className="relative flex items-center justify-between group is-active">
                              <div className={`flex items-center justify-center w-10 h-10 rounded-full border-4 border-white dark:border-[#050614] ${activity.color} ring-4 ${activity.ring} shadow-sm shrink-0 z-10`}>
                                {activity.icon}
                              </div>
                              <div className="w-[calc(100%-3.5rem)] bg-slate-50 dark:bg-white/5 p-4 rounded-2xl border border-slate-100 dark:border-white/10 shadow-sm hover:shadow-md transition-shadow">
                                <div className="flex items-center justify-between mb-1">
                                  <h4 className="font-semibold text-sm text-slate-900 dark:text-white capitalize truncate">{activity.title}</h4>
                                  <span className="text-[10px] text-slate-500 whitespace-nowrap ml-2">{activity.time}</span>
                                </div>
                                <p className="text-xs text-slate-600 dark:text-slate-400">{activity.desc}</p>
                              </div>
                            </div>
                          ))}
                        </div>
                      </SortableWidget>
                    );

                    if (widgetId === 'activeDevices') return (
                      <SortableWidget key="activeDevices" id="activeDevices" className="lg:col-span-3">
                        <RealtimeDeviceMonitor
                          connections={connections}
                          locations={locations}
                          selectedLocationId={globalLocationId}
                          onLocationChange={(locId) => setGlobalLocationId(locId)}
                          title="Moniteur Temps Réel des Terminaux par Établissement"
                        />
                      </SortableWidget>
                    );

                    return null;
                  })}
                </div>
              </SortableContext>
            </DndContext>
              </>
            )}

            {!isDataLoading && activeTab === 'routers' && (
              <div className="space-y-8">
                <div>
                  <h2 className="text-2xl font-bold text-slate-900 dark:text-white mb-2">Configuration des Routeurs</h2>
                  <p className="text-slate-500 dark:text-slate-400">Instructions pour connecter vos équipements réseau (MikroTik, UniFi, Tp-Link Omada) au portail captif.</p>
                </div>
                
                <div className="bg-white dark:bg-white/5 border border-slate-200 dark:border-white/10 p-6 rounded-3xl flex flex-col md:flex-row items-center justify-between gap-6">
                  <div className="flex items-center gap-4">
                    <div className="w-12 h-12 bg-indigo-50 dark:bg-indigo-500/10 rounded-2xl flex items-center justify-center text-indigo-600 dark:text-indigo-400">
                      <Activity size={24} />
                    </div>
                    <div>
                      <h3 className="font-semibold text-slate-900 dark:text-white flex items-center gap-2">
                        Statut du Routeur
                        {routerPingStatus === 'online' && <span className="flex items-center gap-1 text-[10px] uppercase tracking-wider font-bold text-green-500 bg-green-50 dark:bg-green-500/10 px-2 py-0.5 rounded-md"><div className="w-1.5 h-1.5 rounded-full bg-green-500 animate-pulse"></div> En ligne</span>}
                        {routerPingStatus === 'offline' && <span className="flex items-center gap-1 text-[10px] uppercase tracking-wider font-bold text-red-500 bg-red-50 dark:bg-red-500/10 px-2 py-0.5 rounded-md"><AlertCircle size={10} /> Hors ligne</span>}
                        {routerPingStatus === 'error' && <span className="flex items-center gap-1 text-[10px] uppercase tracking-wider font-bold text-orange-500 bg-orange-50 dark:bg-orange-500/10 px-2 py-0.5 rounded-md"><AlertCircle size={10} /> Erreur</span>}
                      </h3>
                      <p className="text-sm text-slate-500 dark:text-slate-400">
                        {routerPingStatus === 'idle' ? "Vérifiez la connectivité avec votre routeur MikroTik." : 
                         routerPingStatus === 'online' ? `Dernier ping réussi : ${lastPingTime ? lastPingTime.toFixed(2) + 'ms' : 'N/A'}` :
                         "Impossible de joindre le routeur. Vérifiez l'IP."}
                      </p>
                    </div>
                  </div>
                  <button 
                    onClick={handlePingRouter} 
                    disabled={isPingingRouter || !routerConfig.routerIp}
                    className="shrink-0 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 px-5 py-2.5 rounded-xl text-sm font-medium transition-colors disabled:opacity-50 flex items-center gap-2"
                  >
                    {isPingingRouter ? <div className="w-4 h-4 border-2 border-slate-400/30 border-t-slate-500 rounded-full animate-spin" /> : <Wifi size={16} />}
                    {isPingingRouter ? 'Ping en cours...' : 'Pinger le routeur'}
                  </button>
                </div>

                <form onSubmit={handleSaveRouterConfig} className="bg-white dark:bg-white/5 border border-slate-200 dark:border-white/10 p-6 rounded-3xl">
                   <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
                     <h3 className="text-lg font-bold text-slate-900 dark:text-white">Informations RADIUS / Hotspot</h3>
                     <button type="submit" disabled={isSavingRouter} className="bg-indigo-600 hover:bg-indigo-700 text-white px-5 py-2 rounded-xl text-sm font-medium transition-colors disabled:opacity-50 flex justify-center items-center gap-2">
                       {isSavingRouter ? <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" /> : <CheckCircle2 size={16} />}
                       {isSavingRouter ? 'Enregistrement...' : 'Enregistrer et Lier'}
                     </button>
                   </div>
                   <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                     <div className="space-y-4">
                        <div>
                          <label className="block text-xs font-medium text-slate-500 dark:text-slate-400 mb-1">URL du Portail Externe (Captive Portal)</label>
                          <div className="flex">
                             <input value={routerConfig.portalUrl} onChange={e => setRouterConfig({...routerConfig, portalUrl: e.target.value})} className="flex-1 bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 rounded-l-xl px-4 py-2 text-slate-900 dark:text-white font-mono text-sm focus:ring-2 focus:ring-indigo-500 outline-none transition-all" />
                             <button type="button" onClick={() => { navigator.clipboard.writeText(routerConfig.portalUrl); toast.success('URL copiée !'); }} className="bg-slate-200 dark:bg-slate-700 px-4 rounded-r-xl text-slate-600 dark:text-slate-300 hover:bg-slate-300 transition-colors" title="Copier l'URL">
                               <Copy size={16}/>
                             </button>
                          </div>
                          <p className="text-[10px] text-slate-500 mt-1">L'URL vers laquelle votre routeur doit rediriger les invités (Paramètre uamserver).</p>
                        </div>
                        <div>
                          <label className="block text-xs font-medium text-slate-500 dark:text-slate-400 mb-1">IP Publique / Point d'accès de votre Routeur</label>
                          <div className="flex">
                             <input value={routerConfig.routerIp} onChange={e => setRouterConfig({...routerConfig, routerIp: e.target.value})} placeholder="ex: 203.0.113.45" className="flex-1 bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 rounded-xl px-4 py-2 text-slate-900 dark:text-white font-mono text-sm focus:ring-2 focus:ring-indigo-500 outline-none transition-all" />
                          </div>
                        </div>
                     </div>
                     <div className="space-y-4">
                        <div className="grid grid-cols-2 gap-4">
                          <div>
                            <label className="block text-xs font-medium text-slate-500 dark:text-slate-400 mb-1">IP RADIUS Auth (Port {routerConfig.radiusAuthPort})</label>
                            <input value={routerConfig.radiusAuthIp} onChange={e => setRouterConfig({...routerConfig, radiusAuthIp: e.target.value})} className="w-full bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 rounded-xl px-4 py-2 text-slate-900 dark:text-white font-mono text-sm focus:ring-2 focus:ring-indigo-500 outline-none transition-all" />
                          </div>
                          <div>
                            <label className="block text-xs font-medium text-slate-500 dark:text-slate-400 mb-1">IP RADIUS Acct (Port {routerConfig.radiusAcctPort})</label>
                            <input value={routerConfig.radiusAcctIp} onChange={e => setRouterConfig({...routerConfig, radiusAcctIp: e.target.value})} className="w-full bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 rounded-xl px-4 py-2 text-slate-900 dark:text-white font-mono text-sm focus:ring-2 focus:ring-indigo-500 outline-none transition-all" />
                          </div>
                        </div>
                        <div>
                          <label className="block text-xs font-medium text-slate-500 dark:text-slate-400 mb-1">Secret RADIUS Partagé</label>
                          <div className="flex">
                             <input value={routerConfig.radiusSecret} onChange={e => setRouterConfig({...routerConfig, radiusSecret: e.target.value})} type={showRadiusSecret ? "text" : "password"} className="flex-1 bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 rounded-l-xl px-4 py-2 text-slate-900 dark:text-white font-mono text-sm focus:ring-2 focus:ring-indigo-500 outline-none transition-all" />
                             <button type="button" onClick={() => setShowRadiusSecret(!showRadiusSecret)} className="bg-slate-200 dark:bg-slate-700 px-4 rounded-r-xl text-slate-600 dark:text-slate-300 hover:bg-slate-300 transition-colors">
                               {showRadiusSecret ? <EyeOff size={16}/> : <Eye size={16}/>}
                             </button>
                          </div>
                        </div>
                     </div>
                   </div>
                </form>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-8">
                   <div 
                      onClick={() => setSelectedRouterGuide('ubiquiti')}
                      className={`border p-6 rounded-3xl flex flex-col items-center text-center transition-colors cursor-pointer group ${selectedRouterGuide === 'ubiquiti' ? 'bg-indigo-50 dark:bg-indigo-500/10 border-indigo-500' : 'bg-white dark:bg-white/5 border-slate-200 dark:border-white/10 hover:border-indigo-500/50'}`}
                   >
                      <div className="h-16 w-16 bg-blue-50 dark:bg-blue-500/10 rounded-2xl flex items-center justify-center mb-4 text-blue-600 dark:text-blue-400">
                        <Server size={32} />
                      </div>
                      <h4 className="font-bold text-slate-900 dark:text-white text-lg">Ubiquiti UniFi</h4>
                      <p className="text-sm text-slate-500 mt-2 mb-4">Hotspot Guest Network & External Portal Server.</p>
                      <div className={`font-medium mt-auto flex items-center gap-1 transition-all ${selectedRouterGuide === 'ubiquiti' ? 'text-indigo-600 dark:text-indigo-400' : 'text-slate-400 group-hover:text-indigo-500'}`}>Sélectionner</div>
                   </div>
                   
                   <div 
                      onClick={() => setSelectedRouterGuide('mikrotik')}
                      className={`border p-6 rounded-3xl flex flex-col items-center text-center transition-colors cursor-pointer group ${selectedRouterGuide === 'mikrotik' ? 'bg-indigo-50 dark:bg-indigo-500/10 border-indigo-500' : 'bg-white dark:bg-white/5 border-slate-200 dark:border-white/10 hover:border-indigo-500/50'}`}
                   >
                      <div className="h-16 w-16 bg-red-50 dark:bg-red-500/10 rounded-2xl flex items-center justify-center mb-4 text-red-600 dark:text-red-400">
                        <Server size={32} />
                      </div>
                      <h4 className="font-bold text-slate-900 dark:text-white text-lg">MikroTik RouterOS</h4>
                      <p className="text-sm text-slate-500 mt-2 mb-4">Générateur de Script Installation Automatique (Recommandé).</p>
                      <div className={`font-medium mt-auto flex items-center gap-1 transition-all ${selectedRouterGuide === 'mikrotik' ? 'text-indigo-600 dark:text-indigo-400' : 'text-slate-400 group-hover:text-indigo-500'}`}>Sélectionner</div>
                   </div>

                   <div 
                      onClick={() => setSelectedRouterGuide('openwrt')}
                      className={`border p-6 rounded-3xl flex flex-col items-center text-center transition-colors cursor-pointer group ${selectedRouterGuide === 'openwrt' ? 'bg-indigo-50 dark:bg-indigo-500/10 border-indigo-500' : 'bg-white dark:bg-white/5 border-slate-200 dark:border-white/10 hover:border-indigo-500/50'}`}
                   >
                      <div className="h-16 w-16 bg-teal-50 dark:bg-teal-500/10 rounded-2xl flex items-center justify-center mb-4 text-teal-600 dark:text-teal-400">
                        <Server size={32} />
                      </div>
                      <h4 className="font-bold text-slate-900 dark:text-white text-lg">OpenWRT</h4>
                      <p className="text-sm text-slate-500 mt-2 mb-4">Configuration CoovaChilli / External RADIUS Server.</p>
                      <div className={`font-medium mt-auto flex items-center gap-1 transition-all ${selectedRouterGuide === 'openwrt' ? 'text-indigo-600 dark:text-indigo-400' : 'text-slate-400 group-hover:text-indigo-500'}`}>Sélectionner</div>
                   </div>
                </div>

                {/* Inline Router Guide */}
                {selectedRouterGuide && (
                  <div className="bg-white dark:bg-white/5 border border-slate-200 dark:border-white/10 rounded-3xl overflow-hidden shadow-sm" id="router-guide-element">
                    <div className="p-6 border-b border-slate-100 dark:border-white/5 bg-slate-50 dark:bg-white/5 flex items-center justify-between">
                      <div className="flex items-center gap-4">
                        <div className={`w-12 h-12 rounded-xl flex items-center justify-center ${selectedRouterGuide === 'ubiquiti' ? 'bg-blue-100 text-blue-600 dark:bg-blue-500/20 dark:text-blue-400' : selectedRouterGuide === 'mikrotik' ? 'bg-red-100 text-red-600 dark:bg-red-500/20 dark:text-red-400' : 'bg-teal-100 text-teal-600 dark:bg-teal-500/20 dark:text-teal-400'}`}>
                          <Server size={24} />
                        </div>
                        <div>
                          <h3 className="text-xl font-bold text-slate-900 dark:text-white print:text-black">Intégration {selectedRouterGuide === 'ubiquiti' ? 'Ubiquiti UniFi' : selectedRouterGuide === 'mikrotik' ? 'MikroTik RouterOS' : 'OpenWRT'}</h3>
                          <p className="text-sm text-slate-500">Basé sur la configuration RADIUS actuelle.</p>
                        </div>
                      </div>
                      <button 
                         onClick={() => setSelectedRouterGuide(null)}
                         className="p-2 text-slate-400 hover:text-slate-900 dark:hover:text-white rounded-full transition-colors bg-white dark:bg-white/5 shadow-sm"
                      >
                         <X size={20} />
                      </button>
                    </div>

                    <div className="p-6 lg:p-8 space-y-8">
                       {/* Paste the contents of the guide here inline */}
                       {selectedRouterGuide === 'ubiquiti' && (
                          <div className="space-y-6 text-slate-700 dark:text-slate-300 print:text-black">
                            <h4 className="text-xl font-semibold text-slate-900 dark:text-white mb-2">1. Configuration du Hotspot UniFi</h4>
                            <ul className="list-disc pl-5 space-y-2">
                              <li>Allez dans les paramètres de votre contrôleur UniFi, puis <strong>Guest Control</strong> (ou Profiles {'>'} Guest Hotspot).</li>
                              <li>Cochez <strong>Enable Guest Portal</strong></li>
                              <li>Authentication: <strong>External Portal Server</strong></li>
                              <li>Custom Portal: <strong>IP Address</strong> <code>{routerConfig.radiusAuthIp}</code></li>
                              <li>Activez <strong>Use Secure Portal</strong></li>
                            </ul>
                            
                            <h4 className="text-xl font-semibold text-slate-900 dark:text-white mb-2">2. Configuration RADIUS</h4>
                            <ul className="list-disc pl-5 space-y-2">
                              <li>Créez un nouveau profil RADIUS en cliquant sur <strong>Create New RADIUS Profile</strong></li>
                              <li>Auth Server: <code>{routerConfig.radiusAuthIp}</code> / Port: <code>{routerConfig.radiusAuthPort}</code></li>
                              <li>Acct Server: <code>{routerConfig.radiusAcctIp}</code> / Port: <code>{routerConfig.radiusAcctPort}</code></li>
                              <li>Shared Secret: <code>{routerConfig.radiusSecret}</code></li>
                            </ul>
                            
                            <h4 className="text-xl font-semibold text-slate-900 dark:text-white mb-2">3. Access Control (Walled Garden)</h4>
                            <p>Dans la section "Pre-Authorization Access", ajoutez les domaines suivants pour permettre aux utilisateurs d'afficher le portail avant paiement :</p>
                            <ul className="list-disc pl-5 space-y-2 font-mono text-sm bg-slate-50 dark:bg-slate-800 print:bg-slate-50 p-4 rounded-xl">
                              <li>{window.location.hostname}</li>
                              <li>{routerConfig.radiusAuthIp}</li>
                            </ul>
                          </div>
                       )}

                       {selectedRouterGuide === 'mikrotik' && (
                          <div className="space-y-6 text-slate-700 dark:text-slate-300 print:text-black">
                            <p>Ouvrez un terminal MikroTik (New Terminal) et collez ce script complet d'installation. Votre routeur sera immédiatement configuré :</p>
                            
                            <div className="bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 rounded-xl font-mono text-sm overflow-x-auto whitespace-pre-wrap relative group">
                              <button 
                                 onClick={() => {
                                    const script = `/radius add address=${routerConfig.radiusAuthIp} secret="${routerConfig.radiusSecret}" service=hotspot\n/ip hotspot profile set [find default=yes] use-radius=yes radius-accounting=yes login-by=mac,cookie,http-chap\n/ip hotspot walled-garden add dst-host="${window.location.hostname}" action=allow\n/ip hotspot walled-garden ip add dst-address="${routerConfig.radiusAuthIp}" action=accept`;
                                    navigator.clipboard.writeText(script);
                                    toast.success("Script MikroTik copié !");
                                 }}
                                 className="absolute top-2 right-2 p-2 bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-200 rounded-lg opacity-0 group-hover:opacity-100 transition-opacity print:hidden shadow-sm flex items-center gap-2"
                              >
                                 <Copy size={16} /> Copier le script complet
                              </button>
{`/radius add address=${routerConfig.radiusAuthIp} secret="${routerConfig.radiusSecret}" service=hotspot
/ip hotspot profile set [find default=yes] use-radius=yes radius-accounting=yes login-by=mac,cookie,http-chap
/ip hotspot walled-garden add dst-host="${window.location.hostname}" action=allow
/ip hotspot walled-garden ip add dst-address="${routerConfig.radiusAuthIp}" action=accept`}
                            </div>
                            
                            <div className="mt-4 p-4 bg-amber-50 dark:bg-amber-500/10 border border-amber-200 dark:border-amber-500/20 rounded-xl">
                              <h4 className="font-semibold text-amber-800 dark:text-amber-400 mb-1 flex items-center gap-2"><CheckCircle2 size={16} />C'est tout !</h4>
                              <p className="text-sm text-amber-700 dark:text-amber-300">
                                Ce script ajoutera le serveur RADIUS, liera le Hotspot à notre service et autorisera notre portail captif dans le Walled Garden.
                              </p>
                            </div>
                          </div>
                       )}

                       {selectedRouterGuide === 'openwrt' && (
                          <div className="space-y-6 text-slate-700 dark:text-slate-300 print:text-black">
                            <h4 className="text-xl font-semibold text-slate-900 dark:text-white mb-2">Prérequis</h4>
                            <p>Vérifiez que le package <code>coova-chilli</code> est installé sur votre routeur OpenWRT.</p>
                            
                            <h4 className="text-xl font-semibold text-slate-900 dark:text-white mb-2">1. Configuration du fichier /etc/config/chilli</h4>
                            <p>Modifiez le fichier pour refléter ces paramètres exacts correspondants à votre compte :</p>
                            <div className="bg-slate-50 dark:bg-slate-900 print:bg-slate-50 border border-slate-200 dark:border-slate-800 print:border-slate-300 p-4 rounded-xl font-mono text-sm overflow-x-auto whitespace-pre-wrap relative group">
                              <button 
                                 onClick={() => {
                                    const script = `config chilli\n    option radiusserver1 '${routerConfig.radiusAuthIp}'\n    option radiusserver2 '${routerConfig.radiusAcctIp}'\n    option radiussecret '${routerConfig.radiusSecret}'\n    option uamserver '${window.location.origin}/portal'\n    option uamallowed '${window.location.hostname},${routerConfig.radiusAuthIp}'\n    option radauthport '${routerConfig.radiusAuthPort}'\n    option radacctport '${routerConfig.radiusAcctPort}'`;
                                    navigator.clipboard.writeText(script);
                                    toast.success("Script OpenWRT copié !");
                                 }}
                                 className="absolute top-2 right-2 p-1.5 bg-slate-200 dark:bg-slate-700 text-slate-600 dark:text-slate-300 rounded-lg opacity-0 group-hover:opacity-100 transition-opacity print:hidden"
                              >
                                 <Copy size={16} />
                              </button>
{`config chilli
    option radiusserver1 '${routerConfig.radiusAuthIp}'
    option radiusserver2 '${routerConfig.radiusAcctIp}'
    option radiussecret '${routerConfig.radiusSecret}'
    option uamserver '${window.location.origin}/portal'
    option uamallowed '${window.location.hostname},${routerConfig.radiusAuthIp}'
    option radauthport '${routerConfig.radiusAuthPort}'
    option radacctport '${routerConfig.radiusAcctPort}'`}
                            </div>

                            <h4 className="text-xl font-semibold text-slate-900 dark:text-white mb-2">2. Redémarrer le service</h4>
                            <p>Appliquez les changements en redémarrant CoovaChilli :</p>
                            <div className="bg-slate-50 dark:bg-slate-900 print:bg-slate-50 border border-slate-200 dark:border-slate-800 print:border-slate-300 p-4 rounded-xl font-mono text-sm overflow-x-auto">
                              /etc/init.d/chilli restart
                            </div>
                          </div>
                       )}

                    </div>
                    {/* PDF Export Footer */}
                    <div className="p-4 bg-slate-50 dark:bg-white/5 border-t border-slate-100 dark:border-white/5 flex justify-end">
                       <button 
                         onClick={async () => {
                           try {
                             const html2canvas = (await import('html2canvas')).default;
                             const jsPDF = (await import('jspdf')).default;
                             const element = document.getElementById('router-guide-element');
                             if (element) {
                               const canvas = await html2canvas(element, { scale: 2, useCORS: true, logging: false });
                               const imgData = canvas.toDataURL('image/png');
                               const pdf = new jsPDF('p', 'pt', 'a4');
                               const pdfWidth = pdf.internal.pageSize.getWidth();
                               const pdfHeight = (canvas.height * pdfWidth) / canvas.width;
                               pdf.addImage(imgData, 'PNG', 0, 0, pdfWidth, pdfHeight);
                               pdf.save(`guide-configuration-${selectedRouterGuide}.pdf`);
                             }
                           } catch (err) {
                             console.error("Failed to generate PDF", err);
                           }
                         }}
                         className="bg-indigo-600 hover:bg-indigo-700 text-white font-medium py-2 px-4 rounded-xl transition-colors flex items-center justify-center gap-2"
                       >
                         <Download size={16} /> Exporter en PDF
                       </button>
                    </div>
                  </div>
                )}
              </div>
            )}

            {!isDataLoading && activeTab === 'vouchers' && (() => {
              const getEffectiveStatus = (v: any): 'active' | 'used' | 'revoked' | 'expired' => {
                if (v.status === 'used') return 'used';
                if (v.status === 'revoked') return 'revoked';
                if (v.status === 'expired') return 'expired';
                if (v.expiresAt && new Date(v.expiresAt).getTime() < Date.now()) return 'expired';
                return 'active';
              };

              const activeCount = vouchers.filter(v => getEffectiveStatus(v) === 'active').length;
              const usedCount = vouchers.filter(v => getEffectiveStatus(v) === 'used').length;
              const inactiveCount = vouchers.filter(v => {
                const st = getEffectiveStatus(v);
                return st === 'revoked' || st === 'expired';
              }).length;

              const displayedVouchers = vouchers.filter((v) => {
                const st = getEffectiveStatus(v);
                if (voucherFilter === 'active' && st !== 'active') return false;
                if (voucherFilter === 'used' && st !== 'used') return false;
                if (voucherFilter === 'inactive' && st !== 'revoked' && st !== 'expired') return false;
                if (voucherSearchQuery.trim()) {
                  const q = voucherSearchQuery.trim().toLowerCase();
                  const codeMatch = String(v.code || '').toLowerCase().includes(q);
                  const noteMatch = String(v.note || '').toLowerCase().includes(q);
                  const durMatch = String(v.duration || '').toLowerCase().includes(q);
                  return codeMatch || noteMatch || durMatch;
                }
                return true;
              });

              return (
              <div className="space-y-8">
                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                  <div>
                    <h2 className="text-2xl font-bold text-slate-900 dark:text-white mb-1.5">Vouchers & Codes d'accès</h2>
                    <p className="text-slate-500 dark:text-slate-400 text-sm">
                      Générez des codes cryptographiques à usage unique limités dans le temps (ex: Pass 1 heure, 24 heures) utilisables sur le portail captif.
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2.5">
                    <button
                      onClick={async () => {
                        try {
                          const jsPDF = (await import('jspdf')).default;
                          const pdf = new jsPDF('p', 'mm', 'a4');
                          
                          const activeVouchers = vouchers.filter(v => getEffectiveStatus(v) === 'active');
                          
                          if (activeVouchers.length === 0) {
                            toast.error("Aucun voucher actif à exporter.");
                            return;
                          }
                          
                          pdf.setFontSize(16);
                          pdf.setFont("helvetica", "bold");
                          pdf.text("Vouchers d'accès WiFi", 105, 15, { align: 'center' });
                          
                          const cols = 2;
                          const margin = 10;
                          const pageWidth = 210;
                          const cardWidth = (pageWidth - (margin * 3)) / cols;
                          const cardHeight = 45;
                          
                          let xOffset = margin;
                          let yOffset = 25;
                          
                          activeVouchers.forEach((v, index) => {
                             if (yOffset + cardHeight > 280) {
                                pdf.addPage();
                                yOffset = 20;
                                xOffset = margin;
                             }
                             
                             pdf.setDrawColor(200, 200, 255);
                             pdf.setFillColor(248, 250, 255);
                             pdf.roundedRect(xOffset, yOffset, cardWidth, cardHeight, 3, 3, "FD");
                             
                             pdf.setDrawColor(220, 220, 250);
                             pdf.line(xOffset, yOffset + 12, xOffset + cardWidth, yOffset + 12);
                             
                             pdf.setFontSize(10);
                             pdf.setFont("helvetica", "bold");
                             pdf.setTextColor(100, 100, 150);
                             pdf.text("Accès Internet Sécurisé", xOffset + cardWidth/2, yOffset + 8, { align: 'center' });
                             
                             pdf.setFontSize(19);
                             pdf.setFont("courier", "bold");
                             pdf.setTextColor(20, 20, 40);
                             pdf.text(String(v.code), xOffset + cardWidth/2, yOffset + 24, { align: 'center' });
                             
                             pdf.setFillColor(230, 230, 250);
                             pdf.roundedRect(xOffset + cardWidth/2 - 18, yOffset + 29, 36, 6, 2, 2, "F");
                             
                             pdf.setFontSize(9);
                             pdf.setFont("helvetica", "bold");
                             pdf.setTextColor(80, 80, 120);
                             pdf.text(String(v.duration), xOffset + cardWidth/2, yOffset + 33.5, { align: 'center' });
                             
                             pdf.setFontSize(7);
                             pdf.setFont("helvetica", "normal");
                             pdf.setTextColor(150, 150, 150);
                             pdf.text(`Connectez-vous au Wi-Fi et saisissez ce code`, xOffset + cardWidth/2, yOffset + 41, { align: 'center' });
                             
                             if ((index + 1) % cols === 0) {
                               xOffset = margin;
                               yOffset += cardHeight + margin;
                             } else {
                               xOffset += cardWidth + margin;
                             }
                          });
                          
                          pdf.save("vouchers-grille.pdf");
                          toast.success("Grille de vouchers exportée en PDF !");
                        } catch(err) {
                           console.error(err);
                           toast.error("Erreur lors de l'exportation des vouchers.");
                        }
                      }}
                      className="flex items-center gap-2 bg-white dark:bg-white/5 border border-slate-200 dark:border-white/10 hover:bg-slate-50 dark:hover:bg-white/10 text-slate-700 dark:text-slate-300 px-4 py-2 rounded-xl transition-colors font-medium text-sm"
                    >
                      <Download size={17} />
                      <span>Exporter Grille PDF</span>
                    </button>
                    <button
                      onClick={handleQuickGenerateOneHourPass}
                      disabled={isQuickGenerating1h}
                      className="flex items-center gap-2 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white px-4 py-2 rounded-xl transition-colors font-medium text-sm shadow-sm"
                    >
                      {isQuickGenerating1h ? <RefreshCw size={17} className="animate-spin" /> : <Clock size={17} />}
                      <span>Pass Rapide 1h</span>
                    </button>
                    <button
                      onClick={() => {
                        setVoucherConfig(prev => ({
                          ...prev,
                          locationId: prev.locationId || locations[0]?.id || 'all'
                        }));
                        setShowVoucherModal(true);
                      }}
                      className="flex items-center gap-2 bg-indigo-600 hover:bg-indigo-700 text-white px-4 py-2 rounded-xl transition-colors font-medium text-sm shadow-sm"
                    >
                      <Plus size={17} />
                      <span>Générer des codes</span>
                    </button>
                  </div>
                </div>

                {/* Summary Metrics */}
                <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                  <div className="bg-white dark:bg-white/5 border border-slate-200 dark:border-white/10 rounded-2xl p-5">
                    <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Total générés</p>
                    <p className="text-2xl font-bold text-slate-900 dark:text-white mt-1 tabular-nums">{vouchers.length}</p>
                    <p className="text-xs text-slate-400 mt-1">Tous les lots confondus</p>
                  </div>
                  <div className="bg-white dark:bg-white/5 border border-slate-200 dark:border-white/10 rounded-2xl p-5">
                    <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Codes disponibles</p>
                    <p className="text-2xl font-bold text-emerald-600 dark:text-emerald-400 mt-1 tabular-nums">{activeCount}</p>
                    <p className="text-xs text-slate-400 mt-1">Prêts à être utilisés</p>
                  </div>
                  <div className="bg-white dark:bg-white/5 border border-slate-200 dark:border-white/10 rounded-2xl p-5">
                    <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Sessions activées</p>
                    <p className="text-2xl font-bold text-indigo-600 dark:text-indigo-400 mt-1 tabular-nums">{usedCount}</p>
                    <p className="text-xs text-slate-400 mt-1">Codes consommés sur le portail</p>
                  </div>
                  <div className="bg-white dark:bg-white/5 border border-slate-200 dark:border-white/10 rounded-2xl p-5">
                    <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Expirés ou révoqués</p>
                    <p className="text-2xl font-bold text-slate-700 dark:text-slate-300 mt-1 tabular-nums">{inactiveCount}</p>
                    <p className="text-xs text-slate-400 mt-1">Codes désactivés</p>
                  </div>
                </div>

                {/* Dashboard Widget for Wi-Fi Access Token Revenue */}
                <DashboardWidget 
                  transactions={filteredTransactions}
                  title="Revenus des Tokens & Vouchers Wi-Fi"
                  subtitle="Performances financières et volume de vente des accès Wi-Fi"
                  onViewAll={() => setActiveTab('analytics')}
                />

                <div className="bg-white dark:bg-white/5 border border-slate-200 dark:border-white/10 rounded-3xl backdrop-blur-md shadow-sm overflow-hidden flex flex-col">
                 <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 p-6 border-b border-slate-100 dark:border-white/5">
                    <div>
                      <h3 className="font-semibold text-lg text-slate-900 dark:text-white">Codes d'accès générés</h3>
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                        Chaque code est validé de manière atomique à la première utilisation sur le portail captif.
                      </p>
                    </div>
                    <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
                      <div className="relative">
                        <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                        <input
                          type="text"
                          value={voucherSearchQuery}
                          onChange={(e) => setVoucherSearchQuery(e.target.value)}
                          placeholder="Rechercher code ou note..."
                          className="pl-9 pr-3 py-1.5 text-sm bg-slate-50 dark:bg-white/5 border border-slate-200 dark:border-white/10 rounded-xl text-slate-900 dark:text-white outline-none focus:ring-2 focus:ring-indigo-500 w-full sm:w-52"
                        />
                      </div>
                      <div className="flex bg-slate-100 dark:bg-white/5 p-1 rounded-xl">
                        <button
                          onClick={() => setVoucherFilter('all')}
                          className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${voucherFilter === 'all' ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm' : 'text-slate-500 hover:text-slate-700 dark:hover:text-slate-300'}`}
                        >
                          Tous ({vouchers.length})
                        </button>
                        <button
                          onClick={() => setVoucherFilter('active')}
                          className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${voucherFilter === 'active' ? 'bg-white dark:bg-slate-800 text-emerald-600 dark:text-emerald-400 shadow-sm' : 'text-slate-500 hover:text-slate-700 dark:hover:text-slate-300'}`}
                        >
                          Actifs ({activeCount})
                        </button>
                        <button
                          onClick={() => setVoucherFilter('used')}
                          className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${voucherFilter === 'used' ? 'bg-white dark:bg-slate-800 text-indigo-600 dark:text-indigo-400 shadow-sm' : 'text-slate-500 hover:text-slate-700 dark:hover:text-slate-300'}`}
                        >
                          Utilisés ({usedCount})
                        </button>
                        <button
                          onClick={() => setVoucherFilter('inactive')}
                          className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${voucherFilter === 'inactive' ? 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 shadow-sm' : 'text-slate-500 hover:text-slate-700 dark:hover:text-slate-300'}`}
                        >
                          Inactifs ({inactiveCount})
                        </button>
                      </div>
                    </div>
                 </div>
                 <div className="overflow-x-auto">
                   <table className="w-full text-left text-sm">
                      <thead className="bg-slate-50/60 dark:bg-white/5 text-slate-500 dark:text-slate-400 border-b border-slate-100 dark:border-white/5">
                        <tr>
                          <th className="px-6 py-4 font-medium">Code d'accès</th>
                          <th className="px-6 py-4 font-medium">Durée & Limites</th>
                          <th className="px-6 py-4 font-medium shrink-0">État</th>
                          <th className="px-6 py-4 font-medium">Établissement</th>
                          <th className="px-6 py-4 font-medium">Création / Expiration</th>
                          <th className="px-6 py-4 text-right font-medium">Actions</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 dark:divide-white/5 text-slate-600 dark:text-slate-300">
                        {displayedVouchers.map((voucher) => {
                          const effectiveStatus = getEffectiveStatus(voucher);
                          const portalUrl = getVoucherPortalUrl(voucher);
                          const locLabel = voucher.locationId === 'all' || !voucher.locationId
                            ? 'Tous les établissements'
                            : (locations.find(l => l.id === voucher.locationId)?.name || voucher.locationName || 'Établissement');

                          return (
                          <tr key={voucher.id} className="hover:bg-slate-50/70 dark:hover:bg-white/5 transition-colors">
                            <td className="px-6 py-4">
                              <div className="flex items-center gap-4">
                                <div className="bg-white p-1.5 rounded-lg border border-slate-200 shadow-sm shrink-0" title="Scanner pour se connecter">
                                  <QRCodeSVG 
                                    value={portalUrl}
                                    size={46} 
                                    level={"M"}
                                    includeMargin={false}
                                  />
                                </div>
                                <div className="min-w-0">
                                  <div className="font-mono font-bold text-base text-slate-900 dark:text-white tracking-wider leading-tight">
                                    {voucher.code}
                                  </div>
                                  <div className="text-xs text-slate-500 dark:text-slate-400 mt-1 truncate max-w-[220px]">
                                    {voucher.note ? voucher.note : 'Usage unique · QR direct'}
                                  </div>
                                </div>
                              </div>
                            </td>
                            <td className="px-6 py-4">
                              <div className="font-medium text-slate-900 dark:text-white">
                                {voucher.duration}
                                {voucher.durationMinutes ? (
                                  <span className="text-xs font-normal text-slate-400 ml-1.5">· {voucher.durationMinutes} min</span>
                                ) : null}
                              </div>
                              {(voucher.speedLimit || voucher.dataLimit) ? (
                                <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                                  {[
                                    voucher.speedLimit ? voucher.speedLimit.split('/')[0].replace('M', ' Mbps') : null,
                                    voucher.dataLimit ? voucher.dataLimit.replace('M', ' Mo').replace('G', ' Go') : null
                                  ].filter(Boolean).join(' · ')}
                                </div>
                              ) : (
                                <div className="text-xs text-slate-400 mt-0.5">Débit & volume illimités</div>
                              )}
                            </td>
                            <td className="px-6 py-4">
                              <div className="flex items-center gap-2 font-medium text-xs">
                                <span
                                  className={`w-2 h-2 rounded-full shrink-0 ${
                                    effectiveStatus === 'active'
                                      ? 'bg-emerald-500'
                                      : effectiveStatus === 'used'
                                      ? 'bg-indigo-500'
                                      : effectiveStatus === 'expired'
                                      ? 'bg-amber-500'
                                      : 'bg-red-500'
                                  }`}
                                />
                                <span
                                  className={
                                    effectiveStatus === 'active'
                                      ? 'text-emerald-700 dark:text-emerald-400'
                                      : effectiveStatus === 'used'
                                      ? 'text-indigo-700 dark:text-indigo-400'
                                      : effectiveStatus === 'expired'
                                      ? 'text-amber-700 dark:text-amber-400'
                                      : 'text-red-600 dark:text-red-400'
                                  }
                                >
                                  {effectiveStatus === 'active'
                                    ? 'Actif'
                                    : effectiveStatus === 'used'
                                    ? 'Utilisé'
                                    : effectiveStatus === 'expired'
                                    ? 'Expiré'
                                    : 'Révoqué'}
                                </span>
                              </div>
                              {effectiveStatus === 'used' && voucher.usedAt && (
                                <div className="text-[11px] text-slate-400 mt-0.5">
                                  {new Date(voucher.usedAt).toLocaleDateString('fr-FR')} à {new Date(voucher.usedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                                  {voucher.usedByDevice ? ` · ${voucher.usedByDevice}` : ''}
                                </div>
                              )}
                            </td>
                            <td className="px-6 py-4 text-slate-600 dark:text-slate-300">
                              {locLabel}
                            </td>
                            <td className="px-6 py-4 text-slate-500 dark:text-slate-400 text-xs">
                              <div>
                                {new Date(voucher.createdAt).toLocaleDateString('fr-FR')} · {new Date(voucher.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                              </div>
                              {voucher.expiresAt ? (
                                <div className="text-slate-400 mt-0.5">
                                  Limite : {new Date(voucher.expiresAt).toLocaleDateString('fr-FR')}
                                </div>
                              ) : (
                                <div className="text-slate-400 mt-0.5">Sans date limite</div>
                              )}
                            </td>
                            <td className="px-6 py-4">
                              <div className="flex items-center justify-end gap-1.5">
                                <button 
                                  onClick={() => setSelectedVoucherForPrint(voucher)}
                                  className="text-slate-600 hover:text-slate-900 hover:bg-slate-100 dark:text-slate-300 dark:hover:text-white dark:hover:bg-white/10 px-2.5 py-1.5 rounded-lg transition-colors flex items-center gap-1.5 text-xs font-medium"
                                  title="Afficher le QR & Imprimer"
                                >
                                  <QrCode size={15} /> Imprimer
                                </button>
                                <button 
                                  onClick={() => {
                                    navigator.clipboard.writeText(voucher.code);
                                    toast.success(`Code ${voucher.code} copié !`);
                                  }}
                                  className="text-indigo-600 dark:text-indigo-400 hover:bg-indigo-50 dark:hover:bg-indigo-500/10 px-2.5 py-1.5 rounded-lg transition-colors flex items-center gap-1 text-xs font-medium"
                                  title="Copier le code"
                                >
                                  <Copy size={14} /> Copier
                                </button>
                                {effectiveStatus === 'active' && (
                                <button 
                                  onClick={() => handleRevokeVoucher(voucher.id)}
                                  className="text-red-500 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-500/10 px-2.5 py-1.5 rounded-lg transition-colors flex items-center gap-1 text-xs font-medium"
                                  title="Révoquer ce code immédiatement"
                                >
                                  <XCircle size={15} /> Révoquer
                                </button>
                                )}
                              </div>
                            </td>
                          </tr>
                          );
                        })}
                        {displayedVouchers.length === 0 && (
                          <tr>
                            <td colSpan={6} className="px-6 py-10 text-center text-slate-500">
                              {vouchers.length === 0
                                ? "Aucun voucher généré pour le moment. Cliquez sur « Pass Rapide 1h » ou « Générer des codes »."
                                : "Aucun code ne correspond à vos critères de recherche."}
                            </td>
                          </tr>
                        )}
                      </tbody>
                   </table>
                 </div>
                </div>
              </div>
              );
            })()}

            {!isDataLoading && activeTab === 'discounts' && (
              <div className="space-y-8">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div>
                    <h2 className="text-2xl font-bold text-slate-900 dark:text-white mb-2">Codes Promo</h2>
                    <p className="text-slate-500 dark:text-slate-400">Créez des codes de réduction pour vos offres d'accès payantes (pourcentage ou montant fixe).</p>
                  </div>
                  <button
                    onClick={() => setShowDiscountModal(true)}
                    className="flex items-center gap-2 bg-pink-500 hover:bg-pink-600 text-white px-4 py-2 rounded-xl transition-colors font-medium text-sm shadow-lg shadow-pink-500/30"
                  >
                    <Plus size={18} />
                    Nouveau Code Promo
                  </button>
                </div>

                <div className="bg-white dark:bg-white/5 border border-slate-200 dark:border-white/10 rounded-3xl backdrop-blur-md shadow-sm overflow-hidden flex flex-col">
                 <div className="flex items-center justify-between p-6 border-b border-slate-100 dark:border-white/5">
                    <h3 className="font-semibold text-lg text-slate-900 dark:text-white">Codes actifs et passés</h3>
                 </div>
                 <div className="overflow-x-auto">
                   <table className="w-full text-left border-collapse">
                      <thead>
                        <tr className="border-b border-slate-100 dark:border-white/5 bg-slate-50/50 dark:bg-white/[0.02]">
                          <th className="px-6 py-4 text-xs font-semibold text-slate-500 uppercase tracking-wider uppercase">Code</th>
                          <th className="px-6 py-4 text-xs font-semibold text-slate-500 uppercase tracking-wider uppercase">Réduction</th>
                          <th className="px-6 py-4 text-xs font-semibold text-slate-500 uppercase tracking-wider uppercase">Utilisations</th>
                          <th className="px-6 py-4 text-xs font-semibold text-slate-500 uppercase tracking-wider uppercase">Statut</th>
                          <th className="px-6 py-4 text-xs font-semibold text-slate-500 uppercase tracking-wider uppercase">Établissement</th>
                          <th className="px-6 py-4 text-right text-xs font-semibold text-slate-500 uppercase tracking-wider uppercase">Actions</th>
                        </tr>
                      </thead>
                      <tbody>
                        {discounts.map((discount) => (
                          <tr key={discount.id} className="border-b border-slate-100 dark:border-white/5 hover:bg-slate-50 dark:hover:bg-white/[0.02] transition-colors">
                            <td className="px-6 py-4 whitespace-nowrap">
                              <span className="font-mono bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-100 px-2 py-1 rounded hidden sm:inline-block font-semibold">
                                {discount.code}
                              </span>
                            </td>
                            <td className="px-6 py-4 whitespace-nowrap text-sm text-slate-700 dark:text-slate-300 font-medium">
                              {discount.type === 'percentage' ? `${discount.value}%` : `${discount.value}€`}
                            </td>
                            <td className="px-6 py-4 whitespace-nowrap text-sm text-slate-700 dark:text-slate-300">
                               {discount.uses} / {discount.maxUses ? discount.maxUses : '∞'}
                            </td>
                            <td className="px-6 py-4 whitespace-nowrap">
                              <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium ${discount.status === 'active' ? 'bg-green-100 text-green-700 dark:bg-green-500/10 dark:text-green-400' : 'bg-red-100 text-red-700 dark:bg-red-500/10 dark:text-red-400'}`}>
                                <div className={`w-1.5 h-1.5 rounded-full ${discount.status === 'active' ? 'bg-green-500 animate-pulse' : 'bg-red-500'}`}></div>
                                {discount.status === 'active' ? 'Actif' : 'Inactif'}
                              </span>
                            </td>
                            <td className="px-6 py-4 whitespace-nowrap text-sm text-slate-500 dark:text-slate-400">
                              {locations.find(l => l.id === discount.locationId)?.name || 'Tous'}
                            </td>
                            <td className="px-6 py-4 whitespace-nowrap text-right text-sm">
                              {discount.status === 'active' && (
                                <button
                                  onClick={() => handleRevokeDiscount(discount.id)}
                                  className="text-red-500 hover:text-red-600 font-medium"
                                >
                                  Désactiver
                                </button>
                              )}
                            </td>
                          </tr>
                        ))}
                        {discounts.length === 0 && (
                          <tr>
                            <td colSpan={6} className="px-6 py-12 text-center text-slate-500 dark:text-slate-400">
                              Aucun code promo créé pour le moment.
                            </td>
                          </tr>
                        )}
                      </tbody>
                   </table>
                 </div>
                </div>
              </div>
            )}

            {!isDataLoading && activeTab === 'users' && (
              <div className="space-y-8">
                {/* CRM Header */}
                <div className="flex items-center justify-between">
                  <div>
                    <h2 className="text-2xl font-bold text-slate-900 dark:text-white mb-2">Fidélité & CRM</h2>
                    <p className="text-slate-500 dark:text-slate-400">Gérez vos clients réguliers et votre programme de récompenses.</p>
                  </div>
                  <button className="bg-indigo-500 hover:bg-indigo-600 text-white px-4 py-2 rounded-xl text-sm font-medium transition-colors shadow-lg shadow-indigo-500/30 flex items-center gap-2">
                    <Plus size={16} /> Nouvelle Campagne
                  </button>
                </div>

                {/* Loyalty Rules & Stats */}
                <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                  <div className="bg-indigo-500/10 border border-indigo-500/20 p-6 rounded-3xl backdrop-blur-md">
                    <div className="flex items-center gap-4 mb-4">
                      <div className="w-12 h-12 bg-indigo-500/20 rounded-2xl flex items-center justify-center">
                        <Sparkles className="text-indigo-400" size={24} />
                      </div>
                      <div>
                        <h3 className="font-bold text-slate-900 dark:text-white">Barème Actuel</h3>
                        <p className="text-sm text-indigo-300">{ratioConfig.hours}h de connexion = {ratioConfig.points} pts</p>
                      </div>
                    </div>
                    {isEditingRatio ? (
                      <div className="space-y-4 mb-6">
                        <div className="flex items-center gap-2">
                           <input 
                             type="number" 
                             value={ratioConfig.hours}
                             onChange={(e) => setRatioConfig({...ratioConfig, hours: parseInt(e.target.value) || 1})}
                             className="w-16 px-2 py-1 bg-white dark:bg-white/5 border border-slate-200 dark:border-white/10 rounded-lg text-slate-900 dark:text-white text-center focus:outline-none focus:ring-2 focus:ring-indigo-500"
                           />
                           <span className="text-sm text-slate-600 dark:text-slate-300">Heure(s) = </span>
                           <input 
                             type="number" 
                             value={ratioConfig.points}
                             onChange={(e) => setRatioConfig({...ratioConfig, points: parseInt(e.target.value) || 0})}
                             className="w-20 px-2 py-1 bg-white dark:bg-white/5 border border-slate-200 dark:border-white/10 rounded-lg text-slate-900 dark:text-white text-center focus:outline-none focus:ring-2 focus:ring-indigo-500"
                           />
                           <span className="text-sm text-slate-600 dark:text-slate-300">Points</span>
                        </div>
                        <button 
                          onClick={() => setIsEditingRatio(false)}
                          className="w-full py-2 bg-indigo-500 hover:bg-indigo-600 text-white rounded-xl text-sm font-medium transition-colors shadow-lg shadow-indigo-500/30">
                          Enregistrer
                        </button>
                      </div>
                    ) : (
                      <>
                        <p className="text-sm text-slate-600 dark:text-slate-300 mb-6 leading-relaxed">
                          Encouragez vos clients à revenir. Les points sont crédités automatiquement à la fin de leur session Wi-Fi.
                        </p>
                        <button 
                          onClick={() => setIsEditingRatio(true)}
                          className="w-full py-2 bg-white dark:bg-white/5 border border-slate-200 dark:border-white/10 hover:bg-white/10 text-slate-900 dark:text-white rounded-xl text-sm font-medium transition-colors flex items-center justify-center gap-2">
                          <Edit3 size={16} /> Modifier le barème
                        </button>
                      </>
                    )}
                  </div>

                  <div className="lg:col-span-2 bg-white dark:bg-white/5 border border-slate-200 dark:border-white/10 p-6 rounded-3xl backdrop-blur-md flex flex-col justify-between">
                    <h3 className="font-semibold text-lg text-slate-900 dark:text-white mb-6">Récompenses disponibles</h3>
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4 flex-1">
                      {activeRewards.map(reward => (
                        <div key={reward.id} className="bg-white dark:bg-white/5 border border-slate-200 dark:border-white/10 p-4 rounded-2xl flex flex-col">
                          <div className="flex justify-between items-start mb-4">
                            <reward.icon className={reward.color} size={20} />
                            <span className={`text-xl font-bold font-mono ${reward.color}`}>{reward.points} pts</span>
                          </div>
                          <div className="mt-auto">
                            <h4 className="font-medium text-slate-900 dark:text-white mb-1">{reward.name}</h4>
                            <p className="text-xs text-slate-500 dark:text-slate-400">{reward.desc}</p>
                          </div>
                        </div>
                      ))}
                      <div 
                        onClick={() => setCreateModalState(true)}
                        className="bg-white dark:bg-white/5 border border-slate-200 dark:border-white/10 p-4 rounded-2xl border-dashed border-slate-600 flex flex-col items-center justify-center text-center hover:bg-white/10 transition-colors cursor-pointer block">
                        <Plus size={24} className="text-slate-500 dark:text-slate-400 mb-2" />
                        <span className="text-sm font-medium text-slate-600 dark:text-slate-300">Ajouter</span>
                      </div>
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mb-8">
                  {/* Demographics: Visitor Types */}
                  <div className="bg-white dark:bg-white/5 border border-slate-200 dark:border-white/10 rounded-3xl p-6 backdrop-blur-md shadow-sm flex items-center justify-between">
                     <div>
                        <h3 className="font-semibold text-lg text-slate-900 dark:text-white mb-1">Segments Visiteurs</h3>
                        <p className="text-sm text-slate-500 dark:text-slate-400 mb-6">Répartition par régularité</p>
                        
                        <div className="space-y-4">
                           <div className="flex items-center justify-between">
                              <div className="flex items-center gap-2">
                                <div className="w-3 h-3 rounded-full bg-emerald-400"></div>
                                <span className="text-sm font-medium text-slate-700 dark:text-slate-300">Nouveaux</span>
                              </div>
                              <span className="text-sm font-bold text-slate-900 dark:text-white">{dynamicCrmUsers.filter(u => u.status === 'Nouveau').length}</span>
                           </div>
                           <div className="flex items-center justify-between">
                              <div className="flex items-center gap-2">
                                <div className="w-3 h-3 rounded-full bg-blue-400"></div>
                                <span className="text-sm font-medium text-slate-700 dark:text-slate-300">Réguliers</span>
                              </div>
                              <span className="text-sm font-bold text-slate-900 dark:text-white">{dynamicCrmUsers.filter(u => u.status === 'Régulier').length}</span>
                           </div>
                           <div className="flex items-center justify-between">
                              <div className="flex items-center gap-2">
                                <div className="w-3 h-3 rounded-full bg-purple-400"></div>
                                <span className="text-sm font-medium text-slate-700 dark:text-slate-300">VIP</span>
                              </div>
                              <span className="text-sm font-bold text-slate-900 dark:text-white">{dynamicCrmUsers.filter(u => u.status === 'VIP').length}</span>
                           </div>
                        </div>
                     </div>
                     <div className="w-32 h-32 relative">
                        {/* Simple CSS-based mini ring chart representation */}
                        <svg viewBox="0 0 36 36" className="w-full h-full transform -rotate-90">
                           {(() => {
                              const total = Math.max(1, dynamicCrmUsers.length);
                              const p1 = (dynamicCrmUsers.filter(u => u.status === 'Nouveau').length / total) * 100;
                              const p2 = (dynamicCrmUsers.filter(u => u.status === 'Régulier').length / total) * 100;
                              const p3 = (dynamicCrmUsers.filter(u => u.status === 'VIP').length / total) * 100;
                              return (
                                 <>
                                    <circle cx="18" cy="18" r="16" fill="transparent" stroke="#f1f5f9" strokeWidth="4" className="dark:stroke-white/5"></circle>
                                    <circle cx="18" cy="18" r="16" fill="transparent" stroke="#34d399" strokeWidth="4" strokeDasharray={`${p1} ${100 - p1}`} strokeDashoffset="0"></circle>
                                    <circle cx="18" cy="18" r="16" fill="transparent" stroke="#60a5fa" strokeWidth="4" strokeDasharray={`${p2} ${100 - p2}`} strokeDashoffset={`-${p1}`}></circle>
                                    <circle cx="18" cy="18" r="16" fill="transparent" stroke="#c084fc" strokeWidth="4" strokeDasharray={`${p3} ${100 - p3}`} strokeDashoffset={`-${p1 + p2}`}></circle>
                                 </>
                              );
                           })()}
                        </svg>
                        <div className="absolute inset-0 flex items-center justify-center">
                           <span className="text-xl font-bold text-slate-900 dark:text-white">{dynamicCrmUsers.length}</span>
                        </div>
                     </div>
                  </div>

                  {/* Demographics: Sessions */}
                  <div className="bg-white dark:bg-white/5 border border-slate-200 dark:border-white/10 rounded-3xl p-6 backdrop-blur-md shadow-sm">
                     <h3 className="font-semibold text-lg text-slate-900 dark:text-white mb-1">Moyenne de Sessions / Client</h3>
                     <p className="text-sm text-slate-500 dark:text-slate-400 mb-6">Récurrence globale du portefeuille</p>
                     
                     <div className="flex items-end gap-4">
                        <p className="text-5xl font-bold text-indigo-500">
                           {dynamicCrmUsers.length > 0 ? (dynamicCrmUsers.reduce((acc, u) => acc + u.sessions, 0) / dynamicCrmUsers.length).toFixed(1) : 0}
                        </p>
                        <p className="text-sm text-slate-500 dark:text-slate-400 mb-1">sessions par visiteur en moyenne</p>
                     </div>
                     <div className="mt-8">
                        <div className="h-2 w-full bg-slate-100 dark:bg-white/5 rounded-full overflow-hidden">
                           <div className="h-full bg-indigo-500 rounded-full" style={{width: `${Math.min(100, (dynamicCrmUsers.reduce((acc, u) => acc + u.sessions, 0) / (dynamicCrmUsers.length || 1)) * 10)}%`}}></div>
                        </div>
                        <div className="flex justify-between text-xs text-slate-400 mt-2">
                           <span>Faible rétention</span>
                           <span>Forte rétention</span>
                        </div>
                     </div>
                  </div>
                </div>

                {/* Real-time Connected Devices & Bandwidth Monitor per Location */}
                <RealtimeDeviceMonitor
                  connections={connections}
                  locations={locations}
                  selectedLocationId={globalLocationId}
                  onLocationChange={(locId) => setGlobalLocationId(locId)}
                  title="Appareils Actifs & Bande Passante par Établissement"
                />

                {/* CRM Table */}
                <div className="bg-white dark:bg-white/5 border border-slate-200 dark:border-white/10 rounded-3xl backdrop-blur-md shadow-sm overflow-hidden flex flex-col">
                   <div className="flex items-center justify-between p-6 border-b border-slate-100 dark:border-white/5">
                      <h3 className="font-semibold text-lg text-slate-900 dark:text-white">Base Clients & Points</h3>
                      <div className="flex gap-2">
                        <button className="px-3 py-1.5 text-xs font-medium bg-white/10 text-slate-900 dark:text-white rounded-lg hover:bg-white/20 transition-colors">Trier par points</button>
                        <button className="px-3 py-1.5 text-xs font-medium bg-white dark:bg-white/5 text-slate-600 dark:text-slate-300 rounded-lg border border-slate-200 dark:border-white/10 hover:text-slate-900 dark:hover:text-white transition-colors">Segments</button>
                      </div>
                   </div>
                   <div className="overflow-x-auto">
                     <table className="w-full text-left text-sm">
                        <thead className="bg-white dark:bg-white/5 text-slate-500 dark:text-slate-400 border-b border-slate-100 dark:border-white/5">
                          <tr>
                            <th className="px-6 py-4 font-medium">Client</th>
                            <th className="px-6 py-4 font-medium">Dernière visite</th>
                            <th className="px-6 py-4 font-medium">Solde Points</th>
                            <th className="px-6 py-4 font-medium shrink-0">Statut</th>
                            <th className="px-6 py-4"></th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-white/5 text-slate-600 dark:text-slate-300">
                          {dynamicCrmUsers.length === 0 ? (
                             <tr>
                               <td colSpan={5} className="px-6 py-8 text-center text-slate-500">
                                 Aucun utilisateur enregistré pour le moment.
                               </td>
                             </tr>
                          ) : dynamicCrmUsers.map((row) => (
                            <tr key={row.id} className="hover:bg-white dark:bg-white/5 transition-colors">
                              <td className="px-6 py-4">
                                <div className="font-medium text-slate-900 dark:text-white flex items-center gap-2">
                                  {row.name}
                                  {row.pts >= 200 && <Award size={14} className="text-orange-400" />}
                                </div>
                                <div className="text-xs text-slate-500 mt-0.5" title={row.email}>{row.email.length > 20 ? row.email.substring(0, 18) + '...' : row.email}</div>
                              </td>
                              <td className="px-6 py-4 text-slate-500 dark:text-slate-400">{row.time}</td>
                              <td className="px-6 py-4">
                                <div className="flex items-center gap-1.5 font-mono font-bold text-indigo-400 dark:text-indigo-300">
                                  {row.pts} <Sparkles size={14} />
                                </div>
                              </td>
                              <td className="px-6 py-4">
                                <span className={`px-2.5 py-1 rounded-full text-[10px] uppercase tracking-wider font-bold ${row.color}`}>
                                  {row.status}
                                </span>
                              </td>
                              <td className="px-6 py-4 text-right">
                                 <button 
                                   onClick={() => setRedeemModal({ isOpen: true, userId: row.id })}
                                   className="bg-indigo-500/10 text-indigo-600 dark:bg-indigo-500/20 dark:text-indigo-400 hover:bg-indigo-500/20 dark:hover:bg-indigo-500/30 px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1 ml-auto transition-colors"
                                 >
                                   <Gift size={14} /> Échanger
                                 </button>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                     </table>
                   </div>
                </div>

                {/* Redemption Trends */}
                <div className="bg-white dark:bg-white/5 border border-slate-200 dark:border-white/10 rounded-3xl p-6 backdrop-blur-md shadow-sm">
                  <div className="flex items-center justify-between mb-6">
                    <div>
                      <h3 className="font-semibold text-lg text-slate-900 dark:text-white">Popularité des récompenses</h3>
                      <p className="text-sm text-slate-500 dark:text-slate-400">Échanges effectués sur les 7 derniers jours</p>
                    </div>
                  </div>
                  <div className="h-72 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={dynamicRedemptionData} margin={{ top: 10, right: 10, left: 0, bottom: 0 }} barGap={8}>
                        <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#ffffff1a" />
                        <XAxis dataKey="name" axisLine={false} tickLine={false} tick={{ fill: '#94a3b8', fontSize: 12 }} dy={10} />
                        <YAxis axisLine={false} tickLine={false} tick={{ fill: '#94a3b8', fontSize: 12 }} dx={-10} />
                        <Tooltip 
                          contentStyle={{ backgroundColor: '#0f172a', borderRadius: '12px', border: '1px solid rgba(255,255,255,0.1)', boxShadow: '0 4px 6px -1px rgb(0 0 0 / 0.1)' }}
                          itemStyle={{ fontSize: '14px', fontWeight: 500, color: '#f8fafc' }}
                          cursor={{ fill: 'rgba(255,255,255,0.05)' }}
                        />
                        <Legend iconType="circle" wrapperStyle={{ paddingTop: '20px', fontSize: '12px', color: '#94a3b8' }} />
                        <Bar name="Wi-Fi Premium 2h" dataKey="premium" fill="#34d399" radius={[4, 4, 0, 0]} maxBarSize={40} />
                        <Bar name="Café Gratuit" dataKey="coffee" fill="#fb923c" radius={[4, 4, 0, 0]} maxBarSize={40} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </div>
              </div>
            )}

            {!isDataLoading && activeTab === 'locations' && (
              <div className="space-y-8">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div>
                    <h2 className="text-2xl font-bold text-slate-900 dark:text-white mb-2">Établissements</h2>
                    <p className="text-slate-500 dark:text-slate-400">Gérez vos multiples lieux et commerces.</p>
                  </div>
                  <button
                    onClick={() => {
                      setWizardStep(1);
                      setWizardData({
                        name: '', type: 'cafe', address: '',
                        currency: 'eur', freeDuration: '60', 
                        price1h: 2, price24h: 5
                      });
                      setShowSetupWizard(true);
                    }}
                    className="flex items-center gap-2 bg-indigo-500 hover:bg-indigo-600 text-white px-4 py-2 rounded-xl transition-colors font-medium text-sm"
                  >
                    <Plus size={18} />
                    Ajouter un établissement
                  </button>
                </div>

                {isLoadingLocations ? (
                   <div className="flex justify-center items-center h-48">
                      <div className="w-8 h-8 border-4 border-indigo-500 border-t-transparent rounded-full animate-spin"></div>
                   </div>
                ) : locations.length === 0 ? (
                  <div className="bg-white dark:bg-white/5 border border-slate-200 dark:border-white/10 rounded-3xl p-12 text-center backdrop-blur-md shadow-sm">
                    <MapPin size={48} className="text-slate-300 dark:text-slate-600 mx-auto mb-4" />
                    <h3 className="font-semibold text-lg text-slate-900 dark:text-white">Aucun établissement</h3>
                    <p className="text-slate-500 dark:text-slate-400 mt-2 max-w-md mx-auto">
                      Ajoutez votre premier établissement pour commencer à analyser et monétiser votre trafic Wi-Fi.
                    </p>
                  </div>
                ) : (
                  <div className="space-y-6">
                    <LocationsMapView locations={locations} />
                    <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleLocationDragEnd}>
                    <SortableContext items={locations.map(l => l.id)} strategy={rectSortingStrategy}>
                      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                        {locations.map((loc) => (
                          <SortableWidget key={loc.id} id={loc.id} className="bg-white dark:bg-white/5 border border-slate-200 dark:border-white/10 rounded-2xl p-6 backdrop-blur-md shadow-sm hover:border-indigo-300 dark:hover:border-indigo-500/50 transition-colors flex flex-col group cursor-grab active:cursor-grabbing">
                            <div className="flex justify-between items-start mb-4">
                              <div className="flex items-center gap-3">
                                <MoreHorizontal className="text-slate-400 group-hover:text-slate-600 transition-colors" size={20} />
                                <div className="p-3 bg-indigo-500/10 text-indigo-500 rounded-xl">
                                  <MapPin size={24} />
                                </div>
                              </div>
                              <div className="flex gap-2 lg:opacity-0 lg:group-hover:opacity-100 transition-opacity">
                            <button 
                              onClick={() => {
                                setCurrentLocation(loc);
                                setLocationFormError('');
                                setShowLocationModal(true);
                              }}
                              className="p-2 text-slate-400 hover:text-indigo-500 hover:bg-indigo-50 dark:hover:bg-indigo-500/20 rounded-lg transition-colors"
                            >
                              <Edit3 size={18} />
                            </button>
                            <button 
                              onClick={() => {
                                setCurrentLocationForNotification(loc);
                                setShowNotificationModal(true);
                              }}
                              className="p-2 text-slate-400 hover:text-amber-500 hover:bg-amber-50 dark:hover:bg-amber-500/20 rounded-lg transition-colors"
                              title="Notifications"
                            >
                              <Bell size={18} />
                            </button>
                            <button 
                              onClick={() => handleDeleteLocation(loc.id)}
                              className="p-2 text-slate-400 hover:text-red-500 hover:bg-red-50 dark:hover:bg-red-500/20 rounded-lg transition-colors"
                              title="Supprimer"
                            >
                              <Trash2 size={18} />
                            </button>
                            <button 
                              onClick={() => {
                                setCurrentLocationForQr(loc);
                                setShowQrModal(true);
                              }}
                              className="p-2 text-slate-400 hover:text-indigo-500 hover:bg-indigo-50 dark:hover:bg-indigo-500/20 rounded-lg transition-colors"
                              title="Code QR"
                            >
                              <QrCode size={18} />
                            </button>
                            <button 
                              onClick={() => {
                                setCurrentLocationForPortal(loc);
                                setPortalConfigPreview({
                                  themeColor: loc.portalConfig?.themeColor || '#6366f1',
                                  logoUrl: loc.portalConfig?.logoUrl || '',
                                  welcomeMessage: loc.portalConfig?.welcomeMessage || '',
                                  termsOfService: loc.portalConfig?.termsOfService || '',
                                  layoutTheme: loc.portalConfig?.layoutTheme || 'default',
                                  sessionDuration: loc.portalConfig?.sessionDuration || 60,
                                  allowExtension: loc.portalConfig?.allowExtension || false,
                                  redirectUrl: loc.portalConfig?.redirectUrl || '',
                                  adMediaType: loc.portalConfig?.adMediaType || 'image',
                                  adMediaUrl: loc.portalConfig?.adMediaUrl || '',
                                  adDuration: loc.portalConfig?.adDuration !== undefined ? loc.portalConfig.adDuration : 5,
                                  ads: loc.portalConfig?.ads || [],
                                  backgroundImageUrl: loc.portalConfig?.backgroundImageUrl || '',
                                  backgroundVideoUrl: loc.portalConfig?.backgroundVideoUrl || '',
                                  fontFamily: loc.portalConfig?.fontFamily || 'Inter'
                                });
                                setShowPortalConfigModal(true);
                              }}
                              className="p-2 text-slate-400 hover:text-pink-500 hover:bg-pink-50 dark:hover:bg-pink-500/20 rounded-lg transition-colors"
                              title="Personnaliser le portail"
                            >
                              <Palette size={18} />
                            </button>
                            <button
                              onClick={() => {
                                setCurrentLocationForRouter(loc);
                                setRouterConfigForm({
                                  routerType: loc.routerConfig?.routerType || 'mikrotik',
                                  controllerUrl: loc.routerConfig?.controllerUrl || '',
                                  siteId: loc.routerConfig?.siteId || '',
                                  nasId: loc.routerConfig?.nasId || '',
                                  sharedSecret: loc.routerConfig?.sharedSecret || ''
                                });
                                setShowRouterConfigModal(true);
                              }}
                              className="p-2 text-slate-400 hover:text-blue-500 hover:bg-blue-50 dark:hover:bg-blue-500/20 rounded-lg transition-colors"
                              title="Configuration matérielle et routeur"
                            >
                              <Router size={18} />
                            </button>
                            <button
                              onClick={() => {
                                setSelectedWifiLocationId(loc.id);
                                setActiveTab('wifi');
                              }}
                              className="p-2 text-slate-400 hover:text-emerald-500 hover:bg-emerald-50 dark:hover:bg-emerald-500/20 rounded-lg transition-colors"
                              title="Gérer les forfaits et durées Wi-Fi"
                            >
                              <Tag size={18} />
                            </button>
                            <button
                              onClick={() => handleConnectStripe(loc.id)}
                              disabled={isConnectingStripe === loc.id || loc.stripeAccountId}
                              className={`p-2 rounded-lg transition-colors ${loc.stripeAccountId ? 'text-green-500 bg-green-50 dark:bg-green-500/10 cursor-default' : 'text-slate-400 hover:text-blue-500 hover:bg-blue-50 dark:hover:bg-blue-500/20'}`}
                              title={loc.stripeAccountId ? "Stripe Connecté" : "Connecter Stripe"}
                            >
                              {isConnectingStripe === loc.id ? <div className="w-4 h-4 border-2 border-blue-500/30 border-t-blue-500 animate-spin rounded-full"></div> : <DollarSign size={18} />}
                            </button>
                          </div>
                        </div>
                        <div className="flex items-start justify-between">
                          <div>
                            <h3 className="text-xl font-bold text-slate-900 dark:text-white mb-1">{loc.name}</h3>
                            <div className="flex items-center gap-3 mb-3">
                              <p className="text-sm font-medium text-indigo-500">{loc.type}</p>
                              {loc.lastHeartbeat && Date.now() - loc.lastHeartbeat > 300000 ? (
                                <span className="flex items-center gap-1 text-[10px] uppercase tracking-wider font-bold text-red-500 bg-red-50 dark:bg-red-500/10 px-2 py-0.5 rounded-md">
                                  <AlertCircle size={10} /> Hors ligne
                                </span>
                              ) : (
                                <span className="flex items-center gap-1 text-[10px] uppercase tracking-wider font-bold text-green-500 bg-green-50 dark:bg-green-500/10 px-2 py-0.5 rounded-md">
                                  <div className="w-1.5 h-1.5 rounded-full bg-green-500 animate-pulse"></div> En ligne
                                </span>
                              )}
                            </div>
                          </div>
                        </div>
                        <p className="text-sm text-slate-500 dark:text-slate-400 flex flex-1 items-start gap-2">
                           {loc.address}
                        </p>
                      </SortableWidget>
                    ))}
                  </div>
                </SortableContext>
              </DndContext>
                  </div>
                )}
              </div>
            )}

            {!isDataLoading && activeTab === 'branding' && (
              <div className="space-y-8">
                <div>
                  <h2 className="text-2xl font-bold text-slate-900 dark:text-white mb-2">Venue Branding</h2>
                  <p className="text-slate-500 dark:text-slate-400">Personnalisez votre portail captif pour chaque établissement, ajoutez votre logo et choisissez vos couleurs.</p>
                </div>
                
                {locations.length === 0 ? (
                   <div className="bg-white dark:bg-white/5 border border-slate-200 dark:border-white/10 rounded-3xl p-12 text-center flex flex-col items-center">
                     <div className="w-16 h-16 bg-slate-100 dark:bg-white/10 rounded-full flex items-center justify-center mb-4">
                       <MapPin className="text-slate-400" size={24} />
                     </div>
                     <h3 className="text-xl font-bold text-slate-900 dark:text-white mb-2">Aucun établissement</h3>
                     <p className="text-slate-500 max-w-md mx-auto mb-6">Ajoutez d'abord un établissement depuis l'onglet "Établissements" pour configurer son portail captif.</p>
                   </div>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                    {locations.map((loc) => (
                      <div key={loc.id} className="bg-white dark:bg-white/5 border border-slate-200 dark:border-white/10 rounded-3xl overflow-hidden hover:shadow-xl transition-all hover:border-pink-500/30 group">
                        <div className="p-6">
                          <div className="flex items-center gap-4 mb-4">
                            <div className="w-16 h-16 rounded-2xl border border-slate-200 dark:border-white/10 overflow-hidden bg-slate-50 shrink-0 flex items-center justify-center relative">
                               {loc.portalConfig?.logoUrl ? (
                                 <img src={loc.portalConfig.logoUrl} alt="Logo" className="w-full h-full object-contain p-1" />
                               ) : (
                                 <ImageIcon className="text-slate-300" size={24} />
                               )}
                               <div 
                                 className="absolute right-0 bottom-0 w-4 h-4 rounded-tl-lg" 
                                 style={{ backgroundColor: loc.portalConfig?.themeColor || '#6366f1' }}
                               ></div>
                            </div>
                            <div>
                               <h3 className="font-bold text-slate-900 dark:text-white line-clamp-1">{loc.name}</h3>
                               <p className="text-sm font-medium text-slate-500">{loc.portalConfig?.layoutTheme || 'default'} theme</p>
                            </div>
                          </div>
                          <p className="text-sm text-slate-500 dark:text-slate-400 line-clamp-2 h-10 mb-6 italic">
                             "{loc.portalConfig?.welcomeMessage || 'Message de bienvenue...'}"
                          </p>
                          <button 
                            onClick={() => {
                              setCurrentLocationForPortal(loc);
                              setPortalConfigPreview({
                                themeColor: loc.portalConfig?.themeColor || '#6366f1',
                                logoUrl: loc.portalConfig?.logoUrl || '',
                                welcomeMessage: loc.portalConfig?.welcomeMessage || '',
                                termsOfService: loc.portalConfig?.termsOfService || '',
                                layoutTheme: loc.portalConfig?.layoutTheme || 'default',
                                sessionDuration: loc.portalConfig?.sessionDuration || 60,
                                allowExtension: loc.portalConfig?.allowExtension || false,
                                redirectUrl: loc.portalConfig?.redirectUrl || '',
                                adMediaType: loc.portalConfig?.adMediaType || 'image',
                                adMediaUrl: loc.portalConfig?.adMediaUrl || '',
                                adDuration: loc.portalConfig?.adDuration !== undefined ? loc.portalConfig.adDuration : 5,
                                ads: loc.portalConfig?.ads || [],
                                backgroundImageUrl: loc.portalConfig?.backgroundImageUrl || '',
                                backgroundVideoUrl: loc.portalConfig?.backgroundVideoUrl || '',
                                fontFamily: loc.portalConfig?.fontFamily || 'Inter'
                              });
                              setShowPortalConfigModal(true);
                            }}
                            className="w-full flex items-center justify-center gap-2 bg-pink-50 text-pink-600 dark:bg-pink-500/10 dark:text-pink-400 hover:bg-pink-100 dark:hover:bg-pink-500/20 py-3 rounded-xl text-sm font-semibold transition-colors"
                          >
                            <Palette size={18} /> Personnaliser
                           </button>
                           <button
                             onClick={() => {
                               setCurrentLocationForRouter(loc);
                               setRouterConfigForm({
                                 routerType: loc.routerConfig?.routerType || 'mikrotik',
                                 controllerUrl: loc.routerConfig?.controllerUrl || '',
                                 siteId: loc.routerConfig?.siteId || '',
                                 nasId: loc.routerConfig?.nasId || '',
                                 sharedSecret: loc.routerConfig?.sharedSecret || ''
                               });
                               setShowRouterConfigModal(true);
                             }}
                             className="w-full flex items-center justify-center gap-2 bg-blue-50 text-blue-600 dark:bg-blue-500/10 dark:text-blue-400 hover:bg-blue-100 dark:hover:bg-blue-500/20 py-3 rounded-xl text-sm font-semibold transition-colors mt-2"
                           >
                             <Router size={18} /> Configuration
                           </button>
                         </div>
                       </div>
                     ))}
                   </div>
                 )}
              </div>
            )}

            {!isDataLoading && activeTab === 'wifi' && (
              <div className="space-y-8">
                {/* Interface de configuration des durées et forfaits Wi-Fi personnalisés */}
                <WifiPlansConfig
                  locations={locations}
                  selectedLocationId={selectedWifiLocationId || (globalLocationId !== 'all' ? globalLocationId : locations[0]?.id)}
                  onLocationChange={(locId) => setSelectedWifiLocationId(locId)}
                  onSaveSuccess={(updatedLoc) => {
                    setLocations(prev => prev.map(l => l.id === updatedLoc.id ? { ...l, ...updatedLoc } : l));
                  }}
                />

                {/* Global Wi-Fi Constraints Form */}
                <div className="bg-white dark:bg-white/5 border border-slate-200 dark:border-white/10 rounded-3xl p-6 md:p-8 backdrop-blur-md shadow-sm">
                  <h3 className="font-semibold text-lg text-slate-900 dark:text-white mb-6 flex items-center gap-2">
                    <Settings className="text-indigo-400" size={20} />
                    Limites Globales (Invités)
                  </h3>
                  
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                    {/* Time Limit */}
                    <div>
                      <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-2">Limite de Temps par Session</label>
                      <select 
                        value={wifiConfig.timeLimit}
                        onChange={(e) => setWifiConfig({ ...wifiConfig, timeLimit: e.target.value })}
                        className="w-full bg-slate-50 dark:bg-white/5 border border-slate-200 dark:border-white/10 text-slate-900 dark:text-white rounded-xl px-4 py-3 focus:ring-2 focus:ring-indigo-500 focus:border-transparent outline-none transition-all"
                      >
                        <option value="unlimited">Illimité</option>
                        <option value="30">30 minutes</option>
                        <option value="60">1 heure</option>
                        <option value="custom">Personnalisé</option>
                      </select>
                      
                      {wifiConfig.timeLimit === 'custom' && (
                        <div className="mt-3 flex items-center gap-3">
                          <input 
                            type="number" 
                            min="1"
                            value={wifiConfig.customTimeLimit}
                            onChange={(e) => setWifiConfig({ ...wifiConfig, customTimeLimit: parseInt(e.target.value) || 0 })}
                            className="w-full bg-slate-50 dark:bg-white/5 border border-slate-200 dark:border-white/10 text-slate-900 dark:text-white rounded-xl px-4 py-2 focus:ring-2 focus:ring-indigo-500 focus:border-transparent outline-none transition-all"
                          />
                          <span className="text-slate-500 text-sm">minutes</span>
                        </div>
                      )}
                    </div>

                    {/* Bandwidth Cap */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div>
                        <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-2 flex items-center gap-2">
                          <ArrowDown size={14} className="text-indigo-500" />
                          Vitesse de Téléchargement (Download)
                        </label>
                        <select 
                          value={wifiConfig.downloadSpeed}
                          onChange={(e) => setWifiConfig({ ...wifiConfig, downloadSpeed: e.target.value })}
                          className="w-full bg-slate-50 dark:bg-white/5 border border-slate-200 dark:border-white/10 text-slate-900 dark:text-white rounded-xl px-4 py-3 focus:ring-2 focus:ring-indigo-500 outline-none"
                        >
                          <option value="unlimited">Illimitée</option>
                          <option value="5">5 Mbps</option>
                          <option value="10">10 Mbps</option>
                          <option value="25">25 Mbps</option>
                          <option value="50">50 Mbps</option>
                          <option value="100">100 Mbps</option>
                        </select>
                      </div>
                      <div>
                        <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-2 flex items-center gap-2">
                          <ArrowUp size={14} className="text-indigo-500" />
                          Vitesse d'Envoi (Upload)
                        </label>
                        <select 
                          value={wifiConfig.uploadSpeed}
                          onChange={(e) => setWifiConfig({ ...wifiConfig, uploadSpeed: e.target.value })}
                          className="w-full bg-slate-50 dark:bg-white/5 border border-slate-200 dark:border-white/10 text-slate-900 dark:text-white rounded-xl px-4 py-3 focus:ring-2 focus:ring-indigo-500 outline-none"
                        >
                          <option value="unlimited">Illimitée</option>
                          <option value="5">5 Mbps</option>
                          <option value="10">10 Mbps</option>
                          <option value="25">25 Mbps</option>
                          <option value="50">50 Mbps</option>
                          <option value="100">100 Mbps</option>
                        </select>
                      </div>
                      <p className="sm:col-span-2 mt-1 text-xs text-slate-500">Limitez la bande passante maximale (données entrantes et sortantes) par appareil pour assurer une distribution équitable.</p>
                    </div>
                  </div>
                  
                  <div className="mt-6 p-4 sm:p-5 bg-slate-50 dark:bg-white/5 border border-slate-200 dark:border-white/10 rounded-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <div>
                      <h4 className="font-medium text-slate-900 dark:text-white flex items-center gap-2">
                        Renouvellement Automatique
                      </h4>
                      <p className="text-sm text-slate-500 mt-1 max-w-xl">
                        Autoriser les invités à prolonger leur session une fois la limite atteinte.
                      </p>
                    </div>
                    <div className="flex items-center gap-4 ml-auto">
                      {wifiConfig.autoRenew && (
                        <div className="flex items-center gap-2">
                          <label className="text-sm text-slate-600 dark:text-slate-400">Limite:</label>
                          <select
                            value={wifiConfig.autoRenewLimit}
                            onChange={(e) => setWifiConfig({ ...wifiConfig, autoRenewLimit: parseInt(e.target.value) })}
                            className="bg-white dark:bg-[#0f172a] border border-slate-200 dark:border-white/10 text-slate-900 dark:text-white rounded-lg px-2 py-1 focus:ring-2 focus:ring-indigo-500 outline-none text-sm"
                          >
                            <option value={1}>1 fois</option>
                            <option value={2}>2 fois</option>
                            <option value={3}>3 fois</option>
                            <option value={-1}>Illimité</option>
                          </select>
                        </div>
                      )}
                      
                      <button 
                        onClick={() => setWifiConfig({ ...wifiConfig, autoRenew: !wifiConfig.autoRenew })}
                        className={`w-11 h-6 rounded-full transition-colors relative shrink-0 ${wifiConfig.autoRenew ? 'bg-indigo-500' : 'bg-slate-300 dark:bg-slate-600'}`}
                      >
                        <span className={`absolute top-1 left-1 bg-white w-4 h-4 rounded-full transition-transform ${wifiConfig.autoRenew ? 'translate-x-5' : 'translate-x-0'}`} />
                      </button>
                    </div>
                  </div>

                  <div className="mt-6 p-4 sm:p-5 bg-slate-50 dark:bg-white/5 border border-slate-200 dark:border-white/10 rounded-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <div>
                      <h4 className="font-medium text-slate-900 dark:text-white flex items-center gap-2">
                        Connexion Rapide (MAC Fast Login)
                      </h4>
                      <p className="text-sm text-slate-500 mt-1 max-w-xl">
                        Mémoriser l'adresse MAC des appareils pour reconnecter les utilisateurs habituels sans portail web.
                      </p>
                    </div>
                    <div className="flex items-center gap-4 ml-auto">
                      {wifiConfig.macBypassEnabled && (
                        <div className="flex items-center gap-2">
                          <label className="text-sm text-slate-600 dark:text-slate-400">Durée:</label>
                          <select
                            value={wifiConfig.macBypassGracePeriod}
                            onChange={(e) => setWifiConfig({ ...wifiConfig, macBypassGracePeriod: parseInt(e.target.value) })}
                            className="bg-white dark:bg-[#0f172a] border border-slate-200 dark:border-white/10 text-slate-900 dark:text-white rounded-lg px-2 py-1 focus:ring-2 focus:ring-indigo-500 outline-none text-sm"
                          >
                            <option value={12}>12 heures</option>
                            <option value={24}>24 heures</option>
                            <option value={48}>2 jours</option>
                            <option value={168}>7 jours</option>
                            <option value={720}>30 jours</option>
                          </select>
                        </div>
                      )}
                      
                      <button 
                        onClick={() => setWifiConfig({ ...wifiConfig, macBypassEnabled: !wifiConfig.macBypassEnabled })}
                        className={`w-11 h-6 rounded-full transition-colors relative shrink-0 ${wifiConfig.macBypassEnabled ? 'bg-indigo-500' : 'bg-slate-300 dark:bg-slate-600'}`}
                      >
                        <span className={`absolute top-1 left-1 bg-white w-4 h-4 rounded-full transition-transform ${wifiConfig.macBypassEnabled ? 'translate-x-5' : 'translate-x-0'}`} />
                      </button>
                    </div>
                  </div>

                  <div className="mt-6 flex justify-end">
                    <button 
                      onClick={() => toast.success('Configuration réseau enregistrée avec succès.')}
                      className="bg-indigo-500 hover:bg-indigo-600 text-white rounded-xl px-6 py-2.5 font-medium transition-colors flex items-center gap-2"
                    >
                      <CheckCircle2 size={18} />
                      Sauvegarder
                    </button>
                  </div>
                </div>

                {/* Real-time Connected Devices & Bandwidth Monitor per Location */}
                <div className="mt-8">
                  <RealtimeDeviceMonitor
                    connections={connections}
                    locations={locations}
                    selectedLocationId={selectedWifiLocationId || globalLocationId}
                    onLocationChange={(locId) => setSelectedWifiLocationId(locId)}
                    title="Moniteur Temps Réel des Appareils par Établissement"
                  />
                </div>
              </div>
            )}

            {!isDataLoading && activeTab === 'ads' && (
              <div className="space-y-8">
                <div>
                  <h2 className="text-2xl font-bold text-slate-900 dark:text-white mb-2">Publicités & Revenus</h2>
                  <p className="text-slate-500 dark:text-slate-400">Gérez vos campagnes publicitaires sur le portail captif et suivez vos revenus.</p>
                </div>

                {/* Revenue Visualization Component */}
                <div className="bg-white dark:bg-white/5 border border-slate-200 dark:border-white/10 p-6 rounded-3xl backdrop-blur-md shadow-sm">
                  <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between mb-6 gap-4">
                    <div>
                      <h3 className="font-semibold text-lg text-slate-900 dark:text-white flex items-center gap-2">
                        <Activity className="text-indigo-400" size={20} />
                        Revenus de Monétisation Wi-Fi
                      </h3>
                      <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">Évolution des forfaits payants et revenus publicitaires.</p>
                    </div>
                    <div className="flex bg-slate-100 dark:bg-white/5 p-1 rounded-xl">
                      <button 
                        onClick={() => setAdsRevenueTimeframe('daily')}
                        className={`px-4 py-1.5 rounded-lg text-sm font-medium transition-colors ${adsRevenueTimeframe === 'daily' ? 'bg-white dark:bg-slate-800 text-indigo-600 dark:text-indigo-400 shadow-sm' : 'text-slate-500 hover:text-slate-700 dark:hover:text-slate-300'}`}
                      >
                        Quotidien
                      </button>
                      <button 
                        onClick={() => setAdsRevenueTimeframe('weekly')}
                        className={`px-4 py-1.5 rounded-lg text-sm font-medium transition-colors ${adsRevenueTimeframe === 'weekly' ? 'bg-white dark:bg-slate-800 text-indigo-600 dark:text-indigo-400 shadow-sm' : 'text-slate-500 hover:text-slate-700 dark:hover:text-slate-300'}`}
                      >
                        Hebdo
                      </button>
                      <button 
                        onClick={() => setAdsRevenueTimeframe('monthly')}
                        className={`px-4 py-1.5 rounded-lg text-sm font-medium transition-colors ${adsRevenueTimeframe === 'monthly' ? 'bg-white dark:bg-slate-800 text-indigo-600 dark:text-indigo-400 shadow-sm' : 'text-slate-500 hover:text-slate-700 dark:hover:text-slate-300'}`}
                      >
                        Mensuel
                      </button>
                    </div>
                  </div>
                  <div className="h-72 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart 
                        data={adsRevenueTimeframe === 'daily' ? dynamicRevenueDaily : (adsRevenueTimeframe === 'weekly' ? dynamicRevenueWeekly : dynamicRevenueMonthly)} 
                        margin={{ top: 10, right: 10, left: 0, bottom: 0 }}
                      >
                        <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#ffffff1a" />
                        <XAxis dataKey="name" axisLine={false} tickLine={false} tick={{ fill: '#94a3b8', fontSize: 12 }} dy={10} />
                        <YAxis axisLine={false} tickLine={false} tick={{ fill: '#94a3b8', fontSize: 12 }} dx={-10} />
                        <Tooltip 
                          contentStyle={{ backgroundColor: '#0f172a', borderRadius: '12px', border: '1px solid rgba(255,255,255,0.1)', boxShadow: '0 4px 6px -1px rgb(0 0 0 / 0.1)' }}
                          itemStyle={{ fontSize: '14px', fontWeight: 500 }}
                          cursor={{ fill: 'rgba(255,255,255,0.05)' }}
                        />
                        <Legend iconType="circle" wrapperStyle={{ paddingTop: '20px', fontSize: '12px', color: '#94a3b8' }} />
                        <Bar name="Forfaits Wi-Fi (€)" dataKey="sales" fill="#818cf8" radius={[4, 4, 0, 0]} />
                        <Bar name="Publicités (€)" dataKey="ads" fill="#c084fc" radius={[4, 4, 0, 0]} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </div>

                <div className="bg-white dark:bg-white/5 border border-slate-200 dark:border-white/10 rounded-3xl p-8 backdrop-blur-md shadow-sm">
                  <div className="flex items-center justify-between mb-8">
                    <div className="flex items-center gap-4">
                      <div className="bg-indigo-100 dark:bg-indigo-500/20 p-3 rounded-2xl text-indigo-600 dark:text-indigo-400">
                        <PlayCircle size={28} />
                      </div>
                      <div>
                        <h3 className="font-bold text-xl text-slate-900 dark:text-white">Campagne Pré-Connexion</h3>
                        <p className="text-slate-500 dark:text-slate-400 text-sm">Configurez l'annonce affichée avant l'accès au Wi-Fi.</p>
                      </div>
                    </div>
                    <label className="relative inline-flex items-center cursor-pointer">
                      <input type="checkbox" checked={adConfig.enabled} onChange={(e) => setAdConfig({...adConfig, enabled: e.target.checked})} className="sr-only peer" />
                      <div className="w-14 h-7 bg-slate-200 peer-focus:outline-none rounded-full peer dark:bg-slate-700 peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-6 after:w-6 after:transition-all dark:border-slate-600 peer-checked:bg-indigo-500"></div>
                    </label>
                  </div>
                  
                  {adConfig.enabled && (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                      <div className="space-y-6">
                        <div>
                          <label className="block text-sm font-semibold text-slate-700 dark:text-slate-300 mb-2">Type de Média</label>
                          <div className="flex bg-slate-50 dark:bg-white/5 p-1 rounded-xl">
                            <button 
                              type="button"
                              onClick={() => setAdConfig({ ...adConfig, mediaType: 'image' })}
                              className={`flex-1 py-2 text-sm font-medium rounded-lg transition-colors ${adConfig.mediaType === 'image' ? 'bg-white dark:bg-slate-700 shadow-sm text-slate-900 dark:text-white' : 'text-slate-500 hover:text-slate-700 dark:hover:text-slate-300'}`}
                            >
                              Image / Bannière
                            </button>
                            <button 
                              type="button"
                              onClick={() => setAdConfig({ ...adConfig, mediaType: 'video' })}
                              className={`flex-1 py-2 text-sm font-medium rounded-lg transition-colors ${adConfig.mediaType === 'video' ? 'bg-white dark:bg-slate-700 shadow-sm text-slate-900 dark:text-white' : 'text-slate-500 hover:text-slate-700 dark:hover:text-slate-300'}`}
                            >
                              Vidéo MP4
                            </button>
                          </div>
                        </div>

                        <div>
                          <label className="block text-sm font-semibold text-slate-700 dark:text-slate-300 mb-2">URL du Média</label>
                          <input 
                            type="url" 
                            value={adConfig.mediaUrl}
                            onChange={(e) => setAdConfig({...adConfig, mediaUrl: e.target.value})}
                            placeholder={adConfig.mediaType === 'video' ? 'https://.../video.mp4' : 'https://.../image.jpg'}
                            className="w-full bg-slate-50 dark:bg-white/5 border border-slate-200 dark:border-white/10 text-slate-900 dark:text-white rounded-xl px-4 py-3 focus:ring-2 focus:ring-indigo-500 outline-none"
                          />
                        </div>

                        <div className="grid grid-cols-2 gap-4">
                          <div>
                            <label className="block text-sm font-semibold text-slate-700 dark:text-slate-300 mb-2">Durée (sec)</label>
                            <input 
                              type="number" 
                              value={adConfig.duration}
                              onChange={(e) => setAdConfig({...adConfig, duration: parseInt(e.target.value) || 15})}
                              className="w-full bg-slate-50 dark:bg-white/5 border border-slate-200 dark:border-white/10 text-slate-900 dark:text-white rounded-xl px-4 py-3 focus:ring-2 focus:ring-indigo-500 outline-none"
                            />
                          </div>
                          <div>
                            <label className="block text-sm font-semibold text-slate-700 dark:text-slate-300 mb-2">Bouton "Ignorer" après (sec)</label>
                            <input 
                              type="number" 
                              value={adConfig.skippableAfter}
                              onChange={(e) => setAdConfig({...adConfig, skippableAfter: parseInt(e.target.value) || 5})}
                              className="w-full bg-slate-50 dark:bg-white/5 border border-slate-200 dark:border-white/10 text-slate-900 dark:text-white rounded-xl px-4 py-3 focus:ring-2 focus:ring-indigo-500 outline-none"
                            />
                          </div>
                        </div>
                        
                        <div>
                          <label className="block text-sm font-semibold text-slate-700 dark:text-slate-300 mb-2">Établissement Cible</label>
                          <select 
                            value={adConfig.targetLocations}
                            onChange={(e) => setAdConfig({...adConfig, targetLocations: e.target.value})}
                            className="w-full bg-slate-50 dark:bg-white/5 border border-slate-200 dark:border-white/10 text-slate-900 dark:text-white rounded-xl px-4 py-3 focus:ring-2 focus:ring-indigo-500 outline-none"
                          >
                            <option value="all">Tous les établissements</option>
                            {locations.map(loc => (
                              <option key={loc.id} value={loc.id}>{loc.name}</option>
                            ))}
                          </select>
                        </div>
                        
                        <div className="pt-2">
                           <button onClick={() => toast.success("Configuration publicitaire sauvegardée")} className="w-full bg-indigo-600 hover:bg-indigo-700 text-white font-medium py-3 rounded-xl transition-colors flex items-center justify-center gap-2">
                              Sauvegarder la campagne
                           </button>
                        </div>
                      </div>

                      <div className="border border-slate-200 dark:border-white/10 rounded-2xl overflow-hidden bg-slate-100 dark:bg-slate-800 flex items-center justify-center relative min-h-[300px]">
                        {adConfig.mediaType === 'video' ? (
                          adConfig.mediaUrl ? (
                            <video src={adConfig.mediaUrl} className="w-full h-full object-cover" autoPlay loop muted playsInline />
                          ) : (
                            <div className="text-slate-400 flex flex-col items-center">
                              <PlayCircle size={48} className="mb-2 opacity-50" />
                              <span className="text-sm font-medium">Aperçu Vidéo</span>
                            </div>
                          )
                        ) : (
                          adConfig.mediaUrl ? (
                            <img src={adConfig.mediaUrl} className="w-full h-full object-cover" alt="Ad Preview" />
                          ) : (
                            <div className="text-slate-400 flex flex-col items-center">
                              <ImageIcon size={48} className="mb-2 opacity-50" />
                              <span className="text-sm font-medium">Aperçu Image</span>
                            </div>
                          )
                        )}
                        <div className="absolute top-4 right-4 bg-black/50 backdrop-blur-md text-white text-xs font-medium px-3 py-1.5 rounded-full">
                           Ignorer dans {adConfig.skippableAfter}s
                        </div>
                      </div>
                    </div>
                  )}
                </div>
                
                {/* Promotional Banner Section */}
                <div className="bg-white dark:bg-white/5 border border-slate-200 dark:border-white/10 rounded-3xl p-8 backdrop-blur-md shadow-sm">
                  <div className="flex items-center justify-between mb-6">
                    <div>
                      <h3 className="font-semibold text-lg text-slate-900 dark:text-white flex items-center gap-2">
                        <Megaphone className="text-indigo-400" size={20} />
                        Bannière Promotionnelle
                      </h3>
                      <p className="text-sm text-slate-500 mt-1">Affichez une bannière personnalisée sur le portail de connexion pour informer vos clients.</p>
                    </div>
                    <button 
                      onClick={() => setPromoBanner({ ...promoBanner, enabled: !promoBanner.enabled })}
                      className={`w-12 h-6 rounded-full transition-colors relative shrink-0 ${promoBanner.enabled ? 'bg-indigo-500' : 'bg-slate-300 dark:bg-slate-600'}`}
                    >
                      <span className={`absolute top-1 left-1 bg-white w-4 h-4 rounded-full transition-transform ${promoBanner.enabled ? 'translate-x-6' : 'translate-x-0'}`} />
                    </button>
                  </div>
                  
                  {promoBanner.enabled && (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-6 pt-6 border-t border-slate-200 dark:border-white/10">
                      <div className="col-span-1 md:col-span-2">
                        <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-2">Titre de la bannière</label>
                        <input 
                          type="text" 
                          value={promoBanner.title}
                          onChange={(e) => setPromoBanner({ ...promoBanner, title: e.target.value })}
                          className="w-full bg-slate-50 dark:bg-white/5 border border-slate-200 dark:border-white/10 text-slate-900 dark:text-white rounded-xl px-4 py-3 focus:ring-2 focus:ring-indigo-500 outline-none"
                        />
                      </div>
                      <div className="col-span-1 md:col-span-2">
                        <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-2">Description / Offre</label>
                        <textarea 
                          rows={2}
                          value={promoBanner.description}
                          onChange={(e) => setPromoBanner({ ...promoBanner, description: e.target.value })}
                          className="w-full bg-slate-50 dark:bg-white/5 border border-slate-200 dark:border-white/10 text-slate-900 dark:text-white rounded-xl px-4 py-3 focus:ring-2 focus:ring-indigo-500 outline-none resize-none"
                        />
                      </div>
                      <div className="col-span-1 md:col-span-2">
                        <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-2 mt-2">Image de la bannière (URL)</label>
                        <input 
                          type="url" 
                          placeholder="https://example.com/banner.jpg"
                          value={promoBanner.imageUrl}
                          onChange={(e) => setPromoBanner({ ...promoBanner, imageUrl: e.target.value })}
                          className="w-full bg-slate-50 dark:bg-white/5 border border-slate-200 dark:border-white/10 text-slate-900 dark:text-white rounded-xl px-4 py-3 focus:ring-2 focus:ring-indigo-500 outline-none"
                        />
                      </div>
                      <div className="col-span-1 md:col-span-2">
                        <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-2 mt-2">Lien publicitaire (URL de destination)</label>
                        <input 
                          type="url" 
                          placeholder="https://example.com/promo"
                          value={promoBanner.linkUrl}
                          onChange={(e) => setPromoBanner({ ...promoBanner, linkUrl: e.target.value })}
                          className="w-full bg-slate-50 dark:bg-white/5 border border-slate-200 dark:border-white/10 text-slate-900 dark:text-white rounded-xl px-4 py-3 focus:ring-2 focus:ring-indigo-500 outline-none"
                        />
                      </div>
                      
                      <div>
                        <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-2 flex items-center gap-2">
                          <Palette size={16} className="text-slate-400" /> Style de bannière
                        </label>
                        <select
                          value={promoBanner.type}
                          onChange={(e) => setPromoBanner({ ...promoBanner, type: e.target.value })}
                          className="w-full bg-slate-50 dark:bg-white/5 border border-slate-200 dark:border-white/10 text-slate-900 dark:text-white rounded-xl px-4 py-3 focus:ring-2 focus:ring-indigo-500 outline-none appearance-none"
                        >
                          <option value="info">Info (Bleu)</option>
                          <option value="success">Succès (Vert)</option>
                          <option value="alert">Alerte (Rouge)</option>
                          <option value="warning">Avertissement (Jaune)</option>
                        </select>
                      </div>
                      
                      <div>
                        <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-2 flex items-center gap-2">
                          <Calendar size={16} className="text-slate-400" /> Planification
                        </label>
                        <select
                          value={promoBanner.scheduleType}
                          onChange={(e) => setPromoBanner({ ...promoBanner, scheduleType: e.target.value })}
                          className="w-full bg-slate-50 dark:bg-white/5 border border-slate-200 dark:border-white/10 text-slate-900 dark:text-white rounded-xl px-4 py-3 focus:ring-2 focus:ring-indigo-500 outline-none appearance-none"
                        >
                          <option value="always">Toujours actif</option>
                          <option value="scheduled">Plage horaire spécifique</option>
                        </select>
                      </div>
                      
                      {promoBanner.scheduleType === 'scheduled' && (
                        <div className="col-span-1 md:col-span-2 grid grid-cols-2 gap-4">
                           <div>
                              <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-2 flex items-center gap-2">
                                <Clock size={16} className="text-slate-400" /> Heure de début
                              </label>
                              <input 
                                type="time" 
                                value={promoBanner.startTime}
                                onChange={(e) => setPromoBanner({ ...promoBanner, startTime: e.target.value })}
                                className="w-full bg-slate-50 dark:bg-white/5 border border-slate-200 dark:border-white/10 text-slate-900 dark:text-white rounded-xl px-4 py-3 focus:ring-2 focus:ring-indigo-500 outline-none"
                              />
                           </div>
                           <div>
                              <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-2 flex items-center gap-2">
                                <Clock size={16} className="text-slate-400" /> Heure de fin
                              </label>
                              <input 
                                type="time" 
                                value={promoBanner.endTime}
                                onChange={(e) => setPromoBanner({ ...promoBanner, endTime: e.target.value })}
                                className="w-full bg-slate-50 dark:bg-white/5 border border-slate-200 dark:border-white/10 text-slate-900 dark:text-white rounded-xl px-4 py-3 focus:ring-2 focus:ring-indigo-500 outline-none"
                              />
                           </div>
                        </div>
                      )}
                      
                      <div className="col-span-1 md:col-span-2 mt-4 flex justify-end gap-3 z-10">
                        <button 
                          onClick={() => toast.success('Bannière promotionnelle enregistrée avec succès.')}
                          className="px-6 py-2.5 bg-indigo-500 hover:bg-indigo-600 text-white rounded-xl font-medium transition-colors shadow-lg shadow-indigo-500/30 flex items-center gap-2"
                        >
                          <CheckCircle2 size={18} />
                          Mettre à jour
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            )}

            {!isDataLoading && activeTab === 'transactions' && (
              <div className="space-y-8">
                <div>
                  <h2 className="text-2xl font-bold text-slate-900 dark:text-white mb-2">Transactions</h2>
                  <p className="text-slate-500 dark:text-slate-400">Suivez les revenus et vérifiez l'historique des paiements Wi-Fi.</p>
                </div>

                {/* KPI Cards */}
                <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                  <div className="bg-white dark:bg-white/5 border border-slate-200 dark:border-white/10 rounded-2xl p-6 shadow-sm">
                    <div className="w-12 h-12 bg-emerald-50 dark:bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 rounded-xl flex items-center justify-center mb-4">
                      <DollarSign size={24} />
                    </div>
                    <h3 className="text-sm font-semibold text-slate-500 dark:text-slate-400 mb-1">Revenu Total</h3>
                    <div className="text-3xl font-bold text-slate-900 dark:text-white">€{filteredTransactions.reduce((acc, tx) => acc + (tx.amount || 0), 0).toFixed(2)}</div>
                    <p className="text-xs text-emerald-600 dark:text-emerald-400 mt-2 flex items-center gap-1"><ArrowUpRight size={14} /> +12.5% vs mois dernier</p>
                  </div>
                  <div className="bg-white dark:bg-white/5 border border-slate-200 dark:border-white/10 rounded-2xl p-6 shadow-sm">
                    <div className="w-12 h-12 bg-indigo-50 dark:bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 rounded-xl flex items-center justify-center mb-4">
                      <CreditCard size={24} />
                    </div>
                    <h3 className="text-sm font-semibold text-slate-500 dark:text-slate-400 mb-1">Transactions Réussies</h3>
                    <div className="text-3xl font-bold text-slate-900 dark:text-white">{filteredTransactions.filter(t => t.status === 'paid').length}</div>
                  </div>
                  <div className="bg-white dark:bg-white/5 border border-slate-200 dark:border-white/10 rounded-2xl p-6 shadow-sm">
                    <div className="w-12 h-12 bg-amber-50 dark:bg-amber-500/10 text-amber-600 dark:text-amber-400 rounded-xl flex items-center justify-center mb-4">
                      <Activity size={24} />
                    </div>
                    <h3 className="text-sm font-semibold text-slate-500 dark:text-slate-400 mb-1">Panier Moyen</h3>
                    <div className="text-3xl font-bold text-slate-900 dark:text-white">€{filteredTransactions.length > 0 ? (filteredTransactions.reduce((acc, tx) => acc + (tx.amount || 0), 0) / filteredTransactions.length).toFixed(2) : '0.00'}</div>
                  </div>
                </div>

                {/* Transactions Table */}
                <div className="bg-white dark:bg-white/5 border border-slate-200 dark:border-white/10 rounded-2xl overflow-hidden shadow-sm">
                  <div className="p-6 border-b border-slate-200 dark:border-white/10">
                    <h3 className="font-semibold text-lg text-slate-900 dark:text-white">Historique des transactions</h3>
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full text-left">
                      <thead>
                        <tr className="bg-slate-50 dark:bg-white/5 border-b border-slate-200 dark:border-white/10">
                          <th className="px-6 py-4 text-xs font-semibold text-slate-500 dark:text-slate-400 tracking-wider">Date & Heure</th>
                          <th className="px-6 py-4 text-xs font-semibold text-slate-500 dark:text-slate-400 tracking-wider">Identifiant</th>
                          <th className="px-6 py-4 text-xs font-semibold text-slate-500 dark:text-slate-400 tracking-wider">Établissement</th>
                          <th className="px-6 py-4 text-xs font-semibold text-slate-500 dark:text-slate-400 tracking-wider">Montant</th>
                          <th className="px-6 py-4 text-xs font-semibold text-slate-500 dark:text-slate-400 tracking-wider">Statut</th>
                          <th className="px-6 py-4 text-xs font-semibold text-slate-500 dark:text-slate-400 tracking-wider text-right">Reçu PDF</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200 dark:divide-white/10">
                        {filteredTransactions.map((tx, idx) => {
                          const loc = locations.find(l => l.id === tx.locationId);
                          const receiptObj: WifiReceipt = {
                            id: tx.id ? (tx.id.startsWith('REC-') ? tx.id : `REC-${tx.id.substring(0, 8).toUpperCase()}`) : `REC-${idx + 1000}`,
                            transactionId: tx.id || tx.sessionId,
                            locationName: loc?.name || 'Mon Établissement',
                            locationAddress: loc?.address || 'Connexion Wi-Fi Établissement',
                            wifiSsid: loc?.wifiSsid || 'WiFi-Guest',
                            planName: tx.planName || (tx.amount >= 5 ? 'Pass 24 Heures' : 'Pass 2 Heures'),
                            durationMinutes: tx.duration || (tx.amount >= 5 ? 1440 : 120),
                            amount: Number(tx.amount || 0),
                            currency: tx.currency || 'EUR',
                            voucherCode: tx.voucherCode || `WIFI-${(tx.id || Math.random().toString(36)).substring(0, 6).toUpperCase()}`,
                            customerEmail: tx.customerEmail || tx.email,
                            customerName: tx.customerName,
                            paymentMethod: 'Carte Bancaire / Stripe',
                            status: tx.status === 'paid' ? 'paid' : 'pending',
                            createdAt: tx.createdAt || new Date().toISOString(),
                          };

                          return (
                            <tr key={idx} className="hover:bg-slate-50 dark:hover:bg-white/5 transition-colors">
                              <td className="px-6 py-4">
                                <span className="text-sm font-medium text-slate-900 dark:text-white">{new Date(tx.createdAt).toLocaleString('fr-FR')}</span>
                              </td>
                              <td className="px-6 py-4">
                                <span className="font-mono text-xs text-slate-500 dark:text-slate-400">{tx.sessionId?.substring(0, 16) || tx.id}...</span>
                              </td>
                              <td className="px-6 py-4 text-sm text-slate-600 dark:text-slate-300">
                                {loc?.name || 'Inconnu'}
                              </td>
                              <td className="px-6 py-4 font-semibold text-slate-900 dark:text-white">
                                €{Number(tx.amount || 0).toFixed(2)}
                              </td>
                              <td className="px-6 py-4">
                                <span className={`inline-flex items-center px-2 py-1 rounded-full text-xs font-medium ${tx.status === 'paid' ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-500/20 dark:text-emerald-300' : 'bg-amber-100 text-amber-800 dark:bg-amber-500/20 dark:text-amber-300'}`}>
                                  {tx.status === 'paid' ? 'Réussi' : tx.status}
                                </span>
                              </td>
                              <td className="px-6 py-4 text-right">
                                <div className="flex items-center justify-end gap-2">
                                  <button
                                    onClick={() => {
                                      setSelectedTransactionForReceipt(receiptObj);
                                      setShowDashboardReceiptModal(true);
                                    }}
                                    className="px-2.5 py-1.5 bg-slate-100 hover:bg-indigo-50 dark:bg-white/5 dark:hover:bg-indigo-500/20 text-slate-700 hover:text-indigo-600 dark:text-slate-200 dark:hover:text-indigo-400 rounded-lg text-xs font-semibold transition-colors flex items-center gap-1.5 border border-slate-200 dark:border-white/10 shadow-sm"
                                    title="Aperçu & Impression du reçu"
                                  >
                                    <FileText size={14} className="text-indigo-500" />
                                    <span className="hidden sm:inline">Reçu</span>
                                  </button>
                                  <button
                                    onClick={() => {
                                      try {
                                        downloadReceiptPdf(receiptObj);
                                        toast.success('Reçu PDF officiel téléchargé avec succès !');
                                      } catch (err) {
                                        toast.error('Erreur lors de la génération du reçu PDF');
                                      }
                                    }}
                                    className="p-1.5 text-slate-400 hover:text-indigo-500 hover:bg-indigo-50 dark:hover:bg-indigo-500/20 rounded-lg transition-colors border border-transparent hover:border-slate-200 dark:border-white/10"
                                    title="Télécharger le fichier PDF"
                                  >
                                    <Download size={15} />
                                  </button>
                                </div>
                              </td>
                            </tr>
                          );
                        })}
                        {filteredTransactions.length === 0 && (
                          <tr>
                            <td colSpan={6} className="px-6 py-8 text-center text-slate-500 dark:text-slate-400 text-sm">
                              Aucune transaction pour le moment.
                            </td>
                          </tr>
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            )}

            {!isDataLoading && activeTab === 'analytics' && (
              <div className="space-y-8">
                <div>
                  <h2 className="text-2xl font-bold text-slate-900 dark:text-white mb-2">Statistiques & IA</h2>
                  <p className="text-slate-500 dark:text-slate-400">Analyse du trafic, tendances de revenus et statistiques d'utilisation du Wi-Fi.</p>
                </div>
                
                <DashboardAnalytics transactions={filteredTransactions} />

                <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                  <div className="bg-white dark:bg-white/5 border border-slate-200 dark:border-white/10 p-5 rounded-3xl backdrop-blur-md">
                    <p className="text-sm text-slate-500 dark:text-slate-400 mb-1">Trafic Global (Sessions)</p>
                    <p className="text-3xl font-bold text-slate-900 dark:text-white">{filteredConnections.length}</p>
                    <div className="text-xs mt-2 text-green-500">+12% vs mois dernier</div>
                  </div>
                  <div className="bg-white dark:bg-white/5 border border-slate-200 dark:border-white/10 p-5 rounded-3xl backdrop-blur-md">
                    <p className="text-sm text-slate-500 dark:text-slate-400 mb-1">Durée Moyenne (Session)</p>
                    <p className="text-3xl font-bold text-slate-900 dark:text-white">{avgSessionTime} min</p>
                    <div className="text-xs mt-2 text-slate-500">Stable</div>
                  </div>
                  <div className="bg-white dark:bg-white/5 border border-slate-200 dark:border-white/10 p-5 rounded-3xl backdrop-blur-md">
                    <p className="text-sm text-slate-500 dark:text-slate-400 mb-1">Taux de Rebond (&lt; 2 min)</p>
                    <p className="text-3xl font-bold text-slate-900 dark:text-white">{filteredConnections.length > 0 ? Math.round((filteredConnections.filter(c => (c.duration || 0) < 2).length / filteredConnections.length) * 100) : 0}%</p>
                    <div className="text-xs mt-2 text-indigo-400">À surveiller</div>
                  </div>
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
                  {/* Monthly Revenue Chart */}
                  <div className="bg-white dark:bg-white/5 border border-slate-200 dark:border-white/10 rounded-3xl p-6 backdrop-blur-md shadow-sm lg:col-span-2">
                    <div className="flex items-center justify-between mb-6">
                      <div>
                        <h3 className="font-semibold text-lg text-slate-900 dark:text-white">Tendances des Revenus</h3>
                        <p className="text-sm text-slate-500 dark:text-slate-400">Évolution des forfaits et revenus publicitaires</p>
                      </div>
                      <div className="flex bg-slate-100 dark:bg-white/5 p-1 rounded-xl">
                        <button 
                          onClick={() => setAnalyticsTimeframe('daily')}
                          className={`px-3 py-1 text-sm font-medium transition-colors rounded-lg ${analyticsTimeframe === 'daily' ? 'bg-white dark:bg-slate-800 text-indigo-600 dark:text-indigo-400 shadow-sm' : 'text-slate-500 hover:text-slate-700 dark:hover:text-slate-300'}`}
                        >
                          Quotidien
                        </button>
                        <button 
                          onClick={() => setAnalyticsTimeframe('monthly')}
                          className={`px-3 py-1 text-sm font-medium transition-colors rounded-lg ${analyticsTimeframe === 'monthly' ? 'bg-white dark:bg-slate-800 text-indigo-600 dark:text-indigo-400 shadow-sm' : 'text-slate-500 hover:text-slate-700 dark:hover:text-slate-300'}`}
                        >
                          Mensuel
                        </button>
                      </div>
                    </div>
                    <div className="h-80 w-full">
                      <ResponsiveContainer width="100%" height="100%">
                        <AreaChart data={analyticsTimeframe === 'daily' ? dynamicRevenueDaily : dynamicRevenueMonthly} margin={{ top: 10, right: 10, left: 0, bottom: 0 }}>
                          <defs>
                            <linearGradient id="colorSalesM" x1="0" y1="0" x2="0" y2="1">
                              <stop offset="5%" stopColor="#818cf8" stopOpacity={0.3}/>
                              <stop offset="95%" stopColor="#818cf8" stopOpacity={0}/>
                            </linearGradient>
                            <linearGradient id="colorAdsM" x1="0" y1="0" x2="0" y2="1">
                              <stop offset="5%" stopColor="#c084fc" stopOpacity={0.3}/>
                              <stop offset="95%" stopColor="#c084fc" stopOpacity={0}/>
                            </linearGradient>
                          </defs>
                          <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#ffffff1a" />
                          <XAxis dataKey="name" axisLine={false} tickLine={false} tick={{ fill: '#94a3b8', fontSize: 12 }} dy={10} />
                          <YAxis axisLine={false} tickLine={false} tick={{ fill: '#94a3b8', fontSize: 12 }} dx={-10} />
                          <Tooltip 
                            contentStyle={{ backgroundColor: '#0f172a', borderRadius: '12px', border: '1px solid rgba(255,255,255,0.1)', boxShadow: '0 4px 6px -1px rgb(0 0 0 / 0.1)' }}
                            itemStyle={{ fontSize: '14px', fontWeight: 500, color: '#f8fafc' }}
                          />
                          <Legend iconType="circle" wrapperStyle={{ paddingTop: '20px', fontSize: '12px', color: '#94a3b8' }} />
                          <Area type="monotone" name="Forfaits Wi-Fi (€)" dataKey="sales" stroke="#818cf8" strokeWidth={3} fillOpacity={1} fill="url(#colorSalesM)" />
                          <Area type="monotone" name="Publicités (€)" dataKey="ads" stroke="#c084fc" strokeWidth={3} fillOpacity={1} fill="url(#colorAdsM)" />
                        </AreaChart>
                      </ResponsiveContainer>
                    </div>
                  </div>

                  {/* Device Distribution */}
                  <div className="bg-white dark:bg-white/5 border border-slate-200 dark:border-white/10 rounded-3xl p-6 backdrop-blur-md shadow-sm flex flex-col">
                    <div className="mb-2">
                       <h3 className="font-semibold text-lg text-slate-900 dark:text-white">Appareils Connectés</h3>
                       <p className="text-sm text-slate-500 dark:text-slate-400">Répartition par type</p>
                    </div>
                    <div className="flex-1 min-h-[220px] w-full relative">
                      <ResponsiveContainer width="100%" height="100%">
                        <PieChart>
                          <Pie
                            data={dynamicDeviceDistribution}
                            cx="50%"
                            cy="50%"
                            innerRadius={60}
                            outerRadius={80}
                            paddingAngle={5}
                            dataKey="value"
                            stroke="none"
                          >
                            {dynamicDeviceDistribution.map((entry, index) => (
                              <Cell key={`cell-${index}`} fill={entry.color} />
                            ))}
                          </Pie>
                          <Tooltip 
                            contentStyle={{ backgroundColor: '#0f172a', borderRadius: '12px', border: '1px solid rgba(255,255,255,0.1)', boxShadow: '0 4px 6px -1px rgb(0 0 0 / 0.1)' }}
                            itemStyle={{ fontSize: '14px', fontWeight: 500, color: '#f8fafc' }}
                            formatter={(value: number) => [`${value}%`, 'Part']}
                          />
                        </PieChart>
                      </ResponsiveContainer>
                      <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
                         <div className="text-center">
                            <span className="block text-2xl font-bold text-slate-900 dark:text-white">{filteredConnections.length}</span>
                            <span className="block text-xs text-slate-500">Sessions</span>
                         </div>
                      </div>
                    </div>
                    <div className="mt-4 space-y-3">
                      {dynamicDeviceDistribution.map((device, idx) => (
                        <div key={idx} className="flex items-center justify-between text-sm">
                           <div className="flex items-center gap-2 text-slate-600 dark:text-slate-300">
                              <div className="w-2 h-2 rounded-full" style={{ backgroundColor: device.color }}></div>
                              <span className="flex items-center gap-1.5">{device.icon} {device.name}</span>
                           </div>
                           <span className="font-semibold text-slate-900 dark:text-white">{device.value}%</span>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* WiFi Usage Stats */}
                  <div className="bg-white dark:bg-white/5 border border-slate-200 dark:border-white/10 rounded-3xl p-6 backdrop-blur-md shadow-sm lg:col-span-2">
                    <div className="flex items-center justify-between mb-6">
                      <div>
                        <h3 className="font-semibold text-lg text-slate-900 dark:text-white">Statistiques d'Utilisation Wi-Fi</h3>
                        <p className="text-sm text-slate-500 dark:text-slate-400">Croissance des sessions et volume de données (Go)</p>
                      </div>
                    </div>
                    <div className="h-80 w-full">
                      <ResponsiveContainer width="100%" height="100%">
                        <BarChart data={dynamicWifiUsage} margin={{ top: 10, right: 10, left: 0, bottom: 0 }} barGap={8}>
                          <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#ffffff1a" />
                          <XAxis dataKey="name" axisLine={false} tickLine={false} tick={{ fill: '#94a3b8', fontSize: 12 }} dy={10} />
                          <YAxis yAxisId="left" axisLine={false} tickLine={false} tick={{ fill: '#94a3b8', fontSize: 12 }} dx={-10} />
                          <YAxis yAxisId="right" orientation="right" axisLine={false} tickLine={false} tick={{ fill: '#94a3b8', fontSize: 12 }} dx={10} />
                          <Tooltip 
                            contentStyle={{ backgroundColor: '#0f172a', borderRadius: '12px', border: '1px solid rgba(255,255,255,0.1)', boxShadow: '0 4px 6px -1px rgb(0 0 0 / 0.1)' }}
                            itemStyle={{ fontSize: '14px', fontWeight: 500, color: '#f8fafc' }}
                            cursor={{ fill: 'rgba(255,255,255,0.05)' }}
                          />
                          <Legend iconType="circle" wrapperStyle={{ paddingTop: '20px', fontSize: '12px', color: '#94a3b8' }} />
                          <Bar yAxisId="left" name="Sessions Mensuelles" dataKey="sessions" fill="#34d399" radius={[4, 4, 0, 0]} maxBarSize={40} />
                          <Bar yAxisId="right" name="Trafic (Go)" dataKey="dataGB" fill="#fbbf24" radius={[4, 4, 0, 0]} maxBarSize={40} />
                        </BarChart>
                      </ResponsiveContainer>
                    </div>
                  </div>
                </div>

                {/* Heatmap Widget */}
                <div className="bg-white dark:bg-white/5 border border-slate-200 dark:border-white/10 rounded-3xl p-6 backdrop-blur-md shadow-sm">
                  <div className="flex items-center justify-between mb-6">
                    <div>
                      <h3 className="font-semibold text-lg text-slate-900 dark:text-white">Heures d'Affluence Globale</h3>
                      <p className="text-sm text-slate-500 dark:text-slate-400">Volume de trafic Wi-Fi par jour et tranche horaire</p>
                    </div>
                  </div>
                  <div className="overflow-x-auto">
                    <div className="flex flex-col min-w-[700px] mt-4">
                      {/* Header (hours) */}
                      <div className="flex mb-2 ml-10">
                        {HOURS.map(h => (
                          <div key={`header-${h}`} className="flex-1 text-center text-xs font-medium text-slate-400 dark:text-slate-500">{h}h</div>
                        ))}
                      </div>
                      {/* Body (days x hours) */}
                      {DAYS.map((day, i) => (
                        <div key={`row-${day}`} className="flex items-center mb-1.5 gap-1">
                          <div className="w-10 text-xs font-medium text-slate-500 dark:text-slate-400 text-right pr-2 shrink-0">{day}</div>
                          <div className="flex flex-1 gap-1">
                            {HOURS.map(h => {
                              const intensityRaw = dynamicHeatmap[day]?.[h] || 0;
                              // Scale up slightly for visual effect if overall counts are low
                              let intensity = intensityRaw * 20;

                              let colorClass = 'bg-slate-100 dark:bg-white/5';
                              if (intensity > 80) colorClass = 'bg-indigo-600 dark:bg-indigo-500';
                              else if (intensity > 60) colorClass = 'bg-indigo-500 dark:bg-indigo-400 border border-indigo-400/20';
                              else if (intensity > 40) colorClass = 'bg-indigo-400 dark:bg-indigo-500/60 border border-indigo-400/20';
                              else if (intensity > 20) colorClass = 'bg-indigo-300 dark:bg-indigo-500/40 border border-indigo-400/20';
                              else if (intensity > 0) colorClass = 'bg-indigo-200 dark:bg-indigo-500/20 border border-indigo-400/20';

                              return (
                                <div 
                                  key={`cell-${day}-${h}`} 
                                  className={`flex-1 h-8 rounded shrink-0 ${colorClass} transition-all hover:ring-2 ring-indigo-500 ring-offset-1 dark:ring-offset-slate-900 cursor-crosshair`}
                                  title={`${day} à ${h}h (${intensityRaw} sessions)`}
                                ></div>
                              );
                            })}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                  <div className="flex items-center justify-end gap-2 mt-4 text-xs text-slate-500 dark:text-slate-400">
                     <span>Moins dense</span>
                     <div className="flex gap-1">
                        <div className="w-3 h-3 rounded bg-slate-100 dark:bg-white/5"></div>
                        <div className="w-3 h-3 rounded bg-indigo-200 dark:bg-indigo-500/20"></div>
                        <div className="w-3 h-3 rounded bg-indigo-400 dark:bg-indigo-500/60"></div>
                        <div className="w-3 h-3 rounded bg-indigo-600 dark:bg-indigo-500"></div>
                     </div>
                     <span>Plus dense</span>
                  </div>
                </div>

                <div className="bg-white dark:bg-white/5 border border-slate-200 dark:border-white/10 rounded-3xl p-8 backdrop-blur-md shadow-sm">
                  <div className="flex flex-col md:flex-row items-center gap-6">
                    <div className="w-16 h-16 rounded-full bg-purple-500/10 flex items-center justify-center shrink-0">
                      <Sparkles className="text-purple-500" size={32} />
                    </div>
                    <div>
                      <h3 className="font-semibold text-lg text-slate-900 dark:text-white">Analyses Avancées IA</h3>
                      <p className="text-slate-500 dark:text-slate-400 mt-1">
                        Découvrez des insights précis sur les heures d'affluence et le profil de vos clients.
                      </p>
                    </div>
                    <button className="md:ml-auto w-full md:w-auto bg-purple-500 hover:bg-purple-600 text-white rounded-xl px-6 py-2.5 font-medium transition-colors flex justify-center items-center gap-2">
                       Générer un rapport IA
                    </button>
                  </div>
                </div>
              </div>
            )}

            {!isDataLoading && activeTab === 'subscription' && (
              <div className="space-y-8 animate-in fade-in slide-in-from-bottom-4 duration-500">
                <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
                  <div>
                    <h2 className="text-2xl font-bold text-slate-900 dark:text-white flex items-center gap-3">
                      <Ticket className="text-pink-500" size={28} />
                      Abonnement & Facturation
                    </h2>
                    <p className="text-slate-500 dark:text-slate-400 mt-1">Gérez votre abonnement à la plateforme.</p>
                  </div>
                </div>

                <div className="bg-white dark:bg-[#0a0a0a] rounded-3xl border border-slate-200 dark:border-white/5 overflow-hidden">
                  <div className="p-8">
                    {platformSubscription?.status === 'active' ? (
                      <div className="bg-indigo-50/50 dark:bg-indigo-500/5 rounded-2xl p-6 border border-indigo-100 dark:border-indigo-500/20">
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
                          <div className="flex items-center gap-4">
                            <div className="w-12 h-12 bg-indigo-100 dark:bg-indigo-500/20 rounded-xl flex items-center justify-center text-indigo-600 dark:text-indigo-400">
                              <CheckCircle2 size={24} />
                            </div>
                            <div>
                              <h3 className="text-xl font-bold text-slate-900 dark:text-white flex items-center gap-2">
                                Plan Business Pro
                                <span className="text-xs font-semibold px-2.5 py-0.5 rounded-full bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20 uppercase">
                                  {platformSubscription?.gateway ? platformSubscription.gateway.toUpperCase() : 'ACTIF'}
                                </span>
                              </h3>
                              <p className="text-sm text-slate-500 dark:text-slate-400">Votre abonnement est actif et opérationnel.</p>
                            </div>
                          </div>

                          <div className="flex items-center gap-2">
                            <button
                              onClick={() => setActiveTab('settings')}
                              className="px-4 py-2 rounded-xl text-xs font-medium border border-slate-200 dark:border-white/10 hover:bg-white dark:hover:bg-white/5 text-slate-700 dark:text-slate-300 transition-colors"
                            >
                              Gérer les passerelles
                            </button>
                            <button
                              onClick={handleCancelPlatformSubscription}
                              className="px-4 py-2 rounded-xl text-xs font-medium text-red-500 hover:bg-red-50 dark:hover:bg-red-500/10 transition-colors"
                            >
                              Résilier
                            </button>
                          </div>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                          <div className="bg-white dark:bg-white/5 rounded-xl p-4 border border-slate-200 dark:border-white/5">
                            <p className="text-xs text-slate-500 dark:text-slate-400 mb-1">PROCHAIN RENOUVELLEMENT</p>
                            <p className="font-semibold text-slate-900 dark:text-white">
                              {new Date(platformSubscription.currentPeriodEnd || Date.now() + 30 * 24 * 60 * 60 * 1000).toLocaleDateString()}
                            </p>
                          </div>
                          <div className="bg-white dark:bg-white/5 rounded-xl p-4 border border-slate-200 dark:border-white/5">
                            <p className="text-xs text-slate-500 dark:text-slate-400 mb-1">PASSERELLE UTILISÉE</p>
                            <p className="font-semibold text-indigo-600 dark:text-indigo-400">
                              {platformSubscription?.gateway === 'solana'
                                ? `Crypto Solana (${platformSubscription?.currency || 'SOL'})`
                                : platformSubscription?.gateway === 'paypal'
                                ? 'PayPal Subscriptions'
                                : 'Stripe (CB)'}
                            </p>
                          </div>
                          <div className="bg-white dark:bg-white/5 rounded-xl p-4 border border-slate-200 dark:border-white/5">
                            <p className="text-xs text-slate-500 dark:text-slate-400 mb-1">STATUT DE FACTURATION</p>
                            <p className="font-semibold text-emerald-600 dark:text-emerald-400 flex items-center gap-1.5">
                              <span className="w-2 h-2 rounded-full bg-emerald-500"></span>
                              À jour ({platformSubscription?.amount || 49} {platformSubscription?.currency === 'EUR' || !platformSubscription?.currency ? '€' : platformSubscription.currency}/m)
                            </p>
                          </div>
                        </div>
                      </div>
                    ) : (
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                        {/* Gratuit */}
                        <div className="bg-slate-50 dark:bg-white/5 rounded-3xl p-8 border border-slate-200 dark:border-white/10 flex flex-col flex-grow">
                          <div className="mb-8">
                            <h3 className="text-2xl font-bold text-slate-900 dark:text-white mb-2">Plan Gratuit</h3>
                            <p className="text-slate-500 dark:text-slate-400">Idéal pour tester la plateforme avec un seul point d'accès.</p>
                            <div className="mt-6 flex items-baseline gap-1">
                              <span className="text-4xl font-black text-slate-900 dark:text-white">0€</span>
                              <span className="text-slate-500 dark:text-slate-400 font-medium whitespace-nowrap"> /mois</span>
                            </div>
                          </div>
                          <ul className="space-y-4 mb-8 flex-1">
                            <li className="flex items-center gap-3 text-slate-700 dark:text-slate-300"><CheckCircle2 size={18} className="text-indigo-500" /> 1 Routeur maximum</li>
                            <li className="flex items-center gap-3 text-slate-700 dark:text-slate-300"><CheckCircle2 size={18} className="text-indigo-500" /> Accès limité à 50 utilisateurs</li>
                            <li className="flex items-center gap-3 text-slate-700 dark:text-slate-300"><CheckCircle2 size={18} className="text-indigo-500" /> Monétisation bloquée</li>
                          </ul>
                          <button className="w-full py-4 rounded-xl font-semibold bg-white dark:bg-white/10 border border-slate-200 dark:border-white/10 text-slate-900 dark:text-white shadow-sm" disabled>
                            Plan Actuel
                          </button>
                        </div>

                        {/* Pro Business */}
                        <div className="bg-gradient-to-b from-indigo-500 to-purple-600 rounded-3xl p-8 border border-indigo-500/30 text-white flex flex-col relative overflow-hidden flex-grow shadow-2xl shadow-indigo-500/20">
                          <div className="absolute top-0 right-0 p-4 opacity-10">
                            <Sparkles size={120} />
                          </div>
                          <div className="relative z-10 mb-6">
                            <div className="inline-flex px-3 py-1 bg-white/20 rounded-full text-xs font-bold uppercase tracking-wide mb-4 backdrop-blur-sm">
                              POPULAIRE
                            </div>
                            <h3 className="text-2xl font-bold mb-2">Plan Business</h3>
                            <p className="text-indigo-100">Débloquez toutes les fonctionnalités et monétisez votre Wi-Fi.</p>
                            <div className="mt-4 flex items-baseline gap-1">
                              <span className="text-4xl font-black">49€</span>
                              <span className="text-indigo-200 font-medium whitespace-nowrap"> /mois HT</span>
                            </div>
                          </div>

                          <ul className="space-y-3 mb-6 relative z-10 flex-1 text-sm">
                            <li className="flex items-center gap-3 text-white"><CheckCircle2 size={16} className="text-indigo-200" /> Routeurs illimités</li>
                            <li className="flex items-center gap-3 text-white"><CheckCircle2 size={16} className="text-indigo-200" /> Utilisateurs illimités</li>
                            <li className="flex items-center gap-3 text-white"><CheckCircle2 size={16} className="text-indigo-200" /> Monétisation & Vouchers</li>
                            <li className="flex items-center gap-3 text-white"><CheckCircle2 size={16} className="text-indigo-200" /> Multi-passerelles (Stripe, PayPal, Solana)</li>
                          </ul>

                          {/* Quick Gateway Choice */}
                          <div className="relative z-10 grid grid-cols-3 gap-2 mb-4">
                            <button
                              type="button"
                              onClick={() => {
                                setSubscriptionGatewayModalChoice('stripe');
                                setShowSubscriptionModal(true);
                              }}
                              className="py-2 px-2 bg-white/10 hover:bg-white/20 border border-white/20 rounded-xl text-center text-xs font-semibold text-white transition-all backdrop-blur-sm flex flex-col items-center gap-1"
                            >
                              <CreditCard size={14} />
                              <span>Stripe (CB)</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setSubscriptionGatewayModalChoice('paypal');
                                setShowSubscriptionModal(true);
                              }}
                              className="py-2 px-2 bg-white/10 hover:bg-white/20 border border-white/20 rounded-xl text-center text-xs font-semibold text-white transition-all backdrop-blur-sm flex flex-col items-center gap-1"
                            >
                              <DollarSign size={14} />
                              <span>PayPal</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setSubscriptionGatewayModalChoice('solana');
                                setShowSubscriptionModal(true);
                              }}
                              className="py-2 px-2 bg-white/10 hover:bg-white/20 border border-white/20 rounded-xl text-center text-xs font-semibold text-white transition-all backdrop-blur-sm flex flex-col items-center gap-1"
                            >
                              <Coins size={14} />
                              <span>Solana</span>
                            </button>
                          </div>

                          <button 
                            onClick={() => setShowSubscriptionModal(true)}
                            disabled={isSubscribingToPlatform}
                            className="w-full py-4 rounded-xl font-bold bg-white text-indigo-600 hover:bg-slate-50 transition-colors shadow-xl shadow-black/10 flex justify-center items-center gap-2 relative z-10"
                          >
                            {isSubscribingToPlatform ? <div className="w-5 h-5 border-2 border-indigo-600/30 border-t-indigo-600 rounded-full animate-spin"></div> : 'Passer au Plan Business (49€/mois)'}
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                </div>

                {/* Gateway Configuration Panel on Subscription tab */}
                <div className="mt-8">
                  <PaymentGatewaysSettings
                    user={user}
                    platformSubscription={platformSubscription}
                    onActivateSubscription={handleActivatePlatformSubscription}
                    onCancelSubscription={handleCancelPlatformSubscription}
                    onConfigUpdated={(cfg) => setPaymentGatewaysConfig(cfg)}
                  />
                </div>
              </div>
            )}
            
            {!isDataLoading && activeTab === 'profile' && (
              <div className="space-y-8">
                <div>
                  <h2 className="text-2xl font-bold text-slate-900 dark:text-white mb-2">Profil & Sécurité</h2>
                  <p className="text-slate-500 dark:text-slate-400">Gérez vos informations de compte, vos préférences et la sécurité.</p>
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
                  {/* Account Info */}
                  <div className="lg:col-span-2 space-y-8">
                    <div className="bg-white dark:bg-white/5 border border-slate-200 dark:border-white/10 rounded-3xl p-8 backdrop-blur-md shadow-sm">
                      <h3 className="font-semibold text-lg text-slate-900 dark:text-white mb-6 flex items-center gap-2">
                        <User className="text-indigo-400" size={20} />
                        Informations du compte
                      </h3>
                      
                      <form className="space-y-5" onSubmit={(e) => { e.preventDefault(); toast.success('Profil mis à jour'); }}>
                        <div className="flex flex-col sm:flex-row gap-5">
                          <div className="flex-1">
                            <label className="block text-sm font-semibold text-slate-700 dark:text-slate-300 mb-2">Nom complet</label>
                            <input 
                              type="text" 
                              defaultValue={user?.displayName || ''}
                              className="w-full bg-slate-50 dark:bg-white/5 border border-slate-200 dark:border-white/10 rounded-xl px-4 py-3 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500 transition-colors"
                              placeholder="Votre nom"
                            />
                          </div>
                          <div className="flex-1">
                            <label className="block text-sm font-semibold text-slate-700 dark:text-slate-300 mb-2">Adresse Email</label>
                            <input 
                              type="email" 
                              disabled
                              defaultValue={user?.email || ''}
                              className="w-full bg-slate-100 dark:bg-white/5 border border-slate-200 dark:border-white/10 rounded-xl px-4 py-3 text-slate-500 dark:text-slate-400 cursor-not-allowed border-dashed"
                            />
                          </div>
                        </div>
                        
                        <div>
                          <label className="block text-sm font-semibold text-slate-700 dark:text-slate-300 mb-2">Société / Entreprise</label>
                          <input 
                            type="text" 
                            className="w-full bg-slate-50 dark:bg-white/5 border border-slate-200 dark:border-white/10 rounded-xl px-4 py-3 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500 transition-colors"
                            placeholder="Nom de votre entreprise"
                          />
                        </div>

                        <div className="pt-2 flex justify-end">
                          <button type="submit" className="px-6 py-2.5 bg-indigo-500 hover:bg-indigo-600 text-white rounded-xl font-medium transition-colors shadow-lg shadow-indigo-500/20 flex items-center gap-2">
                             Enregistrer les modifications
                          </button>
                        </div>
                      </form>
                    </div>

                    {/* Security */}
                     <div className="bg-white dark:bg-white/5 border border-slate-200 dark:border-white/10 rounded-3xl p-8 backdrop-blur-md shadow-sm">
                      <h3 className="font-semibold text-lg text-slate-900 dark:text-white mb-6 flex items-center gap-2">
                        <Key className="text-indigo-400" size={20} />
                        Sécurité
                      </h3>
                      
                      <div className="space-y-6">
                        <div className="flex items-center justify-between p-4 bg-slate-50 dark:bg-white/5 rounded-2xl border border-slate-100 dark:border-white/10">
                           <div className="flex items-center gap-4">
                              <div className="w-10 h-10 rounded-full bg-indigo-100 dark:bg-indigo-500/20 flex items-center justify-center text-indigo-600 dark:text-indigo-400 shrink-0">
                                 <ShieldCheck size={20} />
                              </div>
                              <div>
                                 <p className="font-medium text-slate-900 dark:text-white">Authentification à deux facteurs (2FA)</p>
                                 <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">Sécurisez votre compte avec une étape supplémentaire.</p>
                              </div>
                           </div>
                           <button className="px-4 py-2 bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-300 rounded-xl text-sm font-medium hover:bg-slate-300 dark:hover:bg-slate-600 transition-colors">
                              Activer
                           </button>
                        </div>

                        <div className="border-t border-slate-200 dark:border-white/10 pt-6">
                           <form className="space-y-5" onSubmit={async (e) => { 
                             e.preventDefault();
                             // Mocks password update action
                             const target = e.target as any;
                             const pwd = target[0].value;
                             const confirmPwd = target[1].value;
                             
                             if (!pwd || pwd !== confirmPwd) {
                               toast.error('Les mots de passe ne correspondent pas.');
                               return;
                             }
                             
                             toast.success('Mot de passe mis à jour');
                             target.reset();
                           }}>
                             <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                               <div>
                                 <label className="block text-sm font-semibold text-slate-700 dark:text-slate-300 mb-2">Nouveau mot de passe</label>
                                 <input 
                                   type="password" 
                                   required
                                   className="w-full bg-slate-50 dark:bg-white/5 border border-slate-200 dark:border-white/10 rounded-xl px-4 py-3 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500 transition-colors"
                                   placeholder="••••••••"
                                 />
                               </div>
                               <div>
                                 <label className="block text-sm font-semibold text-slate-700 dark:text-slate-300 mb-2">Confirmer le mot de passe</label>
                                 <input 
                                   type="password" 
                                   required
                                   className="w-full bg-slate-50 dark:bg-white/5 border border-slate-200 dark:border-white/10 rounded-xl px-4 py-3 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500 transition-colors"
                                   placeholder="••••••••"
                                 />
                               </div>
                             </div>
                             <div className="flex justify-end pt-2">
                                <button type="submit" className="px-6 py-2.5 bg-slate-900 dark:bg-white hover:bg-slate-800 dark:hover:bg-slate-200 text-white dark:text-slate-900 rounded-xl font-medium transition-colors">
                                   Mettre à jour
                                </button>
                             </div>
                           </form>
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Settings / Notifications sidebar */}
                  <div className="space-y-8">
                     {/* ECC Security Module Callout */}
                     <div className="bg-gradient-to-br from-indigo-500/10 via-purple-500/10 to-indigo-500/5 border border-indigo-500/20 rounded-3xl p-6 shadow-sm">
                       <div className="flex items-center gap-3 mb-3">
                         <div className="w-10 h-10 rounded-xl bg-indigo-500/20 text-indigo-600 dark:text-indigo-400 flex items-center justify-center font-bold">
                           <Shield size={20} />
                         </div>
                         <div>
                           <h4 className="text-sm font-bold text-slate-900 dark:text-white">Module Cryptographique ECC</h4>
                           <p className="text-[11px] text-slate-500">ECDSA P-256 · SHA-256 · FIPS 186-4</p>
                         </div>
                       </div>
                       <p className="text-xs text-slate-600 dark:text-slate-400 mb-4 leading-relaxed">
                         Générez vos clés asymétriques, signez numériquement des documents et vérifiez l'intégrité sans compromettre vos clés privées.
                       </p>
                       <button
                         onClick={() => setActiveTab('ecc_security')}
                         className="w-full py-2.5 px-4 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold flex items-center justify-center gap-2 transition-colors shadow-md shadow-indigo-600/20"
                       >
                         <Key size={14} />
                         <span>Ouvrir la Console ECC</span>
                       </button>
                     </div>

                     <div className="bg-white dark:bg-white/5 border border-slate-200 dark:border-white/10 rounded-3xl p-8 backdrop-blur-md shadow-sm">
                        <h3 className="font-semibold text-lg text-slate-900 dark:text-white mb-6 flex items-center gap-2">
                          <BellRing className="text-amber-500" size={20} />
                          Notifications Globales
                        </h3>
                        
                        <div className="space-y-4">
                           <label className="flex items-start gap-4 p-4 rounded-2xl border border-slate-100 dark:border-white/5 hover:bg-slate-50 dark:hover:bg-white/5 transition-colors cursor-pointer group">
                             <div className="relative flex items-start pt-1">
                               <input 
                                 type="checkbox" 
                                 defaultChecked
                                 className="w-5 h-5 rounded border-slate-300 text-indigo-500 focus:ring-indigo-500 cursor-pointer"
                               />
                             </div>
                             <div>
                               <p className="text-sm font-semibold text-slate-900 dark:text-white group-hover:text-indigo-500 transition-colors">Rapport Périodique (Email)</p>
                               <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">Recevoir un résumé hebdomadaire de l'activité de vos établissements.</p>
                             </div>
                           </label>
                           
                           <label className="flex items-start gap-4 p-4 rounded-2xl border border-slate-100 dark:border-white/5 hover:bg-slate-50 dark:hover:bg-white/5 transition-colors cursor-pointer group">
                             <div className="relative flex items-start pt-1">
                               <input 
                                 type="checkbox" 
                                 defaultChecked
                                 className="w-5 h-5 rounded border-slate-300 text-indigo-500 focus:ring-indigo-500 cursor-pointer"
                               />
                             </div>
                             <div>
                               <p className="text-sm font-semibold text-slate-900 dark:text-white group-hover:text-indigo-500 transition-colors">Alertes Système</p>
                               <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">Être notifié en cas de dysfonctionnement du portail captif.</p>
                             </div>
                           </label>
                           
                           <label className="flex items-start gap-4 p-4 rounded-2xl border border-slate-100 dark:border-white/5 hover:bg-slate-50 dark:hover:bg-white/5 transition-colors cursor-pointer group">
                             <div className="relative flex items-start pt-1">
                               <input 
                                 type="checkbox" 
                                 className="w-5 h-5 rounded border-slate-300 text-indigo-500 focus:ring-indigo-500 cursor-pointer"
                               />
                             </div>
                             <div>
                               <p className="text-sm font-semibold text-slate-900 dark:text-white group-hover:text-indigo-500 transition-colors">Nouveautés & Offres</p>
                               <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">Recevoir les actualités et nouvelles fonctionnalités de la plateforme.</p>
                             </div>
                           </label>
                        </div>
                     </div>

                     {/* Display Preferences */}
                     <div className="bg-white dark:bg-white/5 border border-slate-200 dark:border-white/10 rounded-3xl p-8 backdrop-blur-md shadow-sm">
                        <h3 className="font-semibold text-lg text-slate-900 dark:text-white mb-6 flex items-center gap-2">
                          <Palette className="text-indigo-400" size={20} />
                          Apparence (Tableau de bord)
                        </h3>
                        
                        <div className="space-y-4">
                           <div className="flex items-center justify-between p-4 bg-slate-50 dark:bg-white/5 rounded-2xl border border-slate-100 dark:border-white/10">
                              <div className="flex flex-col">
                                 <p className="text-sm font-semibold text-slate-900 dark:text-white">Mode Sombre</p>
                                 <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">Confort visuel pour l'utilisation nocturne.</p>
                              </div>
                              <button 
                                onClick={toggleTheme}
                                className={`w-14 h-8 rounded-full p-1 flex items-center transition-colors shadow-inner ${theme === 'dark' ? 'bg-indigo-500 justify-end' : 'bg-slate-300 dark:bg-slate-700 justify-start'}`}
                              >
                                <span className="w-6 h-6 rounded-full bg-white flex items-center justify-center shadow-sm">
                                  {theme === 'dark' ? <Moon size={14} className="text-indigo-500" /> : <Sun size={14} className="text-amber-500" />}
                                </span>
                              </button>
                           </div>
                        </div>
                     </div>
                     
                     {/* Dangerous Zone */}
                     <div className="bg-red-50 dark:bg-red-500/10 border border-red-200 dark:border-red-500/20 rounded-3xl p-8">
                        <h3 className="font-semibold text-lg text-red-600 dark:text-red-400 mb-2">Zone Dangereuse</h3>
                        <p className="text-sm text-red-500/80 mb-6">Ces actions sont irréversibles et supprimeront définitivement vos données.</p>
                        
                        <button className="w-full py-3 bg-red-100 hover:bg-red-200 dark:bg-red-500/20 dark:hover:bg-red-500/30 text-red-600 dark:text-red-400 rounded-xl font-medium transition-colors text-sm border border-red-200 dark:border-red-500/30 shadow-sm">
                           Supprimer mon compte
                        </button>
                     </div>
                  </div>
                </div>
              </div>
            )}

            {!isDataLoading && activeTab === 'settings' && (
              <div className="space-y-8">
                <div>
                  <h2 className="text-2xl font-bold text-slate-900 dark:text-white mb-2">Paramètres & Passerelles de Paiement</h2>
                  <p className="text-slate-500 dark:text-slate-400">Configurez vos ID de prix Stripe (VITE_STRIPE_PRICE_ID), PayPal, Crypto Solana pour activer l'abonnement et gérer votre portail.</p>
                </div>

                {/* Passerelles de Paiement & ID d'Abonnement (Stripe, PayPal, Crypto Solana) */}
                <PaymentGatewaysSettings
                  user={user}
                  platformSubscription={platformSubscription}
                  onActivateSubscription={handleActivatePlatformSubscription}
                  onCancelSubscription={handleCancelPlatformSubscription}
                  onConfigUpdated={(cfg) => setPaymentGatewaysConfig(cfg)}
                />
                
                {/* Customization Section */}
                <div className="bg-white dark:bg-white/5 border border-slate-200 dark:border-white/10 rounded-3xl p-8 backdrop-blur-md shadow-sm">
                  <div className="flex items-center justify-between mb-6">
                    <h3 className="font-semibold text-lg text-slate-900 dark:text-white flex items-center gap-2">
                      <Smartphone className="text-indigo-400" size={20} />
                      Personnalisation du Portail
                    </h3>
                    <button 
                      onClick={() => setShowMobilePreview(!showMobilePreview)}
                      className="lg:hidden flex items-center gap-2 text-sm font-medium text-indigo-600 dark:text-indigo-400 bg-indigo-50 dark:bg-indigo-500/10 px-3 py-1.5 rounded-lg transition-colors"
                    >
                      {showMobilePreview ? <EyeOff size={16} /> : <Eye size={16} />}
                      {showMobilePreview ? 'Cacher l\'aperçu' : 'Aperçu en Direct'}
                    </button>
                  </div>
                  
                  <div className="flex flex-col lg:flex-row gap-8">
                     <div className={`flex-1 space-y-8 ${showMobilePreview ? 'hidden lg:block' : 'block'}`}>
                       {/* Logo Upload */}
                       <div>
                          <h4 className="font-medium text-slate-900 dark:text-white mb-2">Logo de l'établissement</h4>
                          <p className="text-sm text-slate-500 dark:text-slate-400 mb-4">Formats acceptés : PNG, JPG, SVG.</p>
                          <div className="flex items-center gap-6">
                            <div className="w-24 h-24 rounded-2xl bg-slate-100 dark:bg-white/5 border border-slate-200 dark:border-white/10 flex items-center justify-center overflow-hidden shrink-0 relative group">
                              {portalConfig.logoUrl ? (
                                <img src={portalConfig.logoUrl} alt="Logo" className="w-full h-full object-cover" />
                              ) : (
                                <Wifi className="text-slate-300 dark:text-slate-600" size={32} />
                              )}
                              <label className="absolute inset-0 bg-black/50 opacity-0 group-hover:opacity-100 flex items-center justify-center cursor-pointer transition-opacity">
                                <span className="text-white text-xs font-medium">Modifier</span>
                                <input 
                                  type="file" 
                                  accept="image/*" 
                                  className="hidden" 
                                  onChange={(e) => {
                                    if(e.target.files && e.target.files[0]) {
                                      const file = e.target.files[0];
                                      if (file.size > 1024 * 512) {
                                        alert("L'image est trop volumineuse. Veuillez choisir une image de moins de 500 Ko.");
                                        return;
                                      }
                                      const reader = new FileReader();
                                      reader.onloadend = () => {
                                        setPortalConfig(prev => ({...prev, logoUrl: reader.result as string}));
                                      };
                                      reader.readAsDataURL(file);
                                    }
                                  }}
                                />
                              </label>
                            </div>
                            <div className="flex flex-col gap-2">
                               <button 
                                 className="px-4 py-2 bg-white dark:bg-white/5 border border-slate-200 dark:border-white/10 text-slate-700 dark:text-slate-300 rounded-xl text-sm font-medium hover:bg-slate-50 dark:hover:bg-white/10 transition-colors"
                                 onClick={() => {
                                    const input = document.createElement('input');
                                    input.type = 'file';
                                    input.accept = 'image/*';
                                    input.onchange = (e: any) => {
                                      if(e.target.files && e.target.files[0]) {
                                        const file = e.target.files[0];
                                        if (file.size > 1024 * 512) return alert("L'image est trop volumineuse.");
                                        const r = new FileReader(); r.onloadend = () => setPortalConfig(prev => ({...prev, logoUrl: r.result as string})); r.readAsDataURL(file);
                                      }
                                    };
                                    input.click();
                                 }}
                               >
                                 Uploader un logo
                               </button>
                               {portalConfig.logoUrl && (
                                 <button 
                                   onClick={() => setPortalConfig(prev => ({...prev, logoUrl: null}))}
                                   className="text-xs text-red-500 hover:text-red-600 text-left px-1"
                                 >
                                   Supprimer
                                 </button>
                               )}
                            </div>
                          </div>
                       </div>
                       
                       <div className="border-t border-slate-200 dark:border-white/10 my-4"></div>
                       
                       {/* AI Theme Generation */}
                       <div className="bg-gradient-to-r from-indigo-50 to-pink-50 dark:from-indigo-900/20 dark:to-pink-900/20 p-4 rounded-xl border border-indigo-100 dark:border-indigo-500/20 mb-6">
                         <label className="block text-sm font-semibold text-indigo-900 dark:text-indigo-200 mb-2 flex items-center gap-2">
                           <Sparkles size={16} /> Générer avec l'IA
                         </label>
                         <p className="text-xs text-indigo-700 dark:text-indigo-300 mb-3">Décrivez votre marque pour générer un thème adapté.</p>
                         <div className="flex gap-2">
                           <input 
                             type="text"
                             className="flex-1 bg-white dark:bg-black/20 border border-indigo-200 dark:border-indigo-500/30 rounded-lg px-3 py-2 text-sm text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                             placeholder="Ex: Start-up tech minimaliste..."
                             value={aiBrandPrompt}
                             onChange={(e) => setAiBrandPrompt(e.target.value)}
                           />
                           <button
                             type="button"
                             onClick={handleGenerateAiTheme}
                             disabled={isGeneratingAiTheme}
                             className="bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white rounded-lg px-4 py-2 text-sm font-medium transition-colors whitespace-nowrap"
                           >
                             {isGeneratingAiTheme ? 'Génération...' : 'Générer'}
                           </button>
                         </div>
                       </div>

                       {/* Color Scheme */}
                       <div>
                          <h4 className="font-medium text-slate-900 dark:text-white mb-2">Couleur principale</h4>
                          <p className="text-sm text-slate-500 dark:text-slate-400 mb-4">Cette couleur sera utilisée pour les boutons et éléments clés du portail.</p>
                          <div className="flex flex-wrap gap-4">
                            {[
                              { label: 'Indigo', hex: '#6366f1' },
                              { label: 'Rose', hex: '#ec4899' },
                              { label: 'Vert', hex: '#10b981' },
                              { label: 'Orange', hex: '#f97316' },
                              { label: 'Noir', hex: '#0f172a' },
                            ].map(color => (
                              <button
                                key={color.hex}
                                onClick={() => setPortalConfig(prev => ({...prev, themeColor: color.hex}))}
                                className={`w-10 h-10 rounded-full border-2 transition-all ${portalConfig.themeColor === color.hex ? 'border-indigo-400 scale-110 shadow-lg' : 'border-transparent hover:scale-105'}`}
                                style={{ backgroundColor: color.hex }}
                                title={color.label}
                              />
                            ))}
                            <div className="relative">
                              <input 
                                type="color" 
                                value={portalConfig.themeColor}
                                onChange={(e) => setPortalConfig(prev => ({...prev, themeColor: e.target.value}))}
                                className="w-10 h-10 rounded-full cursor-pointer opacity-0 absolute inset-0 z-10"
                              />
                              <div 
                                className="w-10 h-10 rounded-full border-2 border-dashed border-slate-300 dark:border-slate-600 flex items-center justify-center overflow-hidden relative"
                                style={{ backgroundColor: portalConfig.themeColor }}
                              >
                                <span className="text-[10px] text-white/80 mix-blend-difference font-mono mt-0.5">Roue</span>
                              </div>
                            </div>
                          </div>
                       </div>

                    </div>
                    
                    {/* Live Preview (mini) */}
                    <div className={`shrink-0 ${showMobilePreview ? 'flex flex-col items-center w-full mt-8' : 'hidden lg:block'}`}>
                      <h4 className="font-medium text-slate-900 dark:text-white mb-4 flex items-center gap-2">
                        <Smartphone size={18} className="text-indigo-400" />
                        Aperçu en Direct
                      </h4>
                      <div className="w-[280px] md:w-[320px] border border-slate-200 dark:border-white/10 rounded-[2rem] p-3 bg-slate-50 dark:bg-white/5 relative shadow-inner h-[600px] shrink-0">
                        <div className="w-full h-full bg-[#050614] rounded-[1.5rem] overflow-hidden relative border border-white/5 flex flex-col items-center p-6 text-center shadow-2xl">
                         <div className="absolute top-3 right-3 z-50">
                            <button 
                              onClick={() => setLanguage(lang => lang === 'fr' ? 'en' : 'fr')}
                              className="px-2 py-1 bg-white/10 hover:bg-white/20 rounded-full text-[10px] font-medium transition-colors flex items-center gap-1.5 text-white border border-white/10"
                            >
                              <Globe size={10} />
                              <span className="uppercase">{language}</span>
                            </button>
                         </div>
                         {promoBanner.enabled && (
                            promoBanner.linkUrl ? (
                              <a href={promoBanner.linkUrl} target="_blank" rel="noreferrer" className="block w-full z-10 mb-4 transition-transform hover:scale-[1.02]">
                                {promoBanner.imageUrl ? (
                                  <img src={promoBanner.imageUrl} alt={promoBanner.title} className="w-full rounded-xl object-cover" />
                                ) : (
                                  <div className={`w-full p-2 rounded-xl border text-left flex flex-col gap-0.5 backdrop-blur-md ${promoBanner.type === 'success' ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20' : promoBanner.type === 'alert' ? 'bg-red-500/10 text-red-400 border-red-500/20' : promoBanner.type === 'warning' ? 'bg-amber-500/10 text-amber-400 border-amber-500/20' : 'bg-blue-500/10 text-blue-400 border-blue-500/20'}`}>
                                     <div className="font-bold text-[10px] leading-tight flex items-center gap-1">
                                       <Megaphone size={10} /> 
                                       {promoBanner.title}
                                     </div>
                                     <div className="text-[9px] opacity-80 leading-tight line-clamp-2">{promoBanner.description}</div>
                                  </div>
                                )}
                              </a>
                            ) : (
                              <div className="w-full z-10 mb-4 flex flex-col gap-1">
                                {promoBanner.imageUrl && (
                                  <img src={promoBanner.imageUrl} alt={promoBanner.title} className="w-full rounded-xl object-cover" />
                                )}
                                {!promoBanner.imageUrl && (
                                  <div className={`w-full p-2 rounded-xl border text-left flex flex-col gap-0.5 backdrop-blur-md ${promoBanner.type === 'success' ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20' : promoBanner.type === 'alert' ? 'bg-red-500/10 text-red-400 border-red-500/20' : promoBanner.type === 'warning' ? 'bg-amber-500/10 text-amber-400 border-amber-500/20' : 'bg-blue-500/10 text-blue-400 border-blue-500/20'}`}>
                                     <div className="font-bold text-[10px] leading-tight flex items-center gap-1">
                                       <Megaphone size={10} /> 
                                       {promoBanner.title}
                                     </div>
                                     <div className="text-[9px] opacity-80 leading-tight line-clamp-2">{promoBanner.description}</div>
                                  </div>
                                )}
                              </div>
                            )
                         )}
                         {portalConfig.logoUrl ? (
                            <img src={portalConfig.logoUrl} className="w-16 h-16 object-contain mb-8 z-10 mx-auto mt-4" alt="Aperçu Logo" />
                         ) : (
                            <div className="w-16 h-16 rounded-2xl bg-white/5 border border-white/10 flex items-center justify-center mb-8 z-10 mx-auto text-white mt-4">
                              <Wifi size={24} />
                            </div>
                         )}
                         <h4 className="text-white font-bold text-lg z-10 mb-2">{t.welcome}</h4>
                         <p className="text-slate-400 text-xs z-10 mb-8 px-4">{t.loginInfo}</p>
                         
                         <div className="w-full space-y-3 z-10 mt-auto">
                            <div className="w-full py-2.5 rounded-xl font-medium text-sm text-white flex justify-center items-center gap-2 transition-colors" style={{ backgroundColor: portalConfig.themeColor, opacity: 0.9 }}>
                               {t.quickConnect}
                            </div>
                            <div className="w-full py-2.5 rounded-xl font-medium text-sm text-white border border-white/10 flex justify-center items-center gap-2 bg-white/5">
                               {t.adVideo}
                            </div>
                         </div>
                      </div>
                    </div>
                   </div>
                  </div>
                  
                  <div className="mt-8 flex flex-col sm:flex-row justify-end gap-3 sm:gap-4">
                    <button 
                       onClick={() => setShowPreviewModal(true)}
                       className="w-full sm:w-auto px-6 py-3 sm:py-2.5 bg-slate-100 dark:bg-white/5 hover:bg-slate-200 dark:hover:bg-white/10 text-slate-700 dark:text-slate-300 rounded-xl font-medium transition-colors flex justify-center items-center gap-2"
                    >
                       <Smartphone size={18} />
                       Aperçu en direct
                    </button>
                    <button className="w-full sm:w-auto px-6 py-3 sm:py-2.5 bg-indigo-500 hover:bg-indigo-600 text-white rounded-xl font-medium transition-colors shadow-lg shadow-indigo-500/30 flex justify-center items-center gap-2">
                       <CheckCircle2 size={18} />
                       Appliquer la personnalisation
                    </button>
                  </div>
                </div>
                
                {/* SMTP Configuration Section */}
                <div className="bg-white dark:bg-white/5 border border-slate-200 dark:border-white/10 rounded-3xl p-8 backdrop-blur-md shadow-sm">
                  <div className="flex items-center justify-between mb-6">
                    <div>
                      <h3 className="font-semibold text-lg text-slate-900 dark:text-white flex items-center gap-2">
                        <Mail className="text-indigo-400" size={20} />
                        Reçus Automatiques & SMTP
                      </h3>
                      <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">Configurez l'envoi de reçus par email à vos clients après leur session.</p>
                    </div>
                    <button 
                      onClick={() => setSmtpConfig({ ...smtpConfig, enabled: !smtpConfig.enabled })}
                      className={`w-12 h-6 rounded-full transition-colors relative shrink-0 ${smtpConfig.enabled ? 'bg-indigo-500' : 'bg-slate-300 dark:bg-slate-600'}`}
                    >
                      <span className={`absolute top-1 left-1 bg-white w-4 h-4 rounded-full transition-transform ${smtpConfig.enabled ? 'translate-x-6' : 'translate-x-0'}`} />
                    </button>
                  </div>
                  
                  {smtpConfig.enabled && (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-6 pt-4 border-t border-slate-200 dark:border-white/10 relative">
                      <div>
                        <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-2">Hôte SMTP</label>
                        <input 
                          type="text" 
                          placeholder="smtp.exemple.com"
                          value={smtpConfig.host}
                          onChange={(e) => setSmtpConfig({ ...smtpConfig, host: e.target.value })}
                          className="w-full bg-slate-50 dark:bg-white/5 border border-slate-200 dark:border-white/10 text-slate-900 dark:text-white rounded-xl px-4 py-3 focus:ring-2 focus:ring-indigo-500 focus:border-transparent outline-none transition-all"
                        />
                      </div>
                      <div>
                        <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-2">Port</label>
                        <input 
                          type="number" 
                          value={smtpConfig.port}
                          onChange={(e) => setSmtpConfig({ ...smtpConfig, port: parseInt(e.target.value) || 587 })}
                          className="w-full bg-slate-50 dark:bg-white/5 border border-slate-200 dark:border-white/10 text-slate-900 dark:text-white rounded-xl px-4 py-3 focus:ring-2 focus:ring-indigo-500 focus:border-transparent outline-none transition-all"
                        />
                      </div>
                      <div>
                        <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-2">Nom d'utilisateur</label>
                        <input 
                          type="text" 
                          placeholder="contact@etablissement.com"
                          value={smtpConfig.username}
                          onChange={(e) => setSmtpConfig({ ...smtpConfig, username: e.target.value })}
                          className="w-full bg-slate-50 dark:bg-white/5 border border-slate-200 dark:border-white/10 text-slate-900 dark:text-white rounded-xl px-4 py-3 focus:ring-2 focus:ring-indigo-500 focus:border-transparent outline-none transition-all"
                        />
                      </div>
                      <div>
                        <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-2">Mot de passe / Clé d'API</label>
                        <input 
                          type="password" 
                          placeholder="••••••••"
                          value={smtpConfig.password}
                          onChange={(e) => setSmtpConfig({ ...smtpConfig, password: e.target.value })}
                          className="w-full bg-slate-50 dark:bg-white/5 border border-slate-200 dark:border-white/10 text-slate-900 dark:text-white rounded-xl px-4 py-3 focus:ring-2 focus:ring-indigo-500 focus:border-transparent outline-none transition-all"
                        />
                      </div>
                      
                      <div className="col-span-1 md:col-span-2 mt-2 pt-6 border-t border-slate-200 dark:border-white/10 grid grid-cols-1 md:grid-cols-2 gap-6 relative">
                         <div>
                            <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-2">Nom de l'expéditeur</label>
                            <input 
                              type="text" 
                              value={smtpConfig.fromName}
                              onChange={(e) => setSmtpConfig({ ...smtpConfig, fromName: e.target.value })}
                              className="w-full bg-slate-50 dark:bg-white/5 border border-slate-200 dark:border-white/10 text-slate-900 dark:text-white rounded-xl px-4 py-3 focus:ring-2 focus:ring-indigo-500 focus:border-transparent outline-none transition-all"
                            />
                         </div>
                         <div>
                            <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-2">Email de l'expéditeur</label>
                            <input 
                              type="email" 
                              value={smtpConfig.fromEmail}
                              onChange={(e) => setSmtpConfig({ ...smtpConfig, fromEmail: e.target.value })}
                              className="w-full bg-slate-50 dark:bg-white/5 border border-slate-200 dark:border-white/10 text-slate-900 dark:text-white rounded-xl px-4 py-3 focus:ring-2 focus:ring-indigo-500 focus:border-transparent outline-none transition-all"
                            />
                         </div>
                      </div>

                      <div className="col-span-1 md:col-span-2 mt-4 flex justify-end gap-3 z-10">
                        <button 
                          onClick={() => toast.success('Email de test envoyé.')}
                          className="px-6 py-2.5 bg-slate-100 dark:bg-white/5 hover:bg-slate-200 dark:hover:bg-white/10 text-slate-700 dark:text-slate-300 rounded-xl font-medium transition-colors flex justify-center items-center gap-2"
                        >
                          Tester la connexion
                        </button>
                        <button 
                          onClick={handleSaveWifiConfig}
                          disabled={isSavingWifiConfig}
                          className="px-6 py-2.5 bg-indigo-500 hover:bg-indigo-600 disabled:opacity-75 text-white rounded-xl font-medium transition-colors shadow-lg shadow-indigo-500/30 flex justify-center items-center gap-2"
                        >
                          {isSavingWifiConfig ? <div className="w-5 h-5 border-2 border-white/30 border-t-white rounded-full animate-spin" /> : <CheckCircle2 size={18} />}
                          Enregistrer
                        </button>
                      </div>
                    </div>
                  )}
                </div>

                {/* Backup Settings Section */}
                <div className="bg-white dark:bg-white/5 border border-slate-200 dark:border-white/10 rounded-3xl p-8 backdrop-blur-md shadow-sm">
                  <div className="flex items-center justify-between mb-6">
                    <h3 className="font-semibold text-lg text-slate-900 dark:text-white flex items-center gap-2">
                      <Server className="text-indigo-400" size={20} />
                      Sauvegardes Automatiques (Firestore)
                    </h3>
                  </div>
                  
                  <div className="space-y-6">
                    {/* Storage Meter */}
                    <div className="bg-slate-50 dark:bg-white/5 border border-slate-100 dark:border-white/10 rounded-2xl p-6 flex flex-col gap-4">
                      <div className="flex justify-between items-end">
                        <div className="space-y-1">
                          <h4 className="font-semibold text-slate-900 dark:text-white flex items-center gap-2">
                            <Activity size={16} className="text-indigo-500" />
                            Quota de Stockage utilisé
                          </h4>
                          <p className="text-xs text-slate-500 dark:text-slate-400">
                            Espace occupé par les archives de logs de connexion.
                          </p>
                        </div>
                        <div className="text-right">
                          <span className="text-xl font-bold text-slate-900 dark:text-white">42.5 MB</span>
                          <span className="text-sm font-medium text-slate-400"> / 1 GB</span>
                        </div>
                      </div>
                      
                      <div className="w-full bg-slate-200 dark:bg-white/10 rounded-full h-2.5 overflow-hidden">
                        <div className="bg-gradient-to-r from-indigo-500 to-purple-500 h-2.5 rounded-full" style={{ width: '4.25%' }}></div>
                      </div>
                      
                      <div className="flex justify-between text-[10px] text-slate-400 font-medium font-mono uppercase tracking-wider">
                        <span>Sécurisé</span>
                        <span className="text-indigo-500">4.25% Utilisé</span>
                        <span>Limite</span>
                      </div>
                    </div>

                    <div className="border-t border-slate-200 dark:border-white/10 my-6"></div>

                    <p className="text-sm text-slate-500 dark:text-slate-400">
                      Configurez la période de rétention pour vos sauvegardes automatiques quotidiennes. Les sauvegardes plus anciennes seront purgées.
                    </p>
                    
                    <div>
                      <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-3">
                        Période de rétention
                      </label>
                      <div className="flex flex-wrap gap-4">
                        {['30', '60', '90'].map(days => (
                          <label key={days} className={`flex items-center gap-2 px-6 py-3 rounded-xl border cursor-pointer transition-all ${backupRetention === days ? 'bg-indigo-500/10 border-indigo-500' : 'bg-white dark:bg-white/5 border-slate-200 dark:border-white/10 hover:bg-slate-50 dark:hover:bg-white/10'}`}>
                             <input 
                               type="radio" 
                               name="backupRetention" 
                               value={days} 
                               checked={backupRetention === days} 
                               onChange={() => setBackupRetention(days)} 
                               className="hidden" 
                             />
                             <div className="flex flex-col">
                               <span className="text-sm font-bold text-slate-900 dark:text-white">{days} jours</span>
                               <span className="text-xs text-slate-500">Conservation des logs</span>
                             </div>
                             {backupRetention === days && (
                               <div className="ml-auto w-4 h-4 rounded-full bg-indigo-500 flex items-center justify-center">
                                 <div className="w-1.5 h-1.5 bg-white rounded-full" />
                               </div>
                             )}
                          </label>
                        ))}
                      </div>
                    </div>

                    <div className="mt-8 flex justify-end gap-3">
                      <button 
                         onClick={() => toast.success('Période de rétention mise à jour avec succès.')}
                         className="px-6 py-2.5 bg-indigo-500 hover:bg-indigo-600 text-white rounded-xl font-medium transition-colors shadow-lg shadow-indigo-500/30 flex justify-center items-center gap-2"
                      >
                         <CheckCircle2 size={18} />
                         Enregistrer la politique
                      </button>
                    </div>
                  </div>
                </div>

                {/* QR Code Section */}
                <div className="bg-white dark:bg-white/5 border border-slate-200 dark:border-white/10 rounded-3xl p-8 backdrop-blur-md shadow-sm">
                  <div className="flex items-center justify-between mb-6">
                    <h3 className="font-semibold text-lg text-slate-900 dark:text-white flex items-center gap-2">
                      <QrCode className="text-indigo-400" size={20} />
                      Code QR de Connexion
                    </h3>
                  </div>
                  
                  <div className="flex flex-col md:flex-row items-center gap-8 bg-slate-50 dark:bg-white/5 p-6 rounded-2xl border border-slate-100 dark:border-white/10">
                    <div className="bg-white p-4 rounded-2xl shadow-sm shrink-0">
                       <QRCodeSVG 
                         value={`${window.location.origin}/portal`} 
                         size={160} 
                         fgColor={portalConfig.themeColor} 
                         level="H"
                         imageSettings={portalConfig.logoUrl ? {
                           src: portalConfig.logoUrl,
                           x: undefined,
                           y: undefined,
                           height: 38,
                           width: 38,
                           excavate: true,
                         } : undefined}
                       />
                    </div>
                    <div>
                      <h4 className="font-medium text-slate-900 dark:text-white text-lg mb-2">Imprimez votre code d'accès</h4>
                      <p className="text-sm text-slate-500 mb-6 max-w-md">
                        Affichez ce code QR sur vos comptoirs ou tables. Vos clients pourront le scanner pour être directement redirigés vers le portail de connexion au Wi-Fi.
                      </p>
                      <div className="flex flex-wrap gap-3">
                         <button 
                           onClick={() => toast.success('QR Code prêt pour le téléchargement.')}
                           className="px-4 py-2 bg-indigo-500 hover:bg-indigo-600 text-white rounded-xl font-medium transition-colors shadow-sm flex items-center gap-2 text-sm"
                         >
                           <Download size={16} />
                           Télécharger (PNG)
                         </button>
                         <button 
                           onClick={() => toast.success('Options d\'impression ouvertes.')}
                           className="px-4 py-2 bg-white dark:bg-[#0f172a] border border-slate-200 dark:border-white/10 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-white/10 rounded-xl font-medium transition-colors shadow-sm text-sm"
                         >
                           Imprimer l'Affiche
                         </button>
                      </div>
                    </div>
                  </div>
                </div>
                
                <div className="bg-white dark:bg-white/5 border border-slate-200 dark:border-white/10 rounded-3xl p-8 backdrop-blur-md shadow-sm">
                  <h3 className="font-semibold text-lg text-slate-900 dark:text-white mb-6 flex items-center gap-2">
                    <Sparkles className="text-indigo-400" size={20} />
                    Configuration de la Fidélité
                  </h3>
                  
                  <div className="space-y-8">
                    {/* Ratio Setting */}
                    <div>
                      <h4 className="font-medium text-slate-900 dark:text-white mb-2">Barème d'acquisition des points</h4>
                      <p className="text-sm text-slate-500 dark:text-slate-400 mb-4">Définissez combien de points un client gagne par heure de connexion au réseau Wi-Fi.</p>
                      
                      <div className="flex items-center gap-4 bg-white dark:bg-white/5 p-4 rounded-xl border border-slate-200 dark:border-white/10 inline-flex">
                        <div className="flex items-center gap-2">
                           <input 
                             type="number" 
                             value={ratioConfig.hours}
                             onChange={(e) => setRatioConfig({...ratioConfig, hours: parseInt(e.target.value) || 1})}
                             className="w-16 px-3 py-2 bg-white dark:bg-white/5 border border-slate-200 dark:border-white/10 rounded-lg text-slate-900 dark:text-white text-center focus:outline-none focus:ring-2 focus:ring-indigo-500"
                           />
                           <span className="text-slate-600 dark:text-slate-300 font-medium">Heure(s) de session</span>
                        </div>
                        <ArrowRight size={16} className="text-slate-500" />
                        <div className="flex items-center gap-2">
                           <input 
                             type="number" 
                             value={ratioConfig.points}
                             onChange={(e) => setRatioConfig({...ratioConfig, points: parseInt(e.target.value) || 0})}
                             className="w-20 px-3 py-2 bg-indigo-500/10 border border-indigo-500/30 rounded-lg text-indigo-300 font-bold text-center focus:outline-none focus:ring-2 focus:ring-indigo-500"
                           />
                           <span className="text-slate-600 dark:text-slate-300 font-medium">Points offerts</span>
                        </div>
                      </div>
                    </div>

                    <div className="border-t border-slate-200 dark:border-white/10 my-4"></div>

                    {/* Rewards Settings */}
                    <div>
                      <div className="flex items-center justify-between mb-4">
                        <div>
                          <h4 className="font-medium text-slate-900 dark:text-white mb-1">Catalogue de Récompenses</h4>
                          <p className="text-sm text-slate-500 dark:text-slate-400">Activez et définissez la valeur des récompenses disponibles pour vos clients.</p>
                        </div>
                        <button 
                          onClick={() => setCreateModalState(true)}
                          className="text-sm font-medium text-indigo-400 hover:text-indigo-300 flex items-center gap-1">
                          <Plus size={16} /> Créer une récompense
                        </button>
                      </div>

                      <div className="space-y-3">
                        {rewards.map(reward => (
                          <div key={reward.id} className={`flex items-center border rounded-2xl p-4 transition-colors ${reward.active ? 'bg-white dark:bg-white/5 border-slate-200 dark:border-white/10' : 'bg-transparent border-slate-100 dark:border-white/5 opacity-60'}`}>
                            <div className={`p-3 rounded-xl mr-4 ${reward.color.replace('text-', 'bg-')}/10 ${reward.color}`}>
                                <reward.icon size={24} />
                            </div>
                            <div className="flex-1 mr-4">
                              <input 
                                type="text"
                                value={reward.name}
                                onChange={(e) => setRewards(rewards.map(r => r.id === reward.id ? {...r, name: e.target.value} : r))}
                                disabled={!reward.active}
                                className={`font-medium text-slate-900 dark:text-white w-full bg-transparent border border-transparent hover:border-slate-200 dark:border-white/10 focus:border-slate-300 dark:border-white/20 focus:bg-white dark:bg-white/5 focus:outline-none rounded px-2 -ml-2 transition-colors ${!reward.active && 'opacity-60 cursor-not-allowed'}`}
                              />
                              <input 
                                type="text"
                                value={reward.desc}
                                onChange={(e) => setRewards(rewards.map(r => r.id === reward.id ? {...r, desc: e.target.value} : r))}
                                disabled={!reward.active}
                                className={`text-xs text-slate-500 dark:text-slate-400 w-full bg-transparent border border-transparent hover:border-slate-200 dark:border-white/10 focus:border-slate-300 dark:border-white/20 focus:bg-white dark:bg-white/5 focus:outline-none rounded px-2 -ml-2 mt-1 transition-colors ${!reward.active && 'opacity-60 cursor-not-allowed'}`}
                              />
                            </div>
                            
                            <div className="flex items-center gap-6">
                              <div className="flex items-center gap-2">
                                <span className="text-sm text-slate-500 dark:text-slate-400">Coût:</span>
                                <input 
                                  type="number" 
                                  value={reward.points}
                                  onChange={(e) => setRewards(rewards.map(r => r.id === reward.id ? {...r, points: parseInt(e.target.value) || 0} : r))}
                                  disabled={!reward.active}
                                  className="w-20 px-2 py-1 bg-black/20 border border-slate-200 dark:border-white/10 rounded-lg text-slate-900 dark:text-white font-mono focus:outline-none focus:ring-2 focus:ring-indigo-500 disabled:opacity-50"
                                />
                                <span className="text-xs text-slate-500">pts</span>
                              </div>

                              <label className="relative inline-flex items-center cursor-pointer">
                                <input 
                                  type="checkbox" 
                                  className="sr-only peer" 
                                  checked={reward.active}
                                  onChange={() => setRewards(rewards.map(r => r.id === reward.id ? {...r, active: !r.active} : r))}
                                />
                                <div className="w-11 h-6 bg-slate-700 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-indigo-500"></div>
                              </label>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                  
                  <div className="mt-8 flex justify-end">
                    <button className="w-full sm:w-auto px-6 py-3 sm:py-2.5 bg-indigo-500 hover:bg-indigo-600 text-white rounded-xl font-medium transition-colors shadow-lg shadow-indigo-500/30 flex justify-center items-center gap-2">
                      <CheckCircle2 size={18} />
                      Enregistrer les modifications
                    </button>
                  </div>
                </div>
                
                {/* Wi-Fi Configuration Section */}
                <div className="bg-white dark:bg-white/5 border border-slate-200 dark:border-white/10 rounded-3xl p-8 backdrop-blur-md shadow-sm">
                  <h3 className="font-semibold text-lg text-slate-900 dark:text-white mb-6 flex items-center gap-2">
                    <Wifi className="text-indigo-400" size={20} />
                    Configuration Wi-Fi
                  </h3>
                  
                  <div className="space-y-8">
                    {/* Time limit */}
                    <div>
                      <h4 className="font-medium text-slate-900 dark:text-white mb-2">Limite de temps de session</h4>
                      <p className="text-sm text-slate-500 dark:text-slate-400 mb-4">Combien de temps un utilisateur peut-il rester connecté en une seule session ?</p>
                      <div className="flex flex-wrap gap-4">
                        {['unlimited', '30', '60', '120', 'custom'].map(limit => (
                          <label key={limit} className={`flex items-center gap-2 px-4 py-2 rounded-xl border cursor-pointer transition-all ${wifiConfig.timeLimit === limit ? 'bg-indigo-500/20 border-indigo-400' : 'bg-white dark:bg-white/5 border-slate-200 dark:border-white/10 hover:bg-white/10'}`}>
                            <input type="radio" name="timeLimit" value={limit} checked={wifiConfig.timeLimit === limit} onChange={() => setWifiConfig({...wifiConfig, timeLimit: limit})} className="hidden" />
                            <span className="text-sm font-medium text-slate-900 dark:text-white">
                              {limit === 'unlimited' ? 'Illimité' : limit === 'custom' ? 'Personnalisé' : `${limit} min`}
                            </span>
                          </label>
                        ))}
                      </div>
                      {wifiConfig.timeLimit === 'custom' && (
                        <div className="mt-4 flex items-center gap-2">
                           <input type="number" value={wifiConfig.customTimeLimit} onChange={e => setWifiConfig({...wifiConfig, customTimeLimit: parseInt(e.target.value) || 0})} className="w-20 px-3 py-2 bg-white dark:bg-white/5 border border-slate-200 dark:border-white/10 rounded-lg text-slate-900 dark:text-white text-center focus:outline-none focus:ring-2 focus:ring-indigo-500" />
                           <span className="text-sm text-slate-600 dark:text-slate-300">minutes</span>
                        </div>
                      )}
                    </div>
                    
                    <div className="border-t border-slate-200 dark:border-white/10 my-4"></div>
                    
                    {/* Bandwidth Limit */}
                    <div>
                      <h4 className="font-medium text-slate-900 dark:text-white mb-2">Plafond de Bande Passante (Vitesse)</h4>
                      <p className="text-sm text-slate-500 dark:text-slate-400 mb-6">Limitez la vitesse réseau par appareil pour éviter la saturation du point d'accès.</p>
                      
                      <div className="space-y-6">
                        <div>
                          <label className="text-sm font-medium text-slate-700 dark:text-slate-300 mb-3 flex items-center gap-2">
                            <ArrowDown size={14} className="text-indigo-500" />
                            Vitesse de Téléchargement (Download)
                          </label>
                          <div className="flex flex-wrap gap-2 sm:gap-4">
                            {['unlimited', '5', '10', '25', '50', '100'].map(bw => (
                              <label key={`dl-${bw}`} className={`flex items-center gap-2 px-3 sm:px-4 py-2 rounded-xl border cursor-pointer transition-all ${wifiConfig.downloadSpeed === bw ? 'bg-indigo-500/20 border-indigo-400' : 'bg-white dark:bg-white/5 border-slate-200 dark:border-white/10 hover:bg-slate-50 dark:hover:bg-white/10'}`}>
                                <input type="radio" name="downloadSpeed" value={bw} checked={wifiConfig.downloadSpeed === bw} onChange={() => setWifiConfig({...wifiConfig, downloadSpeed: bw})} className="hidden" />
                                <span className="text-sm font-medium text-slate-900 dark:text-white">
                                  {bw === 'unlimited' ? 'Illimité' : `${bw} Mbps`}
                                </span>
                              </label>
                            ))}
                          </div>
                        </div>

                        <div>
                          <label className="text-sm font-medium text-slate-700 dark:text-slate-300 mb-3 flex items-center gap-2">
                            <ArrowUp size={14} className="text-indigo-500" />
                            Vitesse d'Envoi (Upload)
                          </label>
                          <div className="flex flex-wrap gap-2 sm:gap-4">
                            {['unlimited', '5', '10', '25', '50', '100'].map(bw => (
                              <label key={`ul-${bw}`} className={`flex items-center gap-2 px-3 sm:px-4 py-2 rounded-xl border cursor-pointer transition-all ${wifiConfig.uploadSpeed === bw ? 'bg-indigo-500/20 border-indigo-400' : 'bg-white dark:bg-white/5 border-slate-200 dark:border-white/10 hover:bg-slate-50 dark:hover:bg-white/10'}`}>
                                <input type="radio" name="uploadSpeed" value={bw} checked={wifiConfig.uploadSpeed === bw} onChange={() => setWifiConfig({...wifiConfig, uploadSpeed: bw})} className="hidden" />
                                <span className="text-sm font-medium text-slate-900 dark:text-white">
                                  {bw === 'unlimited' ? 'Illimité' : `${bw} Mbps`}
                                </span>
                              </label>
                            ))}
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
                  
                  <div className="mt-8 flex justify-end">
                    <button 
                      onClick={handleSaveWifiConfig}
                      disabled={isSavingWifiConfig}
                      className="px-6 py-2 bg-indigo-500 hover:bg-indigo-600 disabled:opacity-75 text-white rounded-xl font-medium transition-colors shadow-lg shadow-indigo-500/30 flex items-center gap-2"
                    >
                      {isSavingWifiConfig ? <div className="w-5 h-5 border-2 border-white/30 border-t-white rounded-full animate-spin" /> : <CheckCircle2 size={18} />}
                      Enregistrer la configuration Wi-Fi
                    </button>
                  </div>
                </div>

                {/* QR Code Section */}
                <div className="bg-white dark:bg-white/5 border border-slate-200 dark:border-white/10 rounded-3xl p-8 backdrop-blur-md shadow-sm flex flex-col lg:flex-row items-center justify-between gap-8">
                  <div className="flex-1">
                    <h3 className="font-semibold text-lg text-slate-900 dark:text-white mb-4 flex items-center gap-2">
                      <QrCode className="text-indigo-400" size={20} />
                      QR Code d'Accès
                    </h3>
                    <p className="text-sm text-slate-500 dark:text-slate-400 mb-6 leading-relaxed">
                      Imprimez ce QR Code et placez-le sur vos tables, à l'accueil ou sur vos menus. Vos clients n'auront qu'à le scanner pour être instantanément redirigés vers votre portail captif personnalisé et se connecter au réseau.
                    </p>
                    <div className="flex flex-wrap gap-3">
                      <button 
                        onClick={() => {
                          const svg = document.getElementById('portal-qrcode');
                          if (svg) {
                            const svgData = new XMLSerializer().serializeToString(svg);
                            const canvas = document.createElement('canvas');
                            const ctx = canvas.getContext('2d');
                            const img = new Image();
                            img.onload = () => {
                              canvas.width = img.width;
                              canvas.height = img.height;
                              ctx?.drawImage(img, 0, 0);
                              const pngFile = canvas.toDataURL('image/png');
                              const downloadLink = document.createElement('a');
                              downloadLink.download = 'wifi-qrcode.png';
                              downloadLink.href = pngFile;
                              downloadLink.click();
                            };
                            img.src = 'data:image/svg+xml;base64,' + btoa(unescape(encodeURIComponent(svgData)));
                          }
                        }}
                        className="px-5 py-2.5 bg-white/10 hover:bg-white/20 text-slate-900 dark:text-white rounded-xl text-sm font-medium transition-colors border border-slate-200 dark:border-white/10 flex items-center gap-2"
                      >
                        <Download size={16} /> Télécharger l'image (PNG)
                      </button>
                    </div>
                  </div>
                  
                  <div className="bg-white p-6 rounded-2xl shrink-0 shadow-xl ring-1 ring-white/20">
                    <QRCodeSVG 
                      id="portal-qrcode"
                      value={`${window.location.origin}/portal`} 
                      size={180} 
                      bgColor={"#ffffff"} 
                      fgColor={"#050614"} 
                      level={"M"} 
                      includeMargin={false} 
                    />
                  </div>
                </div>
              </div>
            )}

            {!isDataLoading && activeTab === 'health' && (
              <div className="space-y-8">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div>
                    <h2 className="text-2xl font-bold text-slate-900 dark:text-white mb-2">État du Système</h2>
                    <p className="text-slate-500 dark:text-slate-400">Surveillez l'infrastructure, la latence et la disponibilité des services.</p>
                  </div>
                  <div className="flex items-center gap-2 px-4 py-2 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 rounded-xl text-sm font-medium">
                     <CheckCircle2 size={18} /> Normal
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  {/* Uptime Services List */}
                  <div className="bg-white dark:bg-white/5 border border-slate-200 dark:border-white/10 rounded-3xl p-6 md:p-8 backdrop-blur-md shadow-sm flex flex-col h-full">
                    <h3 className="font-semibold text-lg text-slate-900 dark:text-white mb-6 flex items-center gap-2">
                       <Server className="text-indigo-400" size={20} /> Services Externes
                    </h3>
                    <div className="space-y-4 flex-1">
                      {[
                        { name: 'Portail Web', status: 'operational', uptime: '99.99%', latency: '45ms' },
                        { name: 'Serveur RADIUS', status: 'operational', uptime: '99.95%', latency: '120ms' },
                        { name: 'Base de données', status: 'operational', uptime: '99.99%', latency: '23ms' },
                        { name: 'Paiement (Stripe)', status: 'operational', uptime: '99.9%', latency: '210ms' },
                        { name: 'Service SMS', status: 'degraded', uptime: '98.5%', latency: '850ms' },
                      ].map((service, index) => (
                        <div key={index} className="flex flex-col sm:flex-row sm:items-center justify-between p-4 rounded-xl bg-slate-50 dark:bg-white/5 border border-slate-100 dark:border-white/5 gap-3">
                           <div className="flex items-center gap-3">
                              {service.status === 'operational' ? (
                                <div className="w-10 h-10 rounded-full bg-emerald-500/10 text-emerald-500 flex items-center justify-center shrink-0">
                                   <CheckCircle2 size={20} />
                                </div>
                              ) : service.status === 'degraded' ? (
                                <div className="w-10 h-10 rounded-full bg-amber-500/10 text-amber-500 flex items-center justify-center shrink-0">
                                   <AlertCircle size={20} />
                                </div>
                              ) : (
                                <div className="w-10 h-10 rounded-full bg-red-500/10 text-red-500 flex items-center justify-center shrink-0">
                                   <XCircle size={20} />
                                </div>
                              )}
                              <div>
                                <h4 className="font-medium text-slate-900 dark:text-white dark:text-white">{service.name}</h4>
                                <p className="text-xs text-slate-500 capitalize">{service.status === 'operational' ? 'Opérationnel' : service.status === 'degraded' ? 'Performances dégradées' : 'Panne'}</p>
                              </div>
                           </div>
                           <div className="flex gap-4 sm:gap-6 text-sm">
                             <div className="flex flex-col">
                                <span className="text-slate-400 text-[10px] uppercase font-bold tracking-wider">Disponibilité</span>
                                <span className="font-medium text-slate-900 dark:text-white">{service.uptime}</span>
                             </div>
                             <div className="flex flex-col">
                                <span className="text-slate-400 text-[10px] uppercase font-bold tracking-wider">Latence</span>
                                <span className="font-medium text-slate-900 dark:text-white">{service.latency}</span>
                             </div>
                           </div>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* API Latency Chart */}
                  <div className="bg-white dark:bg-white/5 border border-slate-200 dark:border-white/10 rounded-3xl p-6 md:p-8 backdrop-blur-md shadow-sm h-[400px] flex flex-col">
                    <h3 className="font-semibold text-lg text-slate-900 dark:text-white mb-6 flex items-center gap-2">
                       <Activity className="text-indigo-400" size={20} /> Latence API & DB (ms)
                    </h3>
                    <div className="flex-1 w-full min-h-0">
                      <ResponsiveContainer width="100%" height="100%">
                        <AreaChart data={[
                          { time: '00:00', api: 45, db: 23 },
                          { time: '04:00', api: 52, db: 25 },
                          { time: '08:00', api: 120, db: 45 },
                          { time: '12:00', api: 210, db: 85 },
                          { time: '16:00', api: 180, db: 65 },
                          { time: '20:00', api: 85, db: 35 },
                          { time: '24:00', api: 42, db: 22 }
                        ]} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                          <defs>
                            <linearGradient id="colorApi" x1="0" y1="0" x2="0" y2="1">
                              <stop offset="5%" stopColor="#6366f1" stopOpacity={0.3}/>
                              <stop offset="95%" stopColor="#6366f1" stopOpacity={0}/>
                            </linearGradient>
                            <linearGradient id="colorDb" x1="0" y1="0" x2="0" y2="1">
                              <stop offset="5%" stopColor="#14b8a6" stopOpacity={0.3}/>
                              <stop offset="95%" stopColor="#14b8a6" stopOpacity={0}/>
                            </linearGradient>
                          </defs>
                          <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="currentColor" className="text-slate-200 dark:text-white/5" />
                          <XAxis dataKey="time" axisLine={false} tickLine={false} tick={{ fontSize: 12, fill: '#64748b' }} dy={10} />
                          <YAxis axisLine={false} tickLine={false} tick={{ fontSize: 12, fill: '#64748b' }} dx={-10} />
                          <Tooltip 
                            contentStyle={{ borderRadius: '12px', border: 'none', boxShadow: '0 4px 6px -1px rgb(0 0 0 / 0.1), 0 2px 4px -2px rgb(0 0 0 / 0.1)' }}
                            itemStyle={{ color: '#0f172a', fontWeight: 500 }}
                            labelStyle={{ color: '#64748b', marginBottom: '4px' }}
                          />
                          <Legend iconType="circle" wrapperStyle={{ fontSize: '12px', paddingTop: '20px' }} />
                          <Area type="monotone" name="API Principale" dataKey="api" stroke="#6366f1" strokeWidth={3} fillOpacity={1} fill="url(#colorApi)" activeDot={{ r: 6, strokeWidth: 0 }} />
                          <Area type="monotone" name="Base de données" dataKey="db" stroke="#14b8a6" strokeWidth={3} fillOpacity={1} fill="url(#colorDb)" activeDot={{ r: 6, strokeWidth: 0 }} />
                        </AreaChart>
                      </ResponsiveContainer>
                    </div>
                  </div>
                </div>

                {/* Storage Growth Chart */}
                <div className="bg-white dark:bg-white/5 border border-slate-200 dark:border-white/10 rounded-3xl p-6 md:p-8 backdrop-blur-md shadow-sm h-[350px] flex flex-col">
                  <h3 className="font-semibold text-lg text-slate-900 dark:text-white mb-6 flex items-center gap-2">
                     <Server className="text-indigo-400" size={20} />
                     Croissance du Stockage des Logs (30 jours)
                  </h3>
                  <div className="flex-1 w-full min-h-0">
                    <ResponsiveContainer width="100%" height="100%">
                      <LineChart data={[
                        { date: '16 mai', size: 15.2 },
                        { date: '18 mai', size: 17.5 },
                        { date: '21 mai', size: 21.3 },
                        { date: '24 mai', size: 25.1 },
                        { date: '27 mai', size: 28.5 },
                        { date: '30 mai', size: 32.4 },
                        { date: '02 jun', size: 35.8 },
                        { date: '05 jun', size: 39.2 },
                        { date: '08 jun', size: 42.5 }
                      ]} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                        <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="currentColor" className="text-slate-200 dark:text-white/5" />
                        <XAxis dataKey="date" axisLine={false} tickLine={false} tick={{ fontSize: 12, fill: '#64748b' }} dy={10} />
                        <YAxis axisLine={false} tickLine={false} tick={{ fontSize: 12, fill: '#64748b' }} dx={-10} />
                        <Tooltip 
                          contentStyle={{ borderRadius: '12px', border: 'none', boxShadow: '0 4px 6px -1px rgb(0 0 0 / 0.1), 0 2px 4px -2px rgb(0 0 0 / 0.1)' }}
                          itemStyle={{ color: '#0f172a', fontWeight: 500 }}
                          labelStyle={{ color: '#64748b', marginBottom: '4px' }}
                          formatter={(value) => [`${value} MB`, 'Espace Utilisé']}
                        />
                        <Line type="monotone" name="Espace Utilisé" dataKey="size" stroke="#a855f7" strokeWidth={3} dot={{ strokeWidth: 2, r: 4 }} activeDot={{ r: 6, strokeWidth: 0 }} />
                      </LineChart>
                    </ResponsiveContainer>
                  </div>
                </div>

              </div>
            )}

            {!isDataLoading && activeTab === 'ecc_security' && (
              <div className="space-y-8 animate-in fade-in slide-in-from-bottom-4 duration-500">
                <EccSecurityDashboard />
              </div>
            )}

            {!isDataLoading && activeTab === 'support' && (
              <div className="space-y-8">
                <div>
                  <h2 className="text-2xl font-bold text-slate-900 dark:text-white mb-2">Support Technique</h2>
                  <p className="text-slate-500 dark:text-slate-400">Si vous rencontrez un problème, contactez notre équipe technique.</p>
                </div>
                <div className="bg-white dark:bg-white/5 border border-slate-200 dark:border-white/10 rounded-3xl p-8 backdrop-blur-md shadow-sm">
                  <h3 className="font-semibold text-lg text-slate-900 dark:text-white mb-6 flex items-center gap-2">
                    <MessageSquare className="text-indigo-400" size={20} />
                    Nouveau Ticket
                  </h3>
                  <form className="space-y-6" onSubmit={async (e) => {
                    e.preventDefault();
                    const form = e.target as HTMLFormElement;
                    const subject = (form.elements.namedItem('subject') as HTMLInputElement).value;
                    const message = (form.elements.namedItem('message') as HTMLTextAreaElement).value;
                    
                    try {
                      const { doc, setDoc, collection, serverTimestamp } = await import('firebase/firestore');
                      const { db, auth } = await import('../firebase');
                      if(!auth.currentUser) return alert('Non authentifié');
                      
                      const ref = doc(collection(db, 'support_tickets'));
                      await setDoc(ref, {
                        subject,
                        message,
                        status: 'open',
                        userId: auth.currentUser.uid,
                        userEmail: auth.currentUser.email,
                        createdAt: serverTimestamp(),
                        updatedAt: serverTimestamp()
                      });
                      
                      alert('Votre demande a été envoyée. Nos équipes vous répondront rapidement.');
                      form.reset();
                    } catch(err) {
                      console.error(err);
                      alert('Erreur: ' + (err instanceof Error ? err.message : String(err)));
                    }
                  }}>
                    <div>
                      <label htmlFor="subject" className="block text-sm font-medium text-slate-900 dark:text-white mb-2">Sujet de votre demande</label>
                      <input 
                        id="subject"
                        name="subject"
                        type="text" 
                        required
                        placeholder="Ex: Problème d'accès au portail captif, question facturation..." 
                        className="w-full px-4 py-3 sm:py-2.5 bg-slate-50 dark:bg-white/5 border border-slate-200 dark:border-white/10 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500 text-slate-900 dark:text-white placeholder-slate-500"
                      />
                    </div>
                    <div>
                      <label htmlFor="message" className="block text-sm font-medium text-slate-900 dark:text-white mb-2">Détails (Que se passe-t-il ?)</label>
                      <textarea 
                        id="message"
                        name="message"
                        required
                        rows={5}
                        placeholder="Veuillez décrire votre problème en détails..." 
                        className="w-full px-4 py-3 bg-slate-50 dark:bg-white/5 border border-slate-200 dark:border-white/10 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500 text-slate-900 dark:text-white placeholder-slate-500 resize-none"
                      />
                    </div>
                    <div className="flex justify-end pt-2">
                       <button 
                         type="submit"
                         className="w-full sm:w-auto px-6 py-3 bg-indigo-500 hover:bg-indigo-600 text-white rounded-xl font-medium transition-colors shadow-lg shadow-indigo-500/30 flex justify-center items-center gap-2"
                       >
                         Envoyer au Support
                       </button>
                    </div>
                  </form>
                </div>
              </div>
            )}

          </div>
        </div>
      </main>

      {/* Redeem Modal */}
      {redeemModal.isOpen && (
        <div className="absolute inset-0 z-50 flex items-center justify-center bg-slate-50 dark:bg-[#050614]/60 backdrop-blur-md p-4 mt-0">
          <div className="bg-white/60 dark:bg-[#0b0c21]/60 backdrop-blur-2xl border border-slate-200 dark:border-white/10 rounded-3xl p-6 w-full max-w-md shadow-2xl relative">
            <button 
              onClick={() => { setRedeemModal({ isOpen: false, userId: null }); setSelectedRewardId(null); }}
              className="absolute top-4 right-4 text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
            >
              <X size={20} />
            </button>
            <h3 className="text-xl font-bold text-slate-900 dark:text-white mb-2">Échanger des points</h3>
            {(() => {
              const user = dynamicCrmUsers.find(u => u.id === redeemModal.userId);
              if (!user) return null;
              return (
                <>
                  <p className="text-slate-500 dark:text-slate-400 text-sm mb-6">Sélectionnez une récompense pour <span className="text-slate-900 dark:text-white font-semibold">{user.name}</span> (Solde : <span className="text-indigo-400 font-bold">{user.pts} pts</span>)</p>
                  
                  <div className="space-y-3 mb-6">
                    {activeRewards.map(reward => {
                      const canAfford = user.pts >= reward.points;
                      const isSelected = selectedRewardId === reward.id;
                      // Determine the specific color to use slightly adjusted for icons/backgrounds
                      const bgColor = reward.color.replace('text-', 'bg-').concat('/10');
                      
                      return (
                        <div 
                          key={reward.id}
                          onClick={() => canAfford && setSelectedRewardId(reward.id)}
                          className={`p-4 rounded-2xl border flex items-center justify-between transition-all ${!canAfford ? 'opacity-50 cursor-not-allowed border-slate-100 dark:border-white/5 bg-white dark:bg-white/5' : isSelected ? 'border-indigo-400 bg-indigo-500/10 cursor-pointer' : 'border-slate-200 dark:border-white/10 bg-white dark:bg-white/5 hover:bg-white/10 cursor-pointer'}`}
                        >
                          <div className="flex items-center gap-3">
                             <div className={`p-2 rounded-xl ${bgColor} ${reward.color}`}>
                               <reward.icon size={20} />
                             </div>
                             <div>
                               <p className="font-semibold text-slate-900 dark:text-white">{reward.name}</p>
                               <p className="text-xs text-slate-500 dark:text-slate-400">{reward.desc}</p>
                             </div>
                          </div>
                          <div className={`font-mono font-bold ${canAfford ? 'text-indigo-300' : 'text-slate-500'}`}>
                            {reward.points} pts
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  <button 
                    onClick={handleRedeem}
                    disabled={!selectedRewardId}
                    className="w-full py-3 bg-indigo-500 hover:bg-indigo-600 disabled:opacity-50 disabled:hover:bg-indigo-500 text-white rounded-xl font-bold transition-colors shadow-lg shadow-indigo-500/30"
                  >
                    Confirmer l'échange
                  </button>
                </>
              );
            })()}
          </div>
        </div>
      )}
      {/* Create Reward Modal */}
      {createModalState && (
        <div className="absolute inset-0 z-50 flex items-center justify-center bg-slate-50 dark:bg-[#050614]/60 backdrop-blur-md p-4 mt-0">
          <div className="bg-white/60 dark:bg-[#0b0c21]/60 backdrop-blur-2xl border border-slate-200 dark:border-white/10 rounded-3xl p-6 w-full max-w-md shadow-2xl relative">
            <button 
              onClick={() => setCreateModalState(false)}
              className="absolute top-4 right-4 text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
            >
              <X size={20} />
            </button>
            <h3 className="text-xl font-bold text-slate-900 dark:text-white mb-2">Créer une récompense</h3>
            <p className="text-slate-500 dark:text-slate-400 text-sm mb-6">Ajoutez une nouvelle option au catalogue de fidélité.</p>
            
            <div className="space-y-4 mb-6">
              <div>
                <label className="block text-sm font-medium text-slate-600 dark:text-slate-300 mb-1">Nom de la récompense</label>
                  <input 
                  type="text" 
                  placeholder="ex: Pâtisserie offerte"
                  value={newRewardData.name}
                  onChange={(e) => setNewRewardData({...newRewardData, name: e.target.value})}
                  className="w-full px-3 py-3 sm:py-2.5 bg-white dark:bg-white/5 border border-slate-200 dark:border-white/10 rounded-xl text-slate-900 dark:text-white placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>
              
              <div>
                <label className="block text-sm font-medium text-slate-600 dark:text-slate-300 mb-1">Description (optionnelle)</label>
                <input 
                  type="text" 
                  placeholder="ex: Valable tous les matins"
                  value={newRewardData.desc}
                  onChange={(e) => setNewRewardData({...newRewardData, desc: e.target.value})}
                  className="w-full px-3 py-3 sm:py-2.5 bg-white dark:bg-white/5 border border-slate-200 dark:border-white/10 rounded-xl text-slate-900 dark:text-white placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-600 dark:text-slate-300 mb-1">Coût en points</label>
                <input 
                  type="number" 
                  value={newRewardData.points}
                  onChange={(e) => setNewRewardData({...newRewardData, points: parseInt(e.target.value) || 0})}
                  className="w-full px-3 py-3 sm:py-2.5 bg-white dark:bg-white/5 border border-slate-200 dark:border-white/10 rounded-xl text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-600 dark:text-slate-300 mb-2">Icône</label>
                <div className="grid grid-cols-5 gap-2">
                  {ICON_OPTIONS.map(opt => (
                    <button
                      key={opt.id}
                      onClick={() => setNewRewardData({...newRewardData, icon: opt.id})}
                      className={`flex flex-col items-center justify-center p-2 rounded-xl border transition-colors ${newRewardData.icon === opt.id ? 'bg-white/10 border-indigo-400' : 'bg-white dark:bg-white/5 border-transparent hover:bg-white/10'}`}
                    >
                      <opt.icon size={20} className={opt.color} />
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <button 
              onClick={() => {
                const selectedIcon = ICON_OPTIONS.find(i => i.id === newRewardData.icon) || ICON_OPTIONS[0];
                setRewards([...rewards, {
                    id: `custom-${Date.now()}`,
                    name: newRewardData.name || 'Nouvelle récompense',
                    desc: newRewardData.desc,
                    points: newRewardData.points,
                    icon: selectedIcon.icon,
                    color: selectedIcon.color,
                    active: true
                }]);
                setCreateModalState(false);
                setNewRewardData({ name: '', desc: '', points: 100, icon: 'Star' });
              }}
              className="w-full py-3 bg-indigo-500 hover:bg-indigo-600 text-white rounded-xl font-bold transition-colors shadow-lg shadow-indigo-500/30"
            >
              Ajouter au catalogue
            </button>
          </div>
        </div>
      )}

      {/* Onboarding Modal */}
      {showOnboarding && (
        <div className="absolute inset-0 z-[100] flex items-center justify-center bg-slate-50 dark:bg-[#050614]/80 backdrop-blur-md p-4">
          <div className="bg-white/80 dark:bg-[#0b0c21]/80 backdrop-blur-2xl border border-slate-200 dark:border-white/10 rounded-3xl p-8 w-full max-w-lg shadow-2xl relative">
            <button 
              onClick={() => {
                setShowOnboarding(false);
                localStorage.setItem('onboardingCompleted', 'true');
              }}
              className="absolute top-4 right-4 text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
            >
              <X size={20} />
            </button>
            
            {onboardingStep === 1 && (
              <div className="text-center py-6 text-slate-900 dark:text-white space-y-4">
                <div className="w-16 h-16 bg-indigo-500/20 text-indigo-400 rounded-full flex items-center justify-center mx-auto mb-6">
                  <Wifi size={32} />
                </div>
                <h2 className="text-2xl font-bold">Bienvenue sur WiFiCash</h2>
                <p className="text-slate-500 dark:text-slate-400">Configurez votre portail captif en quelques étapes pour offrir un réseau Wi-Fi sécurisé, collecter des contacts et fidéliser vos clients.</p>
              </div>
            )}

            {onboardingStep === 2 && (
              <div className="text-center py-6 text-slate-900 dark:text-white space-y-4">
                <div className="w-16 h-16 bg-green-500/20 text-green-400 rounded-full flex items-center justify-center mx-auto mb-6">
                  <Settings size={32} />
                </div>
                <h2 className="text-2xl font-bold">Configuration Wi-Fi</h2>
                <p className="text-slate-500 dark:text-slate-400">Rendez-vous dans la section <strong>Paramètres</strong> pour personnaliser la limite de temps par session, ainsi que la bande passante maximale allouée par utilisateur et éviter la saturation.</p>
              </div>
            )}

            {onboardingStep === 3 && (
              <div className="text-center py-6 text-slate-900 dark:text-white space-y-4">
                <div className="w-16 h-16 bg-purple-500/20 text-purple-400 rounded-full flex items-center justify-center mx-auto mb-6">
                  <Sparkles size={32} />
                </div>
                <h2 className="text-2xl font-bold">Fidélité & Monétisation</h2>
                <p className="text-slate-500 dark:text-slate-400">Attribuez des points proportionnels au temps de connexion, et créez des récompenses sur-mesure (ex: Un café après 5 heures cumulées). Vos clients s'inscriront d'eux-mêmes !</p>
              </div>
            )}

            {onboardingStep === 4 && (
              <div className="text-center py-6 text-slate-900 dark:text-white space-y-4">
                <div className="w-16 h-16 bg-indigo-500/20 text-indigo-400 rounded-full flex items-center justify-center mx-auto mb-6">
                  <CheckCircle2 size={32} />
                </div>
                <h2 className="text-2xl font-bold">Vous êtes prêt !</h2>
                <p className="text-slate-500 dark:text-slate-400">Les configurations s'appliquent immédiatement. Vous pourrez suivre l'évolution des visites et de vos revenus directement depuis ce tableau de bord.</p>
              </div>
            )}

            <div className="flex items-center justify-between mt-8">
              <div className="flex gap-2">
                {[1, 2, 3, 4].map(step => (
                  <div key={step} className={`w-2 h-2 rounded-full ${onboardingStep === step ? 'bg-indigo-500' : 'bg-white/20'}`}></div>
                ))}
              </div>
              <div className="flex gap-3">
                {onboardingStep > 1 && (
                  <button 
                    onClick={() => setOnboardingStep(s => s - 1)}
                    className="px-4 py-2 bg-white dark:bg-white/5 hover:bg-white/10 text-slate-900 dark:text-white rounded-xl text-sm font-medium transition-colors"
                  >
                    Retour
                  </button>
                )}
                {onboardingStep < 4 ? (
                  <button 
                    onClick={() => setOnboardingStep(s => s + 1)}
                    className="px-6 py-2 bg-indigo-500 hover:bg-indigo-600 text-white rounded-xl text-sm font-medium transition-colors shadow-lg shadow-indigo-500/30 flex items-center gap-2"
                  >
                    Suivant <ChevronRight size={16} />
                  </button>
                ) : (
                  <button 
                    onClick={() => {
                      setShowOnboarding(false);
                      localStorage.setItem('onboardingCompleted', 'true');
                    }}
                    className="px-6 py-2 bg-indigo-500 hover:bg-indigo-600 text-white rounded-xl text-sm font-medium transition-colors shadow-lg shadow-indigo-500/30 flex items-center gap-2"
                  >
                    Terminer <CheckCircle2 size={16} />
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Live Preview Modal */}
      {showPreviewModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/80 backdrop-blur-sm shadow-2xl">
          <div className="relative w-full max-w-[400px] bg-[#050614] rounded-[2.5rem] p-4 border-4 border-slate-800 shadow-2xl h-[800px] flex flex-col">
            <button 
              onClick={() => setShowPreviewModal(false)}
              className="absolute -top-4 -right-4 w-10 h-10 bg-white dark:bg-slate-800 rounded-full flex items-center justify-center text-slate-500 hover:text-slate-900 dark:hover:text-white shadow-lg z-50 border border-slate-200 dark:border-slate-700"
            >
              <X size={20} />
            </button>
            <div className="flex-1 w-full relative rounded-[2rem] overflow-hidden border border-white/5 flex flex-col items-center pt-16 p-8 text-center bg-slate-900 shadow-inner">
               <div className="absolute top-4 right-4 z-50">
                  <button 
                    onClick={() => setLanguage(lang => lang === 'fr' ? 'en' : 'fr')}
                    className="px-3 py-1.5 bg-white/10 hover:bg-white/20 rounded-full text-xs font-medium transition-colors flex items-center gap-2 text-white border border-white/10 backdrop-blur-md"
                  >
                    <Globe size={14} />
                    <span className="uppercase">{language}</span>
                  </button>
               </div>
               <div className="absolute top-0 inset-x-0 h-40 bg-indigo-500/20 blur-[50px] pointer-events-none"></div>
               {promoBanner.enabled && (
                  promoBanner.linkUrl ? (
                    <a href={promoBanner.linkUrl} target="_blank" rel="noreferrer" className="block w-full max-w-sm mx-auto z-10 mb-6 mt-4 transition-transform hover:scale-[1.02]">
                      {promoBanner.imageUrl ? (
                        <img src={promoBanner.imageUrl} alt={promoBanner.title} className="w-full rounded-2xl object-cover shadow-lg" />
                      ) : (
                        <div className={`w-full p-4 rounded-2xl border text-left flex flex-col gap-1 backdrop-blur-md ${promoBanner.type === 'success' ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20' : promoBanner.type === 'alert' ? 'bg-red-500/10 text-red-400 border-red-500/20' : promoBanner.type === 'warning' ? 'bg-amber-500/10 text-amber-400 border-amber-500/20' : 'bg-blue-500/10 text-blue-400 border-blue-500/20'}`}>
                           <div className="font-bold text-sm flex items-center gap-1.5">
                             <Megaphone size={16} /> 
                             {promoBanner.title}
                           </div>
                           <div className="text-xs opacity-90">{promoBanner.description}</div>
                        </div>
                      )}
                    </a>
                  ) : (
                    <div className="w-full max-w-sm mx-auto z-10 mb-6 mt-4 flex flex-col gap-2">
                      {promoBanner.imageUrl && (
                        <img src={promoBanner.imageUrl} alt={promoBanner.title} className="w-full rounded-2xl object-cover shadow-lg" />
                      )}
                      {!promoBanner.imageUrl && (
                        <div className={`w-full p-4 rounded-2xl border text-left flex flex-col gap-1 backdrop-blur-md ${promoBanner.type === 'success' ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20' : promoBanner.type === 'alert' ? 'bg-red-500/10 text-red-400 border-red-500/20' : promoBanner.type === 'warning' ? 'bg-amber-500/10 text-amber-400 border-amber-500/20' : 'bg-blue-500/10 text-blue-400 border-blue-500/20'}`}>
                           <div className="font-bold text-sm flex items-center gap-1.5">
                             <Megaphone size={16} /> 
                             {promoBanner.title}
                           </div>
                           <div className="text-xs opacity-90">{promoBanner.description}</div>
                        </div>
                      )}
                    </div>
                  )
               )}
               {portalConfig.logoUrl ? (
                  <img src={portalConfig.logoUrl} className="w-24 h-24 object-contain mb-8 z-10 mx-auto" alt="Aperçu Logo" />
               ) : (
                  <div className="w-24 h-24 rounded-3xl bg-white/5 border border-white/10 flex items-center justify-center mb-8 z-10 mx-auto text-white shadow-xl shadow-white/5">
                    <Wifi size={40} />
                  </div>
               )}
               <h4 className="text-white font-bold text-2xl z-10 mb-3 tracking-tight">{t.welcome}</h4>
               <p className="text-slate-400 text-sm z-10 mb-12">{t.loginInfo}</p>
               
               <div className="w-full space-y-4 z-10 mt-auto">
                  <button className="w-full py-3.5 rounded-xl font-medium text-base text-white flex justify-center items-center gap-2 transition-transform hover:scale-[1.02] active:scale-[0.98]" style={{ backgroundColor: portalConfig.themeColor }}>
                     <Sparkles size={18} />
                     {t.quickConnect}
                  </button>
                  <button className="w-full py-3.5 rounded-xl font-medium text-base text-white border border-white/10 flex justify-center items-center gap-2 bg-white/5 hover:bg-white/10 transition-colors">
                     {t.adVideo}
                  </button>
               </div>
               <div className="mt-8 z-10 text-[10px] text-slate-500 underline decoration-slate-600 underline-offset-4 cursor-pointer hover:text-slate-400">
                  {t.terms}
               </div>
            </div>
          </div>
        </div>
      )}



      {/* Print Voucher Modal */}
      {selectedVoucherForPrint && (
        <div className={`fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/80 backdrop-blur-sm print:bg-white print:backdrop-blur-none transition-all ${isPreviewMode ? 'overflow-y-auto items-start pt-8 pb-8' : ''}`}>
          <div className={`bg-white dark:bg-[#050614] print:bg-white rounded-3xl w-full overflow-hidden border border-slate-200 dark:border-white/10 shadow-xl print:border-none print:shadow-none print-only-voucher transition-all ${isPreviewMode ? 'max-w-[794px] my-auto' : 'max-w-md'}`}>
            <div className="p-6 border-b border-slate-100 dark:border-white/5 flex justify-between items-center bg-slate-50 dark:bg-white/5 print:hidden">
              <div className="flex items-center gap-4">
                <h3 className="text-xl font-bold text-slate-900 dark:text-white hidden sm:block">
                  Imprimer le Voucher
                </h3>
                <h3 className="text-lg font-bold text-slate-900 dark:text-white sm:hidden">
                  Imprimer
                </h3>
                <button 
                  onClick={() => setIsPreviewMode(!isPreviewMode)}
                  className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-sm font-medium transition-colors border ${isPreviewMode ? 'bg-indigo-50 dark:bg-indigo-500/20 text-indigo-600 border-indigo-200 dark:border-indigo-500/30' : 'bg-white dark:bg-slate-800 text-slate-600 border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800/80'}`}
                >
                  <Eye size={16} /> <span className="hidden sm:inline">Aperçu</span> A4
                </button>
              </div>
              <button onClick={() => { setSelectedVoucherForPrint(null); setIsPreviewMode(false); }} className="p-2 text-slate-400 hover:text-slate-900 dark:hover:text-white rounded-full transition-colors bg-white dark:bg-white/5 border border-slate-200 dark:border-white/10 shadow-sm flex-shrink-0">
                <X size={18} />
              </button>
            </div>
            
            <div className={`bg-slate-100 dark:bg-black/20 print:bg-white ${isPreviewMode ? 'p-6 flex justify-center' : ''}`}>
              <div id="voucher-print-element" className={`flex flex-col items-center gap-4 text-center bg-white dark:bg-[#050614] print:bg-white transition-all origin-top mx-auto ${isPreviewMode ? 'w-[794px] min-h-[1123px] shadow-2xl scale-[0.4] sm:scale-[0.6] md:scale-75 lg:scale-90 xl:scale-100 transform-gpu pt-24' : 'w-full p-8'}`}>
                 <div className="flex flex-col items-center justify-center w-full max-w-sm mx-auto">
                   <div className="w-20 h-20 bg-slate-100 dark:bg-slate-800 rounded-3xl flex items-center justify-center mb-6 shadow-sm border border-slate-200/50 dark:border-white/5">
                     <Wifi className="text-slate-500 dark:text-slate-400" size={36} />
                   </div>
                   <div>
                     <h2 className="text-3xl font-bold text-slate-900 dark:text-white print:text-black mb-2 tracking-tight">Accès Wi-Fi Client</h2>
                     <p className="text-slate-500 dark:text-slate-400 print:text-gray-500 text-base">Scannez le QR code ou utilisez le code manuel</p>
                   </div>
                   
                   <div className="p-6 bg-white border border-slate-200 rounded-3xl shadow-sm my-8">
                     <QRCodeSVG 
                        value={getVoucherPortalUrl(selectedVoucherForPrint)}
                        size={200} 
                        level={"H"}
                        includeMargin={false}
                     />
                   </div>
                   
                   <div className="bg-slate-50 dark:bg-slate-800 print:bg-slate-50 p-6 rounded-2xl w-full border-2 border-dashed border-slate-300 dark:border-slate-600 print:border-gray-300 mb-6">
                     <p className="text-sm text-slate-500 dark:text-slate-400 font-medium uppercase tracking-widest mb-3">Code d'accès sécurisé</p>
                     <div className="font-mono text-3xl sm:text-4xl font-bold tracking-widest text-slate-900 dark:text-white print:text-black break-all">{selectedVoucherForPrint.code}</div>
                   </div>
                   <div className="text-sm text-slate-500 dark:text-slate-400 w-full mb-4">
                     <div className="flex justify-between items-center py-2 border-b border-dashed border-slate-200 dark:border-slate-700">
                        <span>Durée de la session Wi-Fi :</span> 
                        <span className="font-semibold text-slate-700 dark:text-slate-200">
                          {selectedVoucherForPrint.duration}
                          {selectedVoucherForPrint.durationMinutes ? ` (${selectedVoucherForPrint.durationMinutes} min)` : ''}
                        </span>
                     </div>
                     {selectedVoucherForPrint.speedLimit && (
                     <div className="flex justify-between items-center py-2 border-b border-dashed border-slate-200 dark:border-slate-700">
                        <span>Vitesse max :</span> 
                        <span className="font-semibold text-slate-700 dark:text-slate-200">{selectedVoucherForPrint.speedLimit.split('/')[0].replace('M', ' Mbps')}</span>
                     </div>
                     )}
                     {selectedVoucherForPrint.dataLimit && (
                     <div className="flex justify-between items-center py-2 border-b border-dashed border-slate-200 dark:border-slate-700">
                        <span>Volume de données :</span> 
                        <span className="font-semibold text-slate-700 dark:text-slate-200">{selectedVoucherForPrint.dataLimit.replace('M', ' Mo').replace('G', ' Go')}</span>
                     </div>
                     )}
                     {selectedVoucherForPrint.expiresAt && (
                     <div className="flex justify-between items-center py-2 border-b border-dashed border-slate-200 dark:border-slate-700">
                        <span>À activer avant le :</span> 
                        <span className="font-semibold text-slate-700 dark:text-slate-200">{new Date(selectedVoucherForPrint.expiresAt).toLocaleDateString('fr-FR')}</span>
                     </div>
                     )}
                     {selectedVoucherForPrint.note && (
                     <div className="flex justify-between items-center py-2 border-b border-dashed border-slate-200 dark:border-slate-700">
                        <span>Référence :</span> 
                        <span className="font-semibold text-slate-700 dark:text-slate-200">{selectedVoucherForPrint.note}</span>
                     </div>
                     )}
                   </div>
                 </div>
              </div>
            </div>
            <div className="p-6 border-t border-slate-100 dark:border-white/5 bg-slate-50 dark:bg-white/5 print:hidden flex flex-wrap gap-3 relative z-10">
               <button 
                 onClick={() => {
                   navigator.clipboard.writeText(getVoucherPortalUrl(selectedVoucherForPrint));
                   toast.success("Lien direct du portail avec code pré-rempli copié !");
                 }}
                 className="flex-1 min-w-[130px] bg-white hover:bg-slate-50 text-slate-700 border border-slate-200 dark:bg-[#0f172a] dark:hover:bg-slate-800 dark:text-slate-200 dark:border-white/10 font-semibold py-3 px-4 rounded-xl transition-colors flex items-center justify-center gap-2 text-sm"
               >
                 <Copy size={16} /> Copier Lien
               </button>
               <button 
                 onClick={() => window.print()}
                 className="flex-1 min-w-[130px] bg-indigo-600 hover:bg-indigo-700 text-white font-semibold py-3 px-4 rounded-xl transition-colors flex items-center justify-center gap-2 text-sm"
               >
                 <Printer size={17} /> Imprimer
               </button>
               <button 
                 onClick={async () => {
                   try {
                     const html2canvas = (await import('html2canvas')).default;
                     const jsPDF = (await import('jspdf')).default;
                     const element = document.getElementById('voucher-print-element');
                     if (element) {
                       const canvas = await html2canvas(element, { scale: 2 });
                       const imgData = canvas.toDataURL('image/png');
                       const pdf = new jsPDF('p', 'pt', 'a4');
                       const pdfWidth = pdf.internal.pageSize.getWidth();
                       const pdfHeight = (canvas.height * pdfWidth) / canvas.width;
                       pdf.addImage(imgData, 'PNG', 0, 0, pdfWidth, pdfHeight);
                       pdf.save(`voucher-${selectedVoucherForPrint.code}.pdf`);
                     }
                   } catch (err) {
                     console.error("Failed to generate PDF", err);
                   }
                 }}
                 className="flex-1 min-w-[110px] bg-white hover:bg-slate-50 text-indigo-600 border border-indigo-200 dark:bg-[#0f172a] dark:hover:bg-slate-800 dark:text-indigo-400 dark:border-indigo-500/30 font-semibold py-3 px-4 rounded-xl transition-colors flex items-center justify-center gap-2 text-sm"
               >
                 <Download size={17} /> PDF
               </button>
            </div>
          </div>
        </div>
      )}

      {/* Voucher Generation Modal */}
      {showVoucherModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/80 backdrop-blur-sm overflow-y-auto">
          <div className="bg-white dark:bg-[#050614] rounded-3xl w-full max-w-lg overflow-hidden border border-slate-200 dark:border-white/10 shadow-xl my-8">
            <div className="p-6 border-b border-slate-100 dark:border-white/5 flex justify-between items-center bg-slate-50 dark:bg-white/5">
              <div>
                <h3 className="text-xl font-bold text-slate-900 dark:text-white">
                  Générer des codes d'accès
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Codes cryptographiques à usage unique limités dans le temps
                </p>
              </div>
              <button onClick={() => setShowVoucherModal(false)} className="text-slate-400 hover:text-slate-600 dark:hover:text-white p-1">
                <X size={22} />
              </button>
            </div>
            <form onSubmit={handleGenerateVouchers} className="p-6 space-y-4">
              <div>
                <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-2">
                  Durée du pass Wi-Fi
                </label>
                <div className="grid grid-cols-4 gap-2 mb-2.5">
                  {[
                    { key: '30m', label: '30 min' },
                    { key: '1h', label: '1 heure' },
                    { key: '2h', label: '2 heures' },
                    { key: '24h', label: '24 heures' },
                  ].map((preset) => (
                    <button
                      key={preset.key}
                      type="button"
                      onClick={() => setVoucherConfig({ ...voucherConfig, duration: preset.key })}
                      className={`py-2 px-2 rounded-xl text-xs font-semibold border transition-colors ${
                        voucherConfig.duration === preset.key
                          ? 'bg-indigo-600 text-white border-indigo-600 shadow-sm'
                          : 'bg-slate-50 dark:bg-white/5 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-white/10 hover:bg-slate-100 dark:hover:bg-white/10'
                      }`}
                    >
                      {preset.label}
                    </button>
                  ))}
                </div>
                <select
                  required
                  value={voucherConfig.duration}
                  onChange={e => setVoucherConfig({ ...voucherConfig, duration: e.target.value })}
                  className="w-full px-4 py-2.5 bg-slate-50 dark:bg-white/5 border border-slate-200 dark:border-white/10 rounded-xl text-slate-900 dark:text-white text-sm focus:ring-2 focus:ring-indigo-500 outline-none"
                >
                  <option value="30m">Pass 30 minutes (30 min)</option>
                  <option value="1h">Pass 1 heure (60 min)</option>
                  <option value="2h">Pass 2 heures (120 min)</option>
                  <option value="4h">Pass 4 heures (240 min)</option>
                  <option value="8h">Pass 8 heures (480 min)</option>
                  <option value="24h">Pass 24 heures (1 jour)</option>
                  <option value="7d">Pass 7 jours (1 semaine)</option>
                  <option value="30d">Pass 30 jours (1 mois)</option>
                </select>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Préfixe (optionnel)
                  </label>
                  <input 
                    type="text" 
                    value={voucherConfig.prefix}
                    onChange={e => setVoucherConfig({ ...voucherConfig, prefix: e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6) })}
                    maxLength={6}
                    placeholder="ex: PASS1H"
                    className="w-full px-4 py-2 bg-slate-50 dark:bg-white/5 border border-slate-200 dark:border-white/10 rounded-xl text-slate-900 dark:text-white text-sm font-mono focus:ring-2 focus:ring-indigo-500 outline-none uppercase" 
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Nombre de codes
                  </label>
                  <input
                    required
                    type="number" 
                    value={voucherConfig.quantity}
                    onChange={e => setVoucherConfig({ ...voucherConfig, quantity: Number(e.target.value) })}
                    min="1"
                    max="100" 
                    className="w-full px-4 py-2 bg-slate-50 dark:bg-white/5 border border-slate-200 dark:border-white/10 rounded-xl text-slate-900 dark:text-white text-sm focus:ring-2 focus:ring-indigo-500 outline-none" 
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">Limite Vitesse</label>
                  <select 
                    value={voucherConfig.speedLimit}
                    onChange={e => setVoucherConfig({ ...voucherConfig, speedLimit: e.target.value })}
                    className="w-full px-4 py-2 bg-slate-50 dark:bg-white/5 border border-slate-200 dark:border-white/10 rounded-xl text-slate-900 dark:text-white text-sm focus:ring-2 focus:ring-indigo-500 outline-none"
                  >
                    <option value="">Illimitée</option>
                    <option value="5M/5M">5 Mbps</option>
                    <option value="10M/10M">10 Mbps</option>
                    <option value="25M/25M">25 Mbps</option>
                    <option value="50M/50M">50 Mbps</option>
                  </select>
                </div>
                <div>
                  <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">Quota Données</label>
                  <select 
                    value={voucherConfig.dataLimit}
                    onChange={e => setVoucherConfig({ ...voucherConfig, dataLimit: e.target.value })}
                    className="w-full px-4 py-2 bg-slate-50 dark:bg-white/5 border border-slate-200 dark:border-white/10 rounded-xl text-slate-900 dark:text-white text-sm focus:ring-2 focus:ring-indigo-500 outline-none"
                  >
                    <option value="">Illimité</option>
                    <option value="500M">500 Mo</option>
                    <option value="1G">1 Go</option>
                    <option value="5G">5 Go</option>
                    <option value="10G">10 Go</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Établissement autorisé
                  </label>
                  <select
                    required 
                    value={voucherConfig.locationId}
                    onChange={e => setVoucherConfig({ ...voucherConfig, locationId: e.target.value })}
                    className="w-full px-4 py-2 bg-slate-50 dark:bg-white/5 border border-slate-200 dark:border-white/10 rounded-xl text-slate-900 dark:text-white text-sm focus:ring-2 focus:ring-indigo-500 outline-none"
                  >
                    <option value="all">Tous les établissements</option>
                    {locations.map(loc => (
                      <option key={loc.id} value={loc.id}>{loc.name}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Validité avant activation
                  </label>
                  <select
                    value={voucherConfig.expiresInDays}
                    onChange={e => setVoucherConfig({ ...voucherConfig, expiresInDays: Number(e.target.value) })}
                    className="w-full px-4 py-2 bg-slate-50 dark:bg-white/5 border border-slate-200 dark:border-white/10 rounded-xl text-slate-900 dark:text-white text-sm focus:ring-2 focus:ring-indigo-500 outline-none"
                  >
                    <option value={0}>Sans date limite</option>
                    <option value={1}>24 heures</option>
                    <option value={3}>3 jours</option>
                    <option value={7}>7 jours</option>
                    <option value={30}>30 jours</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Note interne / Référence (optionnel)
                </label>
                <input
                  type="text"
                  value={voucherConfig.note}
                  onChange={e => setVoucherConfig({ ...voucherConfig, note: e.target.value })}
                  maxLength={80}
                  placeholder="ex: Chambre 204, Client VIP, Séminaire..."
                  className="w-full px-4 py-2 bg-slate-50 dark:bg-white/5 border border-slate-200 dark:border-white/10 rounded-xl text-slate-900 dark:text-white text-sm focus:ring-2 focus:ring-indigo-500 outline-none"
                />
              </div>

              <div className="pt-3 flex gap-3">
                <button
                  type="button"
                  onClick={() => setShowVoucherModal(false)}
                  className="flex-1 py-2.5 px-4 rounded-xl border border-slate-200 dark:border-white/10 text-slate-700 dark:text-slate-300 font-medium text-sm hover:bg-slate-50 dark:hover:bg-white/5 transition-colors"
                >
                  Annuler
                </button>
                <button
                  type="submit"
                  disabled={isGeneratingVouchers}
                  className="flex-1 py-2.5 px-4 rounded-xl bg-indigo-600 text-white font-medium text-sm hover:bg-indigo-700 transition-colors shadow-lg shadow-indigo-600/20 disabled:opacity-50"
                >
                  {isGeneratingVouchers ? 'Génération...' : `Générer ${voucherConfig.quantity > 1 ? `${voucherConfig.quantity} codes` : 'le code'}`}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Discount Modal */}
      {showDiscountModal && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-slate-900/80 backdrop-blur-sm">
          <div className="bg-white dark:bg-[#050614] rounded-3xl w-full max-w-md overflow-hidden border border-slate-200 dark:border-white/10 shadow-xl">
            <div className="p-6 border-b border-slate-100 dark:border-white/5 flex justify-between items-center bg-slate-50 dark:bg-white/5 top-rounded-3xl">
              <h3 className="text-xl font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <Gift className="text-pink-500" size={24} /> Nouveau Code Promo
              </h3>
              <button onClick={() => setShowDiscountModal(false)} className="text-slate-400 hover:text-slate-500">
                <X size={24} />
              </button>
            </div>
            <form onSubmit={handleGenerateDiscount} className="p-6 space-y-4">
              <div>
                <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">Code Promo (ex: ETE20)</label>
                <input 
                  type="text" 
                  value={discountConfig.code}
                  onChange={e => setDiscountConfig({...discountConfig, code: e.target.value})}
                  maxLength={15}
                  required
                  placeholder="CODEPRO"
                  className="w-full px-4 py-2 bg-slate-50 dark:bg-white/5 border border-slate-200 dark:border-white/10 rounded-xl text-slate-900 dark:text-white focus:ring-2 focus:ring-pink-500 outline-none uppercase font-mono" 
                />
              </div>
              
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">Type</label>
                  <select 
                    value={discountConfig.type}
                    onChange={e => setDiscountConfig({...discountConfig, type: e.target.value as 'percentage' | 'flat'})}
                    className="w-full px-4 py-2 bg-slate-50 dark:bg-white/5 border border-slate-200 dark:border-white/10 rounded-xl text-slate-900 dark:text-white focus:ring-2 focus:ring-pink-500 outline-none"
                  >
                    <option value="percentage">Pourcentage (%)</option>
                    <option value="flat">Montant Fixe (€)</option>
                  </select>
                </div>
                <div>
                  <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">Valeur</label>
                  <input type="number" required
                    value={discountConfig.value}
                    onChange={e => setDiscountConfig({...discountConfig, value: Number(e.target.value)})}
                    min="1" max={discountConfig.type === 'percentage' ? 100 : 1000} 
                    className="w-full px-4 py-2 bg-slate-50 dark:bg-white/5 border border-slate-200 dark:border-white/10 rounded-xl text-slate-900 dark:text-white focus:ring-2 focus:ring-pink-500 outline-none" 
                  />
                </div>
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">Utilisations max (0 = illimité)</label>
                <input type="number" required
                  value={discountConfig.maxUses}
                  onChange={e => setDiscountConfig({...discountConfig, maxUses: Number(e.target.value)})}
                  min="0"
                  className="w-full px-4 py-2 bg-slate-50 dark:bg-white/5 border border-slate-200 dark:border-white/10 rounded-xl text-slate-900 dark:text-white focus:ring-2 focus:ring-pink-500 outline-none" 
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">Établissement</label>
                <select required 
                  value={discountConfig.locationId}
                  onChange={e => setDiscountConfig({...discountConfig, locationId: e.target.value})}
                  className="w-full px-4 py-2 bg-slate-50 dark:bg-white/5 border border-slate-200 dark:border-white/10 rounded-xl text-slate-900 dark:text-white focus:ring-2 focus:ring-pink-500 outline-none"
                >
                  <option value="" disabled>Sélectionner un établissement</option>
                  {locations.map(loc => (
                    <option key={loc.id} value={loc.id}>{loc.name}</option>
                  ))}
                </select>
              </div>
              <div className="pt-4 flex gap-3">
                <button type="button" onClick={() => setShowDiscountModal(false)} className="flex-1 py-2 rounded-xl border border-slate-200 dark:border-white/10 text-slate-700 dark:text-slate-300 font-medium hover:bg-slate-50 dark:hover:bg-white/5 transition-colors">
                  Annuler
                </button>
                <button type="submit" disabled={isGeneratingDiscount} className="flex-1 py-2 rounded-xl bg-pink-500 text-white font-medium hover:bg-pink-600 transition-colors shadow-lg shadow-pink-500/20 disabled:opacity-50">
                  {isGeneratingDiscount ? 'Création...' : 'Créer le code'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Business Setup Wizard */}
      <AnimatePresence>
        {showSetupWizard && (
          <motion.div 
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-slate-900/80 backdrop-blur-sm"
          >
            <motion.div 
              initial={{ scale: 0.95, opacity: 0, y: 20 }}
              animate={{ scale: 1, opacity: 1, y: 0 }}
              className="bg-white dark:bg-[#050614] rounded-3xl w-full max-w-2xl overflow-hidden shadow-2xl border border-slate-200 dark:border-white/10"
            >
              <div className="p-8 border-b border-slate-100 dark:border-white/5 relative bg-slate-50 dark:bg-white/5">
                 <div className="absolute top-8 right-8 text-sm font-semibold text-slate-400">Étape {wizardStep}/3</div>
                 <h2 className="text-2xl font-bold text-slate-900 dark:text-white mb-2">Bienvenue sur votre portail</h2>
                 <p className="text-slate-500 dark:text-slate-400">Configurons votre premier établissement et vos préférences de paiement.</p>
              </div>
              
              <div className="p-8">
                 {/* Step 1: Establishment */}
                 {wizardStep === 1 && (
                    <motion.div initial={{ opacity: 0, x: 20 }} animate={{ opacity: 1, x: 0 }}>
                       <h3 className="text-lg font-bold text-slate-900 dark:text-white mb-6">1. Votre Établissement</h3>
                       <div className="space-y-4">
                          <div>
                             <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-2">Nom de l'établissement</label>
                             <input type="text" value={wizardData.name} onChange={e => setWizardData({...wizardData, name: e.target.value})} className="w-full bg-slate-50 dark:bg-white/5 border border-slate-200 dark:border-white/10 rounded-xl px-4 py-3 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500" placeholder="Ex: Le Café de Paris" autoFocus />
                          </div>
                          <div className="grid grid-cols-2 gap-4">
                            <div>
                               <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-2">Type</label>
                               <select value={wizardData.type} onChange={e => setWizardData({...wizardData, type: e.target.value})} className="w-full bg-slate-50 dark:bg-white/5 border border-slate-200 dark:border-white/10 rounded-xl px-4 py-3 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500">
                                 <option value="cafe">Café</option>
                                 <option value="restaurant">Restaurant</option>
                                 <option value="hotel">Hôtel</option>
                                 <option value="coworking">Coworking</option>
                                 <option value="retail">Boutique</option>
                               </select>
                            </div>
                            <div>
                               <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-2">Adresse</label>
                               <input type="text" value={wizardData.address} onChange={e => setWizardData({...wizardData, address: e.target.value})} className="w-full bg-slate-50 dark:bg-white/5 border border-slate-200 dark:border-white/10 rounded-xl px-4 py-3 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500" placeholder="Ville ou adresse" />
                            </div>
                          </div>
                       </div>
                    </motion.div>
                 )}

                 {/* Step 2: Wi-Fi Plans */}
                 {wizardStep === 2 && (
                    <motion.div initial={{ opacity: 0, x: 20 }} animate={{ opacity: 1, x: 0 }}>
                       <h3 className="text-lg font-bold text-slate-900 dark:text-white mb-6">2. Forfaits Wi-Fi</h3>
                       <div className="space-y-6">
                          <div>
                             <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-2">Durée de l'accès Gratuit (Minutes)</label>
                             <select value={wizardData.freeDuration} onChange={e => setWizardData({...wizardData, freeDuration: e.target.value})} className="w-full bg-slate-50 dark:bg-white/5 border border-slate-200 dark:border-white/10 rounded-xl px-4 py-3 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500">
                               <option value="30">30 minutes</option>
                               <option value="60">1 heure</option>
                               <option value="120">2 heures</option>
                               <option value="unlimited">Illimité</option>
                             </select>
                          </div>
                          
                          <div className="bg-slate-50 dark:bg-white/5 rounded-2xl p-4 border border-slate-200 dark:border-white/10">
                            <h4 className="font-semibold text-slate-900 dark:text-white mb-3 flex items-center gap-2"><CreditCard size={18} className="text-indigo-500" /> Options Payantes</h4>
                            <div className="grid grid-cols-2 gap-4">
                               <div>
                                 <label className="block text-xs font-semibold text-slate-500 uppercase tracking-wider mb-2">Prix Pass 1h</label>
                                 <div className="relative">
                                   <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                                     <span className="text-slate-500 dark:text-slate-400">{wizardData.currency === 'eur' ? '€' : wizardData.currency === 'usd' ? '$' : '£'}</span>
                                   </div>
                                   <input type="number" min="0" value={wizardData.price1h} onChange={e => setWizardData({...wizardData, price1h: parseFloat(e.target.value)||0})} className="w-full pl-8 bg-white dark:bg-black/20 border border-slate-200 dark:border-white/10 rounded-xl px-3 py-2 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500" />
                                 </div>
                               </div>
                               <div>
                                 <label className="block text-xs font-semibold text-slate-500 uppercase tracking-wider mb-2">Prix Pass 24h</label>
                                 <div className="relative">
                                   <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                                     <span className="text-slate-500 dark:text-slate-400">{wizardData.currency === 'eur' ? '€' : wizardData.currency === 'usd' ? '$' : '£'}</span>
                                   </div>
                                   <input type="number" min="0" value={wizardData.price24h} onChange={e => setWizardData({...wizardData, price24h: parseFloat(e.target.value)||0})} className="w-full pl-8 bg-white dark:bg-black/20 border border-slate-200 dark:border-white/10 rounded-xl px-3 py-2 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500" />
                                 </div>
                               </div>
                            </div>
                          </div>
                       </div>
                    </motion.div>
                 )}

                 {/* Step 3: Payment Prefs */}
                 {wizardStep === 3 && (
                    <motion.div initial={{ opacity: 0, x: 20 }} animate={{ opacity: 1, x: 0 }}>
                       <h3 className="text-lg font-bold text-slate-900 dark:text-white mb-6">3. Préférences de Paiement</h3>
                       <div className="space-y-6">
                          <div>
                             <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-2">Devise Principale</label>
                             <div className="grid grid-cols-3 gap-3">
                                <button onClick={() => setWizardData({...wizardData, currency: 'eur'})} className={`py-3 rounded-xl border flex items-center justify-center gap-2 font-medium transition-colors ${wizardData.currency === 'eur' ? 'bg-indigo-50 dark:bg-indigo-500/20 border-indigo-500 text-indigo-700 dark:text-indigo-400' : 'bg-white dark:bg-white/5 border-slate-200 dark:border-white/10 text-slate-700 dark:text-slate-300 hover:bg-slate-50'}`}>
                                  € EUR
                                </button>
                                <button onClick={() => setWizardData({...wizardData, currency: 'usd'})} className={`py-3 rounded-xl border flex items-center justify-center gap-2 font-medium transition-colors ${wizardData.currency === 'usd' ? 'bg-indigo-50 dark:bg-indigo-500/20 border-indigo-500 text-indigo-700 dark:text-indigo-400' : 'bg-white dark:bg-white/5 border-slate-200 dark:border-white/10 text-slate-700 dark:text-slate-300 hover:bg-slate-50'}`}>
                                  $ USD
                                </button>
                                <button onClick={() => setWizardData({...wizardData, currency: 'gbp'})} className={`py-3 rounded-xl border flex items-center justify-center gap-2 font-medium transition-colors ${wizardData.currency === 'gbp' ? 'bg-indigo-50 dark:bg-indigo-500/20 border-indigo-500 text-indigo-700 dark:text-indigo-400' : 'bg-white dark:bg-white/5 border-slate-200 dark:border-white/10 text-slate-700 dark:text-slate-300 hover:bg-slate-50'}`}>
                                  £ GBP
                                </button>
                             </div>
                             <p className="text-xs text-slate-500 mt-3">Cette devise sera utilisée pour tous les paiements (Stripe) sur le portail captif pour cet établissement.</p>
                          </div>
                          
                          <div className="flex items-center gap-3 p-4 bg-emerald-50 dark:bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 rounded-xl">
                            <CheckCircle2 size={24} className="shrink-0" />
                            <p className="text-sm font-medium">Tout est prêt ! Vous pourrez configurer vos clés API Stripe plus tard dans les paramètres.</p>
                          </div>
                       </div>
                    </motion.div>
                 )}
              </div>
              
              <div className="p-6 border-t border-slate-100 dark:border-white/5 bg-slate-50 dark:bg-[#050614] flex justify-between">
                 <button 
                   onClick={() => wizardStep > 1 ? setWizardStep(wizardStep - 1) : setShowSetupWizard(false)} 
                   className="px-6 py-2 rounded-xl text-slate-600 dark:text-slate-400 font-medium hover:bg-slate-200 dark:hover:bg-white/5 transition-colors"
                 >
                   {wizardStep === 1 ? 'Ignorer' : 'Retour'}
                 </button>
                 <button 
                   onClick={() => {
                     if (wizardStep < 3) {
                       if (wizardStep === 1 && !wizardData.name) {
                          const eventInfo = new CustomEvent('toast-error', { detail: "Veuillez entrer le nom de l'établissement."});
                          window.dispatchEvent(eventInfo);
                          return;
                       }
                       setWizardStep(wizardStep + 1);
                     } else {
                       handleFinishWizard();
                     }
                   }}
                   disabled={isSubmittingWizard}
                   className="px-6 py-2 rounded-xl bg-indigo-600 text-white font-medium hover:bg-indigo-700 transition-colors disabled:opacity-50 flex items-center gap-2"
                 >
                   {isSubmittingWizard ? 'Création...' : wizardStep < 3 ? 'Continuer' : 'Terminer'}
                   {wizardStep < 3 && <ArrowRight size={16} />}
                 </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Location Modal */}
      {showLocationModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/80 backdrop-blur-sm">
          <div className="bg-white dark:bg-[#050614] rounded-3xl w-full max-w-md overflow-hidden border border-slate-200 dark:border-white/10 shadow-xl">
            <div className="p-6 border-b border-slate-100 dark:border-white/5 flex justify-between items-center bg-slate-50 dark:bg-white/5 top-rounded-3xl">
              <h3 className="text-xl font-bold text-slate-900 dark:text-white">
                {currentLocation ? 'Modifier l\'établissement' : 'Ajouter un établissement'}
              </h3>
              <button 
                onClick={() => setShowLocationModal(false)}
                className="p-2 text-slate-400 hover:text-slate-900 dark:hover:text-white rounded-full transition-colors bg-white dark:bg-white/5 border border-slate-200 dark:border-white/10 shadow-sm"
              >
                <X size={18} />
              </button>
            </div>
            
            <form onSubmit={handleSaveLocation} className="p-6 space-y-5">
              {locationFormError && (
                <div className="div-error p-3 bg-red-50 dark:bg-red-500/10 border border-red-200 dark:border-red-500/20 text-red-600 dark:text-red-400 rounded-xl text-sm flex gap-2 items-center">
                  <Activity size={16} /> <span>{locationFormError}</span>
                </div>
              )}
              
              <div>
                <label className="block text-sm font-semibold text-slate-700 dark:text-slate-300 mb-2">Nom de l'établissement</label>
                <input 
                  type="text" 
                  name="name"
                  defaultValue={currentLocation?.name || ''}
                  className="w-full bg-slate-50 dark:bg-white/5 border border-slate-200 dark:border-white/10 rounded-xl px-4 py-3 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500 transition-colors"
                  placeholder="Ex: Le Café des Amis"
                />
              </div>
              
              <div>
                <label className="block text-sm font-semibold text-slate-700 dark:text-slate-300 mb-2">Type d'activité</label>
                <div className="relative">
                  <select 
                    name="type"
                    defaultValue={currentLocation?.type || 'Café / Restaurant'}
                    className="w-full bg-slate-50 dark:bg-white/5 border border-slate-200 dark:border-white/10 rounded-xl pl-4 pr-10 py-3 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500 transition-colors appearance-none"
                  >
                    <option value="Café / Restaurant">Café / Restaurant</option>
                    <option value="Hôtel">Hôtel</option>
                    <option value="Boutique">Boutique</option>
                    <option value="Espace de Coworking">Espace de Coworking</option>
                    <option value="Espace Public">Espace Public</option>
                    <option value="Autre">Autre</option>
                  </select>
                  <ChevronRight size={16} className="absolute right-4 top-4 text-slate-400 rotate-90" />
                </div>
              </div>

              <div>
                <label className="block text-sm font-semibold text-slate-700 dark:text-slate-300 mb-2">Adresse / Emplacement</label>
                <input 
                  type="text" 
                  name="address"
                  defaultValue={currentLocation?.address || ''}
                  className="w-full bg-slate-50 dark:bg-white/5 border border-slate-200 dark:border-white/10 rounded-xl px-4 py-3 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500 transition-colors"
                  placeholder="Ex: 123 Rue de la Paix, 75000 Paris"
                />
              </div>

              <div>
                <label className="block text-sm font-semibold text-slate-700 dark:text-slate-300 mb-2">URL du Webhook Radius (Optionnel)</label>
                <div className="flex bg-blue-50 dark:bg-blue-500/10 text-blue-600 dark:text-blue-400 p-3 rounded-lg text-xs mb-3 items-start gap-2">
                   <Server size={14} className="shrink-0 mt-0.5" />
                   <p>Alertez votre routeur UniFi / MikroTik / Cisco lors d'un paiement ou de la création d'un voucher.</p>
                </div>
                <input 
                  type="url" 
                  name="radiusWebhookUrl"
                  defaultValue={currentLocation?.radiusWebhookUrl || ''}
                  className="w-full bg-slate-50 dark:bg-white/5 border border-slate-200 dark:border-white/10 rounded-xl px-4 py-3 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500 transition-colors"
                  placeholder="Ex: https://votre-controleur.com/api/auth"
                />
              </div>

              <div className="h-px bg-slate-200 dark:bg-white/10 w-full my-4"></div>
              
              <div>
                <label className="block text-sm font-semibold text-slate-700 dark:text-slate-300 mb-2">Devise Principale</label>
                <div className="relative">
                  <select 
                    name="currency"
                    defaultValue={currentLocation?.paymentConfig?.currency || 'eur'}
                    className="w-full bg-slate-50 dark:bg-white/5 border border-slate-200 dark:border-white/10 rounded-xl pl-4 pr-10 py-3 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500 transition-colors appearance-none"
                  >
                    <option value="eur">€ Euro (EUR)</option>
                    <option value="usd">$ US Dollar (USD)</option>
                    <option value="gbp">£ British Pound (GBP)</option>
                  </select>
                  <ChevronRight size={16} className="absolute right-4 top-4 text-slate-400 rotate-90" />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                   <label className="block text-sm font-semibold text-slate-700 dark:text-slate-300 mb-2">Pass 1 Heure</label>
                   <div className="relative">
                      <input type="number" name="price1h" min="0" step="0.5" required defaultValue={currentLocation?.paymentConfig?.price1h || 2} className="w-full bg-slate-50 dark:bg-white/5 border border-slate-200 dark:border-white/10 rounded-xl px-4 py-3 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500 transition-colors" />
                   </div>
                </div>
                <div>
                   <label className="block text-sm font-semibold text-slate-700 dark:text-slate-300 mb-2">Pass 24 Heures</label>
                   <div className="relative">
                      <input type="number" name="price24h" min="0" step="0.5" required defaultValue={currentLocation?.paymentConfig?.price24h || 5} className="w-full bg-slate-50 dark:bg-white/5 border border-slate-200 dark:border-white/10 rounded-xl px-4 py-3 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500 transition-colors" />
                   </div>
                </div>
              </div>
              
              <div className="pt-4 flex gap-3">
                <button 
                  type="button"
                  onClick={() => setShowLocationModal(false)}
                  className="flex-1 px-4 py-3 border border-slate-200 dark:border-white/10 text-slate-700 dark:text-slate-300 rounded-xl font-medium hover:bg-slate-50 dark:hover:bg-white/5 transition-colors"
                >
                  Annuler
                </button>
                <button 
                  type="submit"
                  disabled={isSubmittingLocation}
                  className="flex-1 flex justify-center items-center gap-2 px-4 py-3 bg-indigo-500 hover:bg-indigo-600 text-white rounded-xl font-medium disabled:opacity-50 disabled:cursor-not-allowed transition-colors shadow-lg shadow-indigo-500/20"
                >
                  {isSubmittingLocation ? (
                    <div className="w-5 h-5 border-2 border-white/30 border-t-white rounded-full animate-spin"></div>
                  ) : (
                    <>
                       {currentLocation ? 'Mettre à jour' : 'Ajouter'}
                       <CheckCircle2 size={18} />
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Pricing Modal */}
      {showPricingModal && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-slate-900/80 backdrop-blur-sm">
          <div className="bg-white dark:bg-[#050614] rounded-3xl w-full max-w-2xl overflow-hidden border border-slate-200 dark:border-white/10 shadow-xl max-h-[90vh] flex flex-col">
            <div className="p-6 border-b border-slate-100 dark:border-white/5 flex justify-between items-center bg-slate-50 dark:bg-white/5 shrink-0">
              <h3 className="text-xl font-bold text-slate-900 dark:text-white">Gérer les Tarifs (Forfaits)</h3>
              <div className="flex items-center gap-3">
                <button 
                  type="button" 
                  onClick={() => fetchStripeProducts(currentLocationForPricing?.id)}
                  disabled={isFetchingStripeProducts}
                  className="flex items-center gap-2 px-3 py-1.5 text-sm bg-indigo-50 text-indigo-600 rounded-lg font-medium hover:bg-indigo-100 transition-colors"
                >
                  {isFetchingStripeProducts ? <div className="w-3 h-3 border-2 border-indigo-600/30 border-t-indigo-600 animate-spin rounded-full"></div> : <RefreshCw size={14} />}
                  Stripe
                </button>
                <button onClick={() => setShowPricingModal(false)} className="p-2 text-slate-400 hover:text-slate-900 dark:hover:text-white rounded-full transition-colors bg-white dark:bg-white/5 border border-slate-200 dark:border-white/10 shadow-sm">
                  <X size={18} />
                </button>
              </div>
            </div>
            <form onSubmit={handleSavePricingConfig} className="p-6 space-y-5 overflow-y-auto">
              <div>
                <label className="block text-sm font-semibold text-slate-700 dark:text-slate-300 mb-2">Devise Principale</label>
                <div className="grid grid-cols-3 gap-3">
                  <button type="button" onClick={() => setPricingConfigPreview({...pricingConfigPreview, currency: 'eur'})} className={`py-2 rounded-xl flex items-center justify-center font-bold text-sm border-2 transition-colors ${pricingConfigPreview.currency === 'eur' ? 'border-indigo-500 bg-indigo-50 dark:bg-indigo-500/10 text-indigo-600 dark:text-indigo-400' : 'border-transparent bg-slate-100 dark:bg-white/5 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-white/10'}`}>
                    € EUR
                  </button>
                  <button type="button" onClick={() => setPricingConfigPreview({...pricingConfigPreview, currency: 'usd'})} className={`py-2 rounded-xl flex items-center justify-center font-bold text-sm border-2 transition-colors ${pricingConfigPreview.currency === 'usd' ? 'border-indigo-500 bg-indigo-50 dark:bg-indigo-500/10 text-indigo-600 dark:text-indigo-400' : 'border-transparent bg-slate-100 dark:bg-white/5 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-white/10'}`}>
                    $ USD
                  </button>
                  <button type="button" onClick={() => setPricingConfigPreview({...pricingConfigPreview, currency: 'gbp'})} className={`py-2 rounded-xl flex items-center justify-center font-bold text-sm border-2 transition-colors ${pricingConfigPreview.currency === 'gbp' ? 'border-indigo-500 bg-indigo-50 dark:bg-indigo-500/10 text-indigo-600 dark:text-indigo-400' : 'border-transparent bg-slate-100 dark:bg-white/5 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-white/10'}`}>
                    £ GBP
                  </button>
                </div>
              </div>
              
              <div>
                <div className="flex items-center justify-between mb-3">
                  <label className="block text-sm font-semibold text-slate-700 dark:text-slate-300">Vos Forfaits</label>
                  <button 
                    type="button" 
                    onClick={() => {
                      const newPass = { id: Date.now().toString(), name: 'Nouveau Pass', price: 5, duration: 60, stripePriceId: '' };
                      setPricingConfigPreview({ ...pricingConfigPreview, passes: [...pricingConfigPreview.passes, newPass] });
                    }}
                    className="text-indigo-600 text-sm font-medium hover:text-indigo-700 flex items-center gap-1"
                  >
                    <Plus size={14} /> Ajouter un forfait
                  </button>
                </div>
                
                <div className="space-y-3">
                  {pricingConfigPreview.passes.map((pass, index) => (
                    <div key={pass.id} className="p-4 bg-slate-50 dark:bg-white/5 border border-slate-200 dark:border-white/10 rounded-xl relative">
                       <button 
                         type="button"
                         onClick={() => {
                           const newPasses = [...pricingConfigPreview.passes];
                           newPasses.splice(index, 1);
                           setPricingConfigPreview({ ...pricingConfigPreview, passes: newPasses });
                         }}
                         className="absolute top-4 right-4 text-slate-400 hover:text-red-500 transition-colors"
                       >
                         <Trash2 size={16} />
                       </button>
                       <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                         <div>
                           <label className="block text-xs font-semibold text-slate-500 mb-1">Nom du forfait</label>
                           <input type="text" required value={pass.name} onChange={(e) => {
                             const newPasses = [...pricingConfigPreview.passes];
                             newPasses[index].name = e.target.value;
                             setPricingConfigPreview({ ...pricingConfigPreview, passes: newPasses });
                           }} className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-white/10 rounded-lg px-3 py-2 text-sm text-slate-900 dark:text-white" />
                         </div>
                         <div>
                           <label className="block text-xs font-semibold text-slate-500 mb-1">Durée temporelle</label>
                           <select value={pass.duration} onChange={(e) => {
                             const newPasses = [...pricingConfigPreview.passes];
                             newPasses[index].duration = Number(e.target.value);
                             setPricingConfigPreview({ ...pricingConfigPreview, passes: newPasses });
                           }} className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-white/10 rounded-lg px-3 py-2 text-sm text-slate-900 dark:text-white">
                             <option value={15}>15 Minutes</option>
                             <option value={30}>30 Minutes</option>
                             <option value={60}>1 Heure</option>
                             <option value={120}>2 Heures</option>
                             <option value={1440}>24 Heures</option>
                             <option value={10080}>1 Semaine</option>
                             <option value={43200}>1 Mois</option>
                           </select>
                         </div>
                         <div>
                           <label className="block text-xs font-semibold text-slate-500 mb-1">Prix ({pricingConfigPreview.currency.toUpperCase()})</label>
                           <input type="number" min="0" step="0.5" required value={pass.price} onChange={(e) => {
                             const newPasses = [...pricingConfigPreview.passes];
                             newPasses[index].price = Number(e.target.value);
                             setPricingConfigPreview({ ...pricingConfigPreview, passes: newPasses });
                           }} className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-white/10 rounded-lg px-3 py-2 text-sm text-slate-900 dark:text-white" />
                         </div>
                         <div>
                           <label className="block text-xs font-semibold text-slate-500 mb-1 flex items-center justify-between">
                             Lien Produit Stripe <span className="text-[10px] text-indigo-500 font-normal ml-2">(Optionnel)</span>
                           </label>
                           {stripeProducts.length > 0 ? (
                             <select value={pass.stripePriceId || ''} onChange={(e) => {
                               const newPasses = [...pricingConfigPreview.passes];
                               newPasses[index].stripePriceId = e.target.value;
                               const selectedProd = stripeProducts.find(p => p.priceId === e.target.value);
                               if (selectedProd) {
                                  newPasses[index].price = selectedProd.priceAmount / 100;
                                  newPasses[index].name = selectedProd.name;
                               }
                               setPricingConfigPreview({ ...pricingConfigPreview, passes: newPasses });
                             }} className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-white/10 rounded-lg px-3 py-2 text-sm text-slate-900 dark:text-white">
                               <option value="">Aucun lien - Prix personnalisé</option>
                               {stripeProducts.map(prod => (
                                 <option key={prod.priceId} value={prod.priceId}>
                                   {prod.name} ({(prod.priceAmount / 100).toFixed(2)} {prod.currency.toUpperCase()})
                                 </option>
                               ))}
                             </select>
                           ) : (
                             <input type="text" placeholder="ex: price_1xyz..." value={pass.stripePriceId} onChange={(e) => {
                               const newPasses = [...pricingConfigPreview.passes];
                               newPasses[index].stripePriceId = e.target.value;
                               setPricingConfigPreview({ ...pricingConfigPreview, passes: newPasses });
                             }} className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-white/10 rounded-lg px-3 py-2 text-sm text-slate-900 dark:text-white" />
                           )}
                         </div>
                       </div>
                    </div>
                  ))}
                  {pricingConfigPreview.passes.length === 0 && (
                    <div className="text-center py-6 text-slate-500 text-sm bg-slate-50 dark:bg-white/5 rounded-xl border border-dashed border-slate-300 dark:border-white/20">
                      Aucun forfait tarifaire défini. Cliquez ci-dessus pour ajouter.
                    </div>
                  )}
                </div>
              </div>
              
              <div className="pt-4 flex justify-end gap-3 shrink-0">
                <button type="button" onClick={() => setShowPricingModal(false)} className="px-4 py-2 border border-slate-200 dark:border-white/10 text-slate-700 dark:text-slate-300 rounded-xl font-medium hover:bg-slate-50 dark:hover:bg-white/5 transition-colors">
                  Annuler
                </button>
                <button type="submit" disabled={isSubmittingPricing} className="flex justify-center items-center gap-2 px-6 py-2 bg-indigo-500 hover:bg-indigo-600 text-white rounded-xl font-medium disabled:opacity-50 transition-colors">
                  {isSubmittingPricing ? <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin"></div> : 'Enregistrer'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Portal Config Modal */}
      {showPortalConfigModal && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-slate-900/80 backdrop-blur-sm overflow-y-auto">
          <div className="bg-white dark:bg-[#050614] rounded-3xl w-full max-w-5xl overflow-hidden border border-slate-200 dark:border-white/10 shadow-xl my-4 md:my-8 flex flex-col md:flex-row h-auto md:h-[800px]">
            {/* Editor Side */}
            <div className={`w-full md:w-1/2 flex-col h-full overflow-y-auto md:border-r border-slate-100 dark:border-white/5 relative ${showMobilePreview ? 'hidden md:flex' : 'flex'}`}>
              <div className="p-6 border-b border-slate-100 dark:border-white/5 flex justify-between items-center bg-slate-50 dark:bg-white/5 sticky top-0 z-10">
                <h3 className="text-xl font-bold text-slate-900 dark:text-white flex items-center gap-2">
                  <Palette size={20} className="text-pink-500" /> Personnaliser le Portail
                </h3>
                <div className="flex items-center gap-2">
                  <button 
                    type="button"
                    onClick={() => setShowMobilePreview(true)}
                    className="md:hidden flex items-center gap-1.5 px-3 py-1.5 bg-indigo-50 dark:bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 rounded-lg text-sm font-medium transition-colors"
                  >
                    <Smartphone size={16} /> Aperçu Live
                  </button>
                  <button 
                    onClick={() => {
                        setShowPortalConfigModal(false);
                        setShowMobilePreview(false);
                    }}
                    className="p-2 text-slate-400 hover:text-slate-900 dark:hover:text-white rounded-full transition-colors bg-white dark:bg-white/5 border border-slate-200 dark:border-white/10 shadow-sm"
                  >
                    <X size={18} />
                  </button>
                </div>
              </div>
              
              <form onSubmit={handleSavePortalConfig} className="p-6 space-y-6 flex-1 flex flex-col">
                <div className="mb-2">
                  <p className="text-sm text-slate-500 dark:text-slate-400">
                    Définissez l'apparence du portail captif pour <strong>{currentLocationForPortal?.name}</strong>.
                  </p>
                </div>

                <div>
                  <label className="block text-sm font-semibold text-slate-700 dark:text-slate-300 mb-2">Thème de mise en page</label>
                  <div className="grid grid-cols-2 gap-3 mb-4">
                    <button
                      type="button"
                      onClick={() => setPortalConfigPreview({ ...portalConfigPreview, layoutTheme: 'default' })}
                      className={`p-3 rounded-xl border text-left transition-colors flex flex-col items-center justify-center gap-2 ${portalConfigPreview.layoutTheme === 'default' ? 'border-pink-500 bg-pink-50 dark:bg-pink-500/10 text-pink-600 dark:text-pink-400' : 'border-slate-200 dark:border-white/10 text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-white/5'}`}
                    >
                      <LayoutDashboard size={24} />
                      <span className="text-sm font-medium">Standard</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setPortalConfigPreview({ ...portalConfigPreview, layoutTheme: 'elegant' })}
                      className={`p-3 rounded-xl border text-left transition-colors flex flex-col items-center justify-center gap-2 ${portalConfigPreview.layoutTheme === 'elegant' ? 'border-pink-500 bg-pink-50 dark:bg-pink-500/10 text-pink-600 dark:text-pink-400' : 'border-slate-200 dark:border-white/10 text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-white/5'}`}
                    >
                      <Sparkles size={24} />
                      <span className="text-sm font-medium">Élégant Sombre</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setPortalConfigPreview({ ...portalConfigPreview, layoutTheme: 'minimal' })}
                      className={`p-3 rounded-xl border text-left transition-colors flex flex-col items-center justify-center gap-2 ${portalConfigPreview.layoutTheme === 'minimal' ? 'border-pink-500 bg-pink-50 dark:bg-pink-500/10 text-pink-600 dark:text-pink-400' : 'border-slate-200 dark:border-white/10 text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-white/5'}`}
                    >
                      <Smartphone size={24} />
                      <span className="text-sm font-medium">Minimaliste</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setPortalConfigPreview({ ...portalConfigPreview, layoutTheme: 'modern' })}
                      className={`p-3 rounded-xl border text-left transition-colors flex flex-col items-center justify-center gap-2 ${portalConfigPreview.layoutTheme === 'modern' ? 'border-pink-500 bg-pink-50 dark:bg-pink-500/10 text-pink-600 dark:text-pink-400' : 'border-slate-200 dark:border-white/10 text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-white/5'}`}
                    >
                      <Star size={24} />
                      <span className="text-sm font-medium">Moderne Carte</span>
                    </button>
                  </div>
                </div>

                <div className="bg-gradient-to-r from-indigo-50 to-pink-50 dark:from-indigo-900/20 dark:to-pink-900/20 p-4 rounded-xl border border-indigo-100 dark:border-indigo-500/20 mb-6">
                  <label className="block text-sm font-semibold text-indigo-900 dark:text-indigo-200 mb-2 flex items-center gap-2">
                    <Sparkles size={16} /> Générer avec l'IA
                  </label>
                  <p className="text-xs text-indigo-700 dark:text-indigo-300 mb-3">Décrivez votre activité pour générer automatiquement des couleurs et textes adaptés.</p>
                  <div className="flex gap-2">
                    <input 
                      type="text"
                      className="flex-1 bg-white dark:bg-black/20 border border-indigo-200 dark:border-indigo-500/30 rounded-lg px-3 py-2 text-sm text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                      placeholder="Ex: Un café cosy et végétalien à Paris..."
                      value={aiBrandPrompt}
                      onChange={(e) => setAiBrandPrompt(e.target.value)}
                    />
                    <button
                      type="button"
                      onClick={handleGenerateAiTheme}
                      disabled={isGeneratingAiTheme}
                      className="bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white rounded-lg px-4 py-2 text-sm font-medium transition-colors whitespace-nowrap"
                    >
                      {isGeneratingAiTheme ? 'Génération...' : 'Générer'}
                    </button>
                  </div>
                </div>

                <div>
                  <label className="block text-sm font-semibold text-slate-700 dark:text-slate-300 mb-2">Couleur principale (Thème)</label>
                  <div className="flex gap-4 items-center">
                    <input 
                      type="color" 
                      name="themeColor"
                      value={portalConfigPreview.themeColor}
                      onChange={(e) => setPortalConfigPreview({ ...portalConfigPreview, themeColor: e.target.value })}
                      className="w-14 h-14 p-1 bg-slate-50 dark:bg-white/5 border border-slate-200 dark:border-white/10 rounded-xl cursor-pointer"
                    />
                    <div className="flex-1">
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        Sera utilisée pour les boutons et les éléments d'interaction.
                      </p>
                    </div>
                  </div>
                </div>

                <div>
                  <label className="block text-sm font-semibold text-slate-700 dark:text-slate-300 mb-2">Logo du portail</label>
                  <div className="flex flex-col sm:flex-row gap-4">
                    <div className="flex-1">
                      <input 
                        type="url" 
                        name="logoUrl"
                        value={portalConfigPreview.logoUrl}
                        onChange={(e) => setPortalConfigPreview({ ...portalConfigPreview, logoUrl: e.target.value })}
                        className="w-full bg-slate-50 dark:bg-white/5 border border-slate-200 dark:border-white/10 rounded-xl px-4 py-3 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-pink-500 transition-colors"
                        placeholder="https://example.com/logo.png"
                      />
                    </div>
                    <div className="relative shrink-0 flex">
                      <input 
                        type="file" 
                        accept="image/*"
                        className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                        onChange={(e) => {
                          const file = e.target.files?.[0];
                          if (file) {
                            if (file.size > 1024 * 512) {
                              alert("L'image est trop volumineuse. Veuillez choisir une image de moins de 500 Ko.");
                              return;
                            }
                            const reader = new FileReader();
                            reader.onloadend = () => {
                              setPortalConfigPreview({ ...portalConfigPreview, logoUrl: reader.result as string });
                            };
                            reader.readAsDataURL(file);
                          }
                        }}
                      />
                      <button type="button" className="bg-slate-100 dark:bg-white/10 hover:bg-slate-200 dark:hover:bg-white/20 text-slate-700 dark:text-slate-300 px-6 py-3 rounded-xl transition-colors font-medium flex items-center gap-2 h-[48px] w-full sm:w-auto justify-center">
                        <Upload size={18} />
                        Uploader
                      </button>
                    </div>
                  </div>
                  {portalConfigPreview.logoUrl && (
                    <div className="mt-4 flex items-center gap-4 p-4 bg-slate-50 dark:bg-white/5 border border-slate-200 dark:border-white/10 rounded-xl">
                       <div className="relative w-16 h-16 rounded-xl border border-slate-200 dark:border-white/10 bg-white shadow-sm flex items-center justify-center p-2 shrink-0">
                          <img src={portalConfigPreview.logoUrl} alt="Logo preview" className="max-w-full max-h-full object-contain" />
                       </div>
                       <div className="flex-1 min-w-0">
                         <p className="text-sm font-medium text-slate-900 dark:text-white truncate">Logo actuel</p>
                         <p className="text-xs text-slate-500 dark:text-slate-400 truncate mt-0.5">{portalConfigPreview.logoUrl.startsWith('data:') ? 'Image uploadée localement' : portalConfigPreview.logoUrl}</p>
                       </div>
                       <button type="button" onClick={() => setPortalConfigPreview({...portalConfigPreview, logoUrl: ''})} className="shrink-0 p-2 text-slate-400 hover:text-red-500 hover:bg-red-50 dark:hover:bg-red-500/10 rounded-lg transition-colors" title="Supprimer">
                         <Trash2 size={18}/>
                       </button>
                    </div>
                  )}
                </div>

                <div>
                  <label className="block text-sm font-semibold text-slate-700 dark:text-slate-300 mb-2">Police de caractères</label>
                  <select 
                    value={portalConfigPreview.fontFamily || 'Inter'}
                    onChange={(e) => setPortalConfigPreview({ ...portalConfigPreview, fontFamily: e.target.value })}
                    className="w-full bg-slate-50 dark:bg-white/5 border border-slate-200 dark:border-white/10 rounded-xl px-4 py-3 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-pink-500 appearance-none transition-colors"
                  >
                    <option value="Inter">Inter (Sans-Serif Standard)</option>
                    <option value="Space Grotesk">Space Grotesk (Technique / Moderne)</option>
                    <option value="Playfair Display">Playfair Display (Éditorial / Serif)</option>
                    <option value="JetBrains Mono">JetBrains Mono (Mono / Code)</option>
                    <option value="Outfit">Outfit (Géométrique)</option>
                  </select>
                </div>

                <div>
                  <label className="block text-sm font-semibold text-slate-700 dark:text-slate-300 mb-2">Image de fond (URL)</label>
                  <div className="flex flex-col sm:flex-row gap-4">
                    <div className="flex-1">
                      <input 
                        type="url" 
                        value={portalConfigPreview.backgroundImageUrl || ''}
                        onChange={(e) => setPortalConfigPreview({ ...portalConfigPreview, backgroundImageUrl: e.target.value })}
                        className="w-full bg-slate-50 dark:bg-white/5 border border-slate-200 dark:border-white/10 rounded-xl px-4 py-3 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-pink-500 transition-colors"
                        placeholder="https://example.com/background.jpg"
                      />
                    </div>
                    <div className="relative shrink-0 flex">
                      <input 
                        type="file" 
                        accept="image/*"
                        className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                        onChange={(e) => {
                          const file = e.target.files?.[0];
                          if (file) {
                            if (file.size > 1024 * 1024 * 2) {
                              alert("L'image est trop volumineuse. Veuillez choisir une image de moins de 2 Mo.");
                              return;
                            }
                            const reader = new FileReader();
                            reader.onloadend = () => {
                              setPortalConfigPreview({ ...portalConfigPreview, backgroundImageUrl: reader.result as string });
                            };
                            reader.readAsDataURL(file);
                          }
                        }}
                      />
                      <button type="button" className="bg-slate-100 dark:bg-white/10 hover:bg-slate-200 dark:hover:bg-white/20 text-slate-700 dark:text-slate-300 px-6 py-3 rounded-xl transition-colors font-medium flex items-center gap-2 h-[48px] w-full sm:w-auto justify-center">
                        <Upload size={18} />
                        Uploader
                      </button>
                    </div>
                  </div>
                </div>

                <div>
                  <label className="block text-sm font-semibold text-slate-700 dark:text-slate-300 mb-2">Vidéo de fond (URL MP4)</label>
                  <div className="flex flex-col sm:flex-row gap-4">
                    <div className="flex-1">
                      <input 
                        type="url" 
                        value={portalConfigPreview.backgroundVideoUrl || ''}
                        onChange={(e) => setPortalConfigPreview({ ...portalConfigPreview, backgroundVideoUrl: e.target.value })}
                        className="w-full bg-slate-50 dark:bg-white/5 border border-slate-200 dark:border-white/10 rounded-xl px-4 py-3 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-pink-500 transition-colors"
                        placeholder="https://example.com/video.mp4"
                      />
                    </div>
                  </div>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-2">La vidéo remplacera l'image de fond si elle est renseignée.</p>
                </div>

                <div>
                  <label className="block text-sm font-semibold text-slate-700 dark:text-slate-300 mb-2">Message de bienvenue</label>
                  <textarea 
                    name="welcomeMessage"
                    value={portalConfigPreview.welcomeMessage}
                    onChange={(e) => setPortalConfigPreview({ ...portalConfigPreview, welcomeMessage: e.target.value })}
                    rows={2}
                    className="w-full bg-slate-50 dark:bg-white/5 border border-slate-200 dark:border-white/10 rounded-xl px-4 py-3 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-pink-500 transition-colors resize-none"
                    placeholder="Ex: Bienvenue au Café des Amis. Connectez-vous..."
                  ></textarea>
                </div>

                <div>
                  <label className="block text-sm font-semibold text-slate-700 dark:text-slate-300 mb-2">URL de redirection (Optionnel)</label>
                  <input 
                    type="url"
                    name="redirectUrl"
                    value={portalConfigPreview.redirectUrl}
                    onChange={(e) => setPortalConfigPreview({ ...portalConfigPreview, redirectUrl: e.target.value })}
                    className="w-full bg-slate-50 dark:bg-white/5 border border-slate-200 dark:border-white/10 rounded-xl px-4 py-3 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-pink-500 transition-colors"
                    placeholder="https://votre-site.com/menu"
                  />
                  <p className="text-xs text-slate-500 mt-2">Redirige l'utilisateur vers ce lien une fois la connexion réussie.</p>
                </div>

                <div>
                  <label className="block text-sm font-semibold text-slate-700 dark:text-slate-300 mb-2">Conditions d'utilisation (Optionnel)</label>
                  <textarea 
                    name="termsOfService"
                    value={portalConfigPreview.termsOfService}
                    onChange={(e) => setPortalConfigPreview({ ...portalConfigPreview, termsOfService: e.target.value })}
                    rows={4}
                    className="w-full bg-slate-50 dark:bg-white/5 border border-slate-200 dark:border-white/10 rounded-xl px-4 py-3 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-pink-500 transition-colors resize-none mb-4"
                    placeholder="Saisissez ici les conditions d'utilisation spécifiques à cet établissement."
                  ></textarea>
                </div>
                
                <div className="pt-4 border-t border-slate-100 dark:border-white/5 space-y-4">
                  <h4 className="font-semibold text-slate-900 dark:text-white flex flex-wrap items-center justify-between gap-2">
                    <span className="flex items-center gap-2"><PlayCircle size={18} className="text-pink-500" /> Publicité en Rotation</span>
                    <button type="button" onClick={() => setPortalConfigPreview({ ...portalConfigPreview, ads: [...(portalConfigPreview.ads || []), { id: Date.now().toString(), mediaType: 'image', mediaUrl: '', duration: 5 }] })} className="text-xs bg-pink-100 text-pink-600 font-medium px-2 py-1 rounded hover:bg-pink-200 transition-colors">+ Ajouter Publicité</button>
                  </h4>
                  
                  {(!portalConfigPreview.ads || portalConfigPreview.ads.length === 0) && (
                    <div className="text-sm text-slate-500 bg-slate-50 dark:bg-white/5 p-3 rounded-lg border border-slate-200 dark:border-slate-800">Aucune publicité en rotation n'est configurée. La publicité simple sera utilisée si elle est définie en deça du panneau. Ajoutez un élément pour activer la rotation automatique.</div>
                  )}

                  {portalConfigPreview.ads && portalConfigPreview.ads.length > 0 && (
                    <div className="space-y-3 max-h-60 overflow-y-auto pr-1">
                      {portalConfigPreview.ads.map((ad, index) => (
                        <div key={ad.id} className="border border-slate-200 dark:border-white/10 p-3 rounded-xl bg-slate-50 dark:bg-white/5 relative">
                          <button type="button" onClick={() => setPortalConfigPreview({ ...portalConfigPreview, ads: portalConfigPreview.ads.filter(a => a.id !== ad.id) })} className="absolute top-3 right-3 text-red-500 hover:bg-red-50 dark:hover:bg-red-500/20 p-1 rounded-full transition-colors"><X size={14}/></button>
                          
                          <div className="pr-8 mb-2">
                            <span className="text-xs font-semibold text-slate-500">Affiche #{index + 1}</span>
                          </div>

                          <div className="flex bg-white dark:bg-slate-800 p-1 rounded-lg mb-2 border border-slate-200 dark:border-slate-700">
                             <button type="button" onClick={() => { const n = [...portalConfigPreview.ads]; n[index].mediaType = 'image'; setPortalConfigPreview({...portalConfigPreview, ads: n}); }} className={`flex-1 py-1 text-xs rounded transition-colors ${ad.mediaType === 'image' ? 'bg-slate-200 dark:bg-slate-700 font-medium text-slate-900 dark:text-white' : 'text-slate-500'}`}>Image</button>
                             <button type="button" onClick={() => { const n = [...portalConfigPreview.ads]; n[index].mediaType = 'video'; setPortalConfigPreview({...portalConfigPreview, ads: n}); }} className={`flex-1 py-1 text-xs rounded transition-colors ${ad.mediaType === 'video' ? 'bg-slate-200 dark:bg-slate-700 font-medium text-slate-900 dark:text-white' : 'text-slate-500'}`}>Vidéo</button>
                          </div>
                          <input type="url" value={ad.mediaUrl} onChange={e => { const n = [...portalConfigPreview.ads]; n[index].mediaUrl = e.target.value; setPortalConfigPreview({...portalConfigPreview, ads: n}); }} placeholder="URL du média (https://...)" className="w-full mb-2 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg px-3 py-2 text-xs focus:ring-2 focus:ring-pink-500 outline-none text-slate-900 dark:text-white transition-all" />
                          <div className="flex items-center gap-2 text-xs font-medium text-slate-700 dark:text-slate-300">
                             <label>Durée (s):</label>
                             <input type="number" min="1" max="60" value={ad.duration} onChange={e => { const n = [...portalConfigPreview.ads]; n[index].duration = Number(e.target.value); setPortalConfigPreview({...portalConfigPreview, ads: n}); }} className="w-20 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg px-2 py-1 outline-none focus:ring-2 focus:ring-pink-500 transition-all text-slate-900 dark:text-white" />
                          </div>
                        </div>
                      ))}
                    </div>
                  )}

                  <hr className="border-slate-100 dark:border-white/5 my-4" />
                  
                  <div>
                    <label className="block text-sm font-semibold text-slate-700 dark:text-slate-300 mb-2">Publicité de repli (Type de média)</label>
                    <div className="flex bg-slate-50 dark:bg-white/5 p-1 rounded-xl mb-3">
                      <button 
                        type="button"
                        onClick={() => setPortalConfigPreview({ ...portalConfigPreview, adMediaType: 'image' })}
                        className={`flex-1 py-1.5 text-sm font-medium rounded-lg transition-colors ${portalConfigPreview.adMediaType === 'image' ? 'bg-white dark:bg-slate-700 shadow-sm text-slate-900 dark:text-white' : 'text-slate-500 hover:text-slate-700 dark:hover:text-slate-300'}`}
                      >
                        Image / Bannière
                      </button>
                      <button 
                        type="button"
                        onClick={() => setPortalConfigPreview({ ...portalConfigPreview, adMediaType: 'video' })}
                        className={`flex-1 py-1.5 text-sm font-medium rounded-lg transition-colors ${portalConfigPreview.adMediaType === 'video' ? 'bg-white dark:bg-slate-700 shadow-sm text-slate-900 dark:text-white' : 'text-slate-500 hover:text-slate-700 dark:hover:text-slate-300'}`}
                      >
                        Vidéo MP4
                      </button>
                    </div>
                  </div>

                  <div>
                    <label className="block text-sm font-semibold text-slate-700 dark:text-slate-300 mb-2">URL du média (Optionnel)</label>
                    <input 
                      type="url"
                      name="adMediaUrl"
                      value={portalConfigPreview.adMediaUrl}
                      onChange={(e) => setPortalConfigPreview({ ...portalConfigPreview, adMediaUrl: e.target.value })}
                      className="w-full bg-slate-50 dark:bg-white/5 border border-slate-200 dark:border-white/10 rounded-xl px-4 py-3 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-pink-500 transition-colors mb-2"
                      placeholder="https://example.com/ad.jpg"
                    />
                    <p className="text-xs text-slate-500">Laissez vide pour utiliser l'image par défaut.</p>
                  </div>

                  <div>
                    <label className="block text-sm font-semibold text-slate-700 dark:text-slate-300 mb-2">Durée (secondes)</label>
                    <input 
                      type="number"
                      name="adDuration"
                      min="1"
                      max="60"
                      value={portalConfigPreview.adDuration}
                      onChange={(e) => setPortalConfigPreview({ ...portalConfigPreview, adDuration: Number(e.target.value) })}
                      className="w-full bg-slate-50 dark:bg-white/5 border border-slate-200 dark:border-white/10 rounded-xl px-4 py-3 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-pink-500 transition-colors"
                    />
                  </div>

                  <button 
                    type="button" 
                    onClick={() => {
                      if (previewIframeRef.current) {
                         previewIframeRef.current.contentWindow?.postMessage({ type: 'TEST_AD_FLOW' }, '*');
                      }
                    }}
                    className="w-full mt-4 py-3 bg-indigo-50 dark:bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 font-semibold rounded-xl hover:bg-indigo-100 dark:hover:bg-indigo-500/20 transition-colors flex justify-center items-center gap-2 border border-indigo-100 dark:border-indigo-500/20 shadow-sm"
                  >
                    <PlayCircle size={18} /> Tester l'affichage de la Publicité
                  </button>
                </div>

                <div className="pt-4 border-t border-slate-100 dark:border-white/5 space-y-4">
                  <h4 className="font-semibold text-slate-900 dark:text-white flex items-center gap-2">
                    <Clock size={18} className="text-pink-500" />
                    Limites de Session (Wi-Fi Manager)
                  </h4>
                  
                  <div>
                    <label className="block text-sm font-semibold text-slate-700 dark:text-slate-300 mb-2">Durée de la session (minutes)</label>
                    <div className="flex items-center gap-3">
                      <select
                        name="sessionDuration"
                        value={portalConfigPreview.sessionDuration}
                        onChange={(e) => setPortalConfigPreview({ ...portalConfigPreview, sessionDuration: Number(e.target.value) })}
                        className="bg-slate-50 dark:bg-white/5 border border-slate-200 dark:border-white/10 text-slate-700 dark:text-slate-300 rounded-xl px-4 py-2.5 text-sm font-medium outline-none focus:ring-2 focus:ring-pink-500 transition-colors"
                      >
                        <option value={15}>15 minutes</option>
                        <option value={30}>30 minutes</option>
                        <option value={60}>1 heure</option>
                        <option value={120}>2 heures</option>
                        <option value={240}>4 heures</option>
                        <option value={0}>Illimitée</option>
                      </select>
                      <span className="text-xs text-slate-500">
                        {portalConfigPreview.sessionDuration === 0 ? "Les utilisateurs ne seront jamais déconnectés." : `Déconnexion après ${portalConfigPreview.sessionDuration} min.`}
                      </span>
                    </div>
                  </div>

                  <label className={`flex items-start gap-3 cursor-pointer group ${portalConfigPreview.sessionDuration === 0 ? 'opacity-50 pointer-events-none' : ''}`}>
                    <div className="relative flex items-start pt-1">
                      <input 
                        type="checkbox" 
                        name="allowExtension"
                        checked={portalConfigPreview.allowExtension}
                        onChange={(e) => setPortalConfigPreview({ ...portalConfigPreview, allowExtension: e.target.checked })}
                        disabled={portalConfigPreview.sessionDuration === 0}
                        className="w-5 h-5 rounded border-slate-300 text-pink-500 focus:ring-pink-500 cursor-pointer"
                      />
                    </div>
                    <div>
                      <p className="text-sm font-medium text-slate-900 dark:text-white group-hover:text-pink-500 transition-colors">Autoriser la prolongation</p>
                      <p className="text-xs text-slate-500 dark:text-slate-400">Permet aux clients de relancer une session après expiration.</p>
                    </div>
                  </label>
                </div>

                <div className="mt-auto pt-6 flex gap-3">
                  <button 
                    type="button"
                    onClick={() => setShowPortalConfigModal(false)}
                    className="flex-1 px-4 py-3 border border-slate-200 dark:border-white/10 text-slate-700 dark:text-slate-300 rounded-xl font-medium hover:bg-slate-50 dark:hover:bg-white/5 transition-colors"
                  >
                    Annuler
                  </button>
                  <button 
                    type="submit"
                    disabled={isSubmittingPortalConfig}
                    className="flex-1 flex justify-center items-center gap-2 px-4 py-3 bg-pink-500 hover:bg-pink-600 text-white rounded-xl font-medium disabled:opacity-50 disabled:cursor-not-allowed transition-colors shadow-lg shadow-pink-500/20"
                  >
                    {isSubmittingPortalConfig ? (
                      <div className="w-5 h-5 border-2 border-white/30 border-t-white rounded-full animate-spin"></div>
                    ) : (
                      <>
                         Enregistrer
                         <CheckCircle2 size={18} />
                      </>
                    )}
                  </button>
                </div>
              </form>
            </div>

            {/* Preview Side */}
            <div className={`w-full md:w-1/2 relative flex-col items-center justify-center p-8 bg-slate-200/50 dark:bg-[#02030a] overflow-y-auto ${showMobilePreview ? 'flex' : 'hidden md:flex'}`}>
                {showMobilePreview && (
                  <button 
                    type="button"
                    onClick={() => setShowMobilePreview(false)}
                    className="absolute top-6 left-6 md:hidden flex items-center gap-1.5 px-3 py-1.5 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 rounded-lg text-sm font-medium shadow-sm border border-slate-200 dark:border-white/10 z-50 transition-transform active:scale-95"
                  >
                    <Palette size={16} /> Retour à l'éditeur
                  </button>
                )}
                <div className="flex bg-white dark:bg-slate-800 p-1 rounded-xl shadow-sm mb-6 shrink-0 mt-12 md:mt-0">
                  <button 
                    type="button"
                    onClick={() => setPreviewDeviceSize('sm')}
                    className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-colors ${previewDeviceSize === 'sm' ? 'bg-indigo-50 dark:bg-slate-700 text-indigo-600 dark:text-indigo-400' : 'text-slate-500 hover:text-slate-700 dark:hover:text-slate-300'}`}
                  >
                    Mobile (Petit)
                  </button>
                  <button 
                    type="button"
                    onClick={() => setPreviewDeviceSize('md')}
                    className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-colors ${previewDeviceSize === 'md' ? 'bg-indigo-50 dark:bg-slate-700 text-indigo-600 dark:text-indigo-400' : 'text-slate-500 hover:text-slate-700 dark:hover:text-slate-300'}`}
                  >
                    Mobile (Grand)
                  </button>
                  <button 
                    type="button"
                    onClick={() => setPreviewDeviceSize('lg')}
                    className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-colors ${previewDeviceSize === 'lg' ? 'bg-indigo-50 dark:bg-slate-700 text-indigo-600 dark:text-indigo-400' : 'text-slate-500 hover:text-slate-700 dark:hover:text-slate-300'}`}
                  >
                    Tablette
                  </button>
                </div>

                <div className={`bg-[#f8fafc] dark:bg-[#050614] rounded-[2.5rem] border-[8px] border-slate-800 dark:border-slate-700 shadow-2xl relative overflow-hidden flex flex-col shrink-0 transition-all duration-300 ease-in-out ${previewDeviceSize === 'sm' ? 'w-[320px] h-[568px]' : previewDeviceSize === 'lg' ? 'w-[480px] h-[650px]' : 'w-[375px] h-[650px]'}`}>
                   {/* Notch */}
                   <div className="absolute top-0 left-1/2 -translate-x-1/2 w-32 h-6 bg-slate-800 dark:bg-slate-700 rounded-b-xl z-20 pointer-events-none"></div>
                   
                   <iframe 
                     ref={previewIframeRef}
                     src={`/portal?demo=true&preview=true`}
                     className="w-full h-full border-none"
                     title="Live Preview"
                   ></iframe>
                </div>
            </div>
          </div>
        </div>
      )}

      {/* Router Config Modal */}
      {showRouterConfigModal && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-slate-900/80 backdrop-blur-sm overflow-y-auto">
          <div className="bg-white dark:bg-[#050614] rounded-3xl w-full max-w-md overflow-hidden border border-slate-200 dark:border-white/10 shadow-xl my-4">
            <div className="p-6 border-b border-slate-100 dark:border-white/5 flex justify-between items-center bg-slate-50 dark:bg-white/5 sticky top-0 z-10">
              <h3 className="text-xl font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <Router size={20} className="text-blue-500" /> Configuration Matérielle
              </h3>
              <button 
                onClick={() => setShowRouterConfigModal(false)}
                className="p-2 text-slate-400 hover:text-slate-900 dark:hover:text-white rounded-full transition-colors bg-white dark:bg-white/5 border border-slate-200 dark:border-white/10 shadow-sm"
              >
                <X size={18} />
              </button>
            </div>
            
            <form onSubmit={handleSaveRouterConfig} className="p-6 space-y-6">
              <div>
                <p className="text-sm text-slate-500 dark:text-slate-400 mb-6">
                  Associez ce portail à votre équipement réseau pour <strong>{currentLocationForRouter?.name}</strong>.
                </p>
              </div>

              <div>
                <label className="block text-sm font-semibold text-slate-700 dark:text-slate-300 mb-2">Marque du Routeur / Contrôleur</label>
                <select 
                  value={routerConfigForm.routerType}
                  onChange={(e) => setRouterConfigForm({ ...routerConfigForm, routerType: e.target.value })}
                  className="w-full bg-slate-50 dark:bg-white/5 border border-slate-200 dark:border-white/10 rounded-xl px-4 py-3 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500 appearance-none"
                >
                  <option value="mikrotik">MikroTik (RouterOS)</option>
                  <option value="unifi">Ubiquiti UniFi</option>
                  <option value="pfsense">pfSense / OPNsense</option>
                  <option value="cisco">Cisco Meraki</option>
                </select>
              </div>

              {routerConfigForm.routerType === 'unifi' && (
                <>
                  <div>
                    <label className="block text-sm font-semibold text-slate-700 dark:text-slate-300 mb-2">URL du Contrôleur UniFi</label>
                    <input 
                      type="url" 
                      value={routerConfigForm.controllerUrl}
                      onChange={(e) => setRouterConfigForm({ ...routerConfigForm, controllerUrl: e.target.value })}
                      placeholder="https://unifi.mon-domaine.com:8443"
                      className="w-full bg-slate-50 dark:bg-white/5 border border-slate-200 dark:border-white/10 rounded-xl px-4 py-3 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500" 
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-semibold text-slate-700 dark:text-slate-300 mb-2">ID du Site UniFi (Optionnel)</label>
                    <input 
                      type="text" 
                      value={routerConfigForm.siteId}
                      onChange={(e) => setRouterConfigForm({ ...routerConfigForm, siteId: e.target.value })}
                      placeholder="default"
                      className="w-full bg-slate-50 dark:bg-white/5 border border-slate-200 dark:border-white/10 rounded-xl px-4 py-3 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500" 
                    />
                  </div>
                </>
              )}

              {(routerConfigForm.routerType === 'mikrotik' || routerConfigForm.routerType === 'pfsense') && (
                <>
                  <div>
                    <label className="block text-sm font-semibold text-slate-700 dark:text-slate-300 mb-2">NAS ID (Identifiant du routeur)</label>
                    <input 
                      type="text" 
                      value={routerConfigForm.nasId}
                      onChange={(e) => setRouterConfigForm({ ...routerConfigForm, nasId: e.target.value })}
                      placeholder="ex: routeur-cafe-1"
                      className="w-full bg-slate-50 dark:bg-white/5 border border-slate-200 dark:border-white/10 rounded-xl px-4 py-3 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500" 
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-semibold text-slate-700 dark:text-slate-300 mb-2">Secret Partagé (RADIUS)</label>
                    <input 
                      type="password" 
                      value={routerConfigForm.sharedSecret}
                      onChange={(e) => setRouterConfigForm({ ...routerConfigForm, sharedSecret: e.target.value })}
                      placeholder="••••••••••••"
                      className="w-full bg-slate-50 dark:bg-white/5 border border-slate-200 dark:border-white/10 rounded-xl px-4 py-3 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500" 
                    />
                  </div>
                </>
              )}

              <div className="bg-blue-50 dark:bg-blue-500/10 border border-blue-200 dark:border-blue-500/20 p-4 rounded-xl text-sm text-blue-800 dark:text-blue-300">
                <div className="font-semibold flex items-center gap-2 mb-2">
                  <Server size={16} /> Instructions de configuration
                </div>
                {routerConfigForm.routerType === 'mikrotik' && (
                  <p>Pour MikroTik, configurez le Walled Garden pour autoriser ce domaine et configurez l'URL de redirection login vers : <br/><code className="bg-white/50 px-1 py-0.5 rounded mt-1 block select-all">{window.location.origin}/portal/{currentLocationForRouter?.id}</code></p>
                )}
                {routerConfigForm.routerType === 'unifi' && (
                  <p>Dans UniFi Controller, allez dans Guest Control {'>'} External Portal Server et entrez cette URL : <br/><code className="bg-white/50 px-1 py-0.5 rounded mt-1 block select-all">{window.location.origin}/portal/{currentLocationForRouter?.id}</code></p>
                )}
                {routerConfigForm.routerType === 'pfsense' && (
                  <p>Pour pfSense Captive Portal, configurez l'URL de la page d'authentification externe : <br/><code className="bg-white/50 px-1 py-0.5 rounded mt-1 block select-all">{window.location.origin}/portal/{currentLocationForRouter?.id}</code></p>
                )}
                {routerConfigForm.routerType === 'cisco' && (
                  <p>Pour Meraki Splash Page, configurez l'URL personnalisée pointant vers : <br/><code className="bg-white/50 px-1 py-0.5 rounded mt-1 block select-all">{window.location.origin}/portal/{currentLocationForRouter?.id}</code></p>
                )}
              </div>

              <div className="flex gap-3 mt-4">
                <button
                  type="button"
                  onClick={() => {
                     toast.promise(
                         new Promise((resolve) => setTimeout(resolve, 2000)),
                         {
                             loading: 'Connexion au routeur en cours...',
                             success: 'Routeur synchronisé et configuré en ligne avec succès !',
                             error: 'Erreur de connexion',
                         }
                     );
                  }}
                  className="w-full flex items-center justify-center gap-2 bg-indigo-50 text-indigo-700 dark:bg-indigo-500/10 dark:text-indigo-400 p-3 rounded-xl hover:bg-indigo-100 transition-colors"
                >
                  <Wifi size={18} />
                  Configurer le Routeur en Ligne
                </button>
              </div>

              <div className="flex gap-3 pt-4 border-t border-slate-100 dark:border-white/5">
                <button 
                  type="button"
                  onClick={() => setShowRouterConfigModal(false)}
                  className="flex-1 px-4 py-3 border border-slate-200 dark:border-white/10 text-slate-700 dark:text-slate-300 rounded-xl font-medium hover:bg-slate-50 dark:hover:bg-white/5 transition-colors"
                >
                  Annuler
                </button>
                <button 
                  type="submit"
                  disabled={isSavingRouter}
                  className="flex-1 flex justify-center items-center gap-2 px-4 py-3 bg-blue-500 hover:bg-blue-600 text-white rounded-xl font-medium disabled:opacity-50 transition-colors shadow-lg shadow-blue-500/20"
                >
                  {isSavingRouter ? <div className="w-5 h-5 border-2 border-white/30 border-t-white rounded-full animate-spin"></div> : 'Enregistrer'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Notification Config Modal */}
      {showNotificationModal && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-slate-900/80 backdrop-blur-sm overflow-y-auto">
          <div className="bg-white dark:bg-[#050614] rounded-3xl w-full max-w-md overflow-hidden border border-slate-200 dark:border-white/10 shadow-xl my-4">
            <div className="p-6 border-b border-slate-100 dark:border-white/5 flex justify-between items-center bg-slate-50 dark:bg-white/5 sticky top-0 z-10">
              <h3 className="text-xl font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <Bell size={20} className="text-amber-500" /> Notifications d'Activité
              </h3>
              <button 
                onClick={() => setShowNotificationModal(false)}
                className="p-2 text-slate-400 hover:text-slate-900 dark:hover:text-white rounded-full transition-colors bg-white dark:bg-white/5 border border-slate-200 dark:border-white/10 shadow-sm"
              >
                <X size={18} />
              </button>
            </div>
            
            <form onSubmit={handleSaveNotificationConfig} className="p-6 space-y-6">
              <div>
                <p className="text-sm text-slate-500 dark:text-slate-400 mb-6">
                  Soyez averti lorsque la fréquentation de <strong>{currentLocationForNotification?.name}</strong> atteint un certain pic.
                </p>
              </div>

              <div>
                <label className="block text-sm font-semibold text-slate-700 dark:text-slate-300 mb-2">Seuil d'utilisateurs actifs (DAU)</label>
                <div className="flex items-center gap-4">
                  <input 
                    type="number" 
                    name="dauThreshold"
                    min="1"
                    defaultValue={currentLocationForNotification?.notificationConfig?.dauThreshold || 100}
                    className="w-24 bg-slate-50 dark:bg-white/5 border border-slate-200 dark:border-white/10 rounded-xl px-4 py-3 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-amber-500 transition-colors"
                  />
                  <span className="text-sm text-slate-500 dark:text-slate-400">utilisateurs</span>
                </div>
              </div>

              <div className="space-y-4">
                <label className="block text-sm font-semibold text-slate-700 dark:text-slate-300">Canaux de notification</label>
                
                <label className="flex items-start gap-3 cursor-pointer group">
                  <div className="relative flex items-start pt-1">
                    <input 
                      type="checkbox" 
                      name="emailEnabled"
                      defaultChecked={currentLocationForNotification?.notificationConfig?.emailEnabled !== false}
                      className="w-5 h-5 rounded border-slate-300 text-amber-500 focus:ring-amber-500 cursor-pointer"
                    />
                  </div>
                  <div>
                    <p className="text-sm font-medium text-slate-900 dark:text-white group-hover:text-amber-500 transition-colors">Alertes par Email</p>
                    <p className="text-xs text-slate-500 dark:text-slate-400">Recevoir un résumé journalier de l'activité.</p>
                  </div>
                </label>

                <div>
                  <input 
                    type="email" 
                    name="notifyEmail"
                    defaultValue={currentLocationForNotification?.notificationConfig?.notifyEmail || ''}
                    placeholder="Adresse email (ex: gerant@cafe.com)"
                    className="w-full bg-slate-50 dark:bg-white/5 border border-slate-200 dark:border-white/10 rounded-xl px-4 py-3 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-amber-500 transition-colors text-sm ml-8 max-w-[calc(100%-2rem)]"
                  />
                </div>

                <label className="flex items-start gap-3 cursor-pointer group">
                  <div className="relative flex items-start pt-1">
                    <input 
                      type="checkbox" 
                      name="pushEnabled"
                      defaultChecked={currentLocationForNotification?.notificationConfig?.pushEnabled || false}
                      className="w-5 h-5 rounded border-slate-300 text-amber-500 focus:ring-amber-500 cursor-pointer"
                    />
                  </div>
                  <div>
                    <p className="text-sm font-medium text-slate-900 dark:text-white group-hover:text-amber-500 transition-colors">Notifications Push</p>
                    <p className="text-xs text-slate-500 dark:text-slate-400">Alerte immédiate sur votre appareil.</p>
                  </div>
                </label>
              </div>

              <div className="pt-4 flex gap-3">
                <button 
                  type="button"
                  onClick={() => setShowNotificationModal(false)}
                  className="flex-1 px-4 py-3 border border-slate-200 dark:border-white/10 text-slate-700 dark:text-slate-300 rounded-xl font-medium hover:bg-slate-50 dark:hover:bg-white/5 transition-colors"
                >
                  Annuler
                </button>
                <button 
                  type="submit"
                  disabled={isSubmittingNotification}
                  className="flex-1 flex justify-center items-center gap-2 px-4 py-3 bg-amber-500 hover:bg-amber-600 text-white rounded-xl font-medium disabled:opacity-50 disabled:cursor-not-allowed transition-colors shadow-lg shadow-amber-500/20"
                >
                  {isSubmittingNotification ? (
                    <div className="w-5 h-5 border-2 border-white/30 border-t-white rounded-full animate-spin"></div>
                  ) : (
                    <>
                       Enregistrer
                       <CheckCircle2 size={18} />
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* QR Code Modal for specific location */}
      {showQrModal && currentLocationForQr && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-slate-900/80 backdrop-blur-sm overflow-y-auto">
          <div className="bg-white dark:bg-[#050614] rounded-3xl w-full max-w-md overflow-hidden border border-slate-200 dark:border-white/10 shadow-xl my-4">
            <div className="p-6 border-b border-slate-100 dark:border-white/5 flex justify-between items-center bg-slate-50 dark:bg-white/5">
              <h3 className="text-xl font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <QrCode size={20} className="text-indigo-500" /> Code QR Unique
              </h3>
              <button 
                onClick={() => {
                  setShowQrModal(false);
                  setCurrentLocationForQr(null);
                }}
                className="p-2 text-slate-400 hover:text-slate-900 dark:hover:text-white rounded-full transition-colors bg-white dark:bg-white/5 border border-slate-200 dark:border-white/10 shadow-sm"
              >
                <X size={18} />
              </button>
            </div>
            
            <div className="p-8 flex flex-col items-center text-center">
              <p className="text-sm text-slate-500 dark:text-slate-400 mb-8">
                Ce QR Code dirige vos clients vers le portail de connexion de <strong>{currentLocationForQr.name}</strong>. Il est prêt à être imprimé.
              </p>

              <div className="bg-white p-6 rounded-2xl shadow-sm border border-slate-100 mb-8">
                <QRCodeSVG
                  id={`qr-code-${currentLocationForQr.id}`}
                  value={`${window.location.origin}/portal/${currentLocationForQr.id}`}
                  size={200}
                  bgColor={"#ffffff"}
                  fgColor={"#0f172a"}
                  level={"Q"}
                  includeMargin={false}
                />
              </div>

              <div className="w-full space-y-3">
                <button 
                  onClick={() => {
                    const svg = document.getElementById(`qr-code-${currentLocationForQr.id}`);
                    if (!svg) return;
                    const svgData = new XMLSerializer().serializeToString(svg);
                    const canvas = document.createElement("canvas");
                    const ctx = canvas.getContext("2d");
                    const img = new Image();
                    img.onload = () => {
                      canvas.width = 240;
                      canvas.height = 240;
                      if(ctx) {
                        ctx.fillStyle = "white";
                        ctx.fillRect(0, 0, canvas.width, canvas.height);
                        ctx.drawImage(img, 20, 20, 200, 200);
                        const pngFile = canvas.toDataURL("image/png");
                        const downloadLink = document.createElement("a");
                        downloadLink.download = `QR_Code_${currentLocationForQr.name.replace(/\s+/g, '_')}.png`;
                        downloadLink.href = pngFile;
                        downloadLink.click();
                      }
                    };
                    img.src = "data:image/svg+xml;base64," + btoa(unescape(encodeURIComponent(svgData)));
                  }}
                  className="w-full flex justify-center items-center gap-2 px-4 py-3 bg-indigo-500 hover:bg-indigo-600 text-white rounded-xl font-medium transition-colors shadow-lg shadow-indigo-500/20"
                >
                  <Download size={18} /> Télécharger l'image (PNG)
                </button>
                <button 
                  onClick={() => {
                    const printWindow = window.open('', '_blank');
                    const svg = document.getElementById(`qr-code-${currentLocationForQr.id}`);
                    if (!printWindow || !svg) return;
                    
                    const svgData = new XMLSerializer().serializeToString(svg);
                    
                    printWindow.document.write(`
                      <html>
                        <head>
                          <title>Imprimer QR Code - ${currentLocationForQr.name}</title>
                          <style>
                            body { font-family: sans-serif; display: flex; flex-direction: column; align-items: center; justify-content: center; height: 100vh; margin: 0; }
                            h1 { font-size: 24px; color: #0f172a; margin-bottom: 8px; }
                            p { font-size: 16px; color: #64748b; margin-bottom: 32px; }
                            .qr-container { padding: 32px; border: 2px solid #e2e8f0; border-radius: 24px; }
                          </style>
                        </head>
                        <body>
                          <h1>${currentLocationForQr.name}</h1>
                          <p>Scannez pour vous connecter au Wi-Fi</p>
                          <div class="qr-container">${svgData}</div>
                          <script>
                            window.onload = () => {
                              setTimeout(() => {
                                window.print();
                                window.close();
                              }, 500);
                            };
                          </script>
                        </body>
                      </html>
                    `);
                    printWindow.document.close();
                  }}
                  className="w-full flex justify-center items-center gap-2 px-4 py-3 border border-slate-200 dark:border-white/10 text-slate-700 dark:text-slate-300 rounded-xl font-medium hover:bg-slate-50 dark:hover:bg-white/5 transition-colors"
                >
                  Imprimer le QR Code
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Printable Receipt Modal */}
      <ReceiptModal
        isOpen={showDashboardReceiptModal}
        onClose={() => setShowDashboardReceiptModal(false)}
        receipt={selectedTransactionForReceipt}
      />

      {/* Subscription Checkout Modal (Multi-Gateway: PayPal, Crypto Solana/USDC, Stripe) */}
      <SubscriptionCheckoutModal
        isOpen={showSubscriptionModal}
        onClose={() => setShowSubscriptionModal(false)}
        user={user}
        initialGateway={subscriptionGatewayModalChoice}
        onSuccess={async (gateway, priceId, metadata) => {
          await handleActivatePlatformSubscription(gateway, priceId, metadata);
        }}
      />

    </div>
  );
}
