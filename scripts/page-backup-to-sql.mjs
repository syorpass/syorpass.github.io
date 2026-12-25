// Turns a backup made on the admin page into SQL that fills an empty Syorpass database. How to use it, and what such a
// backup does not hold: docs/Backup_And_Restore.md. The output is as private as the backup.
//   node scripts/page-backup-to-sql.mjs syorpass-backup-2026-12-25.json restore.sql
import fs from "node:fs";

const [, , from, to] = process.argv;
if (!from || !to) throw new Error("Give the backup file and the name of the SQL file to write.");
const { about, made_at: madeAt, accounts, ...tables } = JSON.parse(fs.readFileSync(from, "utf8"));
if (!accounts?.length || !tables.attempts) throw new Error("This is not a backup from the admin page.");

const name = (value) => { if (!/^[a-z_]+$/.test(value)) throw new Error(`Odd name in the backup: ${value}`); return value; };
function* fill(table, rows) {
  const columns = Object.keys(rows[0] || {}).map(name).join(", ");
  for (let at = 0; at < rows.length; at += 500) {
    yield `insert into ${table} (${columns}) select ${columns} from jsonb_populate_recordset(null::${table}, '${JSON.stringify(rows.slice(at, at + 500)).replaceAll("'", "''")}'::jsonb);\n`;
  }
}

// Supabase's sign-in service cannot read an account whose text columns are null. There is no password in this backup:
// people who use one press "Forgot password?" once, and a Google sign-in finds its account by the confirmed email.
const users = accounts.map((account) => ({
  instance_id: "00000000-0000-0000-0000-000000000000", aud: "authenticated", role: "authenticated", encrypted_password: "",
  confirmation_token: "", recovery_token: "", email_change_token_new: "", email_change: "",
  email_confirmed_at: account.is_anonymous ? null : account.created_at, updated_at: account.created_at, ...account
}));

const file = fs.openSync(to, "w");
fs.writeSync(file, `-- Syorpass backup of ${new Date(madeAt).toISOString()}. Private. All or nothing: an error leaves the database as it was.
begin;
do $$ begin
  if exists (select 1 from auth.users) then raise exception 'This database already has accounts. Load a backup into an empty one only.'; end if;
end $$;
set local session_replication_role = replica; -- the daily limits and "updated" stamps are for people playing
`);
for (const part of fill("auth.users", users)) fs.writeSync(file, part);
for (const [table, rows] of Object.entries(tables)) for (const part of fill(`public.${name(table)}`, rows)) fs.writeSync(file, part);
fs.writeSync(file, "commit;\n");
fs.closeSync(file);
console.log(`${accounts.length} accounts and ${Object.values(tables).reduce((sum, rows) => sum + rows.length, 0)} rows written to ${to}`);
