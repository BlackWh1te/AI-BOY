// Deno Deploy: reverse proxy для OpenClaw (Telegram Bot API + Google Gemini API).
//
// Маршруты (SECRET защищает прокси от использования посторонними):
//   https://<ваш-домен>/<SECRET>/tg/...     ->  https://api.telegram.org/...
//   https://<ваш-домен>/<SECRET>/gemini/... ->  https://generativelanguage.googleapis.com/...
//
// Сгенерируйте свой SECRET: например, 20 случайных hex-символов.

const SECRET = "YOUR_SECRET_HERE";

const ROUTES = [
  ["tg/", "api.telegram.org"],
  ["gemini/", "generativelanguage.googleapis.com"],
];

const HOP_HEADERS = [
  "host",
  "cf-connecting-ip",
  "cf-ipcountry",
  "cf-ray",
  "cf-visitor",
  "cf-worker",
  "cf-trace-id",
  "cdn-loop",
  "x-forwarded-for",
  "x-forwarded-proto",
  "x-forwarded-host",
  "x-real-ip",
];

Deno.serve(async (req) => {
  const url = new URL(req.url);

  if (url.pathname === "/") {
    return new Response("openclaw proxy: ok\n", { status: 200 });
  }

  if (!url.pathname.startsWith("/" + SECRET + "/")) {
    return new Response("not found\n", { status: 404 });
  }

  // срезаем "/<SECRET>/" целиком, дальше путь без ведущего слэша
  let rest = url.pathname.slice(SECRET.length + 2);
  let host = null;
  for (const [prefix, target] of ROUTES) {
    if (rest.startsWith(prefix)) {
      host = target;
      rest = "/" + rest.slice(prefix.length);
      break;
    }
  }
  if (!host) {
    return new Response("unknown route\n", { status: 404 });
  }

  const upstream = new URL(req.url);
  upstream.hostname = host;
  upstream.protocol = "https:";
  upstream.port = "";
  upstream.pathname = rest;

  const headers = new Headers(req.headers);
  for (const h of HOP_HEADERS) {
    headers.delete(h);
  }

  try {
    const resp = await fetch(upstream.toString(), {
      method: req.method,
      headers,
      body: req.method === "GET" || req.method === "HEAD" ? undefined : req.body,
    });

    // ВАЖНО для long-polling Telegram: убираем заголовки,
    // конфликтующие с перекодировкой тела в рантайме платформы.
    const outHeaders = new Headers(resp.headers);
    outHeaders.delete("content-encoding");
    outHeaders.delete("content-length");
    outHeaders.delete("transfer-encoding");

    return new Response(resp.body, { status: resp.status, headers: outHeaders });
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    return new Response("proxy error: " + msg + "\n", { status: 502 });
  }
});
