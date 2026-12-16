"use client";

import { useState, type InputHTMLAttributes } from "react";
import { Eye, EyeOff } from "lucide-react";
import { cn } from "@/lib/utils";

interface FieldProps extends InputHTMLAttributes<HTMLInputElement> {
  label: string;
  hint?: string;
}

export function Field({ label, hint, className, type, ...props }: FieldProps) {
  const [show, setShow] = useState(false);
  const isPassword = type === "password";
  return (
    <label className="block">
      <span className="mb-2 block text-base font-semibold">{label}</span>
      <span className="relative block">
        <input
          {...props}
          onFocus={(e) => {
            props.onFocus?.(e);
            // клавиатура не должна закрывать поле и кнопку под ним
            const el = e.currentTarget;
            setTimeout(
              () => el.scrollIntoView({ block: "center", behavior: "smooth" }),
              320,
            );
          }}
          type={isPassword && show ? "text" : type}
          className={cn(
            "h-14 w-full rounded-2xl border border-line bg-paper px-4 text-lg shadow-sm outline-none transition placeholder:text-muted/70 focus:border-brand focus:ring-4 focus:ring-brand/20",
            isPassword && "pr-14",
            className,
          )}
        />
        {isPassword && (
          <button
            type="button"
            onClick={() => setShow((v) => !v)}
            aria-label={show ? "Скрыть пароль" : "Показать пароль"}
            className="absolute right-2 top-1/2 grid h-11 w-11 -translate-y-1/2 place-items-center rounded-full text-muted hover:bg-cream"
          >
            {show ? <EyeOff size={24} /> : <Eye size={24} />}
          </button>
        )}
      </span>
      {hint && <span className="mt-1 block text-base text-muted">{hint}</span>}
    </label>
  );
}
