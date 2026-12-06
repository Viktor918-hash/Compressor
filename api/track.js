import { getSupabaseAdmin } from "./_lib/supabaseAdmin.js";
import { ROUTE_PATHS } from "../src/routes.config.js";

// round 48: анонімна статистика інструментів — POST { tool, event } →
// +1 до лічильника (день, інструмент, подія) у Supabase (tool_usage).
// Нічого про людину не зберігається: ні IP, ні cookie, ні ідентифікатора.
// tool і event перевіряються за білими списками, тож у базу не потрапить
// довільний рядок. Відповідь завжди 204 — статистика ніколи не ламає сайт.

export const USAGE_EVENTS = ["start", "done", "error", "limit"];
const KNOWN_SLUGS = new Set(ROUTE_PATHS.map((r) => r.slug));

export function isValidUsage(tool, event) {
  return typeof tool === "string" && KNOWN_SLUGS.has(tool) && USAGE_EVENTS.includes(event);
}

function parseBody(req) {
  const b = req.body;
  if (b && typeof b === "object" && !Buffer.isBuffer(b)) return b;
  try {
    return JSON.parse(Buffer.isBuffer(b) ? b.toString("utf8") : String(b || ""));
  } catch {
    return {};
  }
}

export default async function handler(req, res) {
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    res.status(405).end();
    return;
  }
  const { tool, event } = parseBody(req);
  if (isValidUsage(tool, event)) {
    const supabase = getSupabaseAdmin();
    if (supabase) {
      try {
        const { error } = await supabase.rpc("increment_tool_usage", { p_tool: tool, p_event: event });
        if (error) console.error("increment_tool_usage error:", error.message);
      } catch (err) {
        console.error("increment_tool_usage threw:", err?.message);
      }
    }
  }
  res.status(204).end();
}
