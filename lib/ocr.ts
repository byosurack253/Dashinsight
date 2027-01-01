import { Platform } from 'react-native';
import { parseOfferText } from './parseOffer';
import { parseOcrText } from './parseOcr';
import type { ExtractedFields, OfferScan } from './types';

export async function recognizeImage(imageUri: string): Promise<ExtractedFields> {
  try {
    const text = await runOcr(imageUri);
    return parseOcrText(text, imageUri);
  } catch (error) {
    const message = error instanceof Error ? error.message : 'OCR failed';
    return {
      ...parseOcrText('', imageUri),
      rawText: `OCR failed: ${message}. Correct the fields below.`,
    };
  }
}

export async function recognizeOfferImage(imageUri: string): Promise<OfferScan> {
  try {
    const text = await runOcr(imageUri);
    return parseOfferText(text, imageUri);
  } catch (error) {
    const message = error instanceof Error ? error.message : 'OCR failed';
    return {
      ...parseOfferText('', imageUri),
      rawText: `OCR failed: ${message}. Correct the fields below.`,
    };
  }
}

async function runOcr(imageUri: string): Promise<string> {
  if (Platform.OS === 'web') {
    const { createWorker } = await import('tesseract.js');
    const worker = await createWorker('eng');
    try {
      const result = await worker.recognize(imageUri);
      return result.data.text ?? '';
    } finally {
      await worker.terminate();
    }
  }

  try {
    const { createWorker } = await import('tesseract.js');
    const worker = await createWorker('eng');
    try {
      const result = await worker.recognize(imageUri);
      return result.data.text ?? '';
    } finally {
      await worker.terminate();
    }
  } catch {
    return '';
  }
}
