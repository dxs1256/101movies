interface AppInfoEnv {
  VOD_SITES_JSON?: string;
}

function countConfiguredSources(raw: string | undefined): number {
  if (typeof raw !== "string") return 0;
  const trimmed = raw.trim();
  if (!trimmed) return 0;
  try {
    const parsed = JSON.parse(trimmed);
    return Array.isArray(parsed) ? parsed.length : 0;
  } catch {
    return 0;
  }
}

export const onRequestGet: PagesFunction<AppInfoEnv> = async ({ env }) => {
  const sourceCount = countConfiguredSources(env.VOD_SITES_JSON);
  return new Response(JSON.stringify({ sourceCount }), {
    status: 200,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "public, max-age=3600, s-maxage=3600",
    },
  });
};
