const ALLOWED_ORIGIN = "https://mortezakh65.github.io";
const MAX_AUTH_AGE_SECONDS = 24 * 60 * 60;

function json(data, status = 200, origin = ALLOWED_ORIGIN) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "access-control-allow-origin": origin,
      "access-control-allow-methods": "GET, POST, OPTIONS",
      "access-control-allow-headers": "content-type, x-telegram-init-data",
      "vary": "Origin"
    }
  });
}

async function hmac(keyBytes, message) {
  const key = await crypto.subtle.importKey(
    "raw", keyBytes, { name: "HMAC", hash: "SHA-256" }, false, ["sign"]
  );
  return new Uint8Array(await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(message)));
}

function hex(bytes) {
  return [...bytes].map(b => b.toString(16).padStart(2, "0")).join("");
}

async function authenticate(request, env) {
  const raw = request.headers.get("x-telegram-init-data") || "";
  if (!raw || !env.BOT_TOKEN) throw new Error("AUTH_REQUIRED");

  const params = new URLSearchParams(raw);
  const receivedHash = params.get("hash");
  const authDate = Number(params.get("auth_date"));
  const userText = params.get("user");
  if (!receivedHash || !userText || !Number.isFinite(authDate)) throw new Error("BAD_INIT_DATA");

  const now = Math.floor(Date.now() / 1000);
  if (authDate > now + 60 || now - authDate > MAX_AUTH_AGE_SECONDS) throw new Error("EXPIRED_INIT_DATA");

  params.delete("hash");
  params.delete("signature");
  const checkString = [...params.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([k, v]) => k + "=" + v)
    .join("\n");

  const secretKey = await hmac(new TextEncoder().encode("WebAppData"), env.BOT_TOKEN);
  const expectedHash = hex(await hmac(secretKey, checkString));
  if (expectedHash.length !== receivedHash.length) throw new Error("BAD_SIGNATURE");
  const a = new TextEncoder().encode(expectedHash);
  const b = new TextEncoder().encode(receivedHash);
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a[i] ^ b[i];
  if (diff !== 0) throw new Error("BAD_SIGNATURE");

  const user = JSON.parse(userText);
  if (!user || !user.id) throw new Error("BAD_USER");
  return { id: String(user.id), firstName: String(user.first_name || "").slice(0, 80) };
}

async function ensurePlayer(db, user, now) {
  await db.prepare(
    "INSERT OR IGNORE INTO players (telegram_id, first_name, coins, taps, power, created_at, updated_at) VALUES (?, ?, 0, 0, 1, ?, ?)"
  ).bind(user.id, user.firstName, now, now).run();
  await db.prepare("UPDATE players SET first_name = ?, updated_at = ? WHERE telegram_id = ?")
    .bind(user.firstName, now, user.id).run();
}

async function playerState(db, id) {
  return await db.prepare(
    "SELECT telegram_id, first_name, coins, taps, power FROM players WHERE telegram_id = ?"
  ).bind(id).first();
}

export default {
  async fetch(request, env) {
    const origin = request.headers.get("Origin") || "";
    if (origin && origin !== ALLOWED_ORIGIN) return new Response("Forbidden origin", { status: 403 });
    if (request.method === "OPTIONS") {
      return new Response(null, { status: 204, headers: {
        "access-control-allow-origin": ALLOWED_ORIGIN,
        "access-control-allow-methods": "GET, POST, OPTIONS",
        "access-control-allow-headers": "content-type, x-telegram-init-data",
        "vary": "Origin"
      }});
    }

    const url = new URL(request.url);
    if (url.pathname === "/health" && request.method === "GET") return json({ ok: true });

    try {
      const user = await authenticate(request, env);
      const now = Math.floor(Date.now() / 1000);
      await ensurePlayer(env.DB, user, now);

      if (url.pathname === "/api/me" && request.method === "GET") {
        return json({ player: await playerState(env.DB, user.id) });
      }

      if (url.pathname === "/api/tap" && request.method === "POST") {
        await env.DB.prepare(
          "UPDATE players SET coins = coins + power, taps = taps + 1, updated_at = ? WHERE telegram_id = ?"
        ).bind(now, user.id).run();
        return json({ player: await playerState(env.DB, user.id) });
      }

      if (url.pathname === "/api/daily" && request.method === "POST") {
        const day = new Date().toISOString().slice(0, 10);
        const insert = await env.DB.prepare(
          "INSERT OR IGNORE INTO daily_claims (telegram_id, claim_date, reward, created_at) VALUES (?, ?, 100, ?)"
        ).bind(user.id, day, now).run();
        if (!insert.meta || insert.meta.changes !== 1) return json({ error: "ALREADY_CLAIMED" }, 409);
        await env.DB.prepare(
          "UPDATE players SET coins = coins + 100, updated_at = ? WHERE telegram_id = ?"
        ).bind(now, user.id).run();
        return json({ player: await playerState(env.DB, user.id), reward: 100 });
      }

      return json({ error: "NOT_FOUND" }, 404);
    } catch (error) {
      const code = error && error.message ? error.message : "SERVER_ERROR";
      const status = code === "AUTH_REQUIRED" || code === "BAD_SIGNATURE" || code === "BAD_INIT_DATA" || code === "BAD_USER" || code === "EXPIRED_INIT_DATA" ? 401 : 500;
      return json({ error: status === 401 ? code : "SERVER_ERROR" }, status);
    }
  }
};