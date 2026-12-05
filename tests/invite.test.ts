import { describe, expect, it } from "vitest";
import { sendInvite } from "../src/client/invite";

const URL_ = "https://krinkerlabs.com/play/chess/#abcdefgh12345678";

function tools(touch: boolean, share?: (data: ShareData) => Promise<void>) {
  const copied: string[] = [];
  return { copied, tools: { touch, share, copy: async (text: string) => void copied.push(text) } };
}

describe("sending the invitation", () => {
  it("copies the link on a computer, even when the browser could share", async () => {
    const { copied, tools: t } = tools(false, async () => {});
    expect(await sendInvite(URL_, "Play", t)).toBe("copied");
    expect(copied).toEqual([URL_]);
  });

  it("opens the share sheet with the link on a phone", async () => {
    const shared: ShareData[] = [];
    const { copied, tools: t } = tools(true, async (data) => void shared.push(data));
    expect(await sendInvite(URL_, "Play", t)).toBe("shared");
    expect(shared).toEqual([{ title: "Play", url: URL_ }]);
    expect(copied).toEqual([]);
  });

  it("does nothing more when the player closes the share sheet", async () => {
    const { copied, tools: t } = tools(true, async () => Promise.reject(Object.assign(new Error("closed"), { name: "AbortError" })));
    expect(await sendInvite(URL_, "Play", t)).toBe("cancelled");
    expect(copied).toEqual([]);
  });

  it("falls back to copying on a phone that cannot share", async () => {
    const failing = tools(true, async () => Promise.reject(new Error("not allowed")));
    expect(await sendInvite(URL_, "Play", failing.tools)).toBe("copied");
    expect(failing.copied).toEqual([URL_]);
    const without = tools(true);
    expect(await sendInvite(URL_, "Play", without.tools)).toBe("copied");
  });
});
