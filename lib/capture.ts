import { Platform } from 'react-native';
import DashinsightCapture from '@/modules/dashinsight-capture';
import { parseOcrText } from './parseOcr';
import { recognizeImage } from './ocr';
import type { ExtractedFields } from './types';

export function liveCaptureSupported(): boolean {
  if (Platform.OS !== 'android') return false;
  try {
    return DashinsightCapture.isSupported();
  } catch {
    return false;
  }
}

export function liveCaptureUnavailableReason(): string {
  if (Platform.OS === 'ios') {
    return "iPhone cannot read another app's screen, so import is the path there.";
  }
  if (Platform.OS === 'web') {
    return "This browser cannot read another app's screen. Import screenshots instead. iPhone cannot read another app's screen, so import is the path there.";
  }
  return 'Live screen capture needs a DashInsight Android build. Import screenshots if capture is unavailable.';
}

export async function startLiveShare(): Promise<void> {
  if (!liveCaptureSupported()) {
    throw new Error(liveCaptureUnavailableReason());
  }
  await DashinsightCapture.startShare();
}

export async function stopLiveShare(): Promise<void> {
  if (!liveCaptureSupported()) return;
  await DashinsightCapture.stopShare();
}

export function isLiveShareActive(): boolean {
  if (!liveCaptureSupported()) return false;
  try {
    return DashinsightCapture.isCapturing();
  } catch {
    return false;
  }
}

export async function captureLiveFields(): Promise<ExtractedFields> {
  const frame = await DashinsightCapture.captureFrame();
  if (frame.ocrText?.trim()) {
    return parseOcrText(frame.ocrText, frame.uri);
  }
  return recognizeImage(frame.uri);
}
