import { describe, expect, it } from "vitest";
import { hueOf, initialOf, playerRows, type PlayersInput } from "../src/client/players";

const labels = { you: "you", opponent: "Opponent", computer: "Computer", white: "White", black: "Black" };
const base: PlayersInput = { mode: "online", seat: "w", bottom: "w", names: { w: null, b: null }, present: { w: true, b: false }, myName: null, labels };

describe("players panel", () => {
  it("online: the opponent on top with presence, the player at the bottom with an editable name", () => {
    const [top, bottom] = playerRows({ ...base, names: { w: "Yurii", b: "Anna" }, myName: "Yurii", present: { w: true, b: true } });
    expect([top.side, top.name, top.you, top.online, top.editable]).toEqual(["b", "Anna", false, true, false]);
    expect([bottom.side, bottom.name, bottom.you, bottom.online, bottom.editable]).toEqual(["w", "Yurii", true, true, true]);
  });

  it("online: an opponent who has not come or has no name is shown as Opponent, away", () => {
    const [top] = playerRows(base);
    expect([top.name, top.online]).toEqual(["Opponent", false]);
  });

  it("follows the board: playing Black, Black is at the bottom", () => {
    const rows = playerRows({ ...base, seat: "b", bottom: "b" });
    expect(rows.map((r) => r.side)).toEqual(["w", "b"]);
  });

  it("against the computer and on one device, without presence dots", () => {
    const [computer, me] = playerRows({ ...base, mode: "computer" });
    expect([computer.name, computer.avatar, computer.online, me.name, me.online]).toEqual(["Computer", "AI", null, "you", null]);
    const local = playerRows({ ...base, mode: "local" });
    expect(local.map((r) => [r.name, r.you, r.online])).toEqual([["Black", false, null], ["White", false, null]]);
  });

  it("avatars: a capital first letter and the same colour for the same name", () => {
    expect(initialOf(" юрий")).toBe("Ю");
    expect(hueOf("Anna")).toBe(hueOf("Anna"));
    expect(hueOf("Anna")).not.toBe(hueOf("Yurii"));
    expect(hueOf("Anna")).toBeLessThan(360);
  });
});
