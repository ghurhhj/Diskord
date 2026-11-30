import express from 'express';
import fs from 'fs';
import path from 'path';
import roomsHandler from './api/rooms';
import validateWordHandler from './api/validate-word';

const PORT = Number(process.env.PORT) || 3000;
const isProd = process.env.NODE_ENV === 'production';

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '2mb' }));
  app.use(express.text({ type: ['text/plain', 'application/octet-stream'], limit: '2mb' }));

  // Mount Vercel-compatible serverless handlers
  app.all('/api/rooms', (req, res) => {
    Promise.resolve(roomsHandler(req as any, res as any)).catch((err) => {
      console.error('roomsHandler error:', err);
      if (!res.headersSent) res.status(200).json({ ok: false, error: '서버 오류가 발생했습니다.' });
    });
  });

  app.all('/api/validate-word', (req, res) => {
    Promise.resolve(validateWordHandler(req as any, res as any)).catch((err) => {
      console.error('validateWordHandler error:', err);
      if (!res.headersSent) res.status(200).json({ ok: false, error: '단어 검증 오류가 발생했습니다.' });
    });
  });

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.get('*', (_req, res) => {
        res.sendFile(path.join(distDir, 'index.html'));
      });
    }
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Diskord server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
