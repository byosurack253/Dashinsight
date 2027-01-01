import { Platform } from 'react-native';
import DashinsightCapture from '@/modules/dashinsight-capture';
import { parseDashText, type DashDraft } from './parseDash';
import { parseOfferText } from './parseOffer';
import { parseOcrText } from './parseOcr';
import type { ExtractedFields, OfferScan } from './types';

function emptyDash(imageUri: string, rawText: string): DashDraft {
  return { ...parseDashText('', imageUri)[0], rawText, imageUri };
}

export async function recognizeDashImage(imageUri: string): Promise<DashDraft[]> {
  try {
    const text = await runOcr(imageUri);
    if (!text.trim()) {
      return [emptyDash(imageUri, 'The photo opened, but no text was found. Fill the frame with the DoorDash screen and try again.')];
    }
    return parseDashText(text, imageUri);
  } catch (error) {
    const message = error instanceof Error ? error.message : 'OCR failed';
    return [emptyDash(imageUri, `OCR failed: ${message}`)];
  }
}

export async function recognizeImage(imageUri: string): Promise<ExtractedFields> {
  try {
    const text = await runOcr(imageUri);
    if (!text.trim()) {
      return {
        ...parseOcrText('', imageUri),
        rawText: 'The photo opened, but no text was found. Fill the frame with the DoorDash screen and try again.',
      };
    }
    return parseOcrText(text, imageUri);
  } catch (error) {
    const message = error instanceof Error ? error.message : 'OCR failed';
    return {
      ...parseOcrText('', imageUri),
      rawText: `OCR failed: ${message}`,
    };
  }
}

export async function recognizeOfferImage(imageUri: string): Promise<OfferScan> {
  try {
    const text = await runOcr(imageUri);
    if (!text.trim()) {
      return {
        ...parseOfferText('', imageUri),
        rawText: 'The photo opened, but no text was found. Fill the frame with the DoorDash offer and try again.',
      };
    }
    return parseOfferText(text, imageUri);
  } catch (error) {
    const message = error instanceof Error ? error.message : 'OCR failed';
    return {
      ...parseOfferText('', imageUri),
      rawText: `OCR failed: ${message}`,
    };
  }
}

async function runOcr(imageUri: string): Promise<string> {
  if (Platform.OS === 'android') {
    return DashinsightCapture.recognizeImage(imageUri);
  }
  if (Platform.OS === 'ios') {
    throw new Error('This iPhone build cannot read text from a photo. Enter the DoorDash fields from the photo.');
  }
  const { createWorker } = await import('tesseract.js');
  const worker = await createWorker('eng');
  try {
    const result = await worker.recognize(imageUri);
    return result.data.text ?? '';
  } finally {
    await worker.terminate();
  }
}
