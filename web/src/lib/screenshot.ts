import { toPng } from "html-to-image";

/**
 * 1-Click Full-Page Screenshot:
 * - Resolves CSS font variables to actual loaded font families so Thai glyphs never widen/wrap
 * - Temporarily expands scrollable table containers (overflow-x-auto / overflow-y-auto) so
 *   wide/tall tables (e.g. Rule #12) are never clipped
 * - Temporarily unsticks sticky headers so they don't overlap scrolled content
 */
export async function captureDashboardScreenshot(
  filenamePrefix = "baac-fraud-dashboard"
): Promise<"SAVED" | "CANCELLED" | "UNSUPPORTED"> {
  if (typeof document === "undefined") {
    return "UNSUPPORTED";
  }

  const target = document.body;
  const isDark = document.documentElement.classList.contains("dark");
  const bgColor = isDark ? "#0B1310" : "#EBF7F1";

  if (document.fonts?.ready) {
    await document.fonts.ready;
  }

  // Save & temporarily adjust styles so full tables & exact fonts render cleanly
  const restoreFns: Array<() => void> = [];

  try {
    const computedFont = window.getComputedStyle(target).fontFamily;
    const prevBodyFont = target.style.fontFamily;
    target.style.fontFamily = computedFont;
    restoreFns.push(() => {
      target.style.fontFamily = prevBodyFont;
    });

    // Temporarily unstick sticky headers so they stay cleanly at top of full-page capture
    const headers = document.querySelectorAll<HTMLElement>("header.sticky");
    headers.forEach((el) => {
      const prevPos = el.style.position;
      el.style.position = "relative";
      restoreFns.push(() => {
        el.style.position = prevPos;
      });
    });

    // Temporarily expand only scrollable containers (not .overflow-hidden cards/progress bars)
    const scrollables = document.querySelectorAll<HTMLElement>(
      ".overflow-x-auto, .overflow-y-auto"
    );
    scrollables.forEach((el) => {
      if (el.scrollWidth > el.clientWidth + 2 || el.scrollHeight > el.clientHeight + 2) {
        const prevOverflow = el.style.overflow;
        const prevOverflowX = el.style.overflowX;
        const prevOverflowY = el.style.overflowY;
        const prevMaxH = el.style.maxHeight;
        el.style.overflow = "visible";
        el.style.overflowX = "visible";
        el.style.overflowY = "visible";
        if (el.style.maxHeight || window.getComputedStyle(el).maxHeight !== "none") {
          el.style.maxHeight = "none";
        }
        restoreFns.push(() => {
          el.style.overflow = prevOverflow;
          el.style.overflowX = prevOverflowX;
          el.style.overflowY = prevOverflowY;
          el.style.maxHeight = prevMaxH;
        });
      }
    });

    // Wait 1 animation frame so layout reflows before measuring
    await new Promise((r) => requestAnimationFrame(() => r(null)));

    const fullWidth = Math.max(
      target.scrollWidth,
      document.documentElement.scrollWidth,
      document.documentElement.clientWidth
    );
    const fullHeight = Math.max(
      target.scrollHeight,
      document.documentElement.scrollHeight
    );

    const dataUrl = await toPng(target, {
      cacheBust: true,
      preferredFontFormat: "woff2",
      pixelRatio: Math.min(2, window.devicePixelRatio || 1),
      backgroundColor: bgColor,
      width: fullWidth,
      height: fullHeight,
      style: {
        width: `${fullWidth}px`,
        height: `${fullHeight}px`,
        overflow: "visible",
        fontFamily: computedFont,
      },
      filter: (node) => {
        if (node instanceof HTMLElement && node.dataset.screenshotIgnore === "true") {
          return false;
        }
        return true;
      },
    });

    const now = new Date();
    const pad = (n: number) => String(n).padStart(2, "0");
    const stamp = `${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}-${pad(now.getHours())}${pad(now.getMinutes())}${pad(now.getSeconds())}`;

    const link = document.createElement("a");
    link.href = dataUrl;
    link.download = `${filenamePrefix}-fullpage-${stamp}.png`;
    link.click();

    return "SAVED";
  } finally {
    // Always restore original DOM styles in reverse order, even if an error occurred
    for (let i = restoreFns.length - 1; i >= 0; i--) {
      try {
        restoreFns[i]();
      } catch {
        // ignore detached node errors so remaining restores always complete
      }
    }
  }
}
