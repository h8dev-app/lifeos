import { describe, expect, it } from "vitest";
import { placeOnScreen } from "./widgetPlace";

const laptop = { x: 0, y: 0, w: 1366, h: 768 };
const external = { x: 1366, y: 0, w: 1920, h: 1080 };

describe("widget place", () => {
  it("keeps a place that is on a screen", () => {
    expect(placeOnScreen({ x: 100, y: 80, w: 330, h: 380 }, [laptop])).toEqual({ x: 100, y: 80, w: 330, h: 380 });
    expect(placeOnScreen({ x: 2500, y: 100, w: 330, h: 380 }, [laptop, external])).toEqual({ x: 2500, y: 100, w: 330, h: 380 });
  });
  it("brings back a widget whose screen was unplugged", () => {
    expect(placeOnScreen({ x: 2500, y: 100, w: 330, h: 380 }, [laptop])).toEqual({ x: 24, y: 56, w: 330, h: 380 });
  });
  it("pulls inside the screen and shrinks what is too big", () => {
    expect(placeOnScreen({ x: 1200, y: 600, w: 330, h: 380 }, [laptop])).toEqual({ x: 1036, y: 388, w: 330, h: 380 });
    expect(placeOnScreen({ x: 10, y: 10, w: 1500, h: 900 }, [{ x: 0, y: 0, w: 1280, h: 720 }])).toEqual({ x: 0, y: 0, w: 1280, h: 720 });
  });
});
