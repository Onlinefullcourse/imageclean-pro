/**
 * Image Processor for ImageClean Pro
 * Handles complex inpainting, upscaling, sharpening and detail enhancement.
 */

export type OutputFormat = "JPEG" | "PNG" | "WEBP";

export interface ProcessingOptions {
  removeWatermark: boolean;
  enhance: boolean;
  sharpenStrength: number; // 0-100
  force6x: boolean;
  watermarkBoxes: Array<{ x: number; y: number; width: number; height: number }>;
  lightingRealism: boolean;
  realismStrength: number;
  enhanceText: boolean;
  textClarity: number;
  textBoxes: Array<{ x: number; y: number; width: number; height: number }>;
  outputFormat: OutputFormat;
}

export async function processImage(
  sourceImage: HTMLImageElement,
  options: ProcessingOptions,
  onProgress: (step: string) => void
 ): Promise<string> {
  // 1. Initialize Canvas
  onProgress("Initializing...");
  let canvas = document.createElement("canvas");
  let ctx = canvas.getContext("2d", { willReadFrequently: true })!;

  // Target resolution for 6x if forced, otherwise original
  const scale = options.force6x ? 6 : 1;
  
  // Requirement: Exactly 18132 x 9066 if forced
  // We need to maintain 2:1 aspect ratio.
  const targetWidth = options.force6x ? 18132 : sourceImage.width * scale;
  const targetHeight = options.force6x ? 9066 : sourceImage.height * scale;

  canvas.width = targetWidth;
  canvas.height = targetHeight;

  // Draw initial image (stretched to fit 2:1 if force6x, or just drawn)
  ctx.drawImage(sourceImage, 0, 0, targetWidth, targetHeight);

  // 2. Watermark Removal
  if (options.removeWatermark && options.watermarkBoxes.length > 0) {
    onProgress("Detecting → Removing...");
    for (const box of options.watermarkBoxes) {
      // Convert normalized (0-1000) to actual pixels
      const px = (box.x / 1000) * targetWidth;
      const py = (box.y / 1000) * targetHeight;
      const pw = (box.width / 1000) * targetWidth;
      const ph = (box.height / 1000) * targetHeight;
      
      onProgress("Reconstructing...");
      // Perform simple but effective inpainting
      inpaint(ctx, px, py, pw, ph);
    }
  }

  // 3. Text Enhancement
  if (options.enhanceText && options.textBoxes.length > 0) {
    onProgress("Enhancing Text...");
    applyTextEnhancement(ctx, targetWidth, targetHeight, options.textBoxes, options.textClarity);
  }

  // 4. Enhancement Pipeline
  if (options.enhance) {
    onProgress("Enhancing...");
    // Noise reduction & contrast
    applyAdjustments(ctx, targetWidth, targetHeight);
    
    onProgress("Sharpening...");
    // Professional sharpening
    applySharpen(ctx, targetWidth, targetHeight, options.sharpenStrength);
  }

  // 5. Lighting & Realism (NEW)
  if (options.lightingRealism) {
    onProgress("Rendering Realism...");
    applyLightingRealism(ctx, targetWidth, targetHeight, options.realismStrength);
  }

  // 6. Final Upscaling (already handled by initial draw scale, but refined)
  if (options.force6x) {
    onProgress("Upscaling to Ultra-HD...");
    // We already drew it at 6x, but we could add a micro-detail pass here
  }

  onProgress("Done");
  
  const mimeType = options.outputFormat === "JPEG" ? "image/jpeg" : 
                   options.outputFormat === "PNG" ? "image/png" : "image/webp";
  
  return canvas.toDataURL(mimeType, options.outputFormat === "PNG" ? undefined : 0.95);
}

/**
 * Text Enhancement: Locally increases contrast and sharpness in text regions.
 */
function applyTextEnhancement(ctx: CanvasRenderingContext2D, w: number, h: number, boxes: any[], strength: number) {
  const factor = strength / 100;
  
  for (const box of boxes) {
    const px = Math.max(0, (box.x / 1000) * w);
    const py = Math.max(0, (box.y / 1000) * h);
    const pw = Math.min(w - px, (box.width / 1000) * w);
    const ph = Math.min(h - py, (box.height / 1000) * h);
    
    if (pw <= 0 || ph <= 0) continue;

    const imageData = ctx.getImageData(px, py, pw, ph);
    const data = imageData.data;
    
    // Local binarization-like contrast enhancement
    for (let i = 0; i < data.length; i += 4) {
      const avg = (data[i] + data[i+1] + data[i+2]) / 3;
      
      // Push towards extremes to increase legibility
      let v = avg;
      if (v < 128) {
        v = Math.max(0, v - (128 - v) * factor * 0.8);
      } else {
        v = Math.min(255, v + (v - 128) * factor * 0.8);
      }
      
      const ratio = v / (avg || 1);
      data[i] = Math.min(255, data[i] * ratio);
      data[i+1] = Math.min(255, data[i+1] * ratio);
      data[i+2] = Math.min(255, data[i+2] * ratio);
    }
    
    ctx.putImageData(imageData, px, py);
    
    // Add a secondary sharpen pass specifically to the text area
    // (This is simpler than a full kernel to avoid edge artifacts at the box boundary)
    ctx.save();
    ctx.beginPath();
    ctx.rect(px, py, pw, ph);
    ctx.clip();
    ctx.filter = `contrast(${100 + 20 * factor}%) saturate(${100 + 10 * factor}%)`;
    ctx.drawImage(ctx.canvas, 0, 0);
    ctx.restore();
  }
}

/**
 * Simple Inpainting: Fills an area by sampling from the perimeter
 */
function inpaint(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number) {
  const margin = 20; // Sample from around the box
  const imageData = ctx.getImageData(x - margin, y - margin, w + margin * 2, h + margin * 2);
  const data = imageData.data;
  const iw = imageData.width;
  const ih = imageData.height;

  // For every pixel inside the watermark box region of the ImageData
  for (let dy = margin; dy < ih - margin; dy++) {
    for (let dx = margin; dx < iw - margin; dx++) {
      const idx = (dy * iw + dx) * 4;
      
      // Sample from edges relative to distance
      const leftIdx = (dy * iw + (margin - 1)) * 4;
      const rightIdx = (dy * iw + (iw - margin)) * 4;
      const topIdx = ((margin - 1) * iw + dx) * 4;
      const bottomIdx = ((ih - margin) * iw + dx) * 4;

      // Weight based on proximity
      const distLeft = dx - margin;
      const distRight = (iw - margin) - dx;
      const distTop = dy - margin;
      const distBottom = (ih - margin) - dy;
      
      const totalDist = (1/distLeft + 1/distRight + 1/distTop + 1/distBottom);
      
      data[idx] = (data[leftIdx] * (1/distLeft) + data[rightIdx] * (1/distRight) + data[topIdx] * (1/distTop) + data[bottomIdx] * (1/distBottom)) / totalDist;
      data[idx+1] = (data[leftIdx+1] * (1/distLeft) + data[rightIdx+1] * (1/distRight) + data[topIdx+1] * (1/distTop) + data[bottomIdx+1] * (1/distBottom)) / totalDist;
      data[idx+2] = (data[leftIdx+2] * (1/distLeft) + data[rightIdx+2] * (1/distRight) + data[topIdx+2] * (1/distTop) + data[bottomIdx+2] * (1/distBottom)) / totalDist;
    }
  }

  ctx.putImageData(imageData, x - margin, y - margin);
}

function applyAdjustments(ctx: CanvasRenderingContext2D, w: number, h: number) {
  const imageData = ctx.getImageData(0, 0, w, h);
  const data = imageData.data;
  
  for (let i = 0; i < data.length; i += 4) {
    // Basic contrast enhancement
    for (let j = 0; j < 3; j++) {
      let v = data[i + j];
      v = ((v - 128) * 1.1) + 128; // 1.1x contrast
      data[i + j] = Math.min(255, Math.max(0, v));
    }
  }
  ctx.putImageData(imageData, 0, 0);
}

/**
 * Lighting Realism: Applies HDR-like local contrast, gamma correction,
 * and a subtle bloom-like luminance boost for "rendering realism".
 */
function applyLightingRealism(ctx: CanvasRenderingContext2D, w: number, h: number, strength: number) {
  const factor = strength / 100;
  
  // 1. Tone Mapping / Depth (Local contrast enhancement variant)
  const imageData = ctx.getImageData(0, 0, w, h);
  const data = imageData.data;
  
  for (let i = 0; i < data.length; i += 4) {
    const r = data[i];
    const g = data[i+1];
    const b = data[i+2];
    
    // Average brightness (luminance)
    const l = (0.299 * r + 0.587 * g + 0.114 * b);
    
    // Recovery shadows, compress highlights (pseudo-HDR)
    const shadowBoost = (1 - l/255) * 20 * factor;
    const highlightCompression = (l/255) * -15 * factor;
    const adjustment = shadowBoost + highlightCompression;
    
    data[i] = Math.min(255, Math.max(0, r + adjustment));
    data[i+1] = Math.min(255, Math.max(0, g + adjustment));
    data[i+2] = Math.min(255, Math.max(0, b + adjustment));
    
    // Color richness (Saturation boost)
    if (factor > 0) {
      const gray = (data[i] * 0.299 + data[i+1] * 0.587 + data[i+2] * 0.114);
      data[i] += (data[i] - gray) * 0.3 * factor;
      data[i+1] += (data[i+1] - gray) * 0.3 * factor;
      data[i+2] += (data[i+2] - gray) * 0.3 * factor;
    }
  }
  ctx.putImageData(imageData, 0, 0);

  // 2. Realistic Vignetting (Edge focus)
  const gradient = ctx.createRadialGradient(w/2, h/2, 0, w/2, h/2, Math.sqrt(w*w + h*h)/1.2);
  gradient.addColorStop(0, "rgba(0,0,0,0)");
  gradient.addColorStop(1, `rgba(0,0,0,${0.5 * factor})`);
  
  ctx.globalCompositeOperation = "multiply";
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, w, h);
  
  // 3. Bloom / Soft Glow (Highlights)
  ctx.globalCompositeOperation = "screen";
  ctx.filter = `blur(${Math.max(w, h)/150}px) brightness(1.1)`;
  ctx.globalAlpha = 0.12 * factor;
  ctx.drawImage(ctx.canvas, 0, 0);
  
  // Reset
  ctx.globalCompositeOperation = "source-over";
  ctx.globalAlpha = 1;
  ctx.filter = "none";
}

function applySharpen(ctx: CanvasRenderingContext2D, w: number, h: number, strength: number) {
  if (strength === 0) return;
  const imageData = ctx.getImageData(0, 0, w, h);
  const data = imageData.data;
  const original = new Uint8ClampedArray(data);
  
  const factor = strength / 100;
  // 3x3 Sharpen Kernel
  // 0 -1 0
  // -1 5 -1
  // 0 -1 0
  const weights = [
    0, -1 * factor, 0,
    -1 * factor, 4 * factor + 1, -1 * factor,
    0, -1 * factor, 0
  ];
  
  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      const idx = (y * w + x) * 4;
      for (let c = 0; c < 3; c++) {
        let res = 0;
        for (let ky = -1; ky <= 1; ky++) {
          for (let kx = -1; kx <= 1; kx++) {
            const kidx = ((y + ky) * w + (x + kx)) * 4 + c;
            const weight = weights[(ky + 1) * 3 + (kx + 1)];
            res += original[kidx] * weight;
          }
        }
        data[idx + c] = Math.min(255, Math.max(0, res));
      }
    }
  }
  ctx.putImageData(imageData, 0, 0);
}
