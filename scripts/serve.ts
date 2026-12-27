import { serve } from '@hono/node-server';
import { serveStatic } from '@hono/node-server/serve-static';
import { Hono } from 'hono';
import { app } from '../src/app.tsx';
const site = new Hono();
site.use('*', serveStatic({ root: './public' }));
site.route('/', app);
site.notFound(c => app.fetch(c.req.raw));
serve({ fetch: site.fetch, port: Number(process.env.PORT ?? 3000) }, i => console.log('http://localhost:' + i.port));
