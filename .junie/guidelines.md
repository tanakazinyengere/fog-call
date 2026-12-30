# Fog Call: guidelines for Junie

A 60-second booth game: the big screen runs the game, phones join by QR code through a small relay.

## Layout
- `src/game/sim.ts` pure game rules. No DOM, no timers, no randomness outside `random(seed)`.
- `src/host/` big screen, `src/phone/` phones, `src/net/` protocol and socket.
- `server/room.ts` the relay shared by `server/lan.ts` (booth laptop) and `worker/relay.ts` (Cloudflare). It must stay free of game rules.

## Rules
- TypeScript strict. No new dependencies unless a task asks for one.
- Phones are 360px wide and must not scroll during a round.
- No personal data: no accounts, emails or analytics.
- Original names and art only. No third-party game or team trademarks.
- A change to rules or relay needs a test. Run `npm test` and `npx tsc --noEmit` before finishing.
- Keep changes small and say what you changed and why.
