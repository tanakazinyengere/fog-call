# Fog Call

A booth game for one to five players that runs for 60 seconds. One phone sees the attackers. The other phones hold the abilities and see nothing. The team has to talk.

**Play it:** open [fog-call.pages.dev](https://fog-call.pages.dev) on a laptop or TV, then scan the QR code with a phone. No account, no app.

## A round

| Who | What their phone shows |
| --- | --- |
| Caller | A 3 by 3 map of where the attackers are |
| Holders | Buttons for pulse, wall and slow, and no map |
| Solo player | Buttons that light up with the map for 1.8 seconds out of every 5 |

The big screen shows three lanes under fog, so spectators cannot give the game away until attackers get close. The caller's job passes to the next player each round.

- **Pulse** clears one lane at one depth (far, mid or near).
- **Wall** holds one lane for a few seconds.
- **Slow** slows a lane and shows it on the big screen.

The score goes on a board for the day. Staff can set a "score to beat" and clear the board (press **S**).

## Run it at a booth, without venue Wi-Fi

```powershell
npm ci
```

```powershell
npm run booth
```

The laptop serves the game and relays the phones. Put the phones on the same network (a phone hotspot works) and scan the QR code.

## Test it without phones

With the big screen open, use its room code:

```powershell
npm run bots -- K7QM 4
```

```powershell
npm test
```

## How it is put together

- `src/game/sim.ts`: the whole game as pure functions. Same seed, same attackers.
- `src/host/`: the big screen. It owns the game state.
- `src/phone/`: what each player holds.
- `server/room.ts`: the relay. It passes messages in a room and knows no game rules.
- `server/lan.ts` runs that relay on the booth laptop. `worker/relay.ts` runs the same class on a Cloudflare Durable Object.

## Privacy

Nicknames are optional and live in the room's memory only. The day's board stores made-up team names and scores in the big screen's browser. There are no accounts, analytics or cookies.

## Credits

All names, art and sounds are original; sounds are synthesised in the browser. This is not made or endorsed by any game publisher or esports team. Fonts: Barlow and Barlow Condensed (SIL Open Font License).

How AI tools were used is written up in [docs/AI_SHOWCASE.md](docs/AI_SHOWCASE.md).

MIT licensed.
