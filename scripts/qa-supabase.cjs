// A pretend Supabase for browser checks: real Postgres (PGlite, no Docker) running every file in supabase/, behind the
// REST and auth addresses the pages use. Each request runs as its signed-in user, so row level security, function rights
// and the phone code (aal2) are the real rules. Accounts and data are whatever the check puts in.
const path = require("path"), fs = require("fs"), crypto = require("crypto");
const select = require("./pgrst-select.cjs");
const ROOT = path.join(__dirname, "..");
const DEPS = path.join(process.env.LOCALAPPDATA, "csc-reviewer/qa-deps/node_modules/@electric-sql/pglite");
const CORS = { "access-control-allow-origin": "*", "access-control-allow-headers": "*", "access-control-allow-methods": "*", "access-control-expose-headers": "*" };
const CHILDREN = { attempt_answers: ["attempt_id", "position"] };
const text = (value) => `'${String(value).replace(/'/g, "''")}'`;
const name = (value) => { if (!/^\w+$/.test(value)) throw new Error(`odd name ${value}`); return `"${value}"`; };
const b64 = (value) => Buffer.from(typeof value === "string" ? value : JSON.stringify(value)).toString("base64url");

// What an authenticator app shows for a key at a moment (RFC 6238).
function phone(key, at = Date.now()) {
  const bits = [...key].map((letter) => "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567".indexOf(letter).toString(2).padStart(5, "0")).join("");
  const time = Buffer.alloc(8);
  time.writeBigUInt64BE(BigInt(Math.floor(at / 30000)));
  const sum = crypto.createHmac("sha1", Buffer.from(bits.match(/.{8}/g).map((byte) => parseInt(byte, 2)))).update(time).digest();
  return String((sum.readUInt32BE(sum[19] & 15) & 0x7fffffff) % 1e6).padStart(6, "0");
}

// An empty database with every migration, in the order scripts/check-sql.mjs runs them.
async function database() {
  const { PGlite } = require(DEPS);
  const { pgcrypto } = await import(`file:///${path.join(DEPS, "dist/contrib/pgcrypto.js").replace(/\\/g, "/")}`);
  const db = new PGlite({ extensions: { pgcrypto } });
  await db.exec(fs.readFileSync(path.join(ROOT, "scripts/data/supabase-stub.sql"), "utf8"));
  const list = JSON.parse(fs.readFileSync(path.join(ROOT, "scripts/check-sql.mjs"), "utf8").match(/const MIGRATIONS = (\[[^\]]*\])/)[1]);
  for (const file of list) await db.exec(fs.readFileSync(path.join(ROOT, `supabase/${file}.sql`), "utf8"));
  return db;
}

async function start() {
  const db = await database();
  // google: the account picked on Google's page. code: always taken, beside what phone() shows for the key. log: every request. refused: every 4xx/5xx. down(at, method): no
  // connection. expired: the server no longer takes the session.
  const fake = { db, google: null, googleFails: "", code: "246810", factors: [], sessions: {}, codes: {}, challenges: {}, log: [], refused: [], down: null, expired: false };
  const rows = async (sql, values) => (await db.query(sql, values)).rows;
  fake.rows = rows;

  const account = async (id) => {
    const [user] = await rows("select * from auth.users where id = $1", [id]);
    return user && { id, aud: "authenticated", role: "authenticated", email: user.email, is_anonymous: user.is_anonymous, created_at: user.created_at, last_sign_in_at: user.last_sign_in_at, app_metadata: user.raw_app_meta_data || {}, user_metadata: user.raw_user_meta_data || {}, identities: [], factors: fake.factors.filter((factor) => factor.user === id).map(({ secret, user: owner, ...factor }) => factor) };
  };
  fake.session = async (id, aal = "aal1") => {
    const user = await account(id), refresh = crypto.randomUUID(), at = Math.floor(Date.now() / 1000);
    fake.sessions[refresh] = { id, aal };
    const token = `${b64({ alg: "HS256", typ: "JWT" })}.${b64({ sub: id, role: "authenticated", aal, amr: [], session_id: refresh, email: user.email, is_anonymous: user.is_anonymous, user_metadata: user.user_metadata, exp: at + 3600 })}.${b64("x")}`;
    return { access_token: token, token_type: "bearer", expires_in: 3600, expires_at: at + 3600, refresh_token: refresh, user };
  };

  async function auth(route, address, method, body, claims) {
    const reply = (status, value) => answer(route, status, value);
    const no = (status, error_code, msg) => reply(status, { code: status, error_code, msg });
    const at = address.pathname.replace("/auth/v1/", "");
    if (at === "authorize") {
      const back = address.searchParams.get("redirect_to"), challenge = address.searchParams.get("code_challenge");
      if (fake.googleFails) return route.fulfill({ status: 302, headers: { location: `${back}?${fake.googleFails}#${fake.googleFails}` } });
      const code = crypto.randomUUID();
      fake.codes[code] = { id: fake.google, challenge };
      await rows("update auth.users set last_sign_in_at = now() where id = $1", [fake.google]);
      if (challenge) return route.fulfill({ status: 302, headers: { location: `${back}?code=${code}` } });
      const made = await fake.session(fake.google);
      return route.fulfill({ status: 302, headers: { location: `${back}#access_token=${made.access_token}&expires_in=3600&expires_at=${made.expires_at}&refresh_token=${made.refresh_token}&token_type=bearer` } });
    }
    if (at === "token") {
      if (address.searchParams.get("grant_type") === "pkce") {
        const code = fake.codes[body.auth_code];
        delete fake.codes[body.auth_code];
        const good = code && crypto.createHash("sha256").update(body.code_verifier || "").digest("base64url") === code.challenge;
        return good ? reply(200, await fake.session(code.id)) : no(400, "bad_code_verifier", "code challenge does not match");
      }
      const old = fake.sessions[body.refresh_token];
      return old ? reply(200, await fake.session(old.id, old.aal)) : no(400, "refresh_token_not_found", "Invalid Refresh Token");
    }
    const me = claims.sub && fake.sessions[claims.session_id] && await account(claims.sub);
    if (!me) return no(403, "session_not_found", "Session from session_id claim in JWT does not exist");
    if (at === "logout") { delete fake.sessions[claims.session_id]; return route.fulfill({ status: 204, headers: CORS }); }
    if (at === "user") {
      if (method === "PUT") await rows("update auth.users set raw_user_meta_data = coalesce(raw_user_meta_data, '{}') || $2::jsonb where id = $1", [me.id, JSON.stringify(body.data || {})]);
      return reply(200, await account(me.id));
    }
    const mine = fake.factors.filter((factor) => factor.user === me.id);
    if (at === "factors") {
      if (mine.some((factor) => factor.status === "verified") && claims.aal !== "aal2") return no(403, "insufficient_aal", "AAL2 required to enroll a new factor");
      if (mine.some((factor) => factor.friendly_name === body.friendly_name)) return no(422, "mfa_factor_name_conflict", "A factor with the friendly name already exists");
      const factor = { id: crypto.randomUUID(), user: me.id, factor_type: "totp", friendly_name: body.friendly_name, status: "unverified", secret: Array.from({ length: 32 }, () => "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567"[crypto.randomInt(32)]).join(""), created_at: new Date().toISOString() };
      fake.factors.push(factor);
      const squares = Array.from({ length: 29 * 29 }, (_, index) => crypto.createHash("md5").update(`${index}`).digest()[0] > 127 ? `<rect x="${index % 29}" y="${Math.floor(index / 29)}" width="1" height="1"/>` : "").join("");
      return reply(200, { id: factor.id, type: "totp", friendly_name: factor.friendly_name, totp: { qr_code: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 29 29" fill="#000">${squares}</svg>`, secret: factor.secret, uri: `otpauth://totp/${encodeURIComponent(body.issuer)}:${me.email}?secret=${factor.secret}` } });
    }
    const [, id, verb] = /^factors\/([\w-]+)(?:\/(\w+))?$/.exec(at) || [];
    const factor = mine.find((item) => item.id === id);
    if (!factor) return no(404, "mfa_factor_not_found", "Factor not found");
    if (method === "DELETE") {
      if (factor.status === "verified" && claims.aal !== "aal2") return no(422, "insufficient_aal", "AAL2 required to unenroll verified factor");
      fake.factors = fake.factors.filter((item) => item !== factor);
      return reply(200, { id });
    }
    if (verb === "challenge") {
      const challenge = crypto.randomUUID();
      fake.challenges[challenge] = id;
      return reply(200, { id: challenge, type: "totp", expires_at: Math.floor(Date.now() / 1000) + 300 });
    }
    if (fake.challenges[body.challenge_id] !== id) return no(422, "mfa_challenge_expired", "MFA challenge has expired, verify against another challenge or create a new challenge.");
    if (body.code !== fake.code && ![-30000, 0, 30000].some((off) => body.code === phone(factor.secret, Date.now() + off))) return no(422, "mfa_verification_failed", "Invalid TOTP code entered");
    factor.status = "verified";
    // As the real one does: a good code ends every session of this account that has none.
    for (const [key, session] of Object.entries(fake.sessions)) if (session.id === me.id && session.aal === "aal1") delete fake.sessions[key];
    return reply(200, await fake.session(me.id, "aal2"));
  }

  const answer = (route, status, value, headers = {}) => route.fulfill({ status, headers: { ...CORS, "content-type": "application/json", ...headers }, body: value === undefined ? "" : JSON.stringify(value) });

  function where(params) {
    const parts = [];
    for (const [column, raw] of params) {
      if (["select", "order", "limit", "offset", "on_conflict", "columns"].includes(column)) continue;
      const [, op, value] = /^(\w+)\.([\s\S]*)$/.exec(raw);
      const left = `t.${name(column)}`;
      if (op === "in") parts.push(`${left} in (${value.slice(1, -1).split(",").map((item) => text(item.replace(/^"|"$/g, ""))).join(",") || "null"})`);
      else if (op === "is") parts.push(`${left} is ${{ null: "null", true: "true", false: "false" }[value]}`);
      else parts.push(`${left} ${{ eq: "=", neq: "<>", gt: ">", gte: ">=", lt: "<", lte: "<=" }[op]} ${text(value)}`);
    }
    return parts.length ? `where ${parts.join(" and ")}` : "";
  }

  async function rest(tx, address, method, body, headers) {
    const at = address.pathname.replace("/rest/v1/", ""), params = address.searchParams;
    if (at.startsWith("rpc/")) {
      const [fn] = (await tx.query("select p.proargnames as names, p.prorettype::regtype::text as gives, (select array_agg(t::regtype::text) from unnest(p.proargtypes::oid[]) t) as types from pg_proc p where p.oid = to_regproc($1)", [`public.${at.slice(4)}`])).rows;
      if (!fn) return { status: 404, value: { code: "PGRST202", message: `Could not find the function ${at}` } };
      const given = (fn.names || []).map((key, index) => [key, fn.types[index]]).filter(([key]) => key in body).map(([key, type]) => `${name(key)} => ${body[key] === null ? "null" : type.endsWith("[]") ? `array(select jsonb_array_elements_text(${text(JSON.stringify(body[key]))}::jsonb))::${type}` : `${text(typeof body[key] === "object" ? JSON.stringify(body[key]) : body[key])}::${type}`}`);
      const [row] = (await tx.query(`select to_jsonb(public.${name(at.slice(4))}(${given.join(", ")})) as value`)).rows;
      return fn.gives === "void" ? { status: 204 } : { status: 200, value: row.value };
    }
    const table = `public.${name(at)}`, one = /vnd\.pgrst\.object/.test(headers.accept || ""), wants = headers.prefer || "";
    const single = (list) => one ? (list.length === 1 ? { status: 200, value: list[0] } : { status: 406, value: { code: "PGRST116", message: "JSON object requested, multiple (or no) rows returned" } }) : { status: 200, value: list };
    if (method === "GET" || method === "HEAD") {
      const from = Number(params.get("offset") || 0), size = Math.min(1000, Number(params.get("limit") || 1000));
      const order = (params.get("order") || "").split(",").filter(Boolean).map((part) => { const [column, way] = part.split("."); return `t.${name(column)} ${way === "desc" ? "desc" : "asc"}`; });
      const list = (await tx.query(`select to_jsonb(t) as row from ${table} t ${where(params)} ${order.length ? `order by ${order.join(", ")}` : ""} limit ${size} offset ${from}`)).rows.map((item) => item.row);
      for (const [child, [key, by]] of Object.entries(CHILDREN)) if ((params.get("select") || "").includes(`${child}(`)) for (const row of list) row[child] = (await tx.query(`select to_jsonb(c) as row from public.${child} c where c.${key} = $1 order by c.${by}`, [row.id])).rows.map((item) => item.row);
      const total = /count=exact/.test(wants) ? (await tx.query(`select count(*)::int as n from ${table} t ${where(params)}`)).rows[0].n : "*";
      if (total !== "*" && from > 0 && from >= total) return { status: 416, value: { code: "PGRST103", message: "Requested range not satisfiable" } };
      return { ...single(select(list, params.get("select"))), headers: { "content-range": `${list.length ? `${from}-${from + list.length - 1}` : "*"}/${total}` } };
    }
    const given = [body].flat(), columns = body && Object.keys(given[0] || {}).map(name).join(", "), data = `${text(JSON.stringify(given))}::jsonb`;
    let sql;
    if (method === "POST") {
      const keys = (params.get("on_conflict") || "").split(",").filter(Boolean).map(name);
      sql = `insert into ${table} as t (${columns}) select ${columns} from jsonb_populate_recordset(null::${table}, ${data})${/merge-duplicates/.test(wants) ? ` on conflict (${keys.join(", ")}) do update set ${columns.split(", ").map((column) => `${column} = excluded.${column}`).join(", ")}` : ""}`;
    } else if (method === "PATCH") sql = `update ${table} t set (${columns}) = (select ${columns} from jsonb_populate_recordset(null::${table}, ${data})) ${where(params)}`.replace(/set \(("\w+")\) = \(/, "set $1 = (");
    else sql = `delete from ${table} t ${where(params)}`;
    if (!/return=representation/.test(wants)) { await tx.query(sql); return { status: method === "POST" ? 201 : 204 }; }
    return single(select((await tx.query(`${sql} returning to_jsonb(t) as row`)).rows.map((item) => item.row), params.get("select")));
  }

  // Playwright route handler for the project's whole address.
  fake.handle = async (route) => {
    const request = route.request(), method = request.method(), address = new URL(request.url());
    if (method === "OPTIONS") return route.fulfill({ status: 200, headers: CORS });
    const headers = request.headers(), at = address.pathname.replace(/^\/(auth|rest)\/v1\//, "");
    const body = (() => { try { return JSON.parse(request.postData() || "{}"); } catch { return {}; } })();
    const claims = (() => { try { return JSON.parse(Buffer.from(headers.authorization.split(".")[1], "base64url")); } catch { return {}; } })();
    fake.log.push({ at, method, body, uid: claims.sub, aal: claims.aal, query: address.search });
    if (fake.down?.(at, method)) return route.abort();
    if (address.pathname.startsWith("/auth/")) return auth(route, address, method, body, claims);
    let result;
    if (fake.expired) return answer(route, 401, { code: "PGRST303", message: "JWT expired" });
    try {
      result = await db.transaction(async (tx) => {
        await tx.exec(`set local role ${claims.sub ? "authenticated" : "anon"}`);
        await tx.query("select set_config('request.jwt.claims', $1, true)", [JSON.stringify(claims.sub ? claims : { role: "anon" })]);
        return rest(tx, address, method, body, headers);
      });
    } catch (error) {
      const status = /^PT(\d{3})$/.exec(error.code)?.[1] || (error.code === "42501" ? (claims.sub ? 403 : 401) : 400);
      result = { status: Number(status), value: { code: error.code, message: error.message, details: null, hint: null } };
    }
    if (result.status >= 400) fake.refused.push(`${result.status} ${method} ${at} ${result.value.code} ${result.value.message}`);
    return answer(route, result.status, result.value, result.headers);
  };
  return fake;
}

module.exports = { start, database, phone };
