import { mkdir, readFile, unlink, writeFile } from "node:fs/promises";
import path from "node:path";
import { appConfig } from "./config";

// Local-disk storage behind a tiny interface. On a serverless host (e.g. Vercel) the disk is
// not persistent: swap this file for S3/R2/Vercel Blob without touching the rest of the app.
const root = () => path.resolve(appConfig.uploadDir);

function safePath(key: string) {
  const full = path.resolve(root(), key);
  if (!full.startsWith(root() + path.sep)) throw new Error("Invalid storage key");
  return full;
}

export const storage = {
  async put(key: string, data: Buffer) {
    await mkdir(root(), { recursive: true });
    await writeFile(safePath(key), data);
  },
  async get(key: string) {
    return readFile(safePath(key));
  },
  async remove(key: string) {
    await unlink(safePath(key)).catch(() => undefined);
  },
};
