import { describe, expect, it } from 'vitest';
import { barcodeView } from './barcodeView';

describe('barcodeView (plan 3b task 5: never a blank screen)', () => {
  it('shows a loading view, not an empty one, while the permission is still unknown', () => {
    expect(barcodeView(null, false)).toBe('loading');
  });
  it('shows the camera once granted, and the permission screen when not', () => {
    expect(barcodeView({ granted: true }, false)).toBe('camera');
    expect(barcodeView({ granted: false }, false)).toBe('permission');
  });
  it('a camera that failed to start wins over everything but a missing permission', () => {
    expect(barcodeView({ granted: true }, true)).toBe('cameraFailed');
    expect(barcodeView(null, true)).toBe('loading');
    expect(barcodeView({ granted: false }, true)).toBe('permission');
  });
});
