import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import { cookies } from "next/headers";
import "./globals.css";
import { Rail } from "@/components/rail";
import { ThemeToggle } from "@/components/theme-toggle";
import { repoState } from "@/lib/git";
import { listBuilds } from "@/lib/store";
import { THEME_COOKIE, readTheme } from "@/lib/theme";

const geist = Geist({ variable: "--font-geist", subsets: ["latin"] });
const mono = Geist_Mono({ variable: "--font-geist-mono", subsets: ["latin"] });

export const metadata: Metadata = { title: { default: "Dev Studio", template: "%s · Dev Studio" } };
export const dynamic = "force-dynamic";

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const theme = readTheme((await cookies()).get(THEME_COOKIE)?.value);
  const repo = await repoState().catch(() => null);
  const review = listBuilds().filter((b) => b.status === "review").length;
  return (
    <html lang="en" data-theme={theme} className={`${geist.variable} ${mono.variable}`}>
      <body className="font-sans text-sm leading-normal antialiased">
        <div className="flex min-h-screen flex-col md:flex-row">
          <aside className="border-line bg-rail max-md:border-b md:w-[232px] md:shrink-0 md:border-r"><Rail review={review} /></aside>
          <div className="min-w-0 flex-1">
            <div className="flex h-[52px] flex-wrap items-center gap-3 border-b border-line px-7">
              {repo && <span className="flex items-center gap-1.5 rounded-md border border-line px-2 py-0.5 font-mono text-xs text-muted"><span aria-hidden>⎇</span>{repo.branch} · {repo.sha}</span>}
              {repo && repo.dirty > 0 && <span className="text-xs text-warn">{repo.dirty} uncommitted change{repo.dirty > 1 ? "s" : ""} in the main checkout</span>}
              <div className="ml-auto flex items-center gap-2.5">
                <span className="rounded-md bg-warn-soft px-2 py-1 text-xs font-semibold text-warn">● Local only · 127.0.0.1:4100</span>
                <ThemeToggle initial={theme} />
              </div>
            </div>
            {children}
          </div>
        </div>
      </body>
    </html>
  );
}
