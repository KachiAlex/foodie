const MAX_UPLOAD_BYTES = 5 * 1024 * 1024;

const MAGIC: Array<{ mime: string; ext: string; bytes: number[] }> = [
  { mime: "image/jpeg", ext: "jpg", bytes: [0xff, 0xd8, 0xff] },
  { mime: "image/png", ext: "png", bytes: [0x89, 0x50, 0x4e, 0x47] },
  { mime: "image/webp", ext: "webp", bytes: [0x52, 0x49, 0x46, 0x46] },
  { mime: "application/pdf", ext: "pdf", bytes: [0x25, 0x50, 0x44, 0x46] },
];

export interface ValidatedUpload {
  buffer: Buffer;
  contentType: string;
  ext: string;
}

export function validateBase64Upload(
  fileBase64: string,
  allowedMimes: string[]
): ValidatedUpload | { error: string } {
  const base64Data = fileBase64.includes(",") ? fileBase64.split(",")[1] : fileBase64;
  const buffer = Buffer.from(base64Data, "base64");
  if (!buffer.length) return { error: "File is empty or invalid" };
  if (buffer.length > MAX_UPLOAD_BYTES) return { error: "File exceeds the 5MB limit" };

  const match = MAGIC.find(
    (m) =>
      allowedMimes.includes(m.mime) &&
      m.bytes.every((b, i) => buffer[i] === b)
  );
  if (!match) return { error: "Unsupported or invalid file type" };

  if (match.mime === "image/webp" && buffer.toString("ascii", 8, 12) !== "WEBP") {
    return { error: "Unsupported or invalid file type" };
  }

  return { buffer, contentType: match.mime, ext: match.ext };
}
