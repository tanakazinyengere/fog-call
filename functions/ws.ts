/** Cloudflare Pages: hands /ws to the relay Worker (service binding RELAY). */
export const onRequest = (context: { request: Request; env: { RELAY: { fetch(r: Request): Promise<Response> } } }) =>
  context.env.RELAY.fetch(context.request);
