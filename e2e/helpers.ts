import type { BrowserContext, Page } from "@playwright/test";
import { expect } from "@playwright/test";
import type { Client } from "../tests/api/client";

/** Start a browser context already signed in as an API client's user (skips the sign-in screen). */
export async function signInAs(context: BrowserContext, baseURL: string, client: Client) {
  const { hostname } = new URL(baseURL);
  await context.addCookies([{ name: "sms_session", value: client.sessionCookie(), domain: hostname, path: "/", httpOnly: true, sameSite: "Lax" }]);
}

/** Sign in through the real sign-in screen. */
export async function signInWithForm(page: Page, email: string, password: string) {
  await page.goto("/login");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: "Sign in" }).click();
}

/** A minimal real PDF for upload tests. */
export const pdf = (label: string) => ({ name: `${label}.pdf`, mimeType: "application/pdf", buffer: Buffer.from(`%PDF-1.4\n% ${label}\n%%EOF\n`, "latin1") });

export { expect };
