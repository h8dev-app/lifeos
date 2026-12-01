/**
 * Screen widgets: keep a restored place on a connected screen (an external
 * screen may be gone since). Physical pixels, pure (tested).
 */
export interface Geom { x: number; y: number; w: number; h: number }
export interface Screen { x: number; y: number; w: number; h: number }

/** The saved place if its top-left part is on a screen (clamped inside it), else a corner of the first screen. */
export function placeOnScreen(g: Geom, screens: Screen[]): Geom {
  if (!screens.length) return g;
  const on = screens.find((m) => g.x + 40 >= m.x && g.x + 40 < m.x + m.w && g.y + 16 >= m.y && g.y + 16 < m.y + m.h);
  const m = on ?? screens[0];
  const w = Math.min(g.w, m.w);
  const h = Math.min(g.h, m.h);
  if (!on) return { x: m.x + 24, y: m.y + 56, w, h };
  return {
    x: Math.min(Math.max(g.x, m.x), m.x + m.w - w),
    y: Math.min(Math.max(g.y, m.y), m.y + m.h - h),
    w, h,
  };
}
