#!/usr/bin/env bash
# Обновление сайта на сервере: bash deploy/update.sh  (запускать из папки проекта)
set -e
npm install --no-audit --no-fund
npm run build
pm2 reload nezabudka || pm2 start ecosystem.config.cjs
pm2 save
echo "Готово"
