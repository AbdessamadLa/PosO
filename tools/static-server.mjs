import { createReadStream } from 'node:fs';
import { stat } from 'node:fs/promises';
import { createServer } from 'node:http';
import path from 'node:path';

const port = Number(process.argv[2] ?? '4300');
const root = path.resolve(process.argv[3] ?? '.');

const contentTypes = new Map([
  ['.css', 'text/css; charset=utf-8'],
  ['.html', 'text/html; charset=utf-8'],
  ['.ico', 'image/x-icon'],
  ['.js', 'text/javascript; charset=utf-8'],
  ['.json', 'application/json; charset=utf-8'],
  ['.map', 'application/json; charset=utf-8'],
  ['.png', 'image/png'],
  ['.svg', 'image/svg+xml'],
  ['.woff', 'font/woff'],
  ['.woff2', 'font/woff2'],
]);

async function fileExists(candidate) {
  try {
    return (await stat(candidate)).isFile();
  } catch {
    return false;
  }
}

const server = createServer(async (request, response) => {
  const url = new URL(request.url ?? '/', `http://127.0.0.1:${port}`);
  const decodedPath = decodeURIComponent(url.pathname);
  const relativePath =
    decodedPath === '/' ? 'index.html' : decodedPath.replace(/^\/+/, '');
  const candidate = path.resolve(root, relativePath);

  if (!candidate.startsWith(root + path.sep) && candidate !== root) {
    response.writeHead(403).end('Forbidden');
    return;
  }

  const file = (await fileExists(candidate))
    ? candidate
    : path.join(root, 'index.html');
  const extension = path.extname(file).toLowerCase();

  response.writeHead(200, {
    'cache-control': 'no-store',
    'content-type': contentTypes.get(extension) ?? 'application/octet-stream',
  });
  createReadStream(file).pipe(response);
});

server.listen(port, '127.0.0.1', () => {
  console.log(
    `Static server listening on http://127.0.0.1:${port} (root: ${root})`,
  );
});
