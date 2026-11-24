"use client";

import { useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { computeTooltipPosition } from "@/shared/utils/tooltipPosition";

export default function Tooltip({ text, children, position = "top", color }) {
  const anchorRef = useRef(null);
  const [style, setStyle] = useState(null);
  const tooltipId = useId();

  // Portal + fixed positioning so overflow/scroll ancestors can't clip the bubble
  const openTooltip = () => {
    const rect = anchorRef.current?.getBoundingClientRect();
    if (!rect) return;
    setStyle({
      position: "fixed",
      ...computeTooltipPosition({
        rect,
        viewport: { width: window.innerWidth, height: window.innerHeight },
        position,
      }),
    });
  };

  const closeTooltip = () => setStyle(null);

  useEffect(() => {
    if (!style) return undefined;
    const handleKeyDown = (e) => {
      if (e.key === "Escape") setStyle(null);
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [style]);

  return (
    <div
      ref={anchorRef}
      className="relative inline-flex"
      onMouseEnter={openTooltip}
      onMouseLeave={closeTooltip}
      onFocus={openTooltip}
      onBlur={(e) => {
        if (!anchorRef.current?.contains(e.relatedTarget)) closeTooltip();
      }}
      aria-describedby={style ? tooltipId : undefined}
    >
      {children}
      {style && createPortal(
        <div
          id={tooltipId}
          role="tooltip"
          className={`pointer-events-none z-50 w-max rounded px-2 py-1 text-[11px] leading-snug text-white whitespace-normal ${color ? "" : "bg-gray-900"}`}
          style={{ ...style, ...(color ? { backgroundColor: color } : {}) }}
        >
          {text}
        </div>,
        document.body
      )}
    </div>
  );
}
