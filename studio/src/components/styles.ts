// Plain module: shared by server and client components.
export const btn = {
  primary: "inline-flex h-9 items-center justify-center gap-2 rounded-lg bg-accent px-3.5 text-sm font-semibold text-on-accent hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:brightness-100",
  ghost: "inline-flex h-9 items-center justify-center gap-2 rounded-lg border border-line2 px-3.5 text-sm hover:bg-raised disabled:opacity-50",
  danger: "inline-flex h-9 items-center justify-center gap-2 rounded-lg border border-bad/40 px-3.5 text-sm text-bad hover:bg-bad-soft disabled:opacity-50",
};
export const input = "w-full rounded-lg border border-line2 bg-sunken px-3 py-2 text-sm placeholder:text-faint focus:border-accent focus:outline-none";
