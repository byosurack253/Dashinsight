import { NativeModule, requireNativeModule } from 'expo';
import type { CaptureFrame } from './DashinsightCapture.types';

declare class DashinsightCaptureModule extends NativeModule {
  isSupported(): boolean;
  isCapturing(): boolean;
  startShare(): Promise<boolean>;
  stopShare(): Promise<boolean>;
  captureFrame(): Promise<CaptureFrame>;
  recognizeImage(uri: string): Promise<string>;
}

export default requireNativeModule<DashinsightCaptureModule>('DashinsightCapture');
