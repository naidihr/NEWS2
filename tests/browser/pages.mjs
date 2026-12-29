// Serves the built demos without a web server, so the tests need no ports.
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../../demos/', import.meta.url));
export const frameworks = {
  react: root + 'react/dist/',
  angular: root + 'angular/dist/browser/',
};

export async function openDemo(page, framework) {
  const folder = frameworks[framework];
  await page.route('**/*', (route) => {
    const path = folder + (new URL(route.request().url()).pathname.slice(1) || 'index.html');
    return existsSync(path) ? route.fulfill({ path }) : route.fulfill({ status: 404, body: '' });
  });
  await page.goto('http://demo.test/');
  await page.waitForSelector('.news2-lines circle');
}
