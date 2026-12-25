import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import type {
  AppCategory,
  AppRecord,
  DownloadHistoryRecord,
  NotificationRecord,
  PublicUser,
  ReportRecord,
  ReviewRecord,
  UserRole,
} from '../shared/types.ts';
import { buildSampleApkBuffer, scanApkBuffer } from './scanner.ts';

export interface StoredUser extends PublicUser {
  passwordHash: string;
}

export interface StoredApp extends AppRecord {
  apkStoragePath: string; // relative filename inside private/ or public/apks/
  apkStorageZone: 'private' | 'public';
}

export interface StoreSchema {
  adminClaimed: boolean;
  users: StoredUser[];
  categories: AppCategory[];
  apps: StoredApp[];
  reviews: ReviewRecord[];
  downloads: DownloadHistoryRecord[];
  notifications: NotificationRecord[];
  reports: ReportRecord[];
}

export const DATA_DIR = path.resolve(process.cwd(), 'data');
export const STORE_FILE = path.join(DATA_DIR, 'store.json');
export const PUBLIC_MEDIA_DIR = path.join(DATA_DIR, 'uploads', 'media');
export const PUBLIC_APK_DIR = path.join(DATA_DIR, 'uploads', 'public-apks');
export const PRIVATE_APK_DIR = path.join(DATA_DIR, 'uploads', 'private-apks');

export function ensureDirectories() {
  for (const dir of [DATA_DIR, PUBLIC_MEDIA_DIR, PUBLIC_APK_DIR, PRIVATE_APK_DIR]) {
    fs.mkdirSync(dir, { recursive: true });
  }
}

export function resolveConfined(baseDir: string, filename: string): string {
  const safeName = path.basename(filename);
  const resolved = path.resolve(baseDir, safeName);
  if (!resolved.startsWith(baseDir + path.sep)) {
    throw new Error('Invalid storage path');
  }
  return resolved;
}

const DEFAULT_CATEGORIES: AppCategory[] = [
  { id: 'cat-games', name: 'Games', slug: 'games', group: 'games', description: 'Action, racing, strategy, and modified Android games.' },
  { id: 'cat-mods', name: 'Modified Applications', slug: 'modified-applications', group: 'apps', description: 'Feature-extended builds and community editions.' },
  { id: 'cat-social', name: 'Social Media', slug: 'social-media', group: 'apps', description: 'Lightweight messaging, feeds, and community clients.' },
  { id: 'cat-entertainment', name: 'Entertainment', slug: 'entertainment', group: 'apps', description: 'Audio, video, streaming, and media players.' },
  { id: 'cat-productivity', name: 'Productivity', slug: 'productivity', group: 'apps', description: 'Notes, file managers, automation, and focus tools.' },
  { id: 'cat-tools', name: 'Tools', slug: 'tools', group: 'apps', description: 'Diagnostics, APK utilities, and system tuning.' },
  { id: 'cat-education', name: 'Education', slug: 'education', group: 'apps', description: 'Reference guides, offline libraries, and study apps.' },
  { id: 'cat-personalisation', name: 'Personalisation', slug: 'personalisation', group: 'apps', description: 'Launchers, icon packs, dark themes, and widgets.' },
];

function createSeedStore(): StoreSchema {
  ensureDirectories();
  const now = new Date();
  const daysAgo = (d: number) => new Date(now.getTime() - d * 86400000).toISOString();

  // Seed verified community developer profiles (no loginable password hash — showcase accounts)
  const lockedHash = `locked:${crypto.randomBytes(32).toString('hex')}`;
  const users: StoredUser[] = [
    {
      id: 'dev-kuro',
      username: 'kuro_builds',
      displayName: 'Kuro Interactive',
      email: 'kuro@example.invalid',
      role: 'user',
      avatarUrl: '/src/assets/images/icon_apex_racer_1798195506757.jpg',
      bio: 'Independent Android racing and arcade developer publishing performance-tuned builds.',
      isVerifiedDeveloper: true,
      isSuspended: false,
      createdAt: daysAgo(120),
      passwordHash: lockedHash,
    },
    {
      id: 'dev-voss',
      username: 'voss_audio',
      displayName: 'Voss Labs',
      email: 'voss@example.invalid',
      role: 'user',
      avatarUrl: '/src/assets/images/icon_audio_eq_1798195509735.jpg',
      bio: 'Audio DSP utilities, camera editors, and ad-free Android personalization tools.',
      isVerifiedDeveloper: true,
      isSuspended: false,
      createdAt: daysAgo(95),
      passwordHash: lockedHash,
    },
    {
      id: 'dev-nord',
      username: 'nord_mods',
      displayName: 'Nordic Mobile',
      email: 'nord@example.invalid',
      role: 'user',
      avatarUrl: '/src/assets/images/icon_vault_launcher_1798195509129.jpg',
      bio: 'Minimalist Android launchers, open study tools, and lightweight social wrappers.',
      isVerifiedDeveloper: true,
      isSuspended: false,
      createdAt: daysAgo(60),
      passwordHash: lockedHash,
    },
  ];

  const seedSpecs: Array<{
    id: string;
    name: string;
    packageName: string;
    developerId: string;
    categorySlug: string;
    version: string;
    versionCode: number;
    previousVersion?: string;
    changelog?: string;
    description: string;
    iconUrl: string;
    screenshotUrls: string[];
    isFeatured: boolean;
    downloadsCount: number;
    ratingAverage: number;
    ratingCount: number;
    minAndroid: string;
    daysOld: number;
    displaySizeBytes: number;
  }> = [
    {
      id: 'app-apex-drift',
      name: 'Apex Drift Horizon',
      packageName: 'com.kuro.apexdrift',
      developerId: 'dev-kuro',
      categorySlug: 'games',
      version: '3.4.2',
      versionCode: 342,
      previousVersion: '3.3.0',
      changelog: 'Added 120Hz frame pacing mode, reduced shader stutter on mid-range SoCs, and refined drift tire physics.',
      description: 'High-frame-rate street racing built for Android OLED displays. Includes unlocked offline championship tracks, custom telemetry overlay, zero ads, and full Bluetooth controller mapping.',
      iconUrl: '/src/assets/images/icon_apex_racer_1798195506757.jpg',
      screenshotUrls: ['/src/assets/images/hero_featured_game_1798195507967.jpg'],
      isFeatured: true,
      downloadsCount: 48210,
      ratingAverage: 4.8,
      ratingCount: 3,
      minAndroid: 'Android 10+',
      daysOld: 4,
      displaySizeBytes: 88_400_000,
    },
    {
      id: 'app-nightfall-tactics',
      name: 'Nightfall Ops',
      packageName: 'com.kuro.nightfall',
      developerId: 'dev-kuro',
      categorySlug: 'games',
      version: '2.1.0',
      versionCode: 210,
      description: 'Squad-based tactical operations with clean HUD controls, offline skirmish campaigns, custom FOV slider, and battery-saver rendering profile.',
      iconUrl: '/src/assets/images/icon_nightfall_ops_1798195508126.jpg',
      screenshotUrls: ['/src/assets/images/hero_featured_game_1798195507967.jpg'],
      isFeatured: false,
      downloadsCount: 31840,
      ratingAverage: 4.7,
      ratingCount: 2,
      minAndroid: 'Android 11+',
      daysOld: 9,
      displaySizeBytes: 112_500_000,
    },
    {
      id: 'app-prism-raw',
      name: 'Prism RAW Studio',
      packageName: 'com.voss.prismraw',
      developerId: 'dev-voss',
      categorySlug: 'modified-applications',
      version: '4.8.1',
      versionCode: 481,
      previousVersion: '4.7.4',
      changelog: 'Improved DNG denoising pipeline and unlocked 16-bit LUT batch export without watermark.',
      description: 'Pro-grade mobile photo editing and film color grading without watermarks or locked export tiers. Supports DNG RAW development, curves, and custom LUT imports.',
      iconUrl: '/src/assets/images/icon_prism_studio_1798195507303.jpg',
      screenshotUrls: ['/src/assets/images/hero_featured_game_1798195507967.jpg'],
      isFeatured: true,
      downloadsCount: 54920,
      ratingAverage: 4.9,
      ratingCount: 2,
      minAndroid: 'Android 10+',
      daysOld: 2,
      displaySizeBytes: 42_100_000,
    },
    {
      id: 'app-vault-launcher',
      name: 'Vault OS Launcher',
      packageName: 'com.nord.vaultlauncher',
      developerId: 'dev-nord',
      categorySlug: 'personalisation',
      version: '5.2.0',
      versionCode: 520,
      previousVersion: '5.1.2',
      changelog: 'True AMOLED pure black drawer, custom icon masking, and gesture lock.',
      description: 'Ultra-lightweight pure black launcher engineered for AMOLED screens. Zero telemetry, adaptive icon packs, vertical app drawer, and smooth 120Hz gesture navigation.',
      iconUrl: '/src/assets/images/icon_vault_launcher_1798195509129.jpg',
      screenshotUrls: ['/src/assets/images/hero_featured_game_1798195507967.jpg'],
      isFeatured: false,
      downloadsCount: 27430,
      ratingAverage: 4.6,
      ratingCount: 1,
      minAndroid: 'Android 9+',
      daysOld: 6,
      displaySizeBytes: 14_800_000,
    },
    {
      id: 'app-voss-eq',
      name: 'Voss 32-Band Audio EQ',
      packageName: 'com.voss.audioeq',
      developerId: 'dev-voss',
      categorySlug: 'entertainment',
      version: '1.9.3',
      versionCode: 193,
      description: 'System-wide parametric audio equalizer with Bluetooth codec readout, bass boost limiter, and lossless FLAC playback presets.',
      iconUrl: '/src/assets/images/icon_audio_eq_1798195509735.jpg',
      screenshotUrls: ['/src/assets/images/hero_featured_game_1798195507967.jpg'],
      isFeatured: false,
      downloadsCount: 19650,
      ratingAverage: 4.7,
      ratingCount: 1,
      minAndroid: 'Android 10+',
      daysOld: 11,
      displaySizeBytes: 9_600_000,
    },
    {
      id: 'app-monolith-tools',
      name: 'APK Inspector Suite',
      packageName: 'com.voss.apkinspector',
      developerId: 'dev-voss',
      categorySlug: 'tools',
      version: '2.0.4',
      versionCode: 204,
      description: 'Inspect package permissions, verify SHA-256 checksums, view signing certificates, and check split APK compatibility right on your Android phone.',
      iconUrl: '/src/assets/images/icon_audio_eq_1798195509735.jpg',
      screenshotUrls: [],
      isFeatured: false,
      downloadsCount: 15820,
      ratingAverage: 4.8,
      ratingCount: 1,
      minAndroid: 'Android 8.1+',
      daysOld: 14,
      displaySizeBytes: 7_200_000,
    },
    {
      id: 'app-lite-feed',
      name: 'ClearFeed Social Lite',
      packageName: 'com.nord.clearfeed',
      developerId: 'dev-nord',
      categorySlug: 'social-media',
      version: '3.1.1',
      versionCode: 311,
      description: 'Fast chronological social client stripping algorithmic bloat and heavy background trackers. True dark mode, compact data usage, and direct media saving.',
      iconUrl: '/src/assets/images/icon_vault_launcher_1798195509129.jpg',
      screenshotUrls: [],
      isFeatured: false,
      downloadsCount: 22190,
      ratingAverage: 4.5,
      ratingCount: 1,
      minAndroid: 'Android 9+',
      daysOld: 7,
      displaySizeBytes: 11_400_000,
    },
    {
      id: 'app-focus-notes',
      name: 'Blackboard Notes',
      packageName: 'com.nord.blackboard',
      developerId: 'dev-nord',
      categorySlug: 'productivity',
      version: '1.6.0',
      versionCode: 160,
      description: 'Offline-first markdown notebook, habit checklist, and PDF scanner with instant local search and zero cloud subscription requirements.',
      iconUrl: '/src/assets/images/icon_prism_studio_1798195507303.jpg',
      screenshotUrls: [],
      isFeatured: false,
      downloadsCount: 13440,
      ratingAverage: 4.6,
      ratingCount: 0,
      minAndroid: 'Android 9+',
      daysOld: 16,
      displaySizeBytes: 8_900_000,
    },
    {
      id: 'app-cs-pocket',
      name: 'Pocket CS Reference',
      packageName: 'com.nord.cspocket',
      developerId: 'dev-nord',
      categorySlug: 'education',
      version: '2.3.0',
      versionCode: 230,
      description: 'Offline computer science, Android internals, and algorithm handbook featuring syntax-highlighted Kotlin examples and interactive quiz decks.',
      iconUrl: '/src/assets/images/icon_nightfall_ops_1798195508126.jpg',
      screenshotUrls: [],
      isFeatured: false,
      downloadsCount: 9870,
      ratingAverage: 4.9,
      ratingCount: 0,
      minAndroid: 'Android 8.0+',
      daysOld: 20,
      displaySizeBytes: 18_300_000,
    },
  ];

  const apps: StoredApp[] = seedSpecs.map((spec) => {
    const dev = users.find((u) => u.id === spec.developerId)!;
    const cat = DEFAULT_CATEGORIES.find((c) => c.slug === spec.categorySlug)!;
    const sampleBuf = buildSampleApkBuffer(spec.packageName, spec.version, spec.name);
    const filename = `${spec.id}-v${spec.version}.apk`;
    fs.writeFileSync(resolveConfined(PUBLIC_APK_DIR, filename), sampleBuf);
    const scanReport = scanApkBuffer(sampleBuf);

    return {
      id: spec.id,
      name: spec.name,
      packageName: spec.packageName,
      developerName: dev.displayName,
      uploaderId: dev.id,
      uploaderUsername: dev.username,
      uploaderVerified: dev.isVerifiedDeveloper,
      categorySlug: cat.slug,
      categoryName: cat.name,
      group: cat.group,
      version: spec.version,
      versionCode: spec.versionCode,
      previousVersion: spec.previousVersion,
      changelog: spec.changelog,
      description: spec.description,
      iconUrl: spec.iconUrl,
      screenshotUrls: spec.screenshotUrls,
      apkSizeBytes: sampleBuf.length, // real exact byte size of downloadable file
      apkOriginalName: `${spec.packageName}-v${spec.version}.apk`,
      sha256: scanReport.sha256,
      status: 'approved',
      isFeatured: spec.isFeatured,
      downloadsCount: spec.downloadsCount,
      ratingAverage: spec.ratingAverage,
      ratingCount: spec.ratingCount,
      minAndroid: spec.minAndroid,
      ownershipDeclared: true,
      scanReport,
      createdAt: daysAgo(spec.daysOld),
      updatedAt: daysAgo(Math.max(1, spec.daysOld - 1)),
      approvedAt: daysAgo(Math.max(1, spec.daysOld - 1)),
      apkStoragePath: filename,
      apkStorageZone: 'public',
    };
  });

  const reviews: ReviewRecord[] = [
    {
      id: 'rev-1',
      appId: 'app-apex-drift',
      userId: 'dev-voss',
      username: 'voss_audio',
      userAvatarUrl: '/src/assets/images/icon_audio_eq_1798195509735.jpg',
      isVerifiedDeveloper: true,
      rating: 5,
      comment: 'Runs locked at 120fps on Snapdragon 8 Gen 2. Checksum matched right away.',
      createdAt: daysAgo(2),
    },
    {
      id: 'rev-2',
      appId: 'app-apex-drift',
      userId: 'dev-nord',
      username: 'nord_mods',
      userAvatarUrl: '/src/assets/images/icon_vault_launcher_1798195509129.jpg',
      isVerifiedDeveloper: true,
      rating: 5,
      comment: 'Controller support works flawlessly over Bluetooth with no ads.',
      createdAt: daysAgo(3),
    },
    {
      id: 'rev-3',
      appId: 'app-apex-drift',
      userId: 'dev-kuro',
      username: 'kuro_builds',
      userAvatarUrl: '/src/assets/images/icon_apex_racer_1798195506757.jpg',
      isVerifiedDeveloper: true,
      rating: 4,
      comment: 'Thanks for the feedback — next patch trims memory footprint on 6 GB devices.',
      createdAt: daysAgo(1),
    },
    {
      id: 'rev-4',
      appId: 'app-prism-raw',
      userId: 'dev-nord',
      username: 'nord_mods',
      userAvatarUrl: '/src/assets/images/icon_vault_launcher_1798195509129.jpg',
      isVerifiedDeveloper: true,
      rating: 5,
      comment: 'Clean DNG exports with zero watermarks. Fast curves editor.',
      createdAt: daysAgo(1),
    },
    {
      id: 'rev-5',
      appId: 'app-vault-launcher',
      userId: 'dev-kuro',
      username: 'kuro_builds',
      userAvatarUrl: '/src/assets/images/icon_apex_racer_1798195506757.jpg',
      isVerifiedDeveloper: true,
      rating: 5,
      comment: 'True pure black background looks sharp on AMOLED panels.',
      createdAt: daysAgo(4),
    },
  ];

  return {
    adminClaimed: false,
    users,
    categories: DEFAULT_CATEGORIES,
    apps,
    reviews,
    downloads: [],
    notifications: [],
    reports: [],
  };
}

let cachedStore: StoreSchema | null = null;

export function getStore(): StoreSchema {
  if (cachedStore) return cachedStore;
  ensureDirectories();
  if (fs.existsSync(STORE_FILE)) {
    try {
      const raw = fs.readFileSync(STORE_FILE, 'utf8');
      cachedStore = JSON.parse(raw) as StoreSchema;
      return cachedStore;
    } catch {
      // Fallback to fresh seed if corrupted
    }
  }
  cachedStore = createSeedStore();
  saveStore(cachedStore);
  return cachedStore;
}

export function saveStore(store: StoreSchema) {
  ensureDirectories();
  const tmpFile = `${STORE_FILE}.${process.pid}.${Date.now()}.tmp`;
  fs.writeFileSync(tmpFile, JSON.stringify(store, null, 2), 'utf8');
  fs.renameSync(tmpFile, STORE_FILE);
  cachedStore = store;
}

export function toPublicUser(user: StoredUser): PublicUser {
  const { passwordHash: _omit, ...pub } = user;
  return pub;
}

export function toPublicApp(app: StoredApp): AppRecord {
  const { apkStoragePath: _p, apkStorageZone: _z, ...pub } = app;
  return pub;
}

export function getOrCreatePasscodeAdminUser(store: StoreSchema): StoredUser {
  let admin = store.users.find((u) => u.role === 'super_admin');
  if (!admin) {
    admin = {
      id: 'admin-morrison',
      username: 'MORRISON',
      displayName: 'MORRISON (Super Admin)',
      email: 'admin@morrisonsmodstore.local',
      role: 'super_admin' as UserRole,
      avatarUrl: '/icon.svg',
      bio: 'Founder & Super Administrator of MORRISONS MOD STORE.',
      isVerifiedDeveloper: true,
      isSuspended: false,
      createdAt: new Date().toISOString(),
      passwordHash: `passcode-managed:${crypto.randomBytes(16).toString('hex')}`,
    };
    store.users.unshift(admin);
    saveStore(store);
  }
  return admin;
}
