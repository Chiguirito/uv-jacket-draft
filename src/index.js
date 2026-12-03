// Receives the survey from /opinion and stores it in the D1 database bound as DB.
// Everything else is a static file from public/, served by Cloudflare before this script runs.
// No IP address or browser details are stored. An email is stored only with the consent box ticked.

const CONSENT_VERSION = "2026-12-03"; // change when the consent wording in opinion.html changes

const CHOICES = {
  size: ["S", "M", "L"],
  colour: ["oliva", "arena", "salvia", "gris-claro"],
  used: ["none", "few", "many"],
  fit: ["small", "right", "large"],
  feel: ["cool", "ok", "warm"],
  shape: ["love", "like", "ok", "dislike"],
  price: ["low", "fair", "high", "gift"],
  recommend: ["1", "2", "3", "4", "5"],
};
const WHERE = ["city", "driving", "sport", "travel", "treatment"];
const SOCIAL = ["instagram", "tiktok", "facebook", "youtube", "whatsapp"];
// Columns added after the first version. An older table gets them on the first post that needs them.
const ADDED = ["shape TEXT", "price TEXT", "social TEXT"];
const MAX_BODY = 20000;
const MAX_TEXT = 1500;

const TABLE = `CREATE TABLE IF NOT EXISTS opinions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  created_at TEXT NOT NULL,
  size TEXT, colour TEXT, used TEXT, fit TEXT, feel TEXT,
  where_used TEXT, recommend INTEGER, likes TEXT, change TEXT,
  email TEXT, consent INTEGER NOT NULL DEFAULT 0, consent_version TEXT,
  shape TEXT, price TEXT, social TEXT
)`;

const redirect = (path) => new Response(null, { status: 303, headers: { Location: path } });

const message = (status, text) =>
  new Response(
    `<!doctype html><html lang="es"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">` +
      `<meta name="robots" content="noindex"><title>Nosadia</title><link rel="stylesheet" href="/style.css">` +
      `<main class="wrap stack"><p class="lead">${text}</p><p><a href="/opinion#encuesta">Volver a las preguntas</a></p></main></html>`,
    {
      status,
      headers: {
        "Content-Type": "text/html; charset=utf-8",
        "Content-Security-Policy": "default-src 'none'; style-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'",
        "X-Robots-Tag": "noindex, nofollow, noarchive",
        "X-Content-Type-Options": "nosniff",
        "Cache-Control": "no-store",
      },
    },
  );

const pick = (form, name) => {
  const v = form.get(name);
  return typeof v === "string" && CHOICES[name].includes(v) ? v : null;
};

const text = (form, name) => {
  const v = form.get(name);
  if (typeof v !== "string") return null;
  const t = v.replace(/\r\n/g, "\n").trim().slice(0, MAX_TEXT);
  return t || null;
};

const email = (form) => {
  const v = form.get("email");
  if (typeof v !== "string") return null;
  const e = v.trim().toLowerCase();
  return e.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(e) ? e : null;
};

async function saveOpinion(request, env) {
  const origin = request.headers.get("Origin");
  if (origin && new URL(origin).host !== new URL(request.url).host) return message(403, "No pudimos recibir tu respuesta desde esta página.");
  const type = request.headers.get("Content-Type") || "";
  if (!type.startsWith("application/x-www-form-urlencoded") && !type.startsWith("multipart/form-data")) return message(415, "No pudimos leer tu respuesta.");
  const raw = await request.arrayBuffer();
  if (raw.byteLength > MAX_BODY) return message(413, "Tu respuesta es muy larga. Acórtala un poco y vuelve a enviarla.");

  let form;
  try {
    form = await new Response(raw, { headers: { "Content-Type": type } }).formData();
  } catch {
    return message(400, "No pudimos leer tu respuesta.");
  }

  // Bots fill the hidden field. They get the normal thank-you page and nothing is stored.
  if (form.get("website")) return redirect("/gracias");

  const consent = form.get("optin") === "yes";
  const address = consent ? email(form) : null;
  const where = form.getAll("where").filter((v) => WHERE.includes(v));
  const social = form.getAll("social").filter((v) => SOCIAL.includes(v));
  const row = {
    size: pick(form, "size"),
    colour: pick(form, "colour"),
    used: pick(form, "used"),
    fit: pick(form, "fit"),
    feel: pick(form, "feel"),
    where_used: where.length ? [...new Set(where)].join(",") : null,
    recommend: pick(form, "recommend") ? Number(pick(form, "recommend")) : null,
    likes: text(form, "likes"),
    change: text(form, "change"),
    email: address,
    shape: pick(form, "shape"),
    price: pick(form, "price"),
    social: social.length ? [...new Set(social)].join(",") : null,
  };
  if (Object.values(row).every((v) => v === null)) return redirect("/opinion#encuesta");

  const insert = () =>
    env.DB.batch([
      env.DB.prepare(TABLE),
      env.DB.prepare(
        `INSERT INTO opinions (created_at, size, colour, used, fit, feel, where_used, recommend, likes, change, email, consent, consent_version, shape, price, social)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      ).bind(
        new Date().toISOString(), row.size, row.colour, row.used, row.fit, row.feel, row.where_used, row.recommend,
        row.likes, row.change, row.email, address ? 1 : 0, address ? CONSENT_VERSION : null, row.shape, row.price, row.social,
      ),
    ]);
  try {
    try {
      await insert();
    } catch {
      // Most likely a table from before the newer columns: add what is missing, then try once more.
      for (const column of ADDED) {
        try {
          await env.DB.prepare(`ALTER TABLE opinions ADD COLUMN ${column}`).run();
        } catch {}
      }
      await insert();
    }
  } catch (err) {
    console.error("opinion not saved:", err && err.message);
    return message(500, "No pudimos guardar tu respuesta. Inténtalo de nuevo en un momento.");
  }
  return redirect(address ? "/gracias-descuento" : "/gracias");
}

export default {
  async fetch(request, env) {
    const { pathname } = new URL(request.url);
    if (pathname === "/api/opinion") {
      if (request.method !== "POST") return new Response(null, { status: 405, headers: { Allow: "POST" } });
      return saveOpinion(request, env);
    }
    return env.ASSETS.fetch(request);
  },
};
