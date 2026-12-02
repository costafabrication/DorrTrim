// Shared job file for the 1663 Wooded Acres window trim designer.
// Stores each opening and the shop setup in Netlify Blobs.
import { getStore } from "@netlify/blobs";

const ID = /^[0-9]{3}$/;
const json = (body, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json", "cache-control": "no-store" },
  });

async function readBody(req) {
  const text = await req.text();
  if (text.length > 50000) return null;
  try {
    const v = JSON.parse(text);
    return v && typeof v === "object" && !Array.isArray(v) ? v : null;
  } catch {
    return null;
  }
}

export default async (req) => {
  const team = process.env.TEAM_CODE;
  if (!team) return json({ error: "TEAM_CODE is not set in the Netlify site's environment variables." }, 500);
  if (req.headers.get("x-team-code") !== team) return json({ error: "Wrong team code" }, 401);

  const store = getStore({ name: "wooded-acres-trim", consistency: "strong" });
  const parts = new URL(req.url).pathname.replace(/^\/api\/?/, "").split("/").filter(Boolean);

  // Everything the page needs in one call
  if (req.method === "GET" && parts[0] === "data") {
    const { blobs } = await store.list({ prefix: "openings/" });
    const openings = {};
    await Promise.all(
      blobs.map(async (b) => {
        const v = await store.get(b.key, { type: "json" });
        if (v) openings[b.key.slice("openings/".length)] = v;
      })
    );
    const setup = await store.get("setup", { type: "json" });
    return json({ openings, setup: setup || null, time: Date.now() });
  }

  // Save one opening
  if (req.method === "PUT" && parts[0] === "openings" && ID.test(parts[1] || "")) {
    const body = await readBody(req);
    if (!body) return json({ error: "Bad opening record" }, 400);
    body.savedAt = Date.now();
    await store.setJSON("openings/" + parts[1], body);
    return json({ ok: true });
  }

  // Save shop setup (optionally locked behind ADMIN_CODE)
  if (req.method === "PUT" && parts[0] === "setup") {
    const admin = process.env.ADMIN_CODE;
    if (admin && req.headers.get("x-admin-code") !== admin) return json({ error: "Admin code required" }, 403);
    const body = await readBody(req);
    if (!body) return json({ error: "Bad setup" }, 400);
    await store.setJSON("setup", body);
    return json({ ok: true });
  }

  return json({ error: "Not found" }, 404);
};

export const config = { path: "/api/*" };
