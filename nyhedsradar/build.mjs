import { mkdir, readFile, writeFile } from 'node:fs/promises';

const [worker, page, photo, classifier] = await Promise.all([
  readFile('worker.mjs', 'utf8'),
  readFile('index.html', 'utf8'),
  readFile('coast.jpg', 'base64'),
  readFile('classify.mjs', 'utf8'),
]);
await mkdir('dist/server', { recursive: true });
const routing = `
export default {
  fetch(request, env) {
    const { pathname } = new URL(request.url);
    if (pathname === '/api/news') return news(env?.DB);
    if (pathname === '/classify.mjs') return new Response(${JSON.stringify(classifier)}, {
      headers: { 'content-type': 'text/javascript; charset=utf-8' },
    });
    if (pathname === '/coast.jpg') {
      return new Response(Uint8Array.from(atob(${JSON.stringify(photo)}), c => c.charCodeAt(0)), {
        headers: { 'content-type': 'image/jpeg', 'cache-control': 'public, max-age=86400' },
      });
    }
    if (pathname === '/') return new Response(${JSON.stringify(page)}, {
      headers: { 'content-type': 'text/html; charset=utf-8' },
    });
    return new Response('Siden blev ikke fundet', { status: 404 });
  },
};
`;
await writeFile('dist/server/index.js', worker + routing);
