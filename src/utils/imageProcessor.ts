export interface ProcessedImage {
  dataUrl: string;
  base64: string;
  mimeType: string;
  thumbnailDataUrl: string;
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Không thể đọc file ảnh.'));
    img.src = src;
  });
}

export function fileToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('Không thể đọc ảnh từ thiết bị.'));
    reader.readAsDataURL(file);
  });
}

/**
 * Rotates, resizes (max 1500px), and compresses an image for fast Gemini Vision OCR,
 * plus generates a compact thumbnail for IndexedDB book cards.
 */
export async function processBookImage(
  sourceDataUrl: string,
  rotationDeg = 0,
  maxDimension = 1500
): Promise<ProcessedImage> {
  const img = await loadImage(sourceDataUrl);
  const normalizedRot = ((rotationDeg % 360) + 360) % 360;
  const swapDims = normalizedRot === 90 || normalizedRot === 270;

  const origW = swapDims ? img.height : img.width;
  const origH = swapDims ? img.width : img.height;

  const scale = Math.min(1, maxDimension / Math.max(origW, origH));
  const targetW = Math.max(1, Math.round(origW * scale));
  const targetH = Math.max(1, Math.round(origH * scale));

  const canvas = document.createElement('canvas');
  canvas.width = targetW;
  canvas.height = targetH;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Trình duyệt không hỗ trợ xử lý ảnh Canvas.');
  }

  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, targetW, targetH);
  ctx.translate(targetW / 2, targetH / 2);
  ctx.rotate((normalizedRot * Math.PI) / 180);

  const drawW = swapDims ? targetH : targetW;
  const drawH = swapDims ? targetW : targetH;
  ctx.drawImage(img, -drawW / 2, -drawH / 2, drawW, drawH);

  const mimeType = 'image/jpeg';
  const dataUrl = canvas.toDataURL(mimeType, 0.85);
  const base64 = dataUrl.split(',')[1] || '';

  // Compact thumbnail for Book Cards
  const thumbMax = 360;
  const thumbScale = Math.min(1, thumbMax / Math.max(targetW, targetH));
  const thumbCanvas = document.createElement('canvas');
  thumbCanvas.width = Math.max(1, Math.round(targetW * thumbScale));
  thumbCanvas.height = Math.max(1, Math.round(targetH * thumbScale));
  const thumbCtx = thumbCanvas.getContext('2d');
  if (thumbCtx) {
    thumbCtx.drawImage(canvas, 0, 0, thumbCanvas.width, thumbCanvas.height);
  }
  const thumbnailDataUrl = thumbCanvas.toDataURL('image/jpeg', 0.72);

  return {
    dataUrl,
    base64,
    mimeType,
    thumbnailDataUrl,
  };
}
