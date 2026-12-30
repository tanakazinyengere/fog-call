/** A websocket that comes back on its own after a locked screen or a dropped signal. */
export function connect(query: Record<string, string>, onMessage: (data: any) => void, onState: (open: boolean, reason: string) => void) {
  let socket: WebSocket;
  let stopped = false;
  let retry = 500;
  const open = () => {
    const url = new URL("/ws", location.href);
    url.protocol = url.protocol === "https:" ? "wss:" : "ws:";
    url.search = new URLSearchParams(query).toString();
    socket = new WebSocket(url);
    socket.onopen = () => {
      retry = 500;
      onState(true, "");
    };
    socket.onmessage = (e) => {
      try {
        onMessage(JSON.parse(e.data));
      } catch {
        /* ignore anything that is not ours */
      }
    };
    socket.onclose = (e) => {
      onState(false, e.reason);
      if (!stopped && e.reason !== "replaced" && e.reason !== "room full") setTimeout(open, (retry = Math.min(retry * 2, 5000)));
    };
  };
  open();
  return {
    send: (data: unknown) => socket.readyState === WebSocket.OPEN && socket.send(JSON.stringify(data)),
    close: () => {
      stopped = true;
      socket.close();
    },
  };
}

/** A random id that stays on this device, so a reconnect gets the same seat. No names, emails or tracking. */
export function deviceKey(store: Storage, name: string) {
  let key = store.getItem(name);
  if (!key) {
    key = Array.from(crypto.getRandomValues(new Uint8Array(12)), (b) => b.toString(16).padStart(2, "0")).join("");
    store.setItem(name, key);
  }
  return key;
}
