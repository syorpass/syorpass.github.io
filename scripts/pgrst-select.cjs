// Applies a PostgREST ?select= list to rows, so a fake Supabase sends only what the app asked for: plain columns, *,
// JSON paths (options->solo, answer_history->-1->ms) and embedded rows, attempt_answers(...).
module.exports = function select(rows, list) {
  const parts = (list || "*").split(/,(?![^(]*\))/);
  return rows.map((row) => {
    const out = {};
    for (const part of parts) {
      const embed = /^(\w+)\((.*)\)$/.exec(part);
      if (embed) { out[embed[1]] = select(row[embed[1]], embed[2]); continue; }
      if (part === "*") { for (const key of Object.keys(row)) if (key !== "attempt_answers") out[key] = row[key]; continue; }
      const [column, ...path] = part.split("->");
      out[path.length ? path.at(-1) : column] = path.reduce((value, key) => (Array.isArray(value) ? value.at(Number(key)) : value?.[key]), row[column]) ?? null;
    }
    return out;
  });
};
