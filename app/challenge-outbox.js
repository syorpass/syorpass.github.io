// Answers given in a friends' challenge wait here until the database has them. The queue survives a refresh, is sent in
// order, and belongs to one account. submit_challenge_answer() keeps the first write per question, so a resend is safe.
(function () {
  const KEY = "csc-challenge-outbox";
  const RETRY_MS = [1500, 4000, 10000, 20000];

  // Only a clear "no" from our own database rules removes an answer. Anything else (offline, server error, expired
  // sign-in) is retried.
  function refused(error) {
    return ["55000", "22023"].includes(error?.code) || (error?.code === "42501" && /not in this challenge/i.test(error.message || ""));
  }

  function create({ storage, send, userId, onRejected, onChange }) {
    let memory = null;
    let running = null;
    let retry = null;
    let tries = 0;

    const read = () => {
      if (memory) return memory;
      try {
        const rows = JSON.parse(storage.getItem(KEY) || "[]");
        return Array.isArray(rows) ? rows : [];
      } catch {
        return [];
      }
    };
    const write = (rows) => {
      try {
        storage.setItem(KEY, JSON.stringify(rows));
        memory = null;
      } catch {
        memory = rows;
      }
    };
    const same = (a, b) => a.user_id === b.user_id && a.challenge_id === b.challenge_id && a.question_index === b.question_index;
    const mine = () => read().filter((row) => row.user_id === userId());
    const remove = (row) => write(read().filter((other) => !same(other, row)));

    async function drain() {
      for (let row = mine()[0]; row; row = mine()[0]) {
        try {
          await send(row);
          remove(row);
          tries = 0;
        } catch (error) {
          if (refused(error)) {
            remove(row);
            onRejected(row, error);
          } else {
            const wait = RETRY_MS[Math.min(tries, RETRY_MS.length - 1)];
            tries += 1;
            clearTimeout(retry);
            retry = setTimeout(flush, wait);
            onChange();
            return false;
          }
        }
      }
      onChange();
      return true;
    }

    // Resolves true once nothing is waiting, false when a save failed (a retry is already scheduled).
    function flush() {
      running ||= drain().finally(() => { running = null; });
      return running;
    }

    return {
      add(row) {
        const full = { ...row, user_id: userId() };
        const rows = read();
        if (!rows.some((other) => same(other, full))) write([...rows, full]);
      },
      flush,
      pending: (challengeId) => mine().filter((row) => row.challenge_id === challengeId),
      failing: () => tries > 0 && mine().length > 0
    };
  }

  window.CSC_CHALLENGE_OUTBOX = { create };
})();
