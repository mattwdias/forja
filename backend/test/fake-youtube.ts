// Entra com --import antes do servidor: o YouTube dos testes, sem rede.
const real = globalThis.fetch, xml = (id: string) => `<entry><yt:videoId>${id}</yt:videoId><title>Título do canal</title><author><name>Canal A</name></author><published>2026-12-01T10:00:00+00:00</published></entry>`;
globalThis.fetch = (async (input: string | URL | Request, options?: RequestInit) => {
  const address = decodeURIComponent(String(input instanceof Request ? input.url : input));
  if (!address.startsWith('https://www.youtube.com/')) return real(input, options);
  if (address.includes('/feeds/')) return address.includes('UUSH') || address.includes('UULV') ? new Response('', { status: 404 }) : new Response(xml('solto000001'));
  if (address.includes('sumiu000000')) return new Response('', { status: 400 });
  if (address.includes('calado00000')) return new Response('', { status: 429 });
  return Response.json({ title: 'Como estudar melhor', author_name: 'Canal Qualquer' });
}) as typeof fetch;
