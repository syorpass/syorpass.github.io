// The promises the admin page's safety rests on, read from the files. The rules themselves run in admin_page_check.sql
// (npm run check:sql), the page in qa/2026-12-25-admin-page/check.cjs.
import assert from "node:assert/strict";
import { readFile, readdir } from "node:fs/promises";

const read = (file) => readFile(file, "utf8").then((text) => text.replaceAll("\r\n", "\n"));
const [page, html, app, sql, deleteSql] = await Promise.all(["app/admin.js", "app/admin.html", "app/app.js", "supabase/admin_page.sql", "supabase/admin_attempt_delete.sql"].map(read));
const everySql = (await Promise.all((await readdir("supabase")).filter((name) => name.endsWith(".sql")).map((name) => read(`supabase/${name}`)))).join("\n");
const body = (name) => {
  const found = new RegExp(`create or replace function ${name.replace(".", "\\.")}\\([^$]*?\\$\\$([\\s\\S]*?)\\$\\$;`).exec(sql);
  assert.ok(found, `${name} is missing from admin_page.sql`);
  return found[0];
};

// The page only asks: no writing to tables from the browser, no master key, nothing that outlives the tab.
assert.doesNotMatch(page, /\.\s*(insert|update|upsert|delete)\s*\(/);
assert.doesNotMatch(page + html, /service[_-]?role/i);
assert.doesNotMatch(page, /signInWithPassword|localStorage\.setItem/);
assert.match(page, /storage: sessionStorage/);

// It may only load our own scripts and one pinned library, and only talk to our own project.
const policy = /Content-Security-Policy" content="([^"]+)"/.exec(html)?.[1] || "";
const rule = (name) => new RegExp(`(?:^|; )${name} ([^;]+)`).exec(policy)?.[1];
assert.equal(rule("default-src"), "'none'");
// Written out because app/supabase-config.js is not in the repository, so GitHub's check cannot read it.
assert.equal(rule("connect-src"), "'self' https://nifkdqhlwrztigitttfh.supabase.co");
assert.equal(rule("script-src"), "'self' https://cdn.jsdelivr.net/npm/@supabase/");
for (const tag of html.match(/<script[^>]*>/g)) {
  assert.match(tag, /src="/, "a script written inside admin.html would be blocked");
  if (/src="https:/.test(tag)) assert.match(tag, /integrity="sha384-/);
}
assert.match(html, /noindex/);

// Being the administrator needs the phone code, and every privileged function asks first.
assert.match(body("private.is_app_admin"), /'aal'[^\n]*= 'aal2'[\s\S]*app_admins/);
const privileged = [...sql.matchAll(/create or replace function (private\.\w+_for_admin)\(/g)].map((match) => match[1]);
assert.ok(privileged.length >= 12);
for (const name of privileged) {
  assert.match(body(name), /security definer\nset search_path = ''/, `${name} needs a fixed search path`);
  assert.match(body(name), /\nbegin\n  perform private\.require_app_admin\(\);/, `${name} must check the administrator first`);
}
for (const [, name] of sql.matchAll(/create or replace function (public\.\w+)\([^\n]*/g)) assert.match(sql, new RegExp(`function ${name.replace(".", "\\.")}\\([^\\n]*security invoker`), `${name} only forwards`);
for (const [, name] of page.matchAll(/ask\("(\w+)"/g)) assert.ok((sql + deleteSql).includes(`function public.${name}(`), `the page calls ${name}, which no file makes`);

// A backup that forgets a table looks fine until the day it is needed.
const tables = [...new Set([...everySql.matchAll(/^create table if not exists public\.(\w+)/gm)].map((match) => match[1]))].sort();
const held = [.../const TABLES = \{([\s\S]*?)\n  \};/.exec(page)[1].matchAll(/(\w+): "/g)].map((match) => match[1]);
assert.deepEqual([...held, "invite_codes"].sort(), tables);

// The same words and limits on both sides.
const reasons = (text, pattern) => [...pattern.exec(text)[1].matchAll(/\b(typo|wrong|confusing|two)\b(?=["':])/g)].map((match) => match[1]);
assert.deepEqual(reasons(page, /const REASONS = \{([^}]+)\}/), reasons(sql, /reason in \(([^)]+)\)/));
assert.deepEqual(reasons(app, /const REPORT_REASONS = \[(.+)\];/), reasons(sql, /reason in \(([^)]+)\)/));
assert.match(app, /<textarea maxlength="300"/);
assert.match(sql, /char_length\(note\) <= 300/);
assert.match(page, /id="message" maxlength="120"/);
assert.match(sql, /char_length\(btrim\(p_body\)\) not between 1 and 120/);

// Deleting a run keeps a copy (supabase/admin_attempt_delete.sql).
assert.match(page, /ask\("admin_delete_attempt"/);
assert.match(deleteSql, /security definer/i);
assert.match(deleteSql, /answer_snapshots[\s\S]*pause_snapshots[\s\S]*delete from public\.attempts/i);
assert.doesNotMatch(deleteSql, /grant\s+(insert|update|delete)\s+on\s+public\.attempts/i);

console.log(`Admin page: ${privileged.length} privileged functions ask first, ${held.length} tables in a backup, only our own project reachable.`);
