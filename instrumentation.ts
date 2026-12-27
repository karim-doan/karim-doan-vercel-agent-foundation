export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  const { getWorld } = await import("workflow/runtime");
  // Vercel redelivers interrupted runs itself; the local world only does so
  // once it is started, which nothing else does after a server restart.
  const world = await getWorld();
  await world.start?.();
}
