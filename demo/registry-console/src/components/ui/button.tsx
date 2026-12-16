import Link from "next/link";
import type { ComponentProps, ReactNode } from "react";

type Variant = "primary" | "secondary" | "ghost" | "danger" | "light" | "lightOutline";
type Size = "sm" | "md" | "lg";

const VARIANTS: Record<Variant, string> = {
  primary: "bg-ink text-paper hover:bg-ink-2 disabled:bg-line-2",
  secondary: "bg-paper text-ink border border-line-2 hover:border-ink",
  ghost: "text-ink-2 hover:text-ink hover:bg-hover",
  danger: "bg-paper text-route-ink border border-route/40 hover:border-route hover:bg-route-soft",
  // For use on photographs.
  light: "bg-paper text-ink hover:bg-white/85",
  lightOutline: "text-white border border-white/60 hover:border-white hover:bg-white/10",
};
const SIZES: Record<Size, string> = {
  sm: "h-9 px-3 text-body gap-1.5",
  md: "h-11 px-4 text-body gap-2",
  lg: "h-13 px-6 text-body-lg gap-2.5",
};

export function buttonClass(variant: Variant = "primary", size: Size = "md", extra = "") {
  return [
    "inline-flex select-none items-center justify-center whitespace-nowrap rounded-[var(--radius-sm)] font-semibold",
    "transition-[transform,background-color,border-color,color] duration-200 ease-[var(--ease-settle)]",
    "active:scale-[0.97] disabled:pointer-events-none disabled:text-ink-3",
    VARIANTS[variant],
    SIZES[size],
    extra,
  ].join(" ");
}

export function Button({ variant, size, className, ...props }: ComponentProps<"button"> & { variant?: Variant; size?: Size }) {
  return <button type="button" className={buttonClass(variant, size, className)} {...props} />;
}

export function ButtonLink({ variant, size, className, href, children, ...props }: ComponentProps<typeof Link> & { variant?: Variant; size?: Size; children: ReactNode }) {
  return (
    <Link href={href} className={buttonClass(variant, size, className)} {...props}>
      {children}
    </Link>
  );
}
