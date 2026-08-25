// Cloudflare Worker: reverse proxy для OpenClaw (Telegram Bot API + Google Gemini API).
//
// ВАЖНО: домен *.workers.dev заблокирован в России по SNI.
// Используйте только с собственным доменом, привязанным к воркеру
// (Workers -> Settings -> Domains & Routes -> Custom Domain).
//
// Маршруты:
//   https://<ваш-домен>/<SECRET>/tg/...     ->  https://api.telegram.org/...
//   https://<ваш-домен>/<SECRET>/gemini/... ->  https://generativelanguage.googleapis.com/...

const SECRET = "YOUR_SECRET_HERE";

const ROUTES = [
  ["tg/", "api.telegram.org"],
  ["gemini/", "generativelanguage.googleapis.com"],
];

export default {
  async fetch(request) {
    const url = new URL(request.url);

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

    const upstream = new URL(request.url);
    upstream.hostname = host;
    upstream.protocol = "https:";
    upstream.port = "";
    upstream.pathname = rest;

    const headers = new Headers(request.headers);
    for (const h of [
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
    ]) {
      headers.delete(h);
    }

    const resp = await fetch(upstream.toString(), {
      method: request.method,
      headers,
      body: request.method === "GET" || request.method === "HEAD" ? undefined : request.body,
      redirect: "manual",
    });

    return new Response(resp.body, resp);
  },
};
