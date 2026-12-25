export type UserRole = 'user' | 'super_admin';

export type AppStatus = 'pending' | 'approved' | 'rejected' | 'removed';

export type ScanRiskLevel = 'low' | 'caution' | 'flagged';

export interface ScanFinding {
  code: string;
  severity: 'info' | 'warning' | 'critical';
  title: string;
  detail: string;
}

export interface SecurityScanReport {
  riskLevel: ScanRiskLevel;
  sha256: string;
  fileSizeBytes: number;
  isValidZipContainer: boolean;
  hasManifestEntry: boolean;
  hasDexEntry: boolean;
  hasSignatureEntry: boolean;
  findings: ScanFinding[];
  scannedAt: string;
  disclaimer: string;
}

export interface PublicUser {
  id: string;
  username: string;
  displayName: string;
  email: string;
  role: UserRole;
  avatarUrl: string;
  bio: string;
  isVerifiedDeveloper: boolean;
  isSuspended: boolean;
  createdAt: string;
}

export interface AppCategory {
  id: string;
  name: string;
  slug: string;
  group: 'games' | 'apps';
  description: string;
}

export interface AppRecord {
  id: string;
  name: string;
  packageName: string;
  developerName: string;
  uploaderId: string;
  uploaderUsername: string;
  uploaderVerified: boolean;
  categorySlug: string;
  categoryName: string;
  group: 'games' | 'apps';
  version: string;
  versionCode: number;
  previousVersion?: string;
  changelog?: string;
  description: string;
  iconUrl: string;
  screenshotUrls: string[];
  apkSizeBytes: number;
  apkOriginalName: string;
  sha256: string;
  status: AppStatus;
  rejectionReason?: string;
  isFeatured: boolean;
  downloadsCount: number;
  ratingAverage: number;
  ratingCount: number;
  minAndroid: string;
  ownershipDeclared: boolean;
  scanReport: SecurityScanReport;
  createdAt: string;
  updatedAt: string;
  approvedAt?: string;
}

export interface ReviewRecord {
  id: string;
  appId: string;
  userId: string;
  username: string;
  userAvatarUrl: string;
  isVerifiedDeveloper: boolean;
  rating: number;
  comment: string;
  createdAt: string;
}

export interface DownloadHistoryRecord {
  id: string;
  userId: string;
  appId: string;
  appName: string;
  appIconUrl: string;
  categoryName: string;
  versionDownloaded: string;
  downloadedAt: string;
}

export interface NotificationRecord {
  id: string;
  userId: string;
  type: 'approval' | 'rejection' | 'update' | 'security' | 'system';
  title: string;
  message: string;
  appId?: string;
  read: boolean;
  createdAt: string;
}

export interface ReportRecord {
  id: string;
  appId: string;
  appName: string;
  reporterId?: string;
  reporterUsername: string;
  kind: 'malware' | 'copyright' | 'broken' | 'misleading' | 'other';
  details: string;
  contactEmail?: string;
  status: 'open' | 'resolved' | 'dismissed';
  adminNote?: string;
  createdAt: string;
  resolvedAt?: string;
}

export interface AdminStats {
  totalApps: number;
  approvedApps: number;
  pendingApps: number;
  rejectedApps: number;
  totalDownloads: number;
  totalUsers: number;
  verifiedDevelopers: number;
  suspendedUsers: number;
  openReports: number;
  downloadsByCategory: Array<{ categoryName: string; downloads: number; count: number }>;
  topApps: Array<{ id: string; name: string; categoryName: string; downloadsCount: number; ratingAverage: number }>;
}

export interface AdminStatusResponse {
  claimed: boolean;
  passcodeConfigured: boolean;
  adminDisplayName: string;
}

export interface DeveloperProfileResponse {
  developer: Pick<PublicUser, 'id' | 'username' | 'displayName' | 'avatarUrl' | 'bio' | 'isVerifiedDeveloper' | 'createdAt'>;
  apps: AppRecord[];
  totalDownloads: number;
  averageRating: number;
}
