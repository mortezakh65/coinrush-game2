# CoinRush API (Cloudflare Workers + D1)

This is the first server scaffold. It authenticates Telegram Mini App requests using the raw `Telegram.WebApp.initData` and a secret bot token stored only as a Worker secret.

## Cloudflare setup

1. In Cloudflare, open **Workers & Pages** and create a Worker named `coinrush-api`.
2. Deploy the contents of `src/index.js` as the Worker entry point (or connect this repository and set the root directory to `worker`).
3. Create a D1 database named `coinrush-db`.
4. In the Worker settings, add a D1 binding:
   - Variable name: `DB`
   - Database: `coinrush-db`
5. Run the SQL in `schema.sql` against that D1 database using the D1 Console.
6. Add a Worker secret named `BOT_TOKEN` containing the bot token from BotFather. Never put this token in the website, GitHub, or a chat message.
7. Deploy and test `/health`. It should return `{"ok":true}`.

## API

Send the exact raw value of `Telegram.WebApp.initData` in the `X-Telegram-Init-Data` header.

- `GET /api/me` — create/read the authenticated player's server profile.
- `POST /api/tap` — add one tap using the server-side power value.
- `POST /api/daily` — claim 100 coins once per UTC day.
- `GET /health` — public health check.

The browser client is not connected to these endpoints yet. Until that integration is completed and tested inside the Telegram app, the live game continues using local browser storage. Existing local balances are not automatically imported.

## Important

- Do not share the BotFather token with anyone.
- This is an initial API scaffold, not a finished production economy. Before public launch, add rate limits/abuse controls, referral validation, server-side upgrades and missions, backups, and monitoring.
- The current daily claim uses UTC dates.
