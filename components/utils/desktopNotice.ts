// A notice from the computer itself, for when Orbit is in a background tab (Settings → Study → Notices outside Orbit).
// The browser asks the user first, once. Free and local: nothing is sent anywhere.

/** Can this browser show them, and may Orbit? Phones' browsers mostly can't without a service worker. */
export const desktopAllowed = () => typeof Notification !== "undefined" && Notification.permission === "granted";

/** Asks the browser for permission: must run inside a click. */
export async function askDesktop(): Promise<"granted" | "denied" | "unsupported"> {
  if (typeof Notification === "undefined") return "unsupported";
  const p = Notification.permission === "default" ? await Notification.requestPermission() : Notification.permission;
  return p === "granted" ? "granted" : "denied";
}

/** Shows one (it replaces the one before). A click brings this tab to the front and runs `onClick`.
 *  False = it couldn't be shown. Orbit plays its own sound, so the computer's is off. */
export function desktopNotice(text: string, onClick?: () => void): boolean {
  if (!desktopAllowed()) return false;
  try {
    const n = new Notification("Orbit", { body: text.replaceAll("**", ""), tag: "orbit", silent: true });
    n.onclick = () => {
      onClick?.(); // first, so it can clear what the tab would show on coming back
      window.focus();
      n.close();
    };
    return true;
  } catch {
    return false;
  }
}
