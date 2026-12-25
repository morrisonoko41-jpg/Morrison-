import crypto from 'crypto';
import type { ScanFinding, SecurityScanReport } from '../shared/types.ts';

export const SECURITY_DISCLAIMER =
  'Automated static checks and manual moderator review reduce risk but cannot guarantee any APK is completely safe. Always verify the SHA-256 checksum and install at your own discretion.';

const HIGH_RISK_STRINGS: Array<{ pattern: string; code: string; title: string; severity: 'warning' | 'critical'; detail: string }> = [
  {
    pattern: 'X5O!P%@AP[4\\PZX54(P^)7CC)7}$EICAR-STANDARD-ANTIVIRUS-TEST-FILE',
    code: 'EICAR_TEST_SIGNATURE',
    title: 'Known test malware signature detected',
    severity: 'critical',
    detail: 'Matched EICAR standard antivirus test signature inside package payload.',
  },
  {
    pattern: 'BIND_ACCESSIBILITY_SERVICE',
    code: 'PERM_ACCESSIBILITY',
    title: 'Requests Accessibility Service permission',
    severity: 'warning',
    detail: 'Can read screen content or automate taps if granted by the user.',
  },
  {
    pattern: 'READ_SMS',
    code: 'PERM_READ_SMS',
    title: 'Requests SMS read access',
    severity: 'warning',
    detail: 'Package references android.permission.READ_SMS.',
  },
  {
    pattern: 'SEND_SMS',
    code: 'PERM_SEND_SMS',
    title: 'Requests SMS send access',
    severity: 'warning',
    detail: 'Package references android.permission.SEND_SMS.',
  },
  {
    pattern: 'REQUEST_INSTALL_PACKAGES',
    code: 'PERM_INSTALL_PKGS',
    title: 'Requests package installation permission',
    severity: 'warning',
    detail: 'Package may prompt users to install additional APKs.',
  },
  {
    pattern: 'SYSTEM_ALERT_WINDOW',
    code: 'PERM_OVERLAY',
    title: 'Requests screen overlay permission',
    severity: 'warning',
    detail: 'Package references draw-over-other-apps permission.',
  },
  {
    pattern: 'DexClassLoader',
    code: 'DYNAMIC_DEX_LOAD',
    title: 'Dynamic code loading API referenced',
    severity: 'warning',
    detail: 'Contains references to dalvik.system.DexClassLoader.',
  },
  {
    pattern: '/system/bin/su',
    code: 'ROOT_EXEC_REFERENCE',
    title: 'Root binary path referenced',
    severity: 'critical',
    detail: 'Package references privileged /system/bin/su path.',
  },
  {
    pattern: 'Runtime.getRuntime',
    code: 'SHELL_EXEC_API',
    title: 'Shell execution API referenced',
    severity: 'warning',
    detail: 'Contains Runtime.getRuntime string; review before approval.',
  },
];

export function computeSha256(buffer: Buffer): string {
  return crypto.createHash('sha256').update(buffer).digest('hex');
}

export function isValidImageMagic(buffer: Buffer): { valid: boolean; ext: string; mime: string } {
  if (buffer.length >= 8 && buffer[0] === 0x89 && buffer[1] === 0x50 && buffer[2] === 0x4e && buffer[3] === 0x47) {
    return { valid: true, ext: '.png', mime: 'image/png' };
  }
  if (buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return { valid: true, ext: '.jpg', mime: 'image/jpeg' };
  }
  if (
    buffer.length >= 12 &&
    buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buffer.subarray(8, 12).toString('ascii') === 'WEBP'
  ) {
    return { valid: true, ext: '.webp', mime: 'image/webp' };
  }
  return { valid: false, ext: '', mime: '' };
}

export function scanApkBuffer(buffer: Buffer): SecurityScanReport {
  const sha256 = computeSha256(buffer);
  const findings: ScanFinding[] = [];

  // Check standard ZIP local file header: PK\x03\x04
  const isValidZipContainer =
    buffer.length >= 4 &&
    buffer[0] === 0x50 &&
    buffer[1] === 0x4b &&
    (buffer[2] === 0x03 || buffer[2] === 0x05) &&
    (buffer[3] === 0x04 || buffer[3] === 0x06);

  if (!isValidZipContainer) {
    findings.push({
      code: 'INVALID_CONTAINER',
      severity: 'critical',
      title: 'Invalid APK container signature',
      detail: 'File header does not match a valid ZIP/APK archive signature (PK\\x03\\x04).',
    });
  } else {
    findings.push({
      code: 'VALID_ZIP_HEADER',
      severity: 'info',
      title: 'Valid archive container',
      detail: 'File header matches standard ZIP/APK structure.',
    });
  }

  // Inspect latin1 representation for structural entries and static heuristic patterns
  // Limit raw scan window to first 12 MB to keep memory bounded
  const scanSlice = buffer.length > 12 * 1024 * 1024 ? buffer.subarray(0, 12 * 1024 * 1024) : buffer;
  const ascii = scanSlice.toString('latin1');

  const hasManifestEntry = ascii.includes('AndroidManifest.xml');
  const hasDexEntry = ascii.includes('classes.dex');
  const hasSignatureEntry = ascii.includes('META-INF/');

  if (!hasManifestEntry) {
    findings.push({
      code: 'MISSING_MANIFEST',
      severity: 'warning',
      title: 'AndroidManifest.xml entry not detected',
      detail: 'Archive may be stripped, encrypted, or not a standard Android package.',
    });
  }
  if (!hasDexEntry) {
    findings.push({
      code: 'MISSING_DEX',
      severity: 'info',
      title: 'classes.dex entry not detected in scanned header',
      detail: 'Native-only, split APK, or packed archive.',
    });
  }
  if (hasSignatureEntry) {
    findings.push({
      code: 'META_INF_PRESENT',
      severity: 'info',
      title: 'META-INF signing metadata present',
      detail: 'Signing certificate directory detected inside container.',
    });
  } else {
    findings.push({
      code: 'META_INF_MISSING',
      severity: 'warning',
      title: 'No META-INF directory detected',
      detail: 'Unsigned APKs cannot normally be installed without re-signing.',
    });
  }

  for (const rule of HIGH_RISK_STRINGS) {
    if (ascii.includes(rule.pattern)) {
      findings.push({
        code: rule.code,
        severity: rule.severity,
        title: rule.title,
        detail: rule.detail,
      });
    }
  }

  const hasCritical = findings.some((f) => f.severity === 'critical');
  const hasWarning = findings.some((f) => f.severity === 'warning');
  const riskLevel = hasCritical ? 'flagged' : hasWarning ? 'caution' : 'low';

  return {
    riskLevel,
    sha256,
    fileSizeBytes: buffer.length,
    isValidZipContainer,
    hasManifestEntry,
    hasDexEntry,
    hasSignatureEntry,
    findings,
    scannedAt: new Date().toISOString(),
    disclaimer: SECURITY_DISCLAIMER,
  };
}

export interface ZipEntry {
  name: string;
  content: Buffer;
}

export function buildZipBuffer(entries: ZipEntry[]): Buffer {
  const crcTable = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let k = 0; k < 8; k++) c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
    crcTable[i] = c >>> 0;
  }
  const crc32 = (buf: Buffer): number => {
    let c = 0xffffffff;
    for (let i = 0; i < buf.length; i++) c = crcTable[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
    return (c ^ 0xffffffff) >>> 0;
  };

  const localParts: Buffer[] = [];
  const centralParts: Buffer[] = [];
  let offset = 0;

  for (const entry of entries) {
    const nameBuf = Buffer.from(entry.name, 'utf8');
    const crc = crc32(entry.content);
    const localHeader = Buffer.alloc(30);
    localHeader.writeUInt32LE(0x04034b50, 0);
    localHeader.writeUInt16LE(20, 4);
    localHeader.writeUInt16LE(0, 6);
    localHeader.writeUInt16LE(0, 8);
    localHeader.writeUInt16LE(0, 10);
    localHeader.writeUInt16LE(0, 12);
    localHeader.writeUInt32LE(crc, 14);
    localHeader.writeUInt32LE(entry.content.length, 18);
    localHeader.writeUInt32LE(entry.content.length, 22);
    localHeader.writeUInt16LE(nameBuf.length, 26);
    localHeader.writeUInt16LE(0, 28);
    localParts.push(localHeader, nameBuf, entry.content);

    const centralHeader = Buffer.alloc(46);
    centralHeader.writeUInt32LE(0x02014b50, 0);
    centralHeader.writeUInt16LE(20, 4);
    centralHeader.writeUInt16LE(20, 6);
    centralHeader.writeUInt16LE(0, 8);
    centralHeader.writeUInt16LE(0, 10);
    centralHeader.writeUInt16LE(0, 12);
    centralHeader.writeUInt16LE(0, 14);
    centralHeader.writeUInt32LE(crc, 16);
    centralHeader.writeUInt32LE(entry.content.length, 20);
    centralHeader.writeUInt32LE(entry.content.length, 24);
    centralHeader.writeUInt16LE(nameBuf.length, 28);
    centralHeader.writeUInt16LE(0, 30);
    centralHeader.writeUInt16LE(0, 32);
    centralHeader.writeUInt16LE(0, 34);
    centralHeader.writeUInt16LE(0, 36);
    centralHeader.writeUInt32LE(0, 38);
    centralHeader.writeUInt32LE(offset, 42);
    centralParts.push(centralHeader, nameBuf);

    offset += localHeader.length + nameBuf.length + entry.content.length;
  }

  const centralBuf = Buffer.concat(centralParts);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(0, 4);
  eocd.writeUInt16LE(0, 6);
  eocd.writeUInt16LE(entries.length, 8);
  eocd.writeUInt16LE(entries.length, 10);
  eocd.writeUInt32LE(centralBuf.length, 12);
  eocd.writeUInt32LE(offset, 16);
  eocd.writeUInt16LE(0, 20);

  return Buffer.concat([...localParts, centralBuf, eocd]);
}

/**
 * Generates a minimal valid ZIP archive containing AndroidManifest.xml, classes.dex placeholder,
 * and META-INF/MANIFEST.MF so seeded catalog entries can be downloaded and checksum-verified.
 */
export function buildSampleApkBuffer(packageName: string, version: string, title: string): Buffer {
  return buildZipBuffer([
    {
      name: 'AndroidManifest.xml',
      content: Buffer.from(`MORRISONS-PACKAGE:${packageName};VERSION:${version};TITLE:${title}\n`),
    },
    {
      name: 'META-INF/MANIFEST.MF',
      content: Buffer.from(`Manifest-Version: 1.0\nCreated-By: Morrisons-Mod-Store-Sample\nPackage: ${packageName}\nVersion: ${version}\n`),
    },
    {
      name: 'classes.dex',
      content: Buffer.from(`dex\n035\0${packageName}:${version}`),
    },
  ]);
}
