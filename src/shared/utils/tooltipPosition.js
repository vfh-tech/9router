/**
 * Compute viewport-safe fixed coordinates for portal tooltips.
 * Keeps existing top/bottom/left/right geometry and supports right-aligned bottom-end.
 * @param {{ rect: { top: number, bottom: number, left: number, right: number, width: number, height: number }, viewport: { width: number, height: number }, position?: string, offset?: number, margin?: number, maxWidth?: number }} options
 * @returns {Record<string, number|string>}
 */
export function computeTooltipPosition({
  rect,
  viewport,
  position = "top",
  offset = 6,
  margin = 8,
  maxWidth = 224,
}) {
  const midX = rect.left + rect.width / 2;
  const midY = rect.top + rect.height / 2;
  const clampedMaxWidth = Math.max(120, Math.min(maxWidth, viewport.width - margin * 2));

  if (position === "bottom-end") {
    return {
      top: Math.min(viewport.height - margin, rect.bottom + offset),
      right: Math.max(margin, viewport.width - rect.right),
      maxWidth: clampedMaxWidth,
    };
  }
  if (position === "bottom") {
    return {
      top: rect.bottom + offset,
      left: midX,
      transform: "translateX(-50%)",
      maxWidth: clampedMaxWidth,
    };
  }
  if (position === "left") {
    return {
      right: viewport.width - rect.left + offset,
      top: midY,
      transform: "translateY(-50%)",
      maxWidth: clampedMaxWidth,
    };
  }
  if (position === "right") {
    return {
      left: rect.right + offset,
      top: midY,
      transform: "translateY(-50%)",
      maxWidth: clampedMaxWidth,
    };
  }
  return {
    bottom: viewport.height - rect.top + offset,
    left: midX,
    transform: "translateX(-50%)",
    maxWidth: clampedMaxWidth,
  };
}
