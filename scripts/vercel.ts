import { getRequestListener } from '@hono/node-server';
import { app } from '../src/app.tsx';
export default getRequestListener(app.fetch);
