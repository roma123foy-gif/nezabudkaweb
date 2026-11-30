import * as React from "react";
import { cn } from "@/lib/utils";

export const Card = React.forwardRef<
  HTMLDivElement,
  React.HTMLAttributes<HTMLDivElement>
>(({ className, ...props }, ref) => (
  <div
    ref={ref}
    className={cn(
      "rounded-card border border-white/70 bg-paper/95 p-6 shadow-soft ring-1 ring-black/[0.04]",
      className,
    )}
    {...props}
  />
));
Card.displayName = "Card";
