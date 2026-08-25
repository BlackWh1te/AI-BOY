# AI-BOY 🦞

Личный ИИ-ассистент на [OpenClaw](https://github.com/openclaw/openclaw), доступный через Telegram из России **без VPN**.

## Архитектура

```
Telegram (телефон/ПК)
        |
        v
OpenClaw Gateway (Windows)
   |            |
   |            +---> nginx-proxy на VPS (за рубежом) ---> api.telegram.org
   |                          (обход TCP/DPI-блокировки Bot API)
   |
   +---> AI-модели:
           1) OpenRouter (бесплатный тир: MiniMax M3 -> GLM -> Gemma)
           2) Fallback: локальная Llama 3.2 через Ollama (Docker на втором ПК в LAN)
```

### Почему так

- `api.telegram.org` заблокирован российскими провайдерами на уровне TCP (DNS работает,
  соединение обрывается DPI). Решение — reverse-proxy на собственном VPS вне РФ.
- Домены бесплатных serverless-платформ (`*.workers.dev`, лимиты Deno Deploy при
  long-polling) оказались непригодны для постоянного polling-трафика — см. раздел «Уроки».
- Западные AI-API (Anthropic/OpenAI) недоступны или требуют зарубежную оплату.
  OpenRouter доступен из РФ и имеет бесплатные модели; резерв — полностью локальная модель.

## Состав репозитория

| Путь | Описание |
|---|---|
| `proxy/nginx-openclaw-proxy.conf` | Конфиг nginx: reverse-proxy Telegram Bot API (+ Gemini) с секретным префиксом пути |
| `proxy/deno-deploy/proxy-deno.ts` | Тот же прокси для Deno Deploy (вариант без VPS) |
| `proxy/cloudflare-worker/worker.js` | Вариант для Cloudflare Workers (нужен свой домен: *.workers.dev заблокирован в РФ) |
| `config/openclaw.example.json` | Пример конфига Gateway с плейсхолдерами вместо секретов |
| `SOUL.md` | Кастомная инструкция ассистента (класть в `~/.openclaw/workspace/SOUL.md`) |
| `SUBMISSION.md` | Сценарий демо-скринкаста и описание решения |

## Быстрый старт

1. Установите OpenClaw: `npm install -g openclaw@latest --allow-scripts=openclaw`
2. Создайте бота у @BotFather, получите токен.
3. Разверните прокси на своём VPS (см. `proxy/nginx-openclaw-proxy.conf`),
   подставив свой SECRET и домен с Let's Encrypt сертификатом.
4. Скопируйте `config/openclaw.example.json` в `~/.openclaw/openclaw.json`
   и заполните свои значения (токен бота, адрес прокси, ключ модели).
5. `openclaw daemon install && openclaw daemon start`
6. Напишите боту в Telegram, одобрите pairing: `openclaw pairing approve telegram <CODE>`

## Уроки (грабли, на которые наступили)

| Проблема | Решение |
|---|---|
| `api.telegram.org` блокируется по TCP | Свой nginx-прокси на VPS вне РФ |
| `*.workers.dev` блокируется по SNI | Любой другой хостинг: VPS / deno.net / свой домен |
| Long-polling выжирает лимиты бесплатных serverless-хостингов | VPS или хостинг без лимитов длительности |
| Малые локальные модели (1B–3B) не тянут системный промпт агента | Отключить tools (`compat.supportsTools: false`), облегчить промпт, поднять `stuckSessionAbortMs`, ограничить `maxConcurrent: 1` |
| Бесплатные free-модели периодически отдают 429/502 | Цепочка fallbacks в `agents.defaults.model.fallbacks` |

## Лицензия

MIT
