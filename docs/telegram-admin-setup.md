# Connecting an admin to the Telegram bot

## How it works

- **One shared bot.** The business owns a single bot, made once with @BotFather. Admins do **not** create their own bots.
- **No webhook.** The app runs a long-polling loop (`getUpdates`) inside the Next.js server, started from `instrumentation.ts`. No public URL or `setWebhook` call is needed.
- **Linking is a one-time code.** An admin taps **Connect Telegram** on their dashboard. The app stores a random code (valid 15 minutes, single use) in `telegram_links` and opens `https://t.me/<bot>?start=<code>`. Tapping **Start** sends `/start <code>`, and the bot saves that chat against the admin's account.
- **What it does once linked:** forwards dashboard alerts (checked every 30 seconds), sends the daily briefing (from the billing cron), and answers questions (answers need `ANTHROPIC_API_KEY`).

Code: `lib/telegram/bot.ts`, `links.ts`, `assistant.ts`, `app/admin/actions/telegram.ts`, `components/dashboard/TelegramCard.tsx`.

## One-time setup (the developer or owner)

1. In Telegram, message **@BotFather**, send `/newbot`, and copy the token.
2. Set `TELEGRAM_BOT_TOKEN` (Railway service variable, or `.env.local`).
3. Make sure `SUPABASE_SERVICE_ROLE_KEY` is set. Without it the bot stays off and logs a warning.
4. Run `supabase/telegram-2026-12.sql` in the Supabase SQL editor. It's safe to run again. Until it runs, the dashboard card says "Not set up yet".
5. Optional: set `ANTHROPIC_API_KEY` (and `AI_MODEL`) so the bot can answer questions. Without it, only `/briefing` works.
6. Redeploy or restart. The log should say `Telegram assistant started.`

## Steps for each admin

1. Check your account has role **admin** and status **approved**. Others never see the card.
2. Sign in and open `/admin`. Find the **Get alerts on your phone** card.
3. Tap **Connect Telegram**. Telegram opens (on a computer, a new tab).
4. Tap **Start** in the chat with the bot. If you don't use Telegram yet, install it first.
5. The bot replies "Connected." and the card changes to **Telegram connected** within a few seconds.
6. If the link has expired or been used, tap **Connect Telegram** again.

Commands: `/briefing` (day's summary), `/help` (or `/start`), `/stop` (disconnect). Any other text is a question for the AI. The bot is read-only.

To disconnect, tap **Disconnect** on the dashboard or send `/stop`.

## Rules worth knowing

- One phone belongs to one account. Connecting it to a second account moves it.
- Removing or un-approving an admin cuts their phone off straight away. The link row is checked against `profiles` each time.
- Strangers messaging the bot get only "This is a private bot". Group chats are ignored.

## Troubleshooting

| Symptom | Likely cause |
|---|---|
| No Telegram card on `/admin` | `TELEGRAM_BOT_TOKEN` or `SUPABASE_SERVICE_ROLE_KEY` missing, or not an approved admin |
| Card says "Not set up yet" | `telegram-2026-12.sql` not run |
| "That link has expired" | Code older than 15 minutes, already used, or a newer code replaced it |
| Bot never replies | Server not running, wrong token, or a webhook is set on the bot (see below) |
| Bot answers `/briefing` only | `ANTHROPIC_API_KEY` not set |

## Gaps and risks found in the current flow

1. **Not documented elsewhere.** The README doesn't mention Telegram. Only `.env.example` does.
2. **Only one server may run the bot.** Long polling fails with a 409 conflict if two processes poll the same token. That includes two Railway replicas, a staging copy, or `next dev` on a laptop using the production token. Use a separate bot per environment. Scaling to multiple replicas would also send duplicate alerts, because the sent-alert memory is per process.
3. **A webhook blocks polling.** If anyone ever calls `setWebhook` for this bot, `getUpdates` stops working. The code never calls `deleteWebhook`.
4. **Alerts can be missed or repeated.** Alerts are polled with a 10-minute look-back and a per-process dedupe set. After a restart, an alert already sent within the last 10 minutes can be sent again (the code only skips ones created before the server started). Anything created while the server is down for more than 10 minutes is lost.
5. **Poll errors are slow to show.** A bad token only appears as repeated "Telegram listening failed" log lines (retry every 15 seconds). Admins see nothing in the app.
6. **No admin-facing help for failures.** The expired-link message doesn't say why. Codes are not rate limited.
7. **No bot-side `/connect`.** Linking only works from the dashboard link. An admin who opens the bot first gets "private bot" with no code entry option.
8. **Telegram privacy.** Business data (customer names, balances) is sent through Telegram's servers, and questions go to Anthropic. `app/privacy/page.tsx` mentions Telegram, so confirm the wording matches.
9. **Setup docs live in a dated SQL file.** `telegram-2026-12.sql` must be run by hand on each Supabase project. There's no migration check besides the card's "Not set up yet" note.
10. **Existing tests** (`tests/telegram.test.ts`) cover linking, strangers, and message formatting. They don't cover the polling loop, alert forwarding, or the server actions.
