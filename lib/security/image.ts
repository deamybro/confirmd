import { createHash } from "node:crypto";

export const MAX_SCREENSHOT_BYTES = 5 * 1024 * 1024; // 5 MB

export type ValidatedImageType = {
  mime: "image/jpeg" | "image/png" | "image/webp";
  ext: "jpg" | "png" | "webp";
};

/**
 * Validates actual file magic bytes instead of trusting client MIME headers or extensions.
 */
export function detectImageTypeFromBytes(
  bytes: Uint8Array,
): ValidatedImageType | null {
  if (bytes.length < 12) return null;

  // JPEG: FF D8 FF
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return { mime: "image/jpeg", ext: "jpg" };
  }

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47 &&
    bytes[4] === 0x0d &&
    bytes[5] === 0x0a &&
    bytes[6] === 0x1a &&
    bytes[7] === 0x0a
  ) {
    return { mime: "image/png", ext: "png" };
  }

  // WebP: "RIFF" .... "WEBP"
  if (
    bytes[0] === 0x52 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x46 &&
    bytes[8] === 0x57 &&
    bytes[9] === 0x45 &&
    bytes[10] === 0x42 &&
    bytes[11] === 0x50
  ) {
    return { mime: "image/webp", ext: "webp" };
  }

  return null;
}

export function sha256BytesHex(bytes: Uint8Array): string {
  return createHash("sha256").update(bytes).digest("hex");
}

const EDITOR_SIGNATURES: ReadonlyArray<{ pattern: RegExp; label: string }> = [
  { pattern: /adobe\s+photoshop|photoshop/i, label: "Metadata mentions Adobe Photoshop" },
  { pattern: /\bgimp\b/i, label: "Metadata mentions GIMP image editor" },
  { pattern: /\bcanva\b/i, label: "Metadata mentions Canva" },
  { pattern: /\bpicsart\b/i, label: "Metadata mentions Picsart" },
  { pattern: /\bpixlr\b/i, label: "Metadata mentions Pixlr" },
  { pattern: /\bsnapseed\b/i, label: "Metadata mentions Snapseed" },
  { pattern: /\blightroom\b/i, label: "Metadata mentions Adobe Lightroom" },
  { pattern: /\bfigma\b/i, label: "Metadata mentions Figma" },
  { pattern: /\bphotopea\b/i, label: "Metadata mentions Photopea" },
];

/**
 * Best-effort scanner for editing-tool strings inside image metadata/EXIF headers.
 * Output is strictly a weak secondary "extra signal" and NEVER proves fraud on its own.
 */
export function scanImageMetadataFlags(bytes: Uint8Array): string[] {
  // Limit scan to header/footer slices where EXIF/XMP/PNG tEXt chunks typically live.
  const head = bytes.subarray(0, Math.min(bytes.length, 65_536));
  const tailStart = Math.max(head.length, bytes.length - 16_384);
  const tail = bytes.subarray(tailStart);

  const decoder = new TextDecoder("latin1");
  const sample = `${decoder.decode(head)}\n${decoder.decode(tail)}`;

  const flags: string[] = [];
  for (const sig of EDITOR_SIGNATURES) {
    if (sig.pattern.test(sample)) {
      flags.push(sig.label);
    }
  }
  return flags;
}
