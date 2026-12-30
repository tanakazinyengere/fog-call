# Fog Call

So we made a booth game for one to five people that's over in 60 seconds, where one phone can see the attackers and everyone else is holding the abilities without being able to see a thing, which sort of forces the whole team to talk, and if you'd like a go then just open [fog-call.pages.dev](https://fog-call.pages.dev) on a laptop or TV and scan the code with your phone (there's no account and nothing to install).

Whoever's calling gets a 3 by 3 map of where the attackers are and has to shout it out, while the holders get buttons for pulse, which clears one lane at one depth, wall, which holds a lane for a few seconds, and slow, which drags a lane down and also shows it on the big screen, and if you happen to be playing on your own then your buttons light up with the map for 1.8 seconds out of every 5 and you have to remember what you saw. The calling job moves along each round, the score lands on a board for the day, and pressing S lets staff set a score to beat or wipe the board.

If you're taking it to an event, and you probably shouldn't trust the Wi-Fi there, you can install and start it on the booth laptop and it will serve the game and relay the phones by itself, so all the phones need is to be on the same network, which a phone hotspot handles fine:

```powershell
npm ci
```

```powershell
npm run booth
```

You don't need five friends to try it out either, because with the big screen open you can fill a team with fake players using its room code (that's how we tested most of it), and then there's `npm test` for the rules, `npm run abuse` for being nasty to the server and `npm run lag` for seeing what network delay does to a round.

```powershell
npm run bots -- K7QM 4
```

And if you're the sort who likes to poke around in the code, you'll find the rules are pure functions in `src/game/sim.ts` so the same seed always gives the same attackers, the big screen in `src/host/` owns the game state, `src/phone/` is what each player holds, and `server/room.ts` is a relay that passes messages around a room without knowing any of the rules, which `server/lan.ts` runs on the laptop and `worker/relay.ts` runs on a Cloudflare Durable Object. We only ask for a nickname if you feel like giving one and it lives in the room's memory, the board keeps made-up team names and scores in the big screen's browser, and there aren't any accounts, analytics or cookies anywhere.

Last of all, the boring stuff that still has to be said, which is that the names, art and sounds are all our own (the sounds are made right there in the browser), no game publisher or esports team made or endorsed any of this, the fonts are Barlow and Barlow Condensed under the SIL Open Font License, the code is MIT licensed, and how we used AI tools is written up in [docs/AI_SHOWCASE.md](docs/AI_SHOWCASE.md).
