import mammoth from 'mammoth';
import JSZip from 'jszip';
import type { DetectedLanguage } from '../types/models';
import { detectLanguage } from '../utils/language';

export interface ParsedUploadResult {
  name: string;
  mimeType: string;
  sizeBytes: number;
  blobData: Blob;
  extractedText: string;
  detectedLanguage: DetectedLanguage;
  hasEmbeddedAnswerKey: boolean;
  isScannedOrImage: boolean;
  imagePreviewDataUrl?: string;
  imagePagesDataUrls?: string[];
  notice?: string;
}

const ANSWER_KEY_PATTERNS = [
  /^\s*(?:answer\s*key|susi\s+sa\s+pagwawasto|key\s+to\s+correction)\s*[:\-]?/im,
  /\b(?:answer|ans|sagot)\s*[:\-]\s*[A-D]\b/i,
  /^\s*\d{1,3}\s*[\.\)]\s*[A-D]\s*$/m,
];

export function detectEmbeddedAnswerKey(text: string): boolean {
  if (!text) return false;
  let hits = 0;
  for (const rx of ANSWER_KEY_PATTERNS) {
    if (rx.test(text)) hits += 1;
  }
  const inlineAnsCount = (text.match(/\b(?:answer|ans|sagot)\s*[:\-]\s*[A-D]\b/gi) || []).length;
  return hits >= 1 || inlineAnsCount >= 2;
}

/**
 * Strip embedded answer keys from text sent to exam generation while leaving
 * the original file untouched in IndexedDB.
 */
export function stripEmbeddedAnswerKeys(text: string): string {
  if (!text) return '';
  let cleaned = text;
  // Cut off dedicated trailing answer key section
  const keySectionIdx = cleaned.search(/\n\s*(?:answer\s*key|susi\s+sa\s+pagwawasto|key\s+to\s+correction)\s*[:\-]?\s*\n/i);
  if (keySectionIdx > 80) {
    cleaned = cleaned.slice(0, keySectionIdx);
  }
  // Remove inline Answer: B tags
  cleaned = cleaned.replace(/\(?\b(?:answer|ans|correct\s+answer|sagot)\s*[:\-]\s*[A-D]\b\)?/gi, '');
  // Remove standalone numbered key lines like "12. C"
  cleaned = cleaned.replace(/^\s*\d{1,3}\s*[\.\)]\s*[A-D]\s*$/gm, '');
  return cleaned.trim();
}

async function resizeImageToDataUrl(file: File, maxDim = 1600, quality = 0.82): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        let { width, height } = img;
        if (width > maxDim || height > maxDim) {
          const ratio = Math.min(maxDim / width, maxDim / height);
          width = Math.round(width * ratio);
          height = Math.round(height * ratio);
        }
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(String(reader.result));
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        resolve(canvas.toDataURL('image/jpeg', quality));
      };
      img.onerror = () => reject(new Error('Could not decode image file.'));
      img.src = String(reader.result);
    };
    reader.onerror = () => reject(new Error('Could not read image file.'));
    reader.readAsDataURL(file);
  });
}

async function readTextFile(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result ?? ''));
    reader.onerror = () => reject(new Error('Could not read text file.'));
    reader.readAsText(file);
  });
}

async function readDocxFile(file: File): Promise<string> {
  const arrayBuffer = await file.arrayBuffer();
  const result = await mammoth.extractRawText({ arrayBuffer });
  return result.value || '';
}

async function readPptxFile(file: File): Promise<string> {
  const arrayBuffer = await file.arrayBuffer();
  const zip = await JSZip.loadAsync(arrayBuffer);
  const slideNames = Object.keys(zip.files)
    .filter((name) => /^ppt\/slides\/slide\d+\.xml$/i.test(name))
    .sort((a, b) => {
      const na = parseInt(a.match(/\d+/)?.[0] ?? '0', 10);
      const nb = parseInt(b.match(/\d+/)?.[0] ?? '0', 10);
      return na - nb;
    });

  const chunks: string[] = [];
  for (const name of slideNames) {
    const xml = await zip.files[name].async('string');
    const textMatches = Array.from(xml.matchAll(/<a:t[^>]*>([\s\S]*?)<\/a:t>/g)).map((m) =>
      m[1]
        .replace(/&amp;/g, '&')
        .replace(/&lt;/g, '<')
        .replace(/&gt;/g, '>')
        .replace(/&quot;/g, '"')
        .replace(/&#39;/g, "'")
    );
    if (textMatches.length > 0) {
      const slideNum = name.match(/\d+/)?.[0] ?? '';
      chunks.push(`[Slide ${slideNum}]\n${textMatches.join(' ')}`);
    }
  }
  return chunks.join('\n\n');
}

async function readPdfFile(file: File): Promise<{
  text: string;
  pageImages: string[];
  notice?: string;
}> {
  try {
    const pdfjs = await import('pdfjs-dist');
    // Configure worker safely using CDN fallback only when needed; graceful catch for offline
    if (pdfjs.GlobalWorkerOptions && !pdfjs.GlobalWorkerOptions.workerSrc) {
      pdfjs.GlobalWorkerOptions.workerSrc = `https://cdnjs.cloudflare.com/ajax/libs/pdf.js/${pdfjs.version}/pdf.worker.min.mjs`;
    }

    const arrayBuffer = await file.arrayBuffer();
    const loadingTask = pdfjs.getDocument({ data: arrayBuffer });
    const pdf = await loadingTask.promise;

    const textParts: string[] = [];
    const maxPagesText = Math.min(pdf.numPages, 40);
    for (let p = 1; p <= maxPagesText; p++) {
      const page = await pdf.getPage(p);
      const content = await page.getTextContent();
      const pageText = content.items
        .map((item) => ('str' in item ? item.str : ''))
        .join(' ')
        .replace(/\s+/g, ' ')
        .trim();
      if (pageText) {
        textParts.push(`[Page ${p}]\n${pageText}`);
      }
    }

    const combinedText = textParts.join('\n\n').trim();
    if (combinedText.length >= 40) {
      return {
        text: combinedText,
        pageImages: [],
        notice: pdf.numPages > 40 ? `Extracted text from first 40 of ${pdf.numPages} pages.` : undefined,
      };
    }

    // Scanned PDF fallback: render first 3 pages as compressed images for Vision AI
    const pageImages: string[] = [];
    const maxRender = Math.min(pdf.numPages, 3);
    for (let p = 1; p <= maxRender; p++) {
      const page = await pdf.getPage(p);
      const viewport = page.getViewport({ scale: 1.5 });
      const canvas = document.createElement('canvas');
      canvas.width = Math.min(1400, viewport.width);
      const ratio = canvas.width / viewport.width;
      canvas.height = viewport.height * ratio;
      const ctx = canvas.getContext('2d');
      if (ctx) {
        const scaled = page.getViewport({ scale: 1.5 * ratio });
        await page.render({ canvas, canvasContext: ctx, viewport: scaled }).promise;
        pageImages.push(canvas.toDataURL('image/jpeg', 0.8));
      }
    }

    return {
      text: '',
      pageImages,
      notice: 'Scanned/image file detected — will send directly to Vision AI.',
    };
  } catch {
    return {
      text: '',
      pageImages: [],
      notice: 'Could not extract PDF text offline. You can paste reviewer text below or upload screenshots as JPG/PNG for Vision AI.',
    };
  }
}

export async function parseUploadedFile(file: File): Promise<ParsedUploadResult> {
  const lower = file.name.toLowerCase();
  const mime = file.type || '';

  if (mime.startsWith('image/') || /\.(png|jpe?g|webp)$/i.test(lower)) {
    const dataUrl = await resizeImageToDataUrl(file, 1600, 0.82);
    return {
      name: file.name,
      mimeType: mime || 'image/jpeg',
      sizeBytes: file.size,
      blobData: file,
      extractedText: '',
      detectedLanguage: 'English',
      hasEmbeddedAnswerKey: false,
      isScannedOrImage: true,
      imagePreviewDataUrl: dataUrl,
      imagePagesDataUrls: [dataUrl],
      notice: 'Scanned/image file detected — will send directly to Vision AI.',
    };
  }

  if (lower.endsWith('.docx') || mime.includes('wordprocessingml')) {
    const text = await readDocxFile(file);
    return {
      name: file.name,
      mimeType: mime || 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      sizeBytes: file.size,
      blobData: file,
      extractedText: text.trim(),
      detectedLanguage: detectLanguage(text),
      hasEmbeddedAnswerKey: detectEmbeddedAnswerKey(text),
      isScannedOrImage: text.trim().length < 20,
      notice: text.trim().length < 20 ? 'Scanned/image file detected — will send directly to Vision AI.' : undefined,
    };
  }

  if (lower.endsWith('.pptx') || mime.includes('presentationml')) {
    const text = await readPptxFile(file);
    return {
      name: file.name,
      mimeType: mime || 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
      sizeBytes: file.size,
      blobData: file,
      extractedText: text.trim(),
      detectedLanguage: detectLanguage(text),
      hasEmbeddedAnswerKey: detectEmbeddedAnswerKey(text),
      isScannedOrImage: text.trim().length < 20,
      notice: text.trim().length < 20 ? 'No slide text found — try exporting slides as PNG/JPG for Vision AI.' : undefined,
    };
  }

  if (lower.endsWith('.pdf') || mime === 'application/pdf') {
    const pdfRes = await readPdfFile(file);
    return {
      name: file.name,
      mimeType: 'application/pdf',
      sizeBytes: file.size,
      blobData: file,
      extractedText: pdfRes.text,
      detectedLanguage: detectLanguage(pdfRes.text),
      hasEmbeddedAnswerKey: detectEmbeddedAnswerKey(pdfRes.text),
      isScannedOrImage: pdfRes.text.length < 40,
      imagePreviewDataUrl: pdfRes.pageImages[0],
      imagePagesDataUrls: pdfRes.pageImages,
      notice: pdfRes.notice,
    };
  }

  // Plain text / Markdown / CSV fallback
  const text = await readTextFile(file);
  return {
    name: file.name,
    mimeType: mime || 'text/plain',
    sizeBytes: file.size,
    blobData: file,
    extractedText: text.trim(),
    detectedLanguage: detectLanguage(text),
    hasEmbeddedAnswerKey: detectEmbeddedAnswerKey(text),
    isScannedOrImage: false,
  };
}
