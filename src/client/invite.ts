export type InviteResult = "shared" | "copied" | "cancelled";

interface InviteTools {
  share?: (data: ShareData) => Promise<void>;
  copy: (text: string) => Promise<void>;
  /** A phone or tablet: there the system share sheet (WhatsApp, Telegram, mail…) is the natural way to send a link. */
  touch: boolean;
}

/**
 * Sends the invitation link: on a touch device through the share sheet when the browser has one,
 * otherwise (and when sharing fails) by copying it. Closing the share sheet is not an error.
 */
export async function sendInvite(url: string, title: string, tools: InviteTools): Promise<InviteResult> {
  if (tools.touch && tools.share) {
    try {
      await tools.share({ title, url });
      return "shared";
    } catch (error) {
      if ((error as { name?: string })?.name === "AbortError") return "cancelled";
    }
  }
  await tools.copy(url);
  return "copied";
}

export function browserInviteTools(): InviteTools {
  return {
    share: typeof navigator.share === "function" ? (data) => navigator.share(data) : undefined,
    copy: (text) => navigator.clipboard.writeText(text),
    touch: matchMedia("(pointer: coarse)").matches,
  };
}
