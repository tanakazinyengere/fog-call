import { describe, expect, it } from "vitest";
import { MAX_PHONES, Room, validRoom } from "./room.ts";

function peer() {
  const got: any[] = [];
  let closed = "";
  return { got, get closed() { return closed; }, send: (t: string) => got.push(JSON.parse(t)), close: (_: number, reason: string) => { closed = reason; } };
}

const setup = () => {
  const room = new Room();
  const host = peer();
  const screen = room.join(host, "host", "screen-key", "")!;
  const phone = peer();
  const seat = room.join(phone, "phone", "phone-key", "Rudo")!;
  return { room, host, screen, phone, seat };
};

describe("the relay", () => {
  it("passes messages both ways and tells the screen who joined", () => {
    const { host, screen, phone, seat } = setup();
    expect(host.got[0]).toEqual({ type: "join", id: "p1", name: "Rudo" });
    seat.message('{"t":"start"}');
    expect(host.got[1]).toEqual({ type: "msg", id: "p1", data: { t: "start" } });
    screen.message('{"to":"p1","data":{"t":"wait"}}');
    expect(phone.got.at(-1)).toEqual({ t: "wait" });
  });

  it("will not let a stranger take over the screen", () => {
    const { room } = setup();
    const stranger = peer();
    expect(room.join(stranger, "host", "other-key", "")).toBeNull();
    expect(stranger.closed).toBe("room in use");
  });

  it("gives a phone its seat back after a dropped connection", () => {
    const { room, seat } = setup();
    seat.closed();
    const again = peer();
    room.join(again, "phone", "phone-key", "Rudo");
    expect(again.got[0]).toEqual({ type: "you", id: "p1" });
  });

  it("turns away a sixth phone", () => {
    const { room } = setup();
    for (let i = 1; i < MAX_PHONES; i++) room.join(peer(), "phone", `k${i}`, "x");
    const extra = peer();
    expect(room.join(extra, "phone", "late", "x")).toBeNull();
    expect(extra.closed).toBe("room full");
  });

  it("drops floods, oversized and broken messages", () => {
    const { host, seat } = setup();
    for (let i = 0; i < 100; i++) seat.message('{"t":"hello"}');
    expect(host.got.length).toBeLessThanOrEqual(22);
    const before = host.got.length;
    seat.message("x".repeat(9000));
    seat.message("not json");
    expect(host.got.length).toBe(before);
  });

  it("accepts only the short room codes the screen makes", () => {
    expect(validRoom("K7QM")).toBe(true);
    expect(validRoom("../..")).toBe(false);
  });

  it("does not leak memory when many players join and leave", () => {
    const room = new Room();
    const host = peer();
    room.join(host, "host", "k", "");
    
    // Simulate 1000 unique players joining and leaving
    for (let i = 0; i < 1000; i++) {
      const p = peer();
      const seat = room.join(p, "phone", `key-${i}`, `Player ${i}`);
      seat?.closed();
    }
    
    // Check if internal state is bloated
    // We can't access private members easily in TS without cast or helper
    const state = room as any;
    expect(state.names.size).toBeLessThan(100);
    expect(state.keys.size).toBeLessThan(100);
    expect(state.rate.size).toBeLessThan(100);
  });
});
