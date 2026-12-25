import crypto from 'crypto';
import dotenv from 'dotenv';
import express, { type NextFunction, type Request, type Response } from 'express';
import fs from 'fs';
import multer from 'multer';
import path from 'path';
import type { AdminStats, DeveloperProfileResponse } from './shared/types.ts';
import {
  createSessionToken,
  hashPassword,
  sanitizeFilename,
  verifyAdminPasscode,
  verifyPassword,
  verifySessionToken,
} from './server/auth.ts';
import {
  buildZipBuffer,
  computeSha256,
  isValidImageMagic,
  scanApkBuffer,
  SECURITY_DISCLAIMER,
  type ZipEntry,
} from './server/scanner.ts';
import {
  ensureDirectories,
  getOrCreatePasscodeAdminUser,
  getStore,
  PRIVATE_APK_DIR,
  PUBLIC_APK_DIR,
  PUBLIC_MEDIA_DIR,
  resolveConfined,
  saveStore,
  toPublicApp,
  toPublicUser,
  type StoredUser,
} from './server/store.ts';

dotenv.config();
ensureDirectories();

const PORT = Number(process.env.PORT) || 3000;
const app = express();

app.disable('x-powered-by');
app.use(express.json({ limit: '1mb' }));

// Security headers
app.use((_req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  next();
});

// Public media ONLY (icons, screenshots, avatars) — NEVER private APKs
app.use(
  '/uploads/media',
  express.static(PUBLIC_MEDIA_DIR, {
    fallthrough: false,
    dotfiles: 'deny',
    setHeaders: (res) => {
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('Cache-Control', 'public, max-age=604800');
    },
  }),
);

// Multer in-memory upload for strict magic-byte validation & scanning before disk write
const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 50 * 1024 * 1024, // 50 MB max APK
    files: 8,
  },
});

interface AuthedRequest extends Request {
  user?: StoredUser;
}

function getBearerUser(req: Request): StoredUser | undefined {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) return undefined;
  const token = header.slice(7).trim();
  const payload = verifySessionToken(token);
  if (!payload) return undefined;
  const store = getStore();
  return store.users.find((u) => u.id === payload.userId);
}

function requireAuth(req: AuthedRequest, res: Response, next: NextFunction) {
  const user = getBearerUser(req);
  if (!user) {
    res.status(401).json({ error: 'Authentication required. Please sign in.' });
    return;
  }
  if (user.isSuspended) {
    res.status(403).json({ error: 'Your account has been suspended by an administrator.' });
    return;
  }
  req.user = user;
  next();
}

function requireSuperAdmin(req: AuthedRequest, res: Response, next: NextFunction) {
  const user = getBearerUser(req);
  if (!user) {
    res.status(401).json({ error: 'Administrator sign-in required.' });
    return;
  }
  if (user.role !== 'super_admin') {
    res.status(403).json({ error: 'Super Administrator (MORRISON) access required.' });
    return;
  }
  req.user = user;
  next();
}

function saveValidatedImage(file: Express.Multer.File, prefix: string): string {
  if (file.size > 5 * 1024 * 1024) {
    throw new Error('Image files must be 5 MB or smaller.');
  }
  const magic = isValidImageMagic(file.buffer);
  if (!magic.valid) {
    throw new Error('Only valid PNG, JPEG, or WebP images are accepted.');
  }
  const filename = `${prefix}-${crypto.randomUUID()}${magic.ext}`;
  const target = resolveConfined(PUBLIC_MEDIA_DIR, filename);
  fs.writeFileSync(target, file.buffer);
  return `/uploads/media/${filename}`;
}

function recalculateAppRatings(appId: string) {
  const store = getStore();
  const target = store.apps.find((a) => a.id === appId);
  if (!target) return;
  const revs = store.reviews.filter((r) => r.appId === appId);
  if (revs.length === 0) {
    target.ratingAverage = 0;
    target.ratingCount = 0;
    return;
  }
  const sum = revs.reduce((acc, r) => acc + r.rating, 0);
  target.ratingAverage = Math.round((sum / revs.length) * 10) / 10;
  target.ratingCount = revs.length;
}

function addNotification(
  userId: string,
  type: 'approval' | 'rejection' | 'update' | 'security' | 'system',
  title: string,
  message: string,
  appId?: string,
) {
  const store = getStore();
  store.notifications.unshift({
    id: `notif-${crypto.randomUUID()}`,
    userId,
    type,
    title,
    message,
    appId,
    read: false,
    createdAt: new Date().toISOString(),
  });
}

// ============================================================
// PUBLIC HEALTH & CATALOG ROUTES
// ============================================================

app.get('/api/health', (_req, res) => {
  res.json({ ok: true, name: 'MORRISONS MOD STORE' });
});

app.get('/api/export/android-kit', (req, res) => {
  const hostHeader = req.get('x-forwarded-host') || req.get('host') || 'localhost:3000';
  const protoHeader = req.get('x-forwarded-proto') || req.protocol || 'https';
  const rawAppUrl = (process.env.APP_URL || `${protoHeader}://${hostHeader}`).replace(/\/+$/, '');
  let parsedUrl: URL;
  try {
    parsedUrl = new URL(rawAppUrl);
  } catch {
    parsedUrl = new URL('https://example.com');
  }
  const safeOrigin = parsedUrl.origin;
  const safeHost = parsedUrl.host;

  const readme = `# MORRISONS MOD STORE — Android APK & Play Store Packaging Kit

App Name: MORRISONS MOD STORE
Tagline: Discover. Verify. Download.
Package ID: com.morrisons.modstore
Live Store URL: ${safeOrigin}

Because browsers and hosted previews cannot directly run the Android SDK/Gradle
signing pipeline, this kit includes every configuration file and official
yellow M on black launcher icon needed to compile a signed .apk or .aab on your
own computer.

## Option A — Fast Android APK / AAB with Bubblewrap (Trusted Web Activity)
Recommended when your store is published to a live HTTPS URL.

1. Install Node.js 18+ and run:
   npx @bubblewrap/cli init --manifest=${safeOrigin}/manifest.webmanifest
   (Or copy the included twa-manifest.json into your working folder.)
2. Build signed Android App Bundle (.aab for Play Store) and .apk (for friends):
   npx @bubblewrap/cli build
3. Upload app-release-bundle.aab to Google Play Console, or share
   app-release-signed.apk directly with friends.
4. Put the generated SHA-256 fingerprint into assetlinks.json and host it at:
   ${safeOrigin}/.well-known/assetlinks.json

## Option B — Full Native Wrapper with Capacitor + Android Studio
1. Export/download your project source code and install dependencies:
   npm install
   npm install @capacitor/core @capacitor/cli @capacitor/android
2. Replace capacitor.config.json with the included copy (already configured for
   com.morrisons.modstore and #000000 pure black theme).
3. Build web assets and generate the Android project:
   npm run build
   npx cap add android
   npx cap sync android
4. Open in Android Studio:
   npx cap open android
5. In Android Studio:
   Build -> Generate Signed Bundle / APK...
   - Choose "APK" to share directly with friends.
   - Choose "Android App Bundle (.aab)" for Google Play Console.

## Option C — Instant Install (No Compiling Needed)
Share ${safeOrigin} directly with friends:
- Android Chrome: Open link -> Menu (⋮) -> Install app / Add to Home screen
- iPhone / iPad Safari: Open link -> Share -> Add to Home Screen
`;

  const playStoreChecklist = `# Google Play Store Readiness & Policy Checklist

Before uploading to Google Play Console:
1. Developer Account: Register at https://play.google.com/console ($25 one-time).
2. Signing Keystore: Back up your upload keystore (.jks) safely. Losing it prevents updates.
3. Required Graphics (official yellow M on pure black icons included):
   - Hi-res icon: 512x512 PNG (see icons/pwa-512x512.png)
   - Maskable adaptive icon: 512x512 PNG (see icons/pwa-maskable-512x512.png)
   - Feature graphic: 1024x500 PNG (pure black #000000 + bold #FFD700 M branding)
   - Phone screenshots: At least 2 (1080x1920 or similar vertical aspect)
4. Privacy Policy & Data Safety Form: Publish a privacy policy URL describing
   user accounts, uploaded files, and download logs.
5. IMPORTANT Google Play Policy Note:
   Google Play Developer Program Policies restrict apps whose primary purpose is
   distributing other installable Android APKs/mods outside Google Play.
   - To share the full APK-download marketplace with friends: distribute the
     signed .apk directly (sideload) or share the installable PWA link.
   - To publish on Google Play Store: ensure the Play listing complies with
     Play's Device and Network Abuse / Malicious Behavior policies (for example,
     linking to verified Play listings or limiting the Play build to discovery,
     reviews, and developer tools rather than sideloaded executable downloads).
`;

  const capacitorConfig = {
    appId: 'com.morrisons.modstore',
    appName: 'MORRISONS MOD STORE',
    webDir: 'dist',
    bundledWebRuntime: false,
    backgroundColor: '#000000',
    server: {
      url: safeOrigin,
      cleartext: false,
    },
    android: {
      backgroundColor: '#000000',
      allowMixedContent: false,
    },
    plugins: {
      SplashScreen: {
        backgroundColor: '#000000',
        launchShowDuration: 1200,
      },
    },
  };

  const twaManifest = {
    packageId: 'com.morrisons.modstore',
    host: safeHost,
    name: 'MORRISONS MOD STORE',
    launcherName: 'MorrisonMod',
    display: 'standalone',
    themeColor: '#000000',
    themeColorDark: '#000000',
    navigationColor: '#000000',
    navigationColorDark: '#000000',
    navigationDividerColor: '#151515',
    backgroundColor: '#000000',
    enableNotifications: true,
    startUrl: '/',
    iconUrl: `${safeOrigin}/pwa-512x512.png`,
    maskableIconUrl: `${safeOrigin}/pwa-maskable-512x512.png`,
    splashScreenFadeOutDuration: 300,
    signingKey: {
      path: './android.keystore',
      alias: 'morrison',
    },
    appVersionName: '1.0.0',
    appVersionCode: 1,
    webManifestUrl: `${safeOrigin}/manifest.webmanifest`,
    fallbackType: 'customtabs',
    orientation: 'portrait',
    isChromeOSOnly: false,
  };

  const assetLinks = [
    {
      relation: ['delegate_permission/common.handle_all_urls'],
      target: {
        namespace: 'android_app',
        package_name: 'com.morrisons.modstore',
        sha256_cert_fingerprints: ['REPLACE_WITH_YOUR_PLAY_APP_SIGNING_SHA256_FINGERPRINT'],
      },
    },
  ];

  const entries: ZipEntry[] = [
    { name: 'README-BUILD-APK.md', content: Buffer.from(readme, 'utf8') },
    { name: 'PLAY-STORE-CHECKLIST.md', content: Buffer.from(playStoreChecklist, 'utf8') },
    { name: 'capacitor.config.json', content: Buffer.from(JSON.stringify(capacitorConfig, null, 2), 'utf8') },
    { name: 'twa-manifest.json', content: Buffer.from(JSON.stringify(twaManifest, null, 2), 'utf8') },
    { name: 'assetlinks.json', content: Buffer.from(JSON.stringify(assetLinks, null, 2), 'utf8') },
  ];

  const publicDir = path.resolve(process.cwd(), 'public');
  const iconFiles = [
    'icon.svg',
    'icon-maskable.svg',
    'apple-touch-icon.png',
    'pwa-192x192.png',
    'pwa-512x512.png',
    'pwa-maskable-512x512.png',
    'manifest.webmanifest',
  ];
  for (const name of iconFiles) {
    const filePath = resolveConfined(publicDir, name);
    if (fs.existsSync(filePath)) {
      entries.push({ name: `icons/${name}`, content: fs.readFileSync(filePath) });
    }
  }

  const zipBuf = buildZipBuffer(entries);
  res.setHeader('Content-Type', 'application/zip');
  res.setHeader('Content-Disposition', 'attachment; filename="morrisons-mod-store-android-kit.zip"');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Cache-Control', 'no-store');
  res.send(zipBuf);
});

app.get('/api/categories', (_req, res) => {
  const store = getStore();
  res.json({ categories: store.categories });
});

app.get('/api/apps', (req, res) => {
  const store = getStore();
  const q = typeof req.query.q === 'string' ? req.query.q.trim().toLowerCase() : '';
  const category = typeof req.query.category === 'string' ? req.query.category.trim().toLowerCase() : '';
  const group = typeof req.query.group === 'string' ? req.query.group.trim().toLowerCase() : '';
  const sort = typeof req.query.sort === 'string' ? req.query.sort.trim().toLowerCase() : 'popular';
  const verifiedOnly = req.query.verified === 'true';
  const featuredOnly = req.query.featured === 'true';
  const minRating = Number(req.query.minRating) || 0;

  // Strictly approved applications only in public listing
  let list = store.apps.filter((a) => a.status === 'approved');

  if (q) {
    list = list.filter(
      (a) =>
        a.name.toLowerCase().includes(q) ||
        a.developerName.toLowerCase().includes(q) ||
        a.description.toLowerCase().includes(q) ||
        a.categoryName.toLowerCase().includes(q) ||
        a.packageName.toLowerCase().includes(q),
    );
  }
  if (category && category !== 'all') {
    list = list.filter((a) => a.categorySlug === category);
  }
  if (group === 'games' || group === 'apps') {
    list = list.filter((a) => a.group === group);
  }
  if (verifiedOnly) {
    list = list.filter((a) => a.uploaderVerified);
  }
  if (featuredOnly) {
    list = list.filter((a) => a.isFeatured);
  }
  if (minRating > 0) {
    list = list.filter((a) => a.ratingAverage >= minRating);
  }

  switch (sort) {
    case 'latest':
      list.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
      break;
    case 'rating':
      list.sort((a, b) => b.ratingAverage - a.ratingAverage || b.downloadsCount - a.downloadsCount);
      break;
    case 'name':
      list.sort((a, b) => a.name.localeCompare(b.name));
      break;
    case 'popular':
    default:
      list.sort((a, b) => b.downloadsCount - a.downloadsCount);
      break;
  }

  res.json({
    apps: list.map(toPublicApp),
    disclaimer: SECURITY_DISCLAIMER,
  });
});

app.get('/api/apps/:id', (req, res) => {
  const store = getStore();
  const item = store.apps.find((a) => a.id === req.params.id);
  if (!item) {
    res.status(404).json({ error: 'Application not found.' });
    return;
  }
  const viewer = getBearerUser(req);
  const canViewPrivate = viewer && (viewer.role === 'super_admin' || viewer.id === item.uploaderId);
  if (item.status !== 'approved' && !canViewPrivate) {
    res.status(404).json({ error: 'Application is not publicly available.' });
    return;
  }

  const reviews = store.reviews
    .filter((r) => r.appId === item.id)
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

  let updateAvailable: { installedVersion: string; latestVersion: string } | null = null;
  if (viewer) {
    const userDownloads = store.downloads
      .filter((d) => d.userId === viewer.id && d.appId === item.id)
      .sort((a, b) => new Date(b.downloadedAt).getTime() - new Date(a.downloadedAt).getTime());
    if (userDownloads.length > 0 && userDownloads[0].versionDownloaded !== item.version) {
      updateAvailable = {
        installedVersion: userDownloads[0].versionDownloaded,
        latestVersion: item.version,
      };
    }
  }

  res.json({
    app: toPublicApp(item),
    reviews,
    updateAvailable,
  });
});

app.get('/api/developers/:username', (req, res) => {
  const store = getStore();
  const target = store.users.find(
    (u) => u.username.toLowerCase() === req.params.username.toLowerCase() && u.role !== 'super_admin',
  );
  if (!target) {
    res.status(404).json({ error: 'Developer profile not found.' });
    return;
  }
  const apps = store.apps
    .filter((a) => a.uploaderId === target.id && a.status === 'approved')
    .sort((a, b) => b.downloadsCount - a.downloadsCount)
    .map(toPublicApp);

  const totalDownloads = apps.reduce((sum, a) => sum + a.downloadsCount, 0);
  const rated = apps.filter((a) => a.ratingCount > 0);
  const averageRating =
    rated.length > 0
      ? Math.round((rated.reduce((sum, a) => sum + a.ratingAverage, 0) / rated.length) * 10) / 10
      : 0;

  const payload: DeveloperProfileResponse = {
    developer: {
      id: target.id,
      username: target.username,
      displayName: target.displayName,
      avatarUrl: target.avatarUrl,
      bio: target.bio,
      isVerifiedDeveloper: target.isVerifiedDeveloper,
      createdAt: target.createdAt,
    },
    apps,
    totalDownloads,
    averageRating,
  };
  res.json(payload);
});

// ============================================================
// AUTHENTICATION & USER ACCOUNT ROUTES
// ============================================================

app.post('/api/auth/register', (req, res) => {
  const store = getStore();
  const username = String(req.body?.username || '').trim().replace(/[^a-zA-Z0-9._-]/g, '');
  const displayName = String(req.body?.displayName || username).trim().slice(0, 60);
  const email = String(req.body?.email || '').trim().toLowerCase().slice(0, 120);
  const password = String(req.body?.password || '');

  if (username.length < 3 || username.length > 32) {
    res.status(400).json({ error: 'Username must be between 3 and 32 characters (letters, numbers, ., _, -).' });
    return;
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    res.status(400).json({ error: 'Please provide a valid email address.' });
    return;
  }
  if (password.length < 8) {
    res.status(400).json({ error: 'Password must be at least 8 characters long.' });
    return;
  }
  if (username.toLowerCase() === 'morrison') {
    res.status(403).json({ error: 'This username is reserved for the marketplace administrator.' });
    return;
  }
  if (store.users.some((u) => u.username.toLowerCase() === username.toLowerCase())) {
    res.status(409).json({ error: 'Username is already taken.' });
    return;
  }
  if (store.users.some((u) => u.email === email)) {
    res.status(409).json({ error: 'An account with this email already exists.' });
    return;
  }

  const newUser: StoredUser = {
    id: `usr-${crypto.randomUUID()}`,
    username,
    displayName: displayName || username,
    email,
    role: 'user',
    avatarUrl: '/icon.svg',
    bio: '',
    isVerifiedDeveloper: false,
    isSuspended: false,
    createdAt: new Date().toISOString(),
    passwordHash: hashPassword(password),
  };

  store.users.push(newUser);
  addNotification(
    newUser.id,
    'system',
    'Welcome to MORRISONS MOD STORE',
    'Your free account is active. You can browse, review, download verified APKs, or submit your own apps for review.',
  );
  saveStore(store);

  const token = createSessionToken(newUser.id, newUser.role);
  res.status(201).json({ user: toPublicUser(newUser), token });
});

app.post('/api/auth/login', (req, res) => {
  const store = getStore();
  const identifier = String(req.body?.identifier || '').trim().toLowerCase();
  const password = String(req.body?.password || '');

  if (!identifier || !password) {
    res.status(400).json({ error: 'Enter your email or username and password.' });
    return;
  }

  const user = store.users.find(
    (u) => u.email.toLowerCase() === identifier || u.username.toLowerCase() === identifier,
  );
  if (!user) {
    res.status(401).json({ error: 'Invalid credentials.' });
    return;
  }
  if (user.passwordHash.startsWith('locked:')) {
    res.status(401).json({ error: 'Invalid credentials.' });
    return;
  }
  if (!verifyPassword(password, user.passwordHash)) {
    res.status(401).json({ error: 'Invalid credentials.' });
    return;
  }
  if (user.isSuspended) {
    res.status(403).json({ error: 'Your account has been suspended by an administrator.' });
    return;
  }

  const token = createSessionToken(user.id, user.role);
  res.json({ user: toPublicUser(user), token });
});

app.get('/api/auth/me', requireAuth, (req: AuthedRequest, res) => {
  res.json({ user: toPublicUser(req.user!) });
});

app.patch('/api/profile', requireAuth, (req: AuthedRequest, res) => {
  const store = getStore();
  const user = store.users.find((u) => u.id === req.user!.id);
  if (!user) {
    res.status(404).json({ error: 'User not found.' });
    return;
  }

  if (typeof req.body?.displayName === 'string') {
    const nextName = req.body.displayName.trim().slice(0, 60);
    if (nextName.length >= 2) user.displayName = nextName;
  }
  if (typeof req.body?.bio === 'string') {
    user.bio = req.body.bio.trim().slice(0, 280);
  }
  if (typeof req.body?.username === 'string' && user.role !== 'super_admin') {
    const nextUsername = req.body.username.trim().replace(/[^a-zA-Z0-9._-]/g, '').slice(0, 32);
    if (nextUsername.length < 3) {
      res.status(400).json({ error: 'Username must be at least 3 characters.' });
      return;
    }
    if (nextUsername.toLowerCase() === 'morrison') {
      res.status(403).json({ error: 'This username is reserved.' });
      return;
    }
    const taken = store.users.some(
      (u) => u.id !== user.id && u.username.toLowerCase() === nextUsername.toLowerCase(),
    );
    if (taken) {
      res.status(409).json({ error: 'Username is already in use.' });
      return;
    }
    user.username = nextUsername;
    for (const a of store.apps) {
      if (a.uploaderId === user.id) a.uploaderUsername = nextUsername;
    }
    for (const r of store.reviews) {
      if (r.userId === user.id) r.username = nextUsername;
    }
  }

  saveStore(store);
  res.json({ user: toPublicUser(user) });
});

app.post('/api/profile/avatar', requireAuth, upload.single('avatar'), (req: AuthedRequest, res) => {
  try {
    if (!req.file) {
      res.status(400).json({ error: 'Select an image file to upload.' });
      return;
    }
    const avatarUrl = saveValidatedImage(req.file, 'avatar');
    const store = getStore();
    const user = store.users.find((u) => u.id === req.user!.id);
    if (!user) {
      res.status(404).json({ error: 'User not found.' });
      return;
    }
    user.avatarUrl = avatarUrl;
    for (const r of store.reviews) {
      if (r.userId === user.id) r.userAvatarUrl = avatarUrl;
    }
    saveStore(store);
    res.json({ user: toPublicUser(user) });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to save avatar.' });
  }
});

app.get('/api/profile/uploads', requireAuth, (req: AuthedRequest, res) => {
  const store = getStore();
  const mine = store.apps
    .filter((a) => a.uploaderId === req.user!.id)
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
    .map(toPublicApp);
  res.json({ apps: mine });
});

app.get('/api/profile/downloads', requireAuth, (req: AuthedRequest, res) => {
  const store = getStore();
  const history = store.downloads
    .filter((d) => d.userId === req.user!.id)
    .sort((a, b) => new Date(b.downloadedAt).getTime() - new Date(a.downloadedAt).getTime())
    .slice(0, 100);

  const enriched = history.map((entry) => {
    const current = store.apps.find((a) => a.id === entry.appId && a.status === 'approved');
    return {
      ...entry,
      latestVersion: current?.version || entry.versionDownloaded,
      updateAvailable: Boolean(current && current.version !== entry.versionDownloaded),
    };
  });
  res.json({ downloads: enriched });
});

app.get('/api/notifications', requireAuth, (req: AuthedRequest, res) => {
  const store = getStore();
  const list = store.notifications
    .filter((n) => n.userId === req.user!.id)
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
    .slice(0, 60);
  res.json({
    notifications: list,
    unreadCount: list.filter((n) => !n.read).length,
  });
});

app.post('/api/notifications/read-all', requireAuth, (req: AuthedRequest, res) => {
  const store = getStore();
  for (const n of store.notifications) {
    if (n.userId === req.user!.id) n.read = true;
  }
  saveStore(store);
  res.json({ ok: true });
});

// ============================================================
// APPLICATION SUBMISSION, REVIEWS, DOWNLOADS & REPORTS
// ============================================================

app.post(
  '/api/apps/submit',
  requireAuth,
  upload.fields([
    { name: 'apk', maxCount: 1 },
    { name: 'icon', maxCount: 1 },
    { name: 'screenshots', maxCount: 4 },
  ]),
  (req: AuthedRequest, res) => {
    try {
      const store = getStore();
      const files = req.files as Record<string, Express.Multer.File[]> | undefined;
      const apkFile = files?.apk?.[0];
      const iconFile = files?.icon?.[0];
      const screenshotFiles = files?.screenshots || [];

      const name = String(req.body?.name || '').trim().slice(0, 80);
      const developerName = String(req.body?.developerName || req.user!.displayName).trim().slice(0, 80);
      const version = String(req.body?.version || '').trim().slice(0, 24);
      const categorySlug = String(req.body?.categorySlug || '').trim().toLowerCase();
      const description = String(req.body?.description || '').trim().slice(0, 2500);
      const minAndroid = String(req.body?.minAndroid || 'Android 9+').trim().slice(0, 30);
      const changelog = String(req.body?.changelog || '').trim().slice(0, 600);
      const ownershipDeclared = req.body?.ownershipDeclared === 'true' || req.body?.ownershipDeclared === true;
      const rawPkg = String(req.body?.packageName || '').trim().toLowerCase();

      if (!name || name.length < 2) {
        res.status(400).json({ error: 'Application name is required.' });
        return;
      }
      if (!version) {
        res.status(400).json({ error: 'Version number is required.' });
        return;
      }
      if (!description || description.length < 10) {
        res.status(400).json({ error: 'Please write a description (at least 10 characters).' });
        return;
      }
      if (!ownershipDeclared) {
        res.status(400).json({ error: 'You must confirm the developer ownership & rights declaration.' });
        return;
      }

      const category = store.categories.find((c) => c.slug === categorySlug);
      if (!category) {
        res.status(400).json({ error: 'Please choose a valid application category.' });
        return;
      }

      if (!apkFile) {
        res.status(400).json({ error: 'An .apk file is required.' });
        return;
      }
      if (!apkFile.originalname.toLowerCase().endsWith('.apk')) {
        res.status(400).json({ error: 'Only .apk package files are permitted.' });
        return;
      }

      // Run real static malware & integrity scan before saving to PRIVATE quarantine
      const scanReport = scanApkBuffer(apkFile.buffer);
      if (!scanReport.isValidZipContainer) {
        res.status(400).json({
          error: 'Upload rejected: File is not a valid APK/ZIP archive container.',
          scanReport,
        });
        return;
      }

      const appId = `app-${crypto.randomUUID()}`;
      const apkFilename = `${appId}.apk`;
      const privateTarget = resolveConfined(PRIVATE_APK_DIR, apkFilename);
      fs.writeFileSync(privateTarget, apkFile.buffer);

      let iconUrl = '/icon.svg';
      if (iconFile) {
        iconUrl = saveValidatedImage(iconFile, 'icon');
      }

      const screenshotUrls: string[] = [];
      for (const shot of screenshotFiles.slice(0, 4)) {
        screenshotUrls.push(saveValidatedImage(shot, 'shot'));
      }

      const cleanPkg =
        rawPkg && /^[a-z0-9._-]+$/.test(rawPkg)
          ? rawPkg
          : `com.${req.user!.username.toLowerCase().replace(/[^a-z0-9]/g, '')}.${name.toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 20) || 'app'}`;

      const nowIso = new Date().toISOString();
      const record = {
        id: appId,
        name,
        packageName: cleanPkg,
        developerName: developerName || req.user!.displayName,
        uploaderId: req.user!.id,
        uploaderUsername: req.user!.username,
        uploaderVerified: req.user!.isVerifiedDeveloper,
        categorySlug: category.slug,
        categoryName: category.name,
        group: category.group,
        version,
        versionCode: Math.max(1, Number(version.replace(/[^0-9]/g, '').slice(0, 6)) || 100),
        changelog: changelog || undefined,
        description,
        iconUrl,
        screenshotUrls,
        apkSizeBytes: apkFile.size,
        apkOriginalName: sanitizeFilename(apkFile.originalname),
        sha256: scanReport.sha256,
        status: 'pending' as const,
        isFeatured: false,
        downloadsCount: 0,
        ratingAverage: 0,
        ratingCount: 0,
        minAndroid,
        ownershipDeclared: true,
        scanReport,
        createdAt: nowIso,
        updatedAt: nowIso,
        apkStoragePath: apkFilename,
        apkStorageZone: 'private' as const,
      };

      store.apps.unshift(record);
      addNotification(
        req.user!.id,
        'security',
        'Submission received — Pending Admin Approval',
        `${name} v${version} passed initial container check and is quarantined privately until MORRISON reviews it.`,
        appId,
      );
      saveStore(store);

      res.status(201).json({
        statusMessage: 'PENDING ADMIN APPROVAL',
        app: toPublicApp(record),
      });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Upload failed.' });
    }
  },
);

// Push a new version of an existing app owned by the uploader (triggers update notifications after approval)
app.post('/api/apps/:id/reviews', requireAuth, (req: AuthedRequest, res) => {
  const store = getStore();
  const target = store.apps.find((a) => a.id === req.params.id && a.status === 'approved');
  if (!target) {
    res.status(404).json({ error: 'Application not found.' });
    return;
  }
  const rating = Number(req.body?.rating);
  const comment = String(req.body?.comment || '').trim().slice(0, 800);
  if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
    res.status(400).json({ error: 'Rating must be between 1 and 5 stars.' });
    return;
  }
  if (comment.length < 3) {
    res.status(400).json({ error: 'Please enter a short review comment.' });
    return;
  }

  const existing = store.reviews.find((r) => r.appId === target.id && r.userId === req.user!.id);
  if (existing) {
    existing.rating = rating;
    existing.comment = comment;
    existing.createdAt = new Date().toISOString();
  } else {
    store.reviews.unshift({
      id: `rev-${crypto.randomUUID()}`,
      appId: target.id,
      userId: req.user!.id,
      username: req.user!.username,
      userAvatarUrl: req.user!.avatarUrl,
      isVerifiedDeveloper: req.user!.isVerifiedDeveloper,
      rating,
      comment,
      createdAt: new Date().toISOString(),
    });
  }

  recalculateAppRatings(target.id);
  saveStore(store);

  const reviews = store.reviews
    .filter((r) => r.appId === target.id)
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

  res.status(201).json({ app: toPublicApp(target), reviews });
});

app.get('/api/apps/:id/download', (req, res) => {
  const store = getStore();
  const target = store.apps.find((a) => a.id === req.params.id);
  if (!target) {
    res.status(404).json({ error: 'Application not found.' });
    return;
  }
  if (target.status !== 'approved' || target.apkStorageZone !== 'public') {
    res.status(403).json({ error: 'Only approved applications may be downloaded.' });
    return;
  }

  let filePath: string;
  try {
    filePath = resolveConfined(PUBLIC_APK_DIR, target.apkStoragePath);
  } catch {
    res.status(400).json({ error: 'Invalid file reference.' });
    return;
  }
  if (!fs.existsSync(filePath)) {
    res.status(404).json({ error: 'APK file is unavailable.' });
    return;
  }

  // Re-verify SHA-256 integrity prior to serving
  const fileBuf = fs.readFileSync(filePath);
  const actualHash = computeSha256(fileBuf);
  if (actualHash !== target.sha256) {
    res.status(500).json({ error: 'Integrity check failed. Download halted for safety.' });
    return;
  }

  target.downloadsCount += 1;
  const viewer = getBearerUser(req);
  if (viewer) {
    store.downloads.unshift({
      id: `dl-${crypto.randomUUID()}`,
      userId: viewer.id,
      appId: target.id,
      appName: target.name,
      appIconUrl: target.iconUrl,
      categoryName: target.categoryName,
      versionDownloaded: target.version,
      downloadedAt: new Date().toISOString(),
    });
  }
  saveStore(store);

  const safeDownloadName = sanitizeFilename(`${target.name.replace(/\s+/g, '-')}-v${target.version}.apk`);
  res.setHeader('Content-Type', 'application/vnd.android.package-archive');
  res.setHeader('Content-Disposition', `attachment; filename="${safeDownloadName}"`);
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Integrity-SHA256', actualHash);
  res.setHeader('Cache-Control', 'no-store');
  res.send(fileBuf);
});

app.post('/api/apps/:id/report', (req, res) => {
  const store = getStore();
  const target = store.apps.find((a) => a.id === req.params.id);
  if (!target) {
    res.status(404).json({ error: 'Application not found.' });
    return;
  }
  const viewer = getBearerUser(req);
  const kindRaw = String(req.body?.kind || 'other');
  const allowedKinds = ['malware', 'copyright', 'broken', 'misleading', 'other'] as const;
  const kind = allowedKinds.includes(kindRaw as (typeof allowedKinds)[number])
    ? (kindRaw as (typeof allowedKinds)[number])
    : 'other';
  const details = String(req.body?.details || '').trim().slice(0, 1200);
  const contactEmail = String(req.body?.contactEmail || '').trim().slice(0, 120);

  if (details.length < 8) {
    res.status(400).json({ error: 'Please include brief details describing the issue.' });
    return;
  }

  store.reports.unshift({
    id: `rpt-${crypto.randomUUID()}`,
    appId: target.id,
    appName: target.name,
    reporterId: viewer?.id,
    reporterUsername: viewer?.username || 'Anonymous visitor',
    kind,
    details,
    contactEmail: contactEmail || viewer?.email || undefined,
    status: 'open',
    createdAt: new Date().toISOString(),
  });
  saveStore(store);

  res.status(201).json({ ok: true, message: 'Report submitted for MORRISON super admin review.' });
});

// ============================================================
// SUPER ADMIN (MORRISON) SETUP & PROTECTED ROUTES
// ============================================================

app.get('/api/admin/status', (_req, res) => {
  const store = getStore();
  res.json({
    claimed: store.adminClaimed,
    passcodeConfigured: Boolean(process.env.ADMIN_PASSCODE?.trim()),
    adminDisplayName: 'MORRISON',
  });
});

// One-time first-run claim when ADMIN_PASSCODE is unset and no super admin has been claimed yet
app.post('/api/admin/claim', (req, res) => {
  if (process.env.ADMIN_PASSCODE?.trim()) {
    res.status(403).json({ error: 'Super Admin access is managed by server ADMIN_PASSCODE.' });
    return;
  }
  const store = getStore();
  if (store.adminClaimed) {
    res.status(403).json({ error: 'Super Admin account has already been claimed. Please sign in.' });
    return;
  }

  const email = String(req.body?.email || '').trim().toLowerCase().slice(0, 120);
  const password = String(req.body?.password || '');
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    res.status(400).json({ error: 'Enter a valid administrator email.' });
    return;
  }
  if (password.length < 10) {
    res.status(400).json({ error: 'Administrator password must be at least 10 characters.' });
    return;
  }

  const adminUser: StoredUser = {
    id: 'admin-morrison',
    username: 'MORRISON',
    displayName: 'MORRISON (Super Admin)',
    email,
    role: 'super_admin',
    avatarUrl: '/icon.svg',
    bio: 'Founder & Super Administrator of MORRISONS MOD STORE.',
    isVerifiedDeveloper: true,
    isSuspended: false,
    createdAt: new Date().toISOString(),
    passwordHash: hashPassword(password),
  };

  store.users = store.users.filter((u) => u.role !== 'super_admin');
  store.users.unshift(adminUser);
  store.adminClaimed = true;
  saveStore(store);

  const token = createSessionToken(adminUser.id, 'super_admin');
  res.status(201).json({ user: toPublicUser(adminUser), token });
});

app.post('/api/admin/passcode-login', (req, res) => {
  const passcode = String(req.body?.passcode || '');
  if (!verifyAdminPasscode(passcode)) {
    res.status(401).json({ error: 'Invalid administrator passcode.' });
    return;
  }
  const store = getStore();
  const adminUser = getOrCreatePasscodeAdminUser(store);
  const token = createSessionToken(adminUser.id, 'super_admin');
  res.json({ user: toPublicUser(adminUser), token });
});

app.get('/api/admin/dashboard', requireSuperAdmin, (_req, res) => {
  const store = getStore();
  const catTotals = new Map<string, { categoryName: string; downloads: number; count: number }>();
  for (const cat of store.categories) {
    catTotals.set(cat.slug, { categoryName: cat.name, downloads: 0, count: 0 });
  }
  for (const a of store.apps) {
    const entry = catTotals.get(a.categorySlug) || { categoryName: a.categoryName, downloads: 0, count: 0 };
    entry.downloads += a.downloadsCount;
    if (a.status === 'approved') entry.count += 1;
    catTotals.set(a.categorySlug, entry);
  }

  const approvedApps = store.apps.filter((a) => a.status === 'approved');
  const stats: AdminStats = {
    totalApps: store.apps.length,
    approvedApps: approvedApps.length,
    pendingApps: store.apps.filter((a) => a.status === 'pending').length,
    rejectedApps: store.apps.filter((a) => a.status === 'rejected').length,
    totalDownloads: store.apps.reduce((sum, a) => sum + a.downloadsCount, 0),
    totalUsers: store.users.filter((u) => u.role !== 'super_admin').length,
    verifiedDevelopers: store.users.filter((u) => u.role !== 'super_admin' && u.isVerifiedDeveloper).length,
    suspendedUsers: store.users.filter((u) => u.isSuspended).length,
    openReports: store.reports.filter((r) => r.status === 'open').length,
    downloadsByCategory: Array.from(catTotals.values()).sort((a, b) => b.downloads - a.downloads),
    topApps: [...approvedApps]
      .sort((a, b) => b.downloadsCount - a.downloadsCount)
      .slice(0, 6)
      .map((a) => ({
        id: a.id,
        name: a.name,
        categoryName: a.categoryName,
        downloadsCount: a.downloadsCount,
        ratingAverage: a.ratingAverage,
      })),
  };

  res.json({
    stats,
    apps: store.apps.map(toPublicApp),
    users: store.users.filter((u) => u.role !== 'super_admin').map(toPublicUser),
    categories: store.categories,
    reports: store.reports,
  });
});

app.get('/api/admin/apps/:id/inspect-apk', requireSuperAdmin, (req, res) => {
  const store = getStore();
  const target = store.apps.find((a) => a.id === req.params.id);
  if (!target) {
    res.status(404).json({ error: 'Application not found.' });
    return;
  }
  const baseDir = target.apkStorageZone === 'private' ? PRIVATE_APK_DIR : PUBLIC_APK_DIR;
  const filePath = resolveConfined(baseDir, target.apkStoragePath);
  if (!fs.existsSync(filePath)) {
    res.status(404).json({ error: 'APK file not found.' });
    return;
  }
  const safeName = sanitizeFilename(`REVIEW-ONLY-${target.name}-v${target.version}.apk`);
  res.setHeader('Content-Type', 'application/vnd.android.package-archive');
  res.setHeader('Content-Disposition', `attachment; filename="${safeName}"`);
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Cache-Control', 'no-store');
  res.sendFile(filePath);
});

app.post('/api/admin/apps/:id/approve', requireSuperAdmin, (req, res) => {
  const store = getStore();
  const target = store.apps.find((a) => a.id === req.params.id);
  if (!target) {
    res.status(404).json({ error: 'Application not found.' });
    return;
  }

  // Move APK from private quarantine to public approved directory
  if (target.apkStorageZone === 'private') {
    const src = resolveConfined(PRIVATE_APK_DIR, target.apkStoragePath);
    const dst = resolveConfined(PUBLIC_APK_DIR, target.apkStoragePath);
    if (fs.existsSync(src)) {
      fs.renameSync(src, dst);
    }
    target.apkStorageZone = 'public';
  }

  target.status = 'approved';
  target.rejectionReason = undefined;
  target.approvedAt = new Date().toISOString();
  target.updatedAt = new Date().toISOString();

  addNotification(
    target.uploaderId,
    'approval',
    'Application Approved',
    `Your submission "${target.name} v${target.version}" was approved by MORRISON and is now live for free download.`,
    target.id,
  );
  saveStore(store);
  res.json({ app: toPublicApp(target) });
});

app.post('/api/admin/apps/:id/reject', requireSuperAdmin, (req, res) => {
  const store = getStore();
  const target = store.apps.find((a) => a.id === req.params.id);
  if (!target) {
    res.status(404).json({ error: 'Application not found.' });
    return;
  }
  const reason = String(req.body?.reason || 'Did not meet store review or security requirements.').trim().slice(0, 400);

  if (target.apkStorageZone === 'public') {
    const src = resolveConfined(PUBLIC_APK_DIR, target.apkStoragePath);
    const dst = resolveConfined(PRIVATE_APK_DIR, target.apkStoragePath);
    if (fs.existsSync(src)) {
      fs.renameSync(src, dst);
    }
    target.apkStorageZone = 'private';
  }

  target.status = 'rejected';
  target.isFeatured = false;
  target.rejectionReason = reason;
  target.updatedAt = new Date().toISOString();

  addNotification(
    target.uploaderId,
    'rejection',
    'Application Rejected',
    `Your submission "${target.name} v${target.version}" was rejected: ${reason}`,
    target.id,
  );
  saveStore(store);
  res.json({ app: toPublicApp(target) });
});

app.delete('/api/admin/apps/:id', requireSuperAdmin, (req, res) => {
  const store = getStore();
  const target = store.apps.find((a) => a.id === req.params.id);
  if (!target) {
    res.status(404).json({ error: 'Application not found.' });
    return;
  }
  if (target.apkStorageZone === 'public') {
    const src = resolveConfined(PUBLIC_APK_DIR, target.apkStoragePath);
    const dst = resolveConfined(PRIVATE_APK_DIR, target.apkStoragePath);
    if (fs.existsSync(src)) {
      fs.renameSync(src, dst);
    }
    target.apkStorageZone = 'private';
  }
  target.status = 'removed';
  target.isFeatured = false;
  target.updatedAt = new Date().toISOString();
  addNotification(
    target.uploaderId,
    'security',
    'Application Removed',
    `"${target.name}" was removed from public listing by MORRISON.`,
    target.id,
  );
  saveStore(store);
  res.json({ app: toPublicApp(target) });
});

app.patch('/api/admin/apps/:id/feature', requireSuperAdmin, (req, res) => {
  const store = getStore();
  const target = store.apps.find((a) => a.id === req.params.id);
  if (!target) {
    res.status(404).json({ error: 'Application not found.' });
    return;
  }
  target.isFeatured = Boolean(req.body?.isFeatured);
  target.updatedAt = new Date().toISOString();
  saveStore(store);
  res.json({ app: toPublicApp(target) });
});

// Publish a version update so users with previous downloads receive Update Available notifications
app.post('/api/admin/apps/:id/bump-version', requireSuperAdmin, (req, res) => {
  const store = getStore();
  const target = store.apps.find((a) => a.id === req.params.id);
  if (!target) {
    res.status(404).json({ error: 'Application not found.' });
    return;
  }
  const nextVersion = String(req.body?.version || '').trim().slice(0, 24);
  const changelog = String(req.body?.changelog || 'Maintenance and security update.').trim().slice(0, 400);
  if (!nextVersion) {
    res.status(400).json({ error: 'Enter a new version number.' });
    return;
  }
  target.previousVersion = target.version;
  target.version = nextVersion;
  target.versionCode += 1;
  target.changelog = changelog;
  target.updatedAt = new Date().toISOString();

  const notified = new Set<string>();
  for (const dl of store.downloads) {
    if (dl.appId === target.id && !notified.has(dl.userId)) {
      notified.add(dl.userId);
      addNotification(
        dl.userId,
        'update',
        `Update available for ${target.name}`,
        `Version ${nextVersion} is ready to download (previously v${target.previousVersion}). ${changelog}`,
        target.id,
      );
    }
  }
  saveStore(store);
  res.json({ app: toPublicApp(target) });
});

app.patch('/api/admin/users/:id/verify', requireSuperAdmin, (req, res) => {
  const store = getStore();
  const target = store.users.find((u) => u.id === req.params.id && u.role !== 'super_admin');
  if (!target) {
    res.status(404).json({ error: 'User not found.' });
    return;
  }
  target.isVerifiedDeveloper = Boolean(req.body?.isVerifiedDeveloper);
  for (const a of store.apps) {
    if (a.uploaderId === target.id) a.uploaderVerified = target.isVerifiedDeveloper;
  }
  for (const r of store.reviews) {
    if (r.userId === target.id) r.isVerifiedDeveloper = target.isVerifiedDeveloper;
  }
  addNotification(
    target.id,
    'system',
    target.isVerifiedDeveloper ? 'Developer Badge Verified' : 'Developer Badge Updated',
    target.isVerifiedDeveloper
      ? 'MORRISON verified your developer profile. Your yellow badge now appears across listings.'
      : 'Your developer verification badge has been removed.',
  );
  saveStore(store);
  res.json({ user: toPublicUser(target) });
});

app.patch('/api/admin/users/:id/suspend', requireSuperAdmin, (req, res) => {
  const store = getStore();
  const target = store.users.find((u) => u.id === req.params.id && u.role !== 'super_admin');
  if (!target) {
    res.status(404).json({ error: 'User not found.' });
    return;
  }
  target.isSuspended = Boolean(req.body?.isSuspended);
  saveStore(store);
  res.json({ user: toPublicUser(target) });
});

app.post('/api/admin/categories', requireSuperAdmin, (req, res) => {
  const store = getStore();
  const name = String(req.body?.name || '').trim().slice(0, 40);
  const group = req.body?.group === 'games' ? 'games' : 'apps';
  const description = String(req.body?.description || '').trim().slice(0, 140);
  if (name.length < 2) {
    res.status(400).json({ error: 'Category name is required.' });
    return;
  }
  const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  if (store.categories.some((c) => c.slug === slug)) {
    res.status(409).json({ error: 'Category already exists.' });
    return;
  }
  const cat = {
    id: `cat-${crypto.randomUUID().slice(0, 8)}`,
    name,
    slug,
    group: group as 'games' | 'apps',
    description: description || `${name} Android applications.`,
  };
  store.categories.push(cat);
  saveStore(store);
  res.status(201).json({ category: cat, categories: store.categories });
});

app.delete('/api/admin/categories/:id', requireSuperAdmin, (req, res) => {
  const store = getStore();
  const idx = store.categories.findIndex((c) => c.id === req.params.id);
  if (idx === -1) {
    res.status(404).json({ error: 'Category not found.' });
    return;
  }
  const slug = store.categories[idx].slug;
  if (store.apps.some((a) => a.categorySlug === slug && a.status === 'approved')) {
    res.status(409).json({ error: 'Remove or recategorize approved apps before deleting this category.' });
    return;
  }
  store.categories.splice(idx, 1);
  saveStore(store);
  res.json({ categories: store.categories });
});

app.patch('/api/admin/reports/:id', requireSuperAdmin, (req, res) => {
  const store = getStore();
  const report = store.reports.find((r) => r.id === req.params.id);
  if (!report) {
    res.status(404).json({ error: 'Report not found.' });
    return;
  }
  const nextStatus = req.body?.status === 'resolved' ? 'resolved' : req.body?.status === 'dismissed' ? 'dismissed' : 'open';
  report.status = nextStatus;
  report.adminNote = typeof req.body?.adminNote === 'string' ? req.body.adminNote.trim().slice(0, 400) : undefined;
  report.resolvedAt = nextStatus === 'open' ? undefined : new Date().toISOString();
  saveStore(store);
  res.json({ report });
});

// Safe error handler for Multer / JSON parsing
app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
  if (err instanceof multer.MulterError) {
    res.status(400).json({ error: `Upload error: ${err.message}` });
    return;
  }
  res.status(500).json({ error: 'Unexpected server error.' });
});

async function startServer() {
  const isProd = process.env.NODE_ENV === 'production';
  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (req, res) => {
      if (req.path.startsWith('/api/')) {
        res.status(404).json({ error: 'API route not found.' });
        return;
      }
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`MORRISONS MOD STORE running on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
