"use client";

import { useEffect, useState, type CSSProperties } from "react";

/** Логотип-незабудка: пять лепестков раскрываются по очереди, затем жёлтая серединка */
function Logo({ size = 104 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="-50 -50 100 100"
      aria-hidden
      className="splash-logo"
    >
      {[0, 72, 144, 216, 288].map((a, i) => (
        <g key={a} transform={`rotate(${a})`}>
          <ellipse
            className="splash-petal"
            style={{ "--i": i } as CSSProperties}
            cx="0"
            cy="-24"
            rx="15"
            ry="19"
            fill="#60A5FA"
            stroke="#3B82F6"
            strokeWidth="1.5"
          />
        </g>
      ))}
      <g className="splash-core">
        <circle r="10" fill="#FBBF24" />
        <circle r="4" fill="#F59E0B" />
      </g>
    </svg>
  );
}

/** Экран загрузки: логотип, название и подсказка, если грузится долго */
export function Splash() {
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => setSlow(true), 8000);
    return () => clearTimeout(t);
  }, []);

  return (
    <div className="app-bg grid min-h-screen place-items-center px-6">
      <div className="flex flex-col items-center text-center">
        <Logo />
        <h1 className="splash-text font-display mt-6 text-4xl font-extrabold tracking-tight text-[#1E3A8A]">
          НеЗабудка
        </h1>
        <p className="splash-text-2 mt-1 text-lg text-muted">
          Помощник, который помнит о важном
        </p>
        <div
          className="mt-9 flex gap-2"
          role="progressbar"
          aria-label="Загрузка"
        >
          {[0, 1, 2].map((i) => (
            <span
              key={i}
              className="splash-dot h-2.5 w-2.5 rounded-full bg-brand"
              style={{ animationDelay: `${i * 0.18}s` }}
            />
          ))}
        </div>
        <p
          className={`mt-5 max-w-xs text-base text-muted transition-opacity duration-500 ${slow ? "opacity-100" : "opacity-0"}`}
        >
          Загрузка идёт дольше обычного. Проверьте интернет — если не помогает,{" "}
          <button
            type="button"
            className="font-semibold text-brand underline"
            onClick={() => window.location.reload()}
          >
            обновите страницу
          </button>
          .
        </p>
      </div>
    </div>
  );
}
