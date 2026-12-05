import { createApp } from '../server/app.js';

const app = createApp({ serveFrontend: false });
const routeParam = '__sai_api_path';

export default function handleApi(request, response) {
  const url = new URL(request.url, 'http://localhost');
  if (url.pathname === '/api/index') {
    const path = url.searchParams.get(routeParam) ?? '';
    url.pathname = path ? '/api/' + path : '/api';
  }
  url.searchParams.delete(routeParam);
  request.url = url.pathname + url.search;
  return app(request, response);
}
