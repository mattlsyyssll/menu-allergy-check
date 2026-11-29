// OR38: blocks every request that is not to the local preview server, and records what was tried. A test fails if the page tried anything.
import type { Page } from '@playwright/test';

export async function blockNetwork(page: Page): Promise<string[]> {
  const tried: string[] = [];
  await page.route('**/*', (route) => {
    const u = new URL(route.request().url());
    if (u.hostname === '127.0.0.1' || u.hostname === 'localhost' || u.protocol === 'data:' || u.protocol === 'blob:') return route.continue();
    tried.push(`${route.request().method()} ${u.hostname}`);
    return route.abort();
  });
  return tried;
}
