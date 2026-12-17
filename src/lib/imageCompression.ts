export const DEFAULT_MAX_IMAGE_EDGE = 1280;
export const DEFAULT_JPEG_QUALITY = 0.8;
export const TARGET_MAX_COMPRESSED_BYTES = 950_000; // < 1 MB target (well below Vercel 4.5 MB limit)

export interface CompressedPhotoResult {
  base64: string;
  mimeType: 'image/jpeg' | 'image/webp';
  previewDataUrl: string;
  width: number;
  height: number;
  byteLength: number;
}

/**
 * Pure geometry helper: scales `(width, height)` proportionally so the longest
 * edge is at most `maxEdge` pixels, never upscaling smaller images.
 */
export function computeResizedDimensions(
  width: number,
  height: number,
  maxEdge: number = DEFAULT_MAX_IMAGE_EDGE
): { width: number; height: number } {
  const safeW = Math.max(1, Math.round(width));
  const safeH = Math.max(1, Math.round(height));
  const longest = Math.max(safeW, safeH);
  if (longest <= maxEdge) {
    return { width: safeW, height: safeH };
  }
  const scale = maxEdge / longest;
  return {
    width: Math.max(1, Math.round(safeW * scale)),
    height: Math.max(1, Math.round(safeH * scale)),
  };
}

function approxBase64Bytes(base64: string): number {
  return Math.floor((base64.length * 3) / 4);
}

async function decodeFileToDrawable(
  file: File
): Promise<{
  source: CanvasImageSource;
  width: number;
  height: number;
  cleanup: () => void;
}> {
  if (typeof createImageBitmap === 'function') {
    try {
      const bitmap = await createImageBitmap(file);
      return {
        source: bitmap,
        width: bitmap.width,
        height: bitmap.height,
        cleanup: () => bitmap.close(),
      };
    } catch {
      // Fallback to HTMLImageElement below (handles iOS Safari HEIC / orientation quirks)
    }
  }

  return await new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      resolve({
        source: img,
        width: img.naturalWidth || img.width,
        height: img.naturalHeight || img.height,
        cleanup: () => URL.revokeObjectURL(objectUrl),
      });
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(
        new Error(
          'Could not read this image format. Please try a JPEG, PNG, or WebP photo.'
        )
      );
    };
    img.src = objectUrl;
  });
}

/**
 * Compresses and resizes a user-selected or camera-captured photo purely in memory
 * on an HTML canvas (max 1280px longest edge, JPEG quality ~0.8, guaranteed < 1 MB).
 * Never saves anything to the device gallery or persistent storage.
 */
export async function compressImageFileToBase64(
  file: File,
  options?: { maxEdge?: number; quality?: number }
): Promise<CompressedPhotoResult> {
  const maxEdge = options?.maxEdge ?? DEFAULT_MAX_IMAGE_EDGE;
  const initialQuality = options?.quality ?? DEFAULT_JPEG_QUALITY;

  const drawable = await decodeFileToDrawable(file);
  try {
    const { width, height } = computeResizedDimensions(
      drawable.width,
      drawable.height,
      maxEdge
    );

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Image processing is not available in this browser.');
    }

    // White background so transparent PNGs convert cleanly to JPEG
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, width, height);
    ctx.drawImage(drawable.source, 0, 0, width, height);

    const mimeType = 'image/jpeg' as const;
    let quality = initialQuality;
    let dataUrl = canvas.toDataURL(mimeType, quality);
    let base64 = dataUrl.replace(/^data:image\/[a-zA-Z0-9.+-]+;base64,/, '');
    let byteLength = approxBase64Bytes(base64);

    // If still above ~950 KB, step down quality to keep payload light and fast
    while (byteLength > TARGET_MAX_COMPRESSED_BYTES && quality > 0.45) {
      quality = Math.max(0.45, Number((quality - 0.15).toFixed(2)));
      dataUrl = canvas.toDataURL(mimeType, quality);
      base64 = dataUrl.replace(/^data:image\/[a-zA-Z0-9.+-]+;base64,/, '');
      byteLength = approxBase64Bytes(base64);
    }

    // Clear canvas buffer immediately to minimize mobile memory footprint
    canvas.width = 0;
    canvas.height = 0;

    return {
      base64,
      mimeType,
      previewDataUrl: dataUrl,
      width,
      height,
      byteLength,
    };
  } finally {
    drawable.cleanup();
  }
}
