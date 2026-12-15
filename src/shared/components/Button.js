"use client";

import { cn } from "@/shared/utils/cn";

const variants = {
  // Dark text on brand-500 #E56A4A: 5.6:1 (white text was 3.24:1, AA fail) — matches landing CTA treatment.
  // Bg stays #E56A4A in dark mode too, so dark text reads there as well.
  primary: "bg-brand-500 hover:bg-brand-600 text-[#1a1a1a] shadow-sm disabled:bg-surface-3 disabled:text-text-muted",
  // Indigo-600/purple-600 halves: white text = 5.5:1 / 4.6:1 (indigo-500 was 3.96:1, AA fail)
  tailscale: "bg-linear-to-r from-indigo-600 to-purple-600 hover:from-indigo-700 hover:to-purple-700 text-white shadow-sm disabled:bg-surface-3 disabled:text-text-muted",
  secondary: "bg-white/50 hover:bg-white/65 dark:bg-white/10 dark:hover:bg-white/14 border border-border text-text-main disabled:opacity-50",
  outline: "bg-transparent border border-border text-text-main hover:bg-black/[0.03] dark:hover:bg-white/[0.05]",
  ghost: "text-text-muted hover:bg-black/[0.04] dark:hover:bg-white/[0.06] hover:text-text-main",
  danger: "bg-red-600 hover:bg-red-700 text-white disabled:bg-surface-3 disabled:text-text-muted",
  success: "bg-green-700 hover:bg-green-800 text-white disabled:bg-surface-3 disabled:text-text-muted",
};

const sizes = {
  xs: "h-6 px-2.5 text-[11px] rounded-full gap-1.5",
  sm: "h-7 px-3 text-xs rounded-full",
  md: "h-9 px-4 text-sm rounded-full",
  lg: "h-11 px-6 text-sm rounded-full",
};

export default function Button({
  children,
  variant = "primary",
  size = "md",
  type = "button",
  icon,
  iconRight,
  disabled = false,
  loading = false,
  fullWidth = false,
  className,
  ...props
}) {
  return (
    <button
      type={type}
      className={cn(
        "lg-btn inline-flex items-center justify-center gap-2 font-semibold cursor-pointer whitespace-nowrap",
        "transition-all duration-150 ease-out",
        "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/50 focus-visible:ring-offset-1",
        "active:scale-[0.97] disabled:opacity-50 disabled:cursor-not-allowed disabled:active:scale-100",
        variants[variant],
        sizes[size],
        fullWidth && "w-full",
        className
      )}
      disabled={disabled || loading}
      {...props}
    >
      {loading ? (
        <span aria-hidden="true" className={cn("material-symbols-outlined animate-spin", size === "xs" ? "text-[14px]" : "text-[18px]")}>progress_activity</span>
      ) : icon ? (
        <span aria-hidden="true" className={cn("material-symbols-outlined", size === "xs" ? "text-[14px]" : "text-[18px]")}>{icon}</span>
      ) : null}
      {children}
      {iconRight && !loading && (
        <span aria-hidden="true" className={cn("material-symbols-outlined", size === "xs" ? "text-[14px]" : "text-[18px]")}>{iconRight}</span>
      )}
    </button>
  );
}
