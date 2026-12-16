import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const buttonVariants = cva(
  "inline-flex items-center justify-center gap-3 rounded-full font-semibold press hover:-translate-y-0.5 active:translate-y-0 active:scale-[0.96] disabled:pointer-events-none disabled:opacity-50 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-brand/40",
  {
    variants: {
      variant: {
        primary:
          "bg-gradient-to-b from-[#3B82F6] to-brand text-paper shadow-lg shadow-blue-600/30 hover:brightness-110",
        success:
          "bg-gradient-to-b from-[#22C55E] to-ok text-paper shadow-lg shadow-green-600/30 hover:brightness-105",
        danger:
          "bg-gradient-to-b from-[#EF4444] to-sos text-paper shadow-lg shadow-red-600/30 hover:brightness-105",
        soft: "bg-brand-soft text-brand hover:bg-blue-200",
        outline:
          "border border-line bg-paper/90 text-ink shadow-sm hover:bg-cream",
        ghost: "text-ink hover:bg-black/5",
      },
      size: {
        sm: "h-12 px-5 text-base",
        md: "h-14 px-7 text-lg",
        lg: "h-16 px-8 text-xl",
        xl: "h-20 px-10 text-2xl",
      },
    },
    defaultVariants: { variant: "primary", size: "md" },
  },
);

export interface ButtonProps
  extends
    React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, type = "button", ...props }, ref) => (
    <button
      ref={ref}
      type={type}
      className={cn(buttonVariants({ variant, size }), className)}
      {...props}
    />
  ),
);
Button.displayName = "Button";
