// v2 plan 3b: which of four views the barcode screen shows, so none of them is ever a blank screen.
export type BarcodeView = 'loading' | 'permission' | 'camera' | 'cameraFailed';

export function barcodeView(permission: { granted: boolean } | null, cameraFailed: boolean): BarcodeView {
  if (!permission) return 'loading';
  if (!permission.granted) return 'permission';
  return cameraFailed ? 'cameraFailed' : 'camera';
}
