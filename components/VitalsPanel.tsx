"use client";

import { useMemo, useState } from "react";
import {
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { format } from "date-fns";
import { ru } from "date-fns/locale";
import { Activity, Droplet, HeartPulse } from "lucide-react";
import type { Measurement, VitalType } from "@/lib/types";
import { chartData } from "@/lib/selectors";
import { cn, pressureStatus, toneClasses } from "@/lib/utils";
import { Card } from "./ui/card";

const TABS: { id: VitalType; label: string; icon: typeof Activity }[] = [
  { id: "pressure", label: "Давление", icon: Activity },
  { id: "pulse", label: "Пульс", icon: HeartPulse },
  { id: "sugar", label: "Сахар", icon: Droplet },
];

const UNIT: Record<VitalType, string> = {
  pressure: "мм рт. ст.",
  pulse: "уд/мин",
  sugar: "ммоль/л",
};

export function readingText(m: Measurement): string {
  return m.type === "pressure" ? `${m.sys}/${m.dia}` : `${m.value}`;
}

export function VitalsPanel({
  measurements,
  large = false,
}: {
  measurements: Measurement[];
  large?: boolean;
}) {
  const [tab, setTab] = useState<VitalType>("pressure");
  const data = useMemo(
    () => chartData(measurements, tab, 14),
    [measurements, tab],
  );
  const recent = useMemo(
    () =>
      measurements
        .filter((m) => m.type === tab)
        .sort((a, b) => b.ts.localeCompare(a.ts))
        .slice(0, 5),
    [measurements, tab],
  );

  return (
    <Card className="p-5">
      <h2 className={cn("mb-4 font-bold", large ? "text-[28px]" : "text-xl")}>
        График за 14 дней
      </h2>
      <div className="mb-4 grid grid-cols-3 gap-2" role="tablist">
        {TABS.map((t) => {
          const Icon = t.icon;
          const active = tab === t.id;
          return (
            <button
              key={t.id}
              role="tab"
              aria-selected={active}
              onClick={() => setTab(t.id)}
              className={cn(
                "flex flex-col items-center gap-1 rounded-2xl px-2 py-3 text-base font-semibold transition",
                active
                  ? "bg-brand text-paper shadow-md"
                  : "bg-cream text-ink hover:bg-line",
              )}
            >
              <Icon size={24} />
              {t.label}
            </button>
          );
        })}
      </div>

      <p className="mb-2 text-base text-muted">{UNIT[tab]}</p>
      {recent.length === 0 ? (
        <div className="grid h-[180px] place-items-center rounded-2xl bg-cream px-6 text-center text-lg text-muted">
          Пока нет записей. Нажмите «Спросить голосом» и скажите, например,
          «давление 130 на 80» — здесь появится график.
        </div>
      ) : (
      <div className="h-[260px] w-full">
        <ResponsiveContainer width="100%" height="100%">
          <LineChart
            data={data}
            margin={{ top: 8, right: 12, left: -12, bottom: 0 }}
          >
            <CartesianGrid strokeDasharray="3 3" stroke="#E5E7EB" />
            <XAxis
              dataKey="label"
              tick={{ fill: "#6B7280", fontSize: 14 }}
              interval="preserveStartEnd"
            />
            <YAxis
              domain={["auto", "auto"]}
              tick={{ fill: "#6B7280", fontSize: 14 }}
            />
            <Tooltip
              contentStyle={{
                borderRadius: 16,
                border: "1px solid #E5E7EB",
                background: "#FFFDF9",
                fontSize: 16,
              }}
            />
            {tab === "pressure" ? (
              <>
                <Legend wrapperStyle={{ fontSize: 15 }} />
                <Line
                  type="monotone"
                  dataKey="sys"
                  name="Верхнее"
                  stroke="#DC2626"
                  strokeWidth={3}
                  dot={{ r: 4 }}
                  connectNulls
                />
                <Line
                  type="monotone"
                  dataKey="dia"
                  name="Нижнее"
                  stroke="#2563EB"
                  strokeWidth={3}
                  dot={{ r: 4 }}
                  connectNulls
                />
              </>
            ) : (
              <Line
                type="monotone"
                dataKey="value"
                name={tab === "pulse" ? "Пульс" : "Сахар"}
                stroke={tab === "pulse" ? "#DC2626" : "#2563EB"}
                strokeWidth={3}
                dot={{ r: 4 }}
                connectNulls
              />
            )}
          </LineChart>
        </ResponsiveContainer>
      </div>
      )}

      <h3 className={cn("mb-2 mt-5 font-bold", large ? "text-2xl" : "text-lg")}>
        Последние записи
      </h3>
      <ul className="space-y-2">
        {recent.map((m) => {
          const st =
            m.type === "pressure"
              ? pressureStatus(m.sys ?? 0, m.dia ?? 0)
              : null;
          return (
            <li
              key={m.id}
              className="flex items-center justify-between gap-3 rounded-2xl bg-cream px-4 py-3"
            >
              <span className={cn("font-bold", large ? "text-2xl" : "text-lg")}>
                {readingText(m)}
              </span>
              {st && (
                <span
                  className={cn(
                    "rounded-full px-3 py-1 text-base font-semibold",
                    toneClasses[st.tone],
                  )}
                >
                  {st.label}
                </span>
              )}
              <span className="text-base text-muted">
                {format(new Date(m.ts), "d MMM, HH:mm", { locale: ru })}
              </span>
            </li>
          );
        })}
        {recent.length === 0 && (
          <li className="text-lg text-muted">Записей пока нет</li>
        )}
      </ul>
    </Card>
  );
}
