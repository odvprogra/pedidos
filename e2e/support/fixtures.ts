import { BrowserContext, Page, test as base } from '@playwright/test';
import { Account, closeApis } from './seed';
import { logIn } from './ui';

interface Fixtures {
  signedIn: (account: Account) => Promise<Page>;
  apisClosed: void;
}

export const test = base.extend<Fixtures>({
  signedIn: async ({ browser }, use) => {
    const contexts: BrowserContext[] = [];
    await use(async (account) => {
      const context = await browser.newContext();
      contexts.push(context);
      const page = await context.newPage();
      await logIn(page, account);
      return page;
    });
    await Promise.all(contexts.map((context) => context.close()));
  },
  apisClosed: [
    async ({}, use) => {
      await use();
      await closeApis();
    },
    { auto: true },
  ],
});

export { expect } from '@playwright/test';
