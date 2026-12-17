import * as React from "react";
import { Slot } from "@radix-ui/react-slot";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const buttonVariants = cva(
  "inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-[var(--r-md)] text-[14px] font-medium transition-[transform,background-color,border-color,color,opacity,box-shadow] duration-150 ease-out active:scale-[0.97] disabled:pointer-events-none disabled:opacity-45 [&_svg]:pointer-events-none [&_svg]:size-4 [&_svg]:shrink-0 cursor-pointer select-none",
  {
    variants: {
      variant: {
        default: "bg-[var(--action)] text-[var(--action-fg)] hover:bg-[var(--action-hover)]",
        secondary:
          "bg-[var(--bg-elevated)] text-[var(--ink-primary)] border border-[var(--border-subtle)] hover:bg-[var(--bg-interactive)] hover:border-[var(--border-strong)]",
        outline:
          "border border-[var(--border-strong)] bg-transparent text-[var(--ink-primary)] hover:bg-[var(--bg-elevated)]",
        ghost:
          "bg-transparent text-[var(--ink-secondary)] hover:bg-[var(--bg-elevated)] hover:text-[var(--ink-primary)]",
        destructive:
          "bg-transparent text-[var(--accent-danger)] border border-[color-mix(in_oklab,var(--accent-danger)_40%,transparent)] hover:bg-[var(--accent-danger)] hover:text-[var(--accent-danger-fg)]",
        glass:
          "bg-[color-mix(in_oklab,var(--bg-surface)_76%,transparent)] text-[var(--ink-primary)] border border-[var(--border-strong)] backdrop-blur-sm hover:bg-[var(--bg-elevated)]",
      },
      size: {
        default: "h-10 px-4",
        sm: "h-8 px-3 text-[13px] rounded-[var(--r-sm)]",
        lg: "h-12 px-6 text-[15px] rounded-[14px]",
        icon: "h-10 w-10",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  }
);

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {
  asChild?: boolean;
}

const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, asChild = false, ...props }, ref) => {
    const Comp = asChild ? Slot : "button";
    return (
      <Comp
        className={cn(buttonVariants({ variant, size, className }))}
        ref={ref}
        {...props}
      />
    );
  }
);
Button.displayName = "Button";

export { Button, buttonVariants };
