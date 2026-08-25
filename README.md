# AI-BOY 🦞

![OpenClaw](https://img.shields.io/badge/OpenClaw-2026.7.1--2-blue)
![Platform](https://img.shields.io/badge/platform-Windows%20%7C%20Linux%20%7C%20macOS-lightgrey)
![Telegram](https://img.shields.io/badge/channel-Telegram-26A5E4)
![Models](https://img.shields.io/badge/AI-MiniMax%20%7C%20GLM%20%7C%20Gemma%20%7C%20Llama-green)
![VPN](https://img.shields.io/badge/VPN-not%20required-success)
![License](https://img.shields.io/badge/license-MIT-yellow)

> Личный ИИ-ассистент в Telegram, который работает из России **без VPN**, отвечает за **~20 секунд**
> и исполняет реальные команды на вашем компьютере.

Собран на [OpenClaw](https://github.com/openclaw/openclaw) — open-source шлюзе между мессенджерами и AI-моделями.

---

## ✨ Возможности

- 💬 Осмысленные диалоги на русском/английском (MiniMax M3 через OpenRouter free tier)
- 🖠 Исполнение команд на хосте: бот видит файлы, запускает скрипты, управляет системой
- 📁 Чтение и создание файлов по запросу
- 🌐 Чтение веб-страниц по ссылке
- 🔄 Трёхуровневый failover: MiniMax → GLM 5.2 → Gemma 4 → локальная Llama 3.2 (Ollama)
- ⚡ Стриминг ответов — текст печатается в чате в реальном времени
- 🚦 Rate limiting: очередь `maxConcurrent=1` — железо не захлёбывается при нескольких пользователях
- 🔁 Автоперезапуск: Gateway как служба Windows, прокси на systemd/nginx

## 🗺 Архитектура

```
                    Telegram
                       │
                       ▼
        ┌──────────────────────────────┐
        │   OpenClaw Gateway (Windows) │
        │   служба Windows, порт 18789 │
        └──────┬────────────────┬──────┘
               │                │
     Bot API   │                │   Chat Completions
     (polling) │                │
               ▼                ▼
   ┌──────────────────┐   ┌──────────────────┐
   │  nginx на VPS    │   │  nginx на VPS    │
 	│  /tg/ → api.telegram.org │  /or/ → openrouter.ai │
   └────────┬─────────┘   └────────┬─────────┘
            │                      │
            ▼                      ▼
   api.telegram.org         OpenRouter free pool
   (обход DPI-блока)        MiniMax M3 → GLM → Gemma
                                   │ (если 429/502)
                                   ▼
                          ┌──────────────────┐
                          │ Ollama на Mac    │
                          │ Llama 3.2, Docker│
                          │ (локальный резерв)│
                          └──────────────────┘
```

Весь исходящий трафик из России идёт через **один собственный VPS** — никаких сторонних
прокси с лимитами и никакой VPN.

## 🧭 Почему такая архитектура (и не только она)

| Попытка | Что случилось |
|---|---|
| Напрямую к `api.telegram.org` | ❌ TCP-соединения обрываются DPI: DNS резолвится, handshake висит |
| Cloudflare Workers (`*.workers.dev`) | ❌ Домен заблокирован по SNI — TLS не устанавливается вообще |
| Deno Deploy (`*.deno.net`) | ⚠️ Работало ~4 часа, затем **сuspended**: long-polling Telegram выжрал лимиты бесплатного тира |
| OpenRouter напрямую из РФ | ⚠️ Работало до первого всплеска трафика → WAF: «Access denied by security policy» (бан по IP) |
| **nginx на своём VPS (Казахстан)** | ✅ Стабильно: свой IP, без лимитов длительности, полный контроль |

Вывод: для постоянного polling-трафика нужен **свой угол интернета** — VPS дешевле
кофе в месяц и снимает все вопросы.

## 🚀 Быстрый старт

```bash
# 1. OpenClaw
npm install -g openclaw@latest --allow-scripts=openclaw

# 2. Бот: @BotFather -> /newbot -> токен

# 3. Прокси: VPS вне РФ + домен + certbot
#    берём proxy/nginx-openclaw-proxy.conf,
#    подставляем SECRET и домен, nginx -t && systemctl reload nginx

# 4. Конфиг Gateway
cp config/openclaw.example.json ~/.openclaw/openclaw.json
#    заполняем: botToken, apiRoot, apiKey (OpenRouter)

# 5. Служба + запуск
openclaw daemon install
openclaw daemon start

# 6. Первый контакт: пишем боту, одобряем pairing
openclaw pairing approve telegram <CODE>
```

## ⚙️ Ключевые настройки (из опыта)

| Ключ | Значение | Зачем |
|---|---|---|
| `agents.defaults.maxConcurrent` | `1` | Очередь вместо параллельного удара по CPU |
| `agents.defaults.timeoutSeconds` | `1800` | Медленным моделям нужен запас |
| `diagnostics.stuckSessionAbortMs` | `2700000` | Не ронять долгие инференсы сторожевиком |
| `channels.telegram.streaming.mode` | `partial` | Живой стриминг ответа |
| `models.providers.*.compat.supportsTools` | `false` *(для локальных)* | Мини-модели давятся схемой инструментов |
| `models.providers.openrouter.baseUrl` | `https://ваш-vps/SECRET/or/api/v1` | Обход WAF-бана RU-адресов |

Полный пример — [`config/openclaw.example.json`](config/openclaw.example.json).

## 🔐 Безопасность

- Секреты (токены бота/Gateway, ключи моделей) живут только в локальном конфиге —
  в репозитории плейсхолдеры.
- Прокси закрыт секретным префиксом пути: без него — 404.
- `dmPolicy: pairing` — незнакомцы не получают доступ к ассистенту с полным доступом к ПК.
- Понимайте риск: бот с инструментами исполнения — это root над вашей машиной для того,
  кому вы выдали доступ.

## 📁 Структура

```
├── proxy/
│   ├── nginx-openclaw-proxy.conf   # основной прокси (VPS)
│   ├── deno-deploy/proxy-deno.ts   # вариант Deno Deploy
│   └── cloudflare-worker/worker.js # вариант CF Workers (нужен свой домен)
├── config/openclaw.example.json    # шаблон конфига Gateway
├── SOUL.md                         # персональная инструкция ассистента
└── SUBMISSION.md                   # сценарий демо-видео
```

## 🎬 Демо

Сценарий записи и описание решения — в [SUBMISSION.md](SUBMISSION.md).

## 📝 Лицензия

MIT
