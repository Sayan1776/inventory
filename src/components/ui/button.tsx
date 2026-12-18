import * as React from "react";
import { Slot } from "@radix-ui/react-slot";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const buttonVariants = cva(
  "inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-[var(--r-md)] text-[13.5px] font-medium transition-[transform,background-color,border-color,color,opacity,box-shadow] duration-150 ease-out active:translate-y-[0.5px] active:scale-[0.985] disabled:pointer-events-none disabled:opacity-40 disabled:shadow-none [&_svg]:pointer-events-none [&_svg]:size-4 [&_svg]:shrink-0 cursor-pointer select-none",
  {
    variants: {
      variant: {
        default:
          "bg-[var(--action)] text-[var(--action-fg)] shadow-[var(--shadow-primary)] hover:bg-[var(--action-hover)]",
        secondary:
          "bg-[var(--bg-elevated)] text-[var(--ink-primary)] border border-[var(--border-strong)] shadow-[var(--shadow-control)] hover:bg-[var(--bg-interactive)]",
        outline:
          "border border-[var(--border-strong)] bg-transparent text-[var(--ink-primary)] hover:bg-[var(--bg-elevated)]",
        ghost:
          "bg-transparent text-[var(--ink-secondary)] hover:bg-[var(--bg-elevated)] hover:text-[var(--ink-primary)]",
        destructive:
          "bg-transparent text-[var(--accent-danger)] border border-[color-mix(in_oklab,var(--accent-danger)_40%,transparent)] hover:bg-[var(--accent-danger)] hover:text-[var(--accent-danger-fg)]",
        glass:
          "bg-[color-mix(in_oklab,var(--bg-surface)_82%,transparent)] text-[var(--ink-primary)] border border-[var(--border-strong)] shadow-[var(--shadow-control)] backdrop-blur-sm hover:bg-[var(--bg-elevated)]",
      },
      size: {
        default: "h-9 px-4",
        sm: "h-8 px-3 text-[12.5px] rounded-[var(--r-sm)]",
        lg: "h-11 px-6 text-[14px] rounded-[var(--r-md)]",
        icon: "h-9 w-9 rounded-[var(--r-md)]",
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
