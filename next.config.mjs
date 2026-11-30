/** @type {import('next').NextConfig} */
// Статическая сборка для мобильного приложения (npm run build:static)
const isStatic = process.env.STATIC_EXPORT === "1";

const nextConfig = {
  ...(isStatic
    ? { output: "export", trailingSlash: true, images: { unoptimized: true } }
    : {}),
  reactStrictMode: true,
  poweredByHeader: false,
  compress: true,
  // Предупреждения линтера не должны ломать сборку на Vercel
  eslint: { ignoreDuringBuilds: true },
  // Подключать из больших пакетов только используемое: меньше код и быстрее сборка
  experimental: {
    optimizePackageImports: [
      "lucide-react",
      "date-fns",
      "framer-motion",
      "recharts",
    ],
  },
  // Убираем console.log в боевой сборке (ошибки остаются)
  compiler: { removeConsole: { exclude: ["error", "warn"] } },
};

export default nextConfig;
