"use client";

import { useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { computeTooltipPosition } from "@/shared/utils/tooltipPosition";

const SHOW_DELAY_MS = 500;

export default function Tooltip({ text, children, position = "top", color }) {
  const anchorRef = useRef(null);
  const timerRef = useRef(null);
  const [style, setStyle] = useState(null);
  const tooltipId = useId();

  useEffect(() => () => window.clearTimeout(timerRef.current), []);

  // Render via portal + fixed positioning so overflow/scroll ancestors can't clip the bubble
  const show = () => {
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

  const scheduleShow = () => {
    window.clearTimeout(timerRef.current);
    timerRef.current = window.setTimeout(show, SHOW_DELAY_MS);
  };

  const hide = () => {
    window.clearTimeout(timerRef.current);
    setStyle(null);
  };

  useEffect(() => {
    if (!style) return undefined;
    const handleKeyDown = (e) => {
      if (e.key === "Escape") hide();
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [style]);

  return (
    <div
      ref={anchorRef}
      className="relative inline-flex"
      onMouseEnter={scheduleShow}
      onMouseLeave={hide}
      onFocus={show}
      onBlur={(e) => {
        if (!anchorRef.current?.contains(e.relatedTarget)) hide();
      }}
      aria-describedby={style ? tooltipId : undefined}
    >
      {children}
      {style && createPortal(
        <div
          id={tooltipId}
          role="tooltip"
          className={`pointer-events-none z-50 w-max max-w-56 rounded-[10px] border border-white/15 px-2.5 py-1.5 text-[11px] leading-snug text-white whitespace-normal backdrop-blur-xl shadow-[0_10px_30px_-10px_rgba(0,0,0,0.55)] lg-materialize ${color ? "" : "bg-neutral-900/85"}`}
          style={{ ...style, ...(color ? { backgroundColor: color } : {}) }}
        >
          {text}
        </div>,
        document.body
      )}
    </div>
  );
}
