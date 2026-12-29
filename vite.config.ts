import type { IncomingMessage, ServerResponse } from 'node:http';
import { defineConfig } from 'vitest/config';

function addSlash(request: IncomingMessage, response: ServerResponse, next: () => void): void {
  const [path, query] = (request.url ?? '').split('?');
  if (path !== '/gallery') return next();
  response.writeHead(302, { Location: `/gallery/${query ? `?${query}` : ''}` }).end();
}

export default defineConfig({
  base: './',
  build: {
    target: 'es2023',
    chunkSizeWarningLimit: 1500,
    rolldownOptions: { input: { main: 'index.html', gallery: 'gallery/index.html' } },
  },
  plugins: [
    {
      // Lets /gallery work without its last slash.
      name: 'gallery-address',
      configureServer: (server) => void server.middlewares.use(addSlash),
      configurePreviewServer: (server) => void server.middlewares.use(addSlash),
    },
  ],
  server: { port: 5173 },
  test: { include: ['tests/**/*.test.ts'], environment: 'node' },
});
