export interface CompressedImagePayload {
  mimeType: 'image/webp' | 'image/jpeg';
  dataBase64: string;
  previewDataUrl: string;
}

/**
 * Center-crops any uploaded image (iOS/Android/Desktop) to a crisp 1:1 square
 * and compresses it under Firestore document boundaries (< 450KB raw).
 */
export async function compressSquareImage(
  file: File,
  targetSize = 720,
): Promise<CompressedImagePayload> {
  if (!file.type.startsWith('image/')) {
    throw new Error('Vui lòng chọn tệp hình ảnh hợp lệ (JPG, PNG, WebP...).');
  }

  const imageUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Không thể đọc hình ảnh này. Vui lòng thử ảnh khác.'));
      el.src = imageUrl;
    });

    const sourceWidth = img.naturalWidth || img.width;
    const sourceHeight = img.naturalHeight || img.height;
    const side = Math.min(sourceWidth, sourceHeight);
    const sx = Math.floor((sourceWidth - side) / 2);
    const sy = Math.floor((sourceHeight - side) / 2);

    const outputSize = Math.min(targetSize, Math.max(256, side));
    const canvas = document.createElement('canvas');
    canvas.width = outputSize;
    canvas.height = outputSize;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Trình duyệt không hỗ trợ xử lý hình ảnh.');
    }

    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(img, sx, sy, side, side, 0, 0, outputSize, outputSize);

    // Try WebP first (best quality/size ratio), fall back to JPEG on older Safari if needed
    const tryEncode = (mime: 'image/webp' | 'image/jpeg', quality: number): string | null => {
      const url = canvas.toDataURL(mime, quality);
      if (!url.startsWith(`data:${mime};base64,`)) return null;
      return url;
    };

    let dataUrl = tryEncode('image/webp', 0.84);
    let mimeType: 'image/webp' | 'image/jpeg' = 'image/webp';
    if (!dataUrl) {
      mimeType = 'image/jpeg';
      dataUrl = tryEncode('image/jpeg', 0.84) ?? canvas.toDataURL('image/jpeg', 0.8);
    }

    // Step down quality if needed to stay safely below 420KB raw (~560KB base64)
    let quality = 0.78;
    while (dataUrl.length > 560000 && quality >= 0.45) {
      const next = tryEncode(mimeType, quality);
      if (next) dataUrl = next;
      quality -= 0.08;
    }

    const prefix = `data:${mimeType};base64,`;
    const dataBase64 = dataUrl.slice(prefix.length);
    if (dataBase64.length > 620000) {
      throw new Error('Ảnh vẫn quá lớn sau khi nén. Vui lòng chọn ảnh nhẹ hơn.');
    }

    return {
      mimeType,
      dataBase64,
      previewDataUrl: dataUrl,
    };
  } finally {
    URL.revokeObjectURL(imageUrl);
  }
}

export interface PreparedBackgroundUpload {
  blob: Blob;
  mimeType: string;
  mediaType: 'image' | 'video';
}

const MAX_BG_FILE_BYTES = 6_400_000;

/**
 * Prepares JPG, PNG, WebP, animated GIF, or MP4/WebM background files from mobile/desktop.
 * Static images are resized proportionally (never cropped) and compressed for fast loading;
 * animated GIFs and MP4/WebM videos keep their original frames untouched.
 */
export async function prepareBackgroundMediaFile(file: File): Promise<PreparedBackgroundUpload> {
  const mime = (file.type || '').toLowerCase();

  // Animated GIF or Video (MP4 / WebM): keep original binary intact
  if (mime === 'image/gif' || mime === 'video/mp4' || mime === 'video/webm') {
    if (file.size > MAX_BG_FILE_BYTES) {
      throw new Error(
        'Tệp GIF/Video vượt quá 6.4 MB. Hãy chọn tệp gọn hơn hoặc dán trực tiếp đường link hình nền.',
      );
    }
    return {
      blob: file,
      mimeType: mime,
      mediaType: mime.startsWith('video/') ? 'video' : 'image',
    };
  }

  // Static image (JPG, PNG, WebP)
  if (!['image/jpeg', 'image/png', 'image/webp'].includes(mime)) {
    throw new Error('Chỉ hỗ trợ ảnh JPG, PNG, WebP, ảnh động GIF hoặc video MP4/WebM.');
  }

  // If already lightweight (<= 440KB), upload as-is without recompression
  if (file.size <= 440_000) {
    return {
      blob: file,
      mimeType: mime,
      mediaType: 'image',
    };
  }

  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Không thể đọc tệp ảnh này.'));
      el.src = objectUrl;
    });

    const maxEdge = 1920;
    let width = img.naturalWidth || img.width;
    let height = img.naturalHeight || img.height;
    if (width > maxEdge || height > maxEdge) {
      const ratio = Math.min(maxEdge / width, maxEdge / height);
      width = Math.max(320, Math.round(width * ratio));
      height = Math.max(320, Math.round(height * ratio));
    }

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Trình duyệt không hỗ trợ xử lý hình ảnh.');

    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(img, 0, 0, width, height);

    const toBlob = (targetMime: string, quality: number) =>
      new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, targetMime, quality));

    let targetMime = 'image/webp';
    let blob = await toBlob('image/webp', 0.86);
    if (!blob || blob.type !== 'image/webp') {
      targetMime = 'image/jpeg';
      blob = await toBlob('image/jpeg', 0.86);
    }

    let quality = 0.78;
    while (blob && blob.size > 440_000 && quality >= 0.45) {
      blob = await toBlob(targetMime, quality);
      quality -= 0.08;
    }

    if (!blob) throw new Error('Không thể nén ảnh hình nền.');
    if (blob.size > MAX_BG_FILE_BYTES) {
      throw new Error('Ảnh vẫn quá lớn sau khi tối ưu. Vui lòng chọn ảnh nhẹ hơn.');
    }

    return {
      blob,
      mimeType: blob.type || targetMime,
      mediaType: 'image',
    };
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

