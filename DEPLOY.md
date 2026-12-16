# Как запустить НеЗабудку на сервере (пошагово)

Нужно: аккаунты на GitHub, Supabase, Vercel (все бесплатные) и Яндекс (для Алисы).

## 1. База данных (Supabase)
1. https://supabase.com → New project → придумайте пароль базы → Create.
2. SQL Editor → New query → вставьте весь файл `supabase/schema.sql` → Run (должно быть «Success»).
3. Authentication → Providers → Email → выключите «Confirm email» → Save.
4. Project Settings → API: скопируйте Project URL и publishable key.
5. В файлах `lib/supabase.ts` и `app/api/alice/route.ts` замените адрес и ключ на свои (если проект новый).

## 2. Код на GitHub
1. github.com → New repository (имя nezabudka, Private) → Create.
2. Распакуйте архив на компьютере. В репозитории: Add file → Upload files → перетащите всё **содержимое** папки nezabudka (папки app, components, lib, public, supabase и файлы) → Commit changes.
   Важно: файлы `package.json` и папка `app` должны лежать в корне репозитория, а не внутри лишней папки.

## 3. Сайт (Vercel)
1. vercel.com → Add New → Project → выберите репозиторий nezabudka → Import.
2. Framework: Next.js (определится сам). Ничего не меняйте → Deploy. Через 1–3 минуты статус Ready.
3. Откройте сайт по ссылке вида `https://nezabudka-xxx.vercel.app`.
4. Authentication → URL Configuration в Supabase: в Site URL и Redirect URLs добавьте `https://ваш-сайт.vercel.app/**`.
5. Проверьте `https://ваш-сайт.vercel.app/api/alice` — должно показать `{"ok":true,...}`.

Обновление: загрузили новые файлы в GitHub (Add file → Upload files, подтвердить замену) → Vercel соберёт сам.

## 4. Алиса
1. https://dialogs.yandex.ru → Создать диалог → Навык в Алисе.
2. Название и активационное имя: «Незабудка». Доступ: приватный. Где использовать: включите станции и колонки.
3. Backend → Webhook URL: `https://ваш-сайт.vercel.app/api/alice` → Сохранить.
4. Вкладка «Тестирование»: напишите «привет» — навык попросит код.
5. В приложении у пациента: «Подключить Алису» → «Получить код» → отправьте код навыку (6 цифр).
6. Команды: «давление 130 на 80» → «да», «какие лекарства», «я принял таблетки», «отмени принятие», «зарядка», «погода», «который час», «помогите».
7. Станция и навык должны быть в одном аккаунте Яндекса. Скажите: «Алиса, запусти навык Незабудка».

## 5. Роли
Врач регистрируется как «Врач» и вводит код пациента: только он назначает лекарства, упражнения и визиты.
Родственник вводит тот же код и видит данные, получает SOS.
