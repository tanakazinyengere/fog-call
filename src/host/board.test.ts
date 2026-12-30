import { describe, expect, it } from "vitest";
import { boardCsv } from "./board.ts";

describe("boardCsv", () => {
  it("numbers the places and quotes awkward names", () => {
    const csv = boardCsv([
      { team: 'Iron "Otters", A', score: 900, players: 3, held: true, speed: 2.4 },
      { team: "Frost Wolves", score: 500, players: 1, held: false },
    ]);
    expect(csv.split("\r\n")).toEqual(["place,team,score,players,core held,call speed (s)", '1,"Iron ""Otters"", A",900,3,yes,2.4', "2,Frost Wolves,500,1,no,"]);
  });
});
