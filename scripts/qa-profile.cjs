// A throwaway browser profile for one check. Each weighs about 35 MB and a run that is stopped cannot remove its own,
// so every new run first clears the ones older than an hour.
const fs = require("fs"), os = require("os"), path = require("path");

module.exports = function qaProfile() {
  for (const name of fs.readdirSync(os.tmpdir()).filter((item) => /^csc-qa-\w{6}$/.test(item))) {
    const old = path.join(os.tmpdir(), name);
    try {
      if (Date.now() - fs.statSync(old).birthtimeMs > 3600000) fs.rmSync(old, { recursive: true, force: true });
    } catch { /* a browser still has it open: a later run tries again */ }
  }
  return fs.mkdtempSync(path.join(os.tmpdir(), "csc-qa-"));
};
