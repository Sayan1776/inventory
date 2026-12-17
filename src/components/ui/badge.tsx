import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const badgeVariants = cva(
  "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[12px] font-medium leading-5 transition-colors duration-150",
  {
    variants: {
      variant: {
        default: "border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--ink-secondary)]",
        secondary: "border-transparent bg-[var(--bg-interactive)] text-[var(--ink-primary)]",
        outline: "border-[var(--border-strong)] bg-transparent text-[var(--ink-secondary)]",
      },
    },
    defaultVariants: {
      variant: "default",
    },
  }
);

export interface BadgeProps
  extends React.HTMLAttributes<HTMLDivElement>,
    VariantProps<typeof badgeVariants> {}

function Badge({ className, variant, ...props }: BadgeProps) {
  return <div className={cn(badgeVariants({ variant }), className)} {...props} />;
}

export { Badge, badgeVariants };
