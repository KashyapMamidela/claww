// v2 plan 3 fixes: the offline banner (components/OfflineBanner.tsx) floats over the top of every screen. A screen with its
// own controls up there (the barcode screen's back tile) moves them down by this much while the banner shows.
// The banner is two lines of text on a phone (about 54 dp) and sits 6 dp under the status bar, so 60 clears it.
export const BANNER_HEIGHT = 60;

export function bannerOffset(i: { offline: boolean; pending: number }): number {
  return i.offline || i.pending > 0 ? BANNER_HEIGHT : 0;
}
