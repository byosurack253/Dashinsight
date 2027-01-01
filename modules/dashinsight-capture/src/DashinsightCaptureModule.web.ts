import { NativeModule, registerWebModule } from 'expo';
import type { CaptureFrame } from './DashinsightCapture.types';

class DashinsightCaptureModule extends NativeModule {
  isSupported(): boolean {
    return false;
  }

  isCapturing(): boolean {
    return false;
  }

  async startShare(): Promise<boolean> {
    throw new Error('Live screen reading is not available in the browser. Import screenshots instead.');
  }

  async stopShare(): Promise<boolean> {
    return false;
  }

  async captureFrame(): Promise<CaptureFrame> {
    throw new Error('Live screen reading is not available in the browser. Import screenshots instead.');
  }
}

export default registerWebModule(DashinsightCaptureModule, 'DashinsightCapture');
