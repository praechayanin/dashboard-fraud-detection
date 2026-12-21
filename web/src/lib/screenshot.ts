import { toPng } from "html-to-image";

// 1-Click Full-Page Screenshot (captures the entire scrolled webpage from top to bottom as a crisp PNG)
export async function captureDashboardScreenshot(
  filenamePrefix = "baac-fraud-dashboard"
): Promise<"SAVED" | "CANCELLED" | "UNSUPPORTED"> {
  if (typeof document === "undefined") {
    return "UNSUPPORTED";
  }

  const target = document.body;
  const isDark = document.documentElement.classList.contains("dark");
  const bgColor = isDark ? "#0B1310" : "#F0F4F2";

  // Wait for fonts to be fully ready before rendering
  if (document.fonts?.ready) {
    await document.fonts.ready;
  }

  const fullWidth = Math.max(target.scrollWidth, document.documentElement.clientWidth);
  const fullHeight = Math.max(target.scrollHeight, document.documentElement.scrollHeight);

  const dataUrl = await toPng(target, {
    cacheBust: true,
    pixelRatio: Math.min(2, window.devicePixelRatio || 1),
    backgroundColor: bgColor,
    width: fullWidth,
    height: fullHeight,
    style: {
      width: `${fullWidth}px`,
      height: `${fullHeight}px`,
      overflow: "visible",
    },
    filter: (node) => {
      // Skip ephemeral toast notifications if marked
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
}
