(function () {
  "use strict";

  const TOTAL_TIME_SECONDS = 3 * 60 * 60 + 10 * 60;
  const COCKPIT_WIDTH = 1672;
  const COCKPIT_HEIGHT = 942;
  const PASSING_PERCENT = 80;
  const SYNC_INTERVAL_MS = 3500;
  const DEFAULT_PRACTICE_COUNT = 20;
  const PAPER_POLL_INTERVAL_MS = 7000;
  const AUDIO_PREFS_KEY = "csc-reviewer-audio";
  const GX_FX_LEVELS = [["auto", "Auto"], ["full", "Full"], ["subtle", "Subtle"], ["calm", "Calm"]];
  const GX_FX_HINTS = {
    auto: "Full effects everywhere. Pick Subtle or Calm for a quieter exam.",
    full: "Sparks, shakes and big banners everywhere.",
    subtle: "Banners and small motion, no sparks or shake.",
    calm: "Closest to the silent paper exam: colour changes only."
  };
  const ATTEMPT_RECOVERY_KEY_PREFIX = "csc-reviewer-attempt-recovery";
  const QA_TIMING_ENABLED = new URLSearchParams(location.search).get("qaTiming") === "1";
  const AVATAR_OPTIONS = [
    "cat", "dog", "cow", "fox", "panda",
    "rabbit", "bear", "tiger", "lion", "koala",
    "frog", "owl", "penguin", "duck", "pig",
    "monkey", "deer", "sheep", "hamster", "turtle"
  ];
  const AVATAR_SPRITE_COLUMNS = [75.1, 80.6, 86.2, 91.7, 97.1];
  const AVATAR_SPRITE_ROWS = [30.9, 40.7, 50.5, 60.4];
  const generatedVersions = window.CSC_EXAM_VERSIONS || [];
  const questionBank = generatedVersions.flatMap((version) => version.questions || []);
  const questionsById = new Map(questionBank.map((question) => [question.id, question]));
  const examVersions = generatedVersions.map((version, index) => ({
    id: version.id,
    title: version.title || `Mock Version ${index + 1}`,
    number: index + 1,
    questions: version.questions || []
  }));
  const SECTION_GROUPS = [
    { section: "General Information", label: "General", tone: "general", range: "1-20", start: 1, end: 20 },
    { section: "Verbal Ability", label: "Verbal", tone: "verbal", range: "21-80", start: 21, end: 80 },
    { section: "Numerical Ability", label: "Numerical", tone: "numerical", range: "81-120", start: 81, end: 120 },
    { section: "Analytical Ability", label: "Analytical", tone: "analytical", range: "121-170", start: 121, end: 170 }
  ];
  const FIXTURE_STATES = new Set([
    "loading",
    "config",
    "fatal",
    "create",
    "create-loading",
    "signup",
    "guest-name",
    "google-name",
    "guest-friends",
    "save-progress",
    "select",
    "signin-loading",
    "forgot-password",
    "forgot-error",
    "forgot-success",
    "dashboard",
    "dashboard-empty",
    "setup",
    "paper-setup",
    "paper-exam",
    "paper-timeout",
    "paper-scan",
    "paper-review",
    "paper-results",
    "exam",
    "exam-collapsed",
    "graph",
    "passage",
    "data-table",
    "metric-bars",
    "line-chart",
    "series-line",
    "series-bars",
    "long-prompt",
    "long-choices",
    "pause",
    "submit",
    "timeout",
    "chart-modal",
    "passage-modal",
    "table-modal",
    "line-modal",
    "results",
    "results-fail",
    "results-practice",
    "practice-exam",
    "exam-final",
    "challenges",
    "challenge-new",
    "challenge-join",
    "challenge-play",
    "challenge-waiting",
    "challenge-replay",
    "challenge-live",
    "challenge-live-guest",
    "challenge-live-ask",
    "challenge-live-verdict",
    "challenge-live-board",
    "challenge-live-late",
    "review",
    "review-empty",
    "practice",
    "mistakes",
    "mistakes-empty",
    "flagged",
    "flagged-empty",
    "recent",
    "progress",
    "progress-empty",
    "profile-modal",
    "password-expanded",
    "password-recovery",
    "delete-account",
    "delete-attempt"
  ]);
  const PRACTICE_CATEGORIES = SECTION_GROUPS.map((group) => ({
    ...group,
    poolSize: 120,
    description: {
      "General Information": "Constitution, ethics, environment, accountability, and public service values.",
      "Verbal Ability": "Vocabulary, Filipino usage, grammar, comprehension, and reasoning of thought.",
      "Numerical Ability": "Operations, percentages, averages, rates, sequences, and data interpretation.",
      "Analytical Ability": "Analogy, assumptions, conclusions, symbolic logic, and pattern reasoning."
    }[group.section]
  }));
  const DEFAULT_OPTIONS = {
    showTimer: true,
    enablePause: true,
    shuffleQuestions: false,
    shuffleAnswers: false,
    versionId: examVersions[0]?.id || "",
    practiceCount: DEFAULT_PRACTICE_COUNT,
    practiceDifficulty: "mixed",
    practiceCategory: "Verbal Ability",
    paperMode: false,
    paperPhase: "answering"
  };
  const app = {
    client: null,
    session: null,
    profile: null,
    attempts: [],
    draft: null,
    updates: [],
    view: { name: "boot" },
    modal: null,
    dialogTarget: null,
    modalReturn: null,
    dialogError: "",
    resetEmail: "",
    authCode: "",
    authNotice: "",
    enteredUser: "",
    entering: null,
    needsName: false,
    fatal: null,
    busyAction: "",
    examNavOpen: false,
    toast: "",
    timerId: null,
    syncTimer: null,
    dirtyAttempts: new Set(),
    dirtyAnswers: new Set(),
    flushing: false,
    pendingQuestionEntry: new Map(),
    expandedNavGroups: new Set(),
    openNavGroups: new Set(),
    reviewFilter: "all",
    recentTab: "all",
    practiceReviewTab: "practice",
    practiceCategoryDraft: null,
    audioMenuOpen: false,
    audio: loadAudioPreferences(),
    audioContext: null,
    accountAvatarDraft: null,
    examNavScrollTop: 0,
    examNavDrag: null,
    paperScans: [null, null],
    paperDetections: [],
    paperBlankConfirmed: false,
    paperDrag: null,
    paperPollId: null,
    paperSyncError: "",
    visibilityStartedAt: document.visibilityState === "visible" ? performance.now() : null,
    questionVersion: "1",
    fixtureMode: false,
    fixtureState: ""
  };

  const root = document.getElementById("app");
  new MutationObserver(() => { gxAfterRender(); window.CSC_FRAMES?.start(root); }).observe(root, { childList: true });
  // Stacked passage/chart panels fade at the bottom while more content sits below the panel edge.
  document.addEventListener("scroll", (event) => event.target.classList?.contains("gx-stim") && gxStimMore(event.target), { capture: true, passive: true });
  root.dataset.inputMode = "pointer";

  function boot() {
    syncCockpitScale();
    window.addEventListener("resize", syncCockpitScale, { passive: true });
    window.addEventListener("beforeunload", () => {
      persistCurrentAttemptRecovery();
      flushDirty({ immediate: true });
    });
    window.addEventListener("pagehide", persistCurrentAttemptRecovery);
    document.addEventListener("visibilitychange", () => {
      if (document.visibilityState === "hidden") {
        recordVisibilityEvent("hidden");
        persistCurrentAttemptRecovery();
        flushDirty({ immediate: true });
      } else {
        recordVisibilityEvent("visible");
      }
    });
    document.addEventListener("click", handleClick);
    document.addEventListener("submit", handleSubmit);
    document.addEventListener("input", handleInput);
    document.addEventListener("change", handleChange);
    document.addEventListener("toggle", handleDetailsToggle, true);
    document.addEventListener("keydown", handleKeydown);
    document.addEventListener("pointerdown", handlePointerDown, { passive: false });
    document.addEventListener("pointermove", handlePointerMove, { passive: false });
    document.addEventListener("pointerup", handlePointerUp, { passive: true });
    document.addEventListener("pointercancel", handlePointerUp, { passive: true });
    new MutationObserver(focusActiveDialog).observe(root, { childList: true, subtree: true });
    init();
  }

  function focusActiveDialog() {
    const dialog = root.querySelector("[role='dialog'], [role='alertdialog']");
    if (dialog && !dialog.contains(document.activeElement)) dialog.focus({ preventScroll: true });
  }

  function syncCockpitScale() {
    const desktop = window.innerWidth >= 1100;
    const scale = desktop ? Math.min(window.innerWidth / COCKPIT_WIDTH, window.innerHeight / COCKPIT_HEIGHT) : 1;
    root.style.setProperty("--cockpit-scale", String(scale));
    root.classList.toggle("cockpit-desktop", desktop);
  }

  async function init() {
    const fixture = normalizeFixtureName(new URLSearchParams(location.search).get("fixture"));
    if (fixture) {
      initFixture(fixture);
      return;
    }

    if (!validateConfig()) {
      setView({ name: "config" });
      return;
    }

    // Reset-email links carry type=recovery in the hash; supabase-js consumes it (and fires PASSWORD_RECOVERY) before our listener exists.
    app.passwordRecovery = /(^|[#&])type=recovery(&|$)/.test(location.hash);
    // A cancelled or refused Google sign-in comes back as an error in the address. It is removed before supabase-js sees
    // it (some versions then end the guest session that is still signed in), and its text is never shown.
    const signInFailed = /[?#&]error(_code|_description)?=/.test(location.search + location.hash);
    if (signInFailed) {
      const url = new URL(location.href);
      ["error", "error_code", "error_description"].forEach((name) => url.searchParams.delete(name));
      url.hash = "";
      history.replaceState(null, "", url);
    }
    try {
      app.client = window.supabase.createClient(
        window.CSC_SUPABASE_CONFIG.url.replace(/\/rest\/v1\/?$/, ""),
        window.CSC_SUPABASE_CONFIG.publishableKey || window.CSC_SUPABASE_CONFIG.anonKey,
        { auth: { persistSession: true, autoRefreshToken: true } }
      );
      const { data, error } = await app.client.auth.getSession();
      if (error) throw error;
      app.session = data.session;
      app.client.auth.onAuthStateChange((event, session) => {
        if (event === "INITIAL_SESSION") return;
        app.session = session;
        if (event === "PASSWORD_RECOVERY") app.passwordRecovery = true;
        if (session) {
          // supabase-js must not be called inside its own callback, and enterApp() runs once per sign-in.
          if (session.user.id !== app.enteredUser) setTimeout(() => app.session && app.session.user.id !== app.enteredUser && enterApp().catch((error) => showToast(readableError(error))), 0);
          else if (app.passwordRecovery && app.modal !== "password") openModal("password");
        } else {
          app.modal = null;
          app.profile = null;
          app.attempts = [];
          app.ch = null;
          app.enteredUser = "";
          app.authCode = "";
          auStore(AU_CODE_KEY, "");
          auStore(AU_CLAIM_KEY, "");
          setView({ name: "create" });
        }
      });
      if (app.session) {
        await enterApp();
        if (signInFailed) showToast("Google sign-in didn't finish. Nothing changed.");
      } else {
        if (signInFailed) app.authNotice = "Sign-in didn't finish. Try again.";
        requestedView();
        setView({ name: "create" });
      }
    } catch (error) {
      renderFatal("Supabase is not ready", readableError(error));
    }
  }

  function validateConfig() {
    const config = window.CSC_SUPABASE_CONFIG || {};
    const key = config.publishableKey || config.anonKey;
    return Boolean(config.url && key && /^https:\/\/.+\.supabase\.co\/?$/.test(config.url.replace(/\/rest\/v1\/?$/, "")));
  }

  function requestedView() {
    const params = new URLSearchParams(location.search);
    const savedCode = app.session && auStore(AU_CODE_KEY);
    if (savedCode) {
      auStore(AU_CODE_KEY, "");
      chState().joinCode = savedCode;
      return { name: "friends", step: "join" };
    }
    const view = params.get("view");
    if (view === "join") {
      chState().joinCode = String(params.get("code") || "").toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 6);
      return { name: "friends", step: "join" };
    }
    if (view === "review") {
      const attemptId = params.get("attempt");
      return getAttempt(attemptId) ? { name: "review", attemptId, index: 0 } : null;
    }
    if (view === "practice") {
      const category = params.get("category");
      app.practiceCategoryDraft = SECTION_GROUPS.some((group) => group.section === category) ? category : null;
      app.practiceReviewTab = "practice";
      return { name: "practice" };
    }
    if (view === "setup") {
      const versionId = params.get("version");
      if (examVersions.some((version) => version.id === versionId)) {
        app.draft = { ...(app.draft || {}), options: { ...DEFAULT_OPTIONS, ...(app.draft?.options || {}), versionId } };
      }
      return { name: "setup" };
    }
    return null;
  }

  function routeHref(view, values = {}) {
    const url = new URL(location.href);
    url.search = "";
    url.searchParams.set("view", view);
    Object.entries(values).forEach(([key, value]) => {
      if (value != null && value !== "") url.searchParams.set(key, value);
    });
    return url.href;
  }

  function normalizeFixtureName(value) {
    const name = String(value || "").trim().toLowerCase().replace(/_/g, "-");
    return FIXTURE_STATES.has(name) ? name : "";
  }

  function initFixture(fixtureState) {
    app.fixtureMode = true;
    app.fixtureState = fixtureState;
    app.client = null;
    app.session = { user: { id: "fixture-user", email: "john.smith@email.com" } };
    app.profile = fixtureProfile();
    app.attempts = fixtureAttempts();
    app.draft = { user_id: "fixture-user", options: { ...DEFAULT_OPTIONS, versionId: examVersions[0]?.id || "fixture-version-1" } };
    app.updates = [{ title: "Two reviewer updates", body: "Visual QA fixture notification." }, { title: "Practice reminders", body: "Continue recent drills." }];
    app.modal = null;
    app.toast = null;
    app.dialogTarget = null;
    app.dialogError = "";
    app.fatal = null;
    app.busyAction = fixtureState.endsWith("-loading") ? fixtureState.replace("-loading", "") : "";
    app.examNavOpen = false;
    app.reviewFilter = "all";
    app.recentTab = "all";
    app.practiceReviewTab = "practice";
    app.expandedNavGroups.clear();
    app.openNavGroups.clear();
    app.paperScans = [null, null];
    app.paperDetections = [];
    app.paperBlankConfirmed = false;
    app.paperSyncError = "";

    const active = getAttempt("fixture-active");
    const submitted = getAttempt("fixture-submitted");
    if (active) {
      active.status = "in_progress";
      active.current_question_index = 42;
      active.elapsed_seconds = 38;
    }

    if (fixtureState === "loading") return setView({ name: "boot" });
    if (fixtureState === "config") return setView({ name: "config" });
    if (fixtureState === "fatal") {
      app.fatal = { title: "Synchronization unavailable", message: "Reviewer data could not be loaded. Check the connection and reload the application." };
      return setView({ name: "fatal" });
    }
    if (fixtureState === "dashboard-empty" || fixtureState === "progress-empty" || fixtureState === "mistakes-empty") {
      app.attempts = [];
      if (fixtureState === "dashboard-empty") return setView({ name: "dashboard" });
      if (fixtureState === "progress-empty") return setView({ name: "recent" });
      app.practiceReviewTab = "mistakes";
      return setView({ name: "practice" });
    }

    if (fixtureState.startsWith("create")) return setView({ name: "create" });
    if (["guest-name", "google-name", "signup"].includes(fixtureState)) return setView({ name: "create", step: { "guest-name": "guest", "google-name": "name", signup: "how" }[fixtureState] });
    if (fixtureState.startsWith("guest-") || fixtureState === "save-progress") {
      app.session.user.is_anonymous = true;
      app.session.user.user_metadata = { nickname: "Boss Analogy" };
      app.profile = { ...app.profile, nickname: "Boss Analogy", email: "" };
      return setView(fixtureState === "save-progress" ? { name: "create", step: "save" } : { name: "friends" });
    }
    if (["select", "signin-loading", "forgot-password", "forgot-error", "forgot-success"].includes(fixtureState)) {
      setView({ name: "signin", step: { "forgot-password": "forgot", "forgot-error": "forgot", "forgot-success": "sent" }[fixtureState] });
      if (fixtureState === "forgot-error") auFail("Enter a valid email address.");
      return;
    }
    if (fixtureState === "setup" || fixtureState === "paper-setup") {
      if (fixtureState === "paper-setup") app.draft.options = { ...app.draft.options, paperMode: true, paperPhase: "answering" };
      return setView({ name: "setup" });
    }
    if (fixtureState === "practice" || fixtureState === "mistakes" || fixtureState === "flagged" || fixtureState === "flagged-empty") {
      if (fixtureState === "flagged-empty") {
        app.attempts.forEach((attempt) => Object.values(attempt.answers).forEach((answer) => { answer.flagged = false; }));
      }
      app.practiceReviewTab = fixtureState === "mistakes" ? "mistakes" : fixtureState === "flagged" ? "flagged" : "practice";
      if (fixtureState === "flagged-empty") app.practiceReviewTab = "flagged";
      return setView({ name: "practice" });
    }
    if (fixtureState === "recent" || fixtureState === "progress" || fixtureState === "delete-attempt") {
      if (fixtureState === "delete-attempt") {
        app.modal = "delete-attempt";
        app.dialogTarget = submitted.id;
      }
      return setView({ name: "recent" });
    }
    if (fixtureState === "results" || fixtureState === "results-fail") {
      if (fixtureState === "results-fail") {
        Object.values(submitted.answers).forEach((answer, index) => { if (index % 3 !== 0) answer.selected_choice = answer.correct_choice === "A" ? "B" : "A"; });
      }
      submitted.score = scoreAttempt(submitted);
      submitted.percent = resultPercent(submitted);
      return setView({ name: "results", attemptId: submitted.id });
    }
    if (fixtureState === "practice-exam") {
      const practiceAttempt = getAttempt("fixture-practice");
      practiceAttempt.status = "in_progress";
      practiceAttempt.current_question_index = 0;
      Object.values(practiceAttempt.answers).forEach((answer) => {
        answer.selected_choice = null;
        answer.skipped = false;
        answer.answer_history = [];
      });
      return setView({ name: "exam", attemptId: practiceAttempt.id });
    }
    if (fixtureState === "results-practice") {
      const practiceAttempt = getAttempt("fixture-practice");
      practiceAttempt.score = scoreAttempt(practiceAttempt);
      practiceAttempt.percent = resultPercent(practiceAttempt);
      return setView({ name: "results", attemptId: practiceAttempt.id });
    }
    if (fixtureState === "review" || fixtureState === "review-empty") {
      if (fixtureState === "review-empty") {
        Object.values(submitted.answers).forEach((answer) => { answer.flagged = false; });
        app.reviewFilter = "flagged";
      }
      return setView({ name: "review", attemptId: submitted.id, index: fixtureState === "review" ? 42 : 0 });
    }
    if (fixtureState === "profile-modal" || fixtureState === "password-expanded" || fixtureState === "password-recovery" || fixtureState === "delete-account") {
      app.passwordRecovery = fixtureState === "password-recovery";
      app.modal = fixtureState === "password-expanded" || fixtureState === "password-recovery" ? "password" : "profile";
      if (fixtureState === "delete-account") app.modal = "delete-account";
      return setView({ name: "dashboard" });
    }
    const requestedFixtureQuestion = new URLSearchParams(location.search).get("question");
    if (fixtureState === "exam" && active && requestedFixtureQuestion && questionsById.has(requestedFixtureQuestion)) {
      active.current_question_index = applyProductionQuestionFixture(active, requestedFixtureQuestion);
      return setView({ name: "exam", attemptId: active.id });
    }
    const productionFixture = {
      passage: "v07-q069",
      "passage-modal": "v07-q069",
      "data-table": "v01-q155",
      "table-modal": "v01-q155",
      "metric-bars": "v01-q159",
      "line-chart": "v06-q163",
      "line-modal": "v06-q163",
      "series-line": "v02-q163",
      "series-bars": "v04-q167",
      "long-prompt": "v11-q068",
      "long-choices": "v18-q154"
    }[fixtureState];
    if (productionFixture) {
      active.current_question_index = applyProductionQuestionFixture(active, productionFixture);
      if (fixtureState.endsWith("-modal")) app.modal = "chart";
      return setView({ name: "exam", attemptId: active.id });
    }
    if (fixtureState === "graph") {
      active.current_question_index = 81;
      return setView({ name: "exam", attemptId: active.id });
    }
    if (fixtureState === "chart-modal") {
      active.current_question_index = 81;
      app.modal = "chart";
      return setView({ name: "exam", attemptId: active.id });
    }
    if (fixtureState === "pause") {
      active.status = "paused";
      return setView({ name: "exam", attemptId: active.id });
    }
    if (fixtureState === "submit") {
      app.modal = "submit";
      return setView({ name: "exam", attemptId: active.id });
    }
    if (fixtureState.startsWith("challenge")) {
      chFixtures(chState());
      if (fixtureState === "challenges") return setView({ name: "friends" });
      if (fixtureState === "challenge-new") return setView({ name: "friends", step: "new" });
      if (fixtureState === "challenge-join") return setView({ name: "friends", step: "join" });
      if (fixtureState === "challenge-play") return setView({ name: "challenge-play", challengeId: "fx-play" });
      if (fixtureState.startsWith("challenge-live")) return chLiveFixture(fixtureState.slice("challenge-live-".length));
      return setView({ name: "challenge", challengeId: fixtureState === "challenge-waiting" ? "fx-waiting" : "fx-revealed" });
    }
    if (fixtureState === "exam-final") {
      // Nine minutes left, for the final-ten-minutes effects.
      active.elapsed_seconds = active.total_time_seconds - 540;
      return setView({ name: "exam", attemptId: active.id });
    }
    if (fixtureState === "timeout") {
      active.elapsed_seconds = active.total_time_seconds;
      app.modal = "timeout";
      return setView({ name: "exam", attemptId: active.id });
    }
    if (fixtureState === "paper-timeout") {
      active.options = { ...active.options, paperMode: true, paperPhase: "answering" };
      active.status = "in_progress";
      active.elapsed_seconds = active.total_time_seconds - 1;
      return setView({ name: "exam", attemptId: active.id });
    }
    if (["paper-exam", "paper-scan", "paper-review"].includes(fixtureState)) {
      active.options = { ...active.options, paperMode: true, paperPhase: fixtureState === "paper-exam" ? "answering" : fixtureState === "paper-review" ? "review" : "scanning" };
      active.status = fixtureState === "paper-exam" ? "in_progress" : "paused";
      if (fixtureState === "paper-review") seedPaperReviewFixture();
      return setView({ name: "exam", attemptId: active.id });
    }
    if (fixtureState === "paper-results") {
      submitted.options = { ...submitted.options, paperMode: true, paperPhase: "submitted" };
      return setView({ name: "results", attemptId: submitted.id });
    }
    if (fixtureState === "exam" || fixtureState === "exam-collapsed") return setView({ name: "exam", attemptId: active.id });
    return setView({ name: "dashboard" });
  }

  // What every screen needs from every run: no question text, choices, explanations or activity log. A run read this
  // way is marked lean: it is never saved, and its full copy is read when it is opened (loadRun).
  const RUN_COLUMNS = "id,user_id,mode,title,practice_category,exam_version_id,status,started_at,submitted_at,paused_at,updated_at,elapsed_seconds,current_question_index,total_questions,total_time_seconds,score,percent,timed_out,options->solo,options->paperMode,options->paperPhase,options->timerClock,options->showTimer,options->enablePause,options->shuffleQuestions,options->shuffleAnswers,options->difficulty,options->count";
  const ANSWER_COLUMNS = "question_id,position,display_number,section,subtopic,selected_choice,correct_choice,skipped,flagged,time_spent_seconds,answer_history->-1->ms";
  const LEAN_OPTIONS = [...RUN_COLUMNS.matchAll(/options->(\w+)/g)].map((match) => match[1]);
  const RUN_TEXT_VIEWS = ["exam", "review", "solo", "solo-end"];

  // The server returns at most 1,000 rows at a time and says nothing about the rest, so long lists are read in pages
  // (one big friends' game has up to 4,000 answers).
  // query() builds the same ordered query each time.
  async function readAll(query, size = 1000) {
    const all = [];
    for (;;) {
      const { data, error } = await query().range(all.length, all.length + size - 1);
      if (error) throw error;
      all.push(...data);
      if (data.length < size) return all;
    }
  }

  async function readFullRuns(ids) {
    const { data, error } = await app.client.from("attempts").select("*, attempt_answers(*)").eq("user_id", app.session.user.id).in("id", ids);
    if (error) throw error;
    return data;
  }

  async function loadUserData() {
    if (!app.session) return;
    const user = app.session.user;
    const [profileResult, runs, draftResult, updatesResult] = await Promise.all([
      app.client.from("profiles").select("*").eq("user_id", user.id).maybeSingle(),
      readAll(() => app.client.from("attempts").select(`${RUN_COLUMNS},attempt_answers(${ANSWER_COLUMNS})`).eq("user_id", user.id).order("started_at", { ascending: false }).order("id"), 200),
      app.client.from("setup_drafts").select("*").eq("user_id", user.id).maybeSingle(),
      app.client.from("app_updates").select("*").eq("active", true).order("published_at", { ascending: false }).limit(5)
    ]);

    if (profileResult.error && profileResult.error.code !== "PGRST116") throw profileResult.error;
    if (draftResult.error && draftResult.error.code !== "PGRST116") throw draftResult.error;
    if (updatesResult.error) throw updatesResult.error;

    app.needsName = !profileResult.data && !user.user_metadata?.nickname && !user.user_metadata?.display_name;
    if (app.needsName) return;
    app.profile = profileResult.data || await createProfileFromSession();
    app.profile.nickname = app.profile.nickname || user.user_metadata?.nickname || "";
    app.profile.avatar_preset = Number(app.profile.avatar_preset || user.user_metadata?.avatar_preset || 0);
    const lean = runs.map((row) => normalizeAttempt(row, true));
    // Read in full now: the run on screen, and any run this device has unsaved progress for.
    const needed = new Set(lean.filter((attempt) => attempt.id === app.view.attemptId || newerRecovery(attempt)).map((attempt) => attempt.id));
    const full = needed.size ? (await readFullRuns([...needed])).map((row) => normalizeAttempt(row)) : [];
    app.attempts = lean.filter((attempt) => !needed.has(attempt.id) || full.some((run) => run.id === attempt.id)).map((attempt) => full.find((run) => run.id === attempt.id) || attempt);
    recoverRuns(full);
    app.draft = draftResult.data;
    app.updates = updatesResult.data || [];
  }

  function recoverRuns(attempts) {
    const recoveredAttempts = attempts.filter(applyAttemptRecovery);
    recoveredAttempts.forEach((attempt) => {
      app.dirtyAttempts.add(attempt.id);
      Object.keys(attempt.answers).forEach((questionId) => app.dirtyAnswers.add(`${attempt.id}|${questionId}`));
    });
    if (recoveredAttempts.length) {
      dismissToastLater(app.toast = `Recovered unsynced progress for ${recoveredAttempts.length === 1 ? "your active exam" : `${recoveredAttempts.length} active exams`} from this device.`);
      scheduleFlush();
    }
    attempts.filter((attempt) => attempt._clockMigrated).forEach((attempt) => {
      delete attempt._clockMigrated;
      touchAttempt(attempt);
    });
  }

  // Replaces a lean run with its full copy, then draws the screen that is waiting for it.
  async function loadRun(id) {
    if (app.loadingRun === id) return;
    app.loadingRun = id;
    const userId = app.session?.user?.id;
    let row = null;
    let failed = false;
    try {
      [row] = await readFullRuns([id]);
    } catch {
      failed = true;
    }
    if (app.loadingRun === id) app.loadingRun = "";
    if (app.session?.user?.id !== userId) return;
    if (!failed && getAttempt(id)?.lean) {
      app.attempts = row ? app.attempts.map((attempt) => (attempt.id === id ? normalizeAttempt(row) : attempt)) : app.attempts.filter((attempt) => attempt.id !== id);
      if (row) recoverRuns([getAttempt(id)]);
    }
    if (app.view.attemptId !== id || !RUN_TEXT_VIEWS.includes(app.view.name)) return;
    if (failed) return drawRunWait(true);
    if (row) return render();
    setView({ name: "dashboard" });
    showToast("This run was deleted in another tab or device.");
  }

  function drawRunWait(failed) {
    root.innerHTML = gxPublicPage(failed ? `
      <section class="gx-system gx-card" role="alert">
        <span class="gx-modal-badge is-danger" aria-hidden="true">!</span>
        <h1>This run didn't open</h1>
        <p>Check your connection and try again. Your saved progress is not affected.</p>
        <div class="gx-modal-actions is-wrap">
          <button class="gx-btn is-quiet" data-action="dashboard" type="button">Go to Home</button>
          <button class="gx-btn is-primary" data-action="crash-retry" type="button">Try again</button>
        </div>
      </section>` : `
      <section class="gx-system" aria-live="polite">
        <img class="gx-mark is-large" src="assets/icon.png" alt="" />
        <h1>Opening your run</h1>
        <div class="gx-dots" role="progressbar" aria-label="Loading"><i></i><i></i><i></i></div>
      </section>`, { bare: true });
  }

  async function createProfileFromSession() {
    const user = app.session.user;
    const metadata = user.user_metadata || {};
    const profile = {
      user_id: user.id,
      name: metadata.display_name || metadata.name || user.email?.split("@")[0] || "Reviewer",
      email: user.email || "",
      avatar_preset: Number(metadata.avatar_preset || 0),
      level: "Professional",
      notes: "",
      last_active_at: nowIso()
    };
    const { data, error } = await app.client.from("profiles").upsert(profile, { onConflict: "user_id" }).select("*").single();
    if (error) throw error;
    return data;
  }

  function fixtureProfile() {
    return {
      user_id: "fixture-user",
      name: "John Smith",
      nickname: "John",
      email: "john.smith@email.com",
      avatar_preset: 1,
      level: "Professional",
      notes: "Fixture reviewer profile.",
      birth_date: "",
      last_active_at: "2026-07-04T09:00:00.000Z"
    };
  }

  function fixtureAttempts() {
    const active = buildFixtureFullAttempt("fixture-active", { status: "in_progress", currentIndex: 42, completed: false });
    const latest = buildFixtureFullAttempt("fixture-submitted", { status: "submitted", currentIndex: 42, completed: true });
    const earlier = buildFixtureFullAttempt("fixture-submitted-2", { status: "submitted", currentIndex: 169, completed: true });
    const oldest = buildFixtureFullAttempt("fixture-submitted-3", { status: "submitted", currentIndex: 169, completed: true });
    earlier.title = "Mock Exam 06";
    earlier.started_at = "2026-06-28T06:00:00.000Z";
    earlier.submitted_at = "2026-06-28T08:46:00.000Z";
    oldest.title = "Mock Exam 05";
    oldest.started_at = "2026-06-21T06:00:00.000Z";
    oldest.submitted_at = "2026-06-21T08:38:00.000Z";
    Object.values(earlier.answers).forEach((answer, index) => {
      if (index % 11 === 0) answer.selected_choice = answer.correct_choice;
    });
    Object.values(oldest.answers).forEach((answer, index) => {
      if (index % 7 === 0) answer.selected_choice = answer.correct_choice;
    });
    earlier.score = scoreAttempt(earlier);
    earlier.percent = resultPercent(earlier);
    oldest.score = scoreAttempt(oldest);
    oldest.percent = resultPercent(oldest);
    return [active, latest, earlier, oldest, buildFixturePracticeAttempt("fixture-practice")];
  }

  function buildFixtureFullAttempt(id, options) {
    const completed = Boolean(options.completed);
    const now = "2026-07-04T09:00:00.000Z";
    const answers = {};
    const questionOrder = [];
    for (let displayNumber = 1; displayNumber <= 170; displayNumber += 1) {
      const answer = fixtureAnswer(id, displayNumber, completed);
      answers[answer.question_id] = answer;
      questionOrder.push(answer.question_id);
    }
    return {
      id,
      user_id: "fixture-user",
      mode: "full",
      title: "Mock Exam",
      practice_category: null,
      exam_version_id: examVersions[6]?.id || "fixture-version-1",
      status: options.status,
      started_at: "2026-07-04T06:00:00.000Z",
      submitted_at: completed ? "2026-07-04T08:54:00.000Z" : null,
      paused_at: null,
      elapsed_seconds: completed ? (2 * 3600 + 54 * 60) : 38,
      current_question_index: options.currentIndex,
      total_questions: 170,
      total_time_seconds: TOTAL_TIME_SECONDS,
      options: { showTimer: true, enablePause: true, shuffleQuestions: false, shuffleAnswers: false },
      question_order: questionOrder,
      answers,
      score: completed ? 142 : null,
      percent: completed ? 83.5 : null,
      timed_out: false,
      created_at: now,
      updated_at: now
    };
  }

  function buildFixturePracticeAttempt(id) {
    const attempt = buildFixtureFullAttempt(id, { status: "submitted", currentIndex: 0, completed: true });
    const kept = Object.values(attempt.answers).filter((answer) => answer.display_number > 20 && answer.display_number <= 40);
    attempt.mode = "practice";
    attempt.title = "Category Practice: Verbal Ability";
    attempt.practice_category = "Verbal Ability";
    attempt.exam_version_id = "fixture-practice-verbal";
    attempt.total_questions = kept.length;
    attempt.total_time_seconds = null;
    attempt.elapsed_seconds = 25 * 60;
    attempt.score = 15;
    attempt.percent = 75;
    attempt.question_order = kept.map((answer) => answer.question_id);
    attempt.answers = Object.fromEntries(kept.map((answer, index) => [answer.question_id, { ...answer, position: index, display_number: index + 1 }]));
    return attempt;
  }

  function fixtureAnswer(attemptId, displayNumber, completed) {
    const group = fixtureGroupForDisplay(displayNumber);
    const correctChoice = fixtureCorrectChoice(displayNumber);
    const selectedChoice = completed ? fixtureSubmittedChoice(displayNumber, correctChoice) : fixtureActiveChoice(displayNumber);
    const now = "2026-07-04T09:00:00.000Z";
    const answer = {
      attempt_id: attemptId,
      user_id: "fixture-user",
      question_id: `${attemptId}-q-${displayNumber}`,
      position: displayNumber - 1,
      display_number: displayNumber,
      original_item_number: displayNumber,
      section: group.section,
      subtopic: fixtureSubtopic(group.section, displayNumber),
      csc_skill: fixtureSubtopic(group.section, displayNumber),
      prompt: fixturePrompt(displayNumber, group.section),
      choices: fixtureChoices(displayNumber),
      correct_choice: correctChoice,
      original_correct_choice: correctChoice,
      explanation: fixtureExplanation(displayNumber, correctChoice),
      stimulus: fixtureStimulus(displayNumber),
      difficulty: displayNumber % 3 === 0 ? "hard" : displayNumber % 2 === 0 ? "medium" : "easy",
      selected_choice: selectedChoice,
      skipped: !completed && fixtureSkippedDisplays().has(displayNumber),
      flagged: fixtureFlaggedDisplays().has(displayNumber),
      time_spent_seconds: completed ? 28 + ((displayNumber * 7) % 96) : (selectedChoice ? 34 + (displayNumber % 25) : 0),
      visit_count: completed ? 1 + (displayNumber % 3 === 0 ? 1 : 0) : (displayNumber <= 50 || displayNumber === 82 ? 1 : 0),
      answer_changes: completed && displayNumber % 17 === 0 ? 1 : 0,
      changed_wrong_to_correct: completed && displayNumber % 34 === 0 ? 1 : 0,
      changed_correct_to_wrong: completed && displayNumber % 51 === 0 ? 1 : 0,
      answer_history: selectedChoice ? [{ choice: selectedChoice, at: now }] : [],
      created_at: now,
      updated_at: now
    };
    if (!completed && displayNumber === 43) {
      answer.time_spent_seconds = 54;
      answer.visit_count = 2;
    }
    if (completed && displayNumber === 43) {
      answer.selected_choice = "B";
      answer.time_spent_seconds = 54;
      answer.flagged = true;
      answer.answer_changes = 1;
    }
    return answer;
  }

  function fixtureGroupForDisplay(displayNumber) {
    return SECTION_GROUPS.find((group) => displayNumber >= group.start && displayNumber <= group.end) || SECTION_GROUPS[0];
  }

  function fixtureSubtopic(section, displayNumber) {
    if (section === "Verbal Ability") return displayNumber % 5 === 0 ? "Reading Comprehension" : "Grammar and Correct Usage";
    if (section === "Numerical Ability") return displayNumber <= 85 ? "Data Interpretation" : "Word Problems";
    if (section === "Analytical Ability") return displayNumber % 2 ? "Logic and Assumptions" : "Symbolic Sequencing";
    return "Public Service Values";
  }

  function fixturePrompt(displayNumber, section) {
    if (displayNumber === 43) return "Which of the following sentences is written correctly?";
    if (displayNumber === 82) return "Based on the chart, which month recorded the highest increase from the previous month?";
    if (section === "Numerical Ability") return `A reviewer answered ${40 + (displayNumber % 9)} questions in ${20 + (displayNumber % 7)} minutes. What rate best describes the work pace?`;
    if (section === "Analytical Ability") return "Choose the option that best completes the logical sequence or conclusion.";
    if (section === "General Information") return "Which statement best reflects ethical and accountable public service?";
    return "Choose the sentence that is grammatically correct and logically clear.";
  }

  function fixtureChoices(displayNumber) {
    if (displayNumber === 43) {
      return [
        { id: "A", text: "Every one of the students were given a handbook." },
        { id: "B", text: "Each of the students were given a handbook." },
        { id: "C", text: "Each of the students was given a handbook." },
        { id: "D", text: "Every one of the students was given a handbook." },
        { id: "E", text: "Each of the students have been given a handbook." }
      ];
    }
    if (displayNumber === 82) {
      return [
        { id: "A", text: "February" },
        { id: "B", text: "March" },
        { id: "C", text: "April" },
        { id: "D", text: "May" },
        { id: "E", text: "January" }
      ];
    }
    return [
      { id: "A", text: "Option A" },
      { id: "B", text: "Option B" },
      { id: "C", text: "Option C" },
      { id: "D", text: "Option D" },
      { id: "E", text: "Option E" }
    ];
  }

  function fixtureCorrectChoice(displayNumber) {
    if (displayNumber === 82) return "B";
    return "C";
  }

  function fixtureSubmittedChoice(displayNumber, correctChoice) {
    const correct = (
      (displayNumber >= 1 && displayNumber <= 54 && displayNumber !== 43) ||
      (displayNumber >= 61 && displayNumber <= 90) ||
      (displayNumber >= 101 && displayNumber <= 133) ||
      (displayNumber >= 141 && displayNumber <= 166)
    );
    return correct ? correctChoice : (correctChoice === "A" ? "B" : "A");
  }

  function fixtureActiveChoice(displayNumber) {
    return fixtureActiveAnsweredDisplays().has(displayNumber) ? fixtureCorrectChoice(displayNumber) : null;
  }

  function fixtureActiveAnsweredDisplays() {
    return new Set([
      1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 41, 42, 43, 47, 50,
      61, 62, 67, 81, 82, 86, 87, 91, 92, 93, 94, 95,
      101, 104, 108, 111, 112, 113, 114, 115,
      141, 148, 151, 152
    ]);
  }

  function fixtureSkippedDisplays() {
    return new Set([45, 64, 85, 103, 144]);
  }

  function fixtureFlaggedDisplays() {
    return new Set([42, 49, 62, 84, 104, 146, 160]);
  }

  function fixtureExplanation(displayNumber, correctChoice) {
    if (displayNumber === 43) return "Each is singular, so the verb should be singular: was. This keeps subject-verb agreement consistent.";
    if (displayNumber === 82) return "The combined regional bars increase most sharply from February to March in the chart.";
    return `Choice ${correctChoice} best matches the tested CSC skill for this item.`;
  }

  function fixtureStimulus(displayNumber) {
    if (displayNumber >= 81 && displayNumber <= 85) return fixtureChartStimulus();
    const readingSets = [
      { start: 47, end: 50, id: "fixture-reading-a", title: "Public information notice" },
      { start: 73, end: 76, id: "fixture-reading-b", title: "Community preparedness passage" },
      { start: 77, end: 80, id: "fixture-reading-c", title: "Workplace communication passage" }
    ];
    const set = readingSets.find((entry) => displayNumber >= entry.start && displayNumber <= entry.end);
    if (!set) return null;
    return {
      id: set.id,
      kind: "reading",
      label: `Questions ${set.start}-${set.end} refer to the passage below.`,
      title: set.title,
      description: "Read the shared passage carefully before answering the connected questions.",
      alt: "A shared reading passage used by the connected verbal questions."
    };
  }

  function fixtureChartStimulus() {
    return {
      id: "fixture-chart-a",
      label: "Questions 81-85 refer to the chart below.",
      title: "Monthly Sales (in Million PHP) by Region - 2024",
      description: "Grouped monthly sales chart for Luzon, Visayas, and Mindanao.",
      chartType: "grouped-bars",
      xLabel: "Month",
      yLabel: "Sales (Million PHP)",
      headers: ["Month", "Luzon", "Visayas", "Mindanao"],
      rows: [
        ["Jan", 70, 50, 30],
        ["Feb", 80, 55, 35],
        ["Mar", 90, 60, 40],
        ["Apr", 95, 65, 45],
        ["May", 110, 70, 50]
      ],
      series: [
        { label: "Luzon", color: "#214d98", values: [70, 80, 90, 95, 110] },
        { label: "Visayas", color: "#159f9b", values: [50, 55, 60, 65, 70] },
        { label: "Mindanao", color: "#ff9f2f", values: [30, 35, 40, 45, 50] }
      ],
      alt: "Luzon rises from 70 to 110, Visayas from 50 to 70, and Mindanao from 30 to 50 across January to May."
    };
  }

  function applyProductionQuestionFixture(attempt, questionId) {
    const source = questionsById.get(questionId);
    if (!source) return attempt.current_question_index;
    const related = source.stimulus?.id
      ? questionBank.filter((question) => question.version === source.version && question.stimulus?.id === source.stimulus.id)
      : [source];
    for (const question of related) {
      const target = Object.values(attempt.answers).find((answer) => answer.display_number === question.itemNumber);
      if (!target) continue;
      Object.assign(target, {
        section: question.section,
        subtopic: question.subtopic,
        csc_skill: question.cscSkill,
        prompt: question.prompt,
        choices: question.choices.map((choice) => ({ ...choice })),
        correct_choice: question.correctChoice,
        original_correct_choice: question.correctChoice,
        explanation: question.explanation,
        stimulus: question.stimulus || null,
        difficulty: question.difficulty,
        selected_choice: null,
        skipped: false
      });
    }
    return source.itemNumber - 1;
  }

  function normalizeAttempt(row, lean = false) {
    const answers = {};
    for (const answer of row.attempt_answers || []) {
      answers[answer.question_id] = {
        ...answer,
        choices: toArray(answer.choices),
        stimulus: answer.stimulus || null,
        answer_history: lean ? [{ ms: answer.ms }] : toArray(answer.answer_history)
      };
    }
    const attempt = {
      ...row,
      question_order: toArray(row.question_order),
      options: lean ? Object.fromEntries(LEAN_OPTIONS.filter((key) => row[key] != null).map((key) => [key, row[key]])) : row.options || {},
      answers,
      lean
    };
    if (attempt.total_time_seconds && !attempt.options?.timerClock) {
      ensureAttemptClock(attempt);
      attempt._clockMigrated = !lean;
    }
    return attempt;
  }

  function attemptRecoveryKey(attemptId) {
    const userId = app.session?.user?.id;
    return userId ? `${ATTEMPT_RECOVERY_KEY_PREFIX}:${userId}:${attemptId}` : "";
  }

  function persistCurrentAttemptRecovery() {
    if (app.view.name !== "exam") return;
    persistAttemptRecovery(getAttempt(app.view.attemptId));
  }

  function persistAttemptRecovery(attempt) {
    const key = attemptRecoveryKey(attempt?.id);
    if (!key || app.fixtureMode || attempt.lean || !["in_progress", "paused"].includes(attempt.status)) return;
    const answers = {};
    Object.values(attempt.answers || {}).forEach((answer) => {
      answers[answer.question_id] = {
        selected_choice: answer.selected_choice || null,
        skipped: Boolean(answer.skipped),
        flagged: Boolean(answer.flagged),
        time_spent_seconds: Number(answer.time_spent_seconds || 0),
        visit_count: Number(answer.visit_count || 0),
        first_seen_at: answer.first_seen_at || null,
        last_seen_at: answer.last_seen_at || null,
        first_answered_at: answer.first_answered_at || null,
        last_answered_at: answer.last_answered_at || null,
        answer_changes: Number(answer.answer_changes || 0),
        changed_wrong_to_correct: Number(answer.changed_wrong_to_correct || 0),
        changed_correct_to_wrong: Number(answer.changed_correct_to_wrong || 0),
        answer_history: toArray(answer.answer_history)
      };
    });
    try {
      localStorage.setItem(key, JSON.stringify({
        version: 1,
        attemptId: attempt.id,
        savedAt: nowIso(),
        current_question_index: attempt.current_question_index,
        answers
      }));
    } catch {
      // Cloud autosave remains authoritative when browser storage is unavailable.
    }
  }

  // This device's unsaved copy of an open run, when it is newer than the saved one.
  function newerRecovery(attempt) {
    const key = attemptRecoveryKey(attempt?.id);
    if (!key || !["in_progress", "paused"].includes(attempt.status)) return null;
    try {
      const recovery = JSON.parse(localStorage.getItem(key) || "null");
      if (!recovery || recovery.version !== 1 || recovery.attemptId !== attempt.id) return null;
      const recoveryTime = Date.parse(recovery.savedAt || "");
      const cloudTime = Date.parse(attempt.updated_at || "");
      return Number.isFinite(recoveryTime) && !(Number.isFinite(cloudTime) && recoveryTime <= cloudTime) ? recovery : null;
    } catch {
      return null;
    }
  }

  function applyAttemptRecovery(attempt) {
    const recovery = newerRecovery(attempt);
    if (!recovery) return false;
    try {
      attempt.current_question_index = Math.min(
        Math.max(0, Number(recovery.current_question_index) || 0),
        Math.max(0, attempt.total_questions - 1)
      );
      Object.entries(recovery.answers || {}).forEach(([questionId, saved]) => {
        const answer = attempt.answers[questionId];
        if (!answer || !saved) return;
        Object.assign(answer, saved, { answer_history: toArray(saved.answer_history) });
      });
      return true;
    } catch {
      return false;
    }
  }

  function clearAttemptRecovery(attemptId) {
    const key = attemptRecoveryKey(attemptId);
    if (!key) return;
    try {
      localStorage.removeItem(key);
    } catch {
      // Recovery cleanup is best-effort only.
    }
  }

  function toArray(value) {
    return Array.isArray(value) ? value : [];
  }

  function setView(view) {
    const previousView = app.view.name;
    if (isGuest() && !AU_GUEST_VIEWS.includes(view.name)) view = { name: "friends" };
    if (isGuest() && view.step === "new") view = { name: "create", step: "save" };
    chLeave(view.name);
    if (view.name !== previousView) app.cameFrom = previousView;
    // Results keep the tab they were opened from, so coming back from Review still returns there.
    if (view.name === "results" && previousView !== "review") app.cameFromResults = previousView === "recent" ? ["recent-page", "Progress"] : ["dashboard", "Home"];
    if ((view.name === "create" || view.name === "signin") && app.view.name !== view.name) app.toast = "";
    app.view = view;
    app.audioMenuOpen = false;
    render();
    if (view.name === "results" && previousView !== "results") playSound("confirmation");
  }

  function render() {
    drawSafely(drawView);
  }

  function renderExam() {
    drawSafely(getAttempt(app.view.attemptId)?.lean ? drawView : drawExam);
  }

  // Every screen draws through here, so a mistake in one question or page shows a way out instead of a blank page.
  function drawSafely(draw) {
    try {
      draw();
    } catch (error) {
      console.error(error);
      renderCrash();
    }
  }

  // Plain markup on purpose: it must not depend on a helper that may be the broken one.
  function renderCrash() {
    persistCurrentAttemptRecovery();
    const attempt = app.view.name === "exam" ? getAttempt(app.view.attemptId) : null;
    const open = attempt?.status === "in_progress";
    if (open) startExamTick(attempt);
    const home = app.view.name === "dashboard";
    root.innerHTML = `
      <div class="gx" data-theme="dark"><div class="gx-page"><main class="gx-pagebody gx-center">
        <section class="gx-system gx-card" role="alert" data-crash>
          <span class="gx-modal-badge is-danger" aria-hidden="true">!</span>
          <h1>${attempt ? "This question didn't open" : "This page didn't open"}</h1>
          <p>${attempt ? "Something went wrong on our side. Your answers so far are kept." : "Something went wrong on our side. Your saved progress is not affected."}</p>
          ${open && attempt.total_time_seconds ? `<p class="gx-muted">The exam clock is still running.</p>` : ""}
          <div class="gx-modal-actions is-wrap">
            ${home ? "" : `<button class="gx-btn is-quiet" data-action="dashboard" type="button">Go to Home</button>`}
            <button class="gx-btn ${open ? "" : "is-primary"}" data-action="${home ? "reload-app" : "crash-retry"}" type="button">Try again</button>
            ${open && attempt.total_questions > 1 ? `<button class="gx-btn is-primary" data-action="crash-skip" type="button">${attempt.current_question_index < attempt.total_questions - 1 ? "NEXT QUESTION" : "PREVIOUS QUESTION"}</button>` : ""}
          </div>
        </section>
      </main></div></div>`;
  }

  function drawView() {
    clearInterval(app.timerId);
    app.timerId = null;
    clearInterval(app.paperPollId);
    app.paperPollId = null;
    root.dataset.fixture = app.fixtureMode ? app.fixtureState : "";
    root.dataset.view = app.view.name;
    root.classList.toggle("fixture-mode", app.fixtureMode);

    if (RUN_TEXT_VIEWS.includes(app.view.name) && getAttempt(app.view.attemptId)?.lean) {
      drawRunWait(false);
      loadRun(app.view.attemptId);
      return;
    }

    if (app.view.name === "boot") return renderLoading();
    if (app.view.name === "fatal") return renderFatal(app.fatal?.title || "Application unavailable", app.fatal?.message || "Syorpass could not start.");
    if (app.view.name === "config") return renderConfig();
    if (app.view.name === "create") return renderCreateAccount();
    if (app.view.name === "signin") return renderSignIn();
    if (app.view.name === "dashboard") return renderDashboard();
    if (app.view.name === "setup") return renderSetup();
    if (app.view.name === "exam") return drawExam();
    if (app.view.name === "results") return renderResults();
    if (app.view.name === "review") return renderReview();
    if (app.view.name === "practice") return renderPractice();
    if (app.view.name === "friends") return renderFriends();
    if (app.view.name === "challenge-play") return renderChallengePlay();
    if (app.view.name === "challenge") return renderChallenge();
    if (app.view.name === "play-setup") return renderPlaySetup();
    if (app.view.name === "solo") return renderSolo();
    if (app.view.name === "solo-end") return renderSoloEnd();
    if (app.view.name === "fix") return renderFix();
    if (app.view.name === "me") return renderMe();
    if (app.view.name === "recent") return renderRecentAttempts();
    if (app.view.name === "mistakes") return renderMistakePicker();
    if (app.view.name === "bookmarks") return renderBookmarks();
  }

  function renderLoading() {
    root.innerHTML = gxPublicPage(`
      <section class="gx-system" aria-live="polite">
        <img class="gx-mark is-large" src="assets/icon.png" alt="" />
        <h1>Loading Syorpass</h1>
        <div class="gx-dots" role="progressbar" aria-label="Loading"><i></i><i></i><i></i></div>
        <p class="gx-muted">Checking your account, question bank and saved progress.</p>
      </section>`, { bare: true });
  }

  function renderFatal(title, message) {
    root.innerHTML = gxPublicPage(`
      <section class="gx-system gx-card" role="alert">
        <span class="gx-modal-badge is-danger" aria-hidden="true">!</span>
        <h1>${escapeHtml(title)}</h1>
        <p>${escapeHtml(message)}</p>
        <p class="gx-muted">Your saved progress is not affected. Reloading usually fixes this.</p>
        <button class="gx-btn is-primary" data-action="reload-app" type="button">RELOAD</button>
      </section>`, { bare: true });
  }

  function renderConfig() {
    root.innerHTML = gxPublicPage(`
      <section class="gx-system gx-card">
        <span class="gx-modal-badge" aria-hidden="true">i</span>
        <h1>Supabase setup required</h1>
        <p>This build needs a project URL and publishable browser key in <code>app/supabase-config.js</code>.</p>
        <pre class="gx-code">window.CSC_SUPABASE_CONFIG = {
  url: "https://project-ref.supabase.co",
  publishableKey: "sb_publishable_..."
};</pre>
        <button class="gx-btn is-primary" data-action="reload-app" type="button">RELOAD</button>
      </section>`, { bare: true });
  }

  // ---- Sign-in, guests and "Save my progress" (2026-11-24) ----
  // New players use Google or join a challenge as a guest (a Supabase anonymous user). Existing email accounts keep
  // signing in. What a guest may do is decided by supabase/guests.sql, not here.
  const AU_GUEST_VIEWS = ["boot", "config", "fatal", "create", "signin", "friends", "challenge", "challenge-play"];
  const AU_CODE_KEY = "csc-join-code";
  const AU_CLAIM_KEY = "csc-guest-claim";
  const AU_NAMES = ["Puyat Pero Pogi", "Kape Kapitan", "Bibo Kid", "Tsamba Queen", "Review Reyna", "Late Nagreview", "Boss Analogy", "Lodi ng Math", "Sagot Sniper"];
  const AU_EYE = `<svg width="24" height="24" viewBox="0 0 24 24" aria-hidden="true"><path d="M2 12q10-15 20 0q-10 15-20 0z" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linejoin="round"/><circle cx="12" cy="12" r="3.4" fill="currentColor"/></svg>`;
  const AU_DICE = `<svg width="28" height="28" viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="5" fill="none" stroke="currentColor" stroke-width="2.6"/>${[[8, 8], [16, 8], [12, 12], [8, 16], [16, 16]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="1.8" fill="currentColor"/>`).join("")}</svg>`;
  const AU_GOOGLE = `<svg width="24" height="24" viewBox="0 0 48 48" aria-hidden="true"><path fill="#4285F4" d="M45.1 24.5c0-1.6-.1-3.1-.4-4.5H24v8.5h11.8a10.1 10.1 0 01-4.4 6.6v5.5h7.1c4.1-3.8 6.6-9.4 6.6-16.1z"/><path fill="#34A853" d="M24 46c6 0 11-2 14.6-5.4l-7.1-5.5c-2 1.3-4.5 2.1-7.5 2.1-5.7 0-10.6-3.9-12.3-9.1H4.3v5.7A22 22 0 0024 46z"/><path fill="#FBBC05" d="M11.7 28.1a13.200 13.200 0 010-8.400v-5.700H4.300a22 22 0 000 19.800z"/><path fill="#EA4335" d="M24 10.700c3.200 0 6.100 1.100 8.400 3.300l6.300-6.300A22 22 0 004.300 14l7.400 5.700c1.700-5.200 6.600-9 12.300-9z"/></svg>`;

  function isGuest() {
    return Boolean(app.session?.user?.is_anonymous);
  }

  // Short-lived and per tab: it only has to survive the trip to Google and back.
  function auStore(key, value) {
    try {
      if (value === undefined) return sessionStorage.getItem(key) || "";
      if (value) sessionStorage.setItem(key, value);
      else sessionStorage.removeItem(key);
    } catch {
      if (value && key === AU_CLAIM_KEY) throw new Error("This browser blocks storage, so your progress can't be moved. Allow storage and try again.");
    }
    return "";
  }

  function auError(error) {
    const text = readableError(error);
    if (/invalid login credentials/i.test(text)) return "That email or password isn't right.";
    if (/email not confirmed/i.test(text)) return "Open the confirmation link in your email first, then log in.";
    if (error?.code === "anonymous_provider_disabled" || /anonymous sign-ins are disabled/i.test(text)) return "Guest play isn't open yet.";
    if (error?.status === 429 || /rate limit/i.test(text)) return "Too many tries from this network. Wait a few minutes and try again.";
    if (/captcha/i.test(text)) return "The bot check didn't pass. Try again.";
    if (/failed to fetch|networkerror|load failed/i.test(text)) return "No connection. Check your internet and try again.";
    return text;
  }

  // The page is not rebuilt while waiting, so nothing typed is lost.
  async function auTask(scope, task) {
    const button = scope.querySelector("[data-au-go]") || scope;
    const label = button.innerHTML;
    auFail("");
    button.disabled = true;
    button.textContent = button.dataset.auGo || "ONE MOMENT…";
    try {
      await task();
    } catch (error) {
      auFail(auError(error));
    } finally {
      button.disabled = false;
      button.innerHTML = label;
    }
  }

  function auFail(message) {
    const box = root.querySelector("[data-au-error]");
    if (!box) return message && showToast(message);
    box.textContent = message;
    box.hidden = !message;
    const input = root.querySelector(".chx-auth .chx-input");
    if (input) input.setAttribute("aria-invalid", String(Boolean(message)));
  }

  function auPage(key, card) {
    const pet = (name, extra = "") => `<img class="${extra}" src="assets/challenge/${name}.webp" alt="" />`;
    chWorld(`auth-${key}`, {
      kind: "is-auth",
      top: `<img class="chx-logo" src="assets/challenge/logo.webp" alt="syorpass" width="966" height="300" />`,
      body: `<div class="chx-sky" aria-hidden="true"><img class="chx-plane" src="assets/challenge/plane.webp" alt="" /><img src="assets/challenge/star.webp" alt="" style="left: 27%; top: 13%" /><img src="assets/challenge/star.webp" alt="" style="right: 4%; top: 22%" /></div>
        <main class="chx-main chx-authmain">${card}</main>
        <div class="chx-crowd" aria-hidden="true"><div>${pet("cat", "is-extra")}${pet("owl")}${pet("fox", "is-extra")}</div><div>${pet("chick")}${pet("penguin")}${pet("panda", "is-extra")}</div></div>
        ${CH_NOTE}${confirmationModal()}`
    });
  }

  function auPanel(key, title, body, back = "show-create") {
    auPage(key, `<section class="chx-auth" aria-labelledby="au-title">
      <div class="chx-authhead">${back ? chIconButton(`data-action="${back}"`, back === "signout" ? "Log out" : "Back", CH_BACK) : ""}<h1 id="au-title">${escapeHtml(title)}</h1></div>
      ${body}
    </section>`);
  }

  const AU_ERROR = `<p class="chx-autherror" id="au-error" data-au-error role="alert" hidden></p>`;

  function auGoogleButton() {
    return `<button class="chx-btn is-white" data-action="au-google" data-au-go="OPENING GOOGLE…" type="button">${AU_GOOGLE}CONTINUE WITH GOOGLE</button>`;
  }

  function auNameField(value) {
    return `<div class="chx-field"><label for="au-nick">Nickname</label><div class="chx-fieldrow"><input id="au-nick" class="chx-input" name="nick" maxlength="20" placeholder="Not your real name" autocomplete="off" aria-describedby="au-error" value="${escapeAttr(value)}" />${chIconButton('data-action="au-dice"', "Spin a random nickname", AU_DICE)}</div></div>`;
  }

  function auEmailField() {
    return `<div class="chx-field"><label for="au-email">Email</label><input id="au-email" class="chx-input" name="email" type="email" autocomplete="email" placeholder="you@example.com" aria-describedby="au-error" value="${escapeAttr(app.resetEmail || "")}" /></div>`;
  }

  function renderCreateAccount() {
    const step = app.view.step || "welcome";
    if (step === "guest") {
      return auPanel(`guest-${app.authCode}`, "Who are you?", `<form class="chx-authform" data-form="au-guest" novalidate>
        <img class="chx-face is-large chx-authface" src="assets/challenge/chick.webp" alt="" />
        ${auNameField(app.session?.user?.user_metadata?.nickname || "")}
        ${AU_ERROR}
        <button class="chx-btn is-mint is-big" data-au-go="JOINING…" type="submit">JOIN THE CHALLENGE</button>
        <p class="chx-authnote">Got an account? <button class="chx-link" data-action="show-signin" type="button">Log in</button></p>
      </form>`);
    }
    if (step === "name") {
      return auPanel("name", "Last step", `<form class="chx-authform" data-form="au-name" novalidate>
        <img class="chx-face is-large chx-authface" src="assets/challenge/chick.webp" alt="" />
        ${auNameField("")}
        <label class="chx-authcheck"><input type="checkbox" name="age" />I'm 13 or older</label>
        ${AU_ERROR}
        <button class="chx-btn is-mint is-big" data-au-go="SAVING…" type="submit">FINISH</button>
      </form>`, "signout");
    }
    if (step === "how") {
      return auPanel("how", "Sign up", `<p class="chx-authnote is-left">One tap, no password to remember. Friends only see your nickname.</p>${AU_ERROR}${auGoogleButton()}
        <p class="chx-authnote">Already playing? <button class="chx-link" data-action="show-signin" type="button">Log in</button></p>`);
    }
    if (step === "save") {
      return auPanel(`save-${app.modal}-${app.busyAction}`, "Save my progress", `<p class="chx-authnote is-left">Sign in once and your challenges move to your account. You can also start your own.</p>${AU_ERROR}${auGoogleButton()}
        <button class="chx-btn is-violet" data-action="show-signin" type="button">LOG IN WITH EMAIL</button>
        <p class="chx-authnote">Not you? <button class="chx-link" data-action="au-leave" type="button">Leave guest mode</button></p>
        <p class="chx-authnote"><button class="chx-link" data-action="delete-profile" type="button">Delete my guest data</button></p>`, "ch-list");
    }
    auPage(`welcome-${app.authNotice}`, `<section class="chx-auth" aria-labelledby="au-title">
      <form class="chx-authform" data-form="au-join" novalidate>
        <h1 id="au-title"><label for="au-code">Got a challenge code?</label></h1>
        <input id="au-code" class="chx-input is-code" name="code" data-ch-code maxlength="6" autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="CODE" aria-describedby="au-error" value="${escapeAttr(chState().joinCode)}" />
        <p class="chx-autherror" id="au-error" data-au-error role="alert" ${app.authNotice ? "" : "hidden"}>${escapeHtml(app.authNotice || "")}</p>
        <button class="chx-btn is-mint is-big" type="submit">JOIN</button>
        <p class="chx-authnote">No account needed.</p>
      </form>
      <div class="chx-or">or</div>
      <div class="chx-authpair"><button class="chx-btn is-yellow" data-action="show-signin" type="button">LOG IN</button><button class="chx-btn is-violet" data-action="au-how" type="button">SIGN UP</button></div>
    </section>`);
  }

  function renderSignIn() {
    const step = app.view.step || "signin";
    if (step === "forgot") {
      return auPanel("forgot", "Reset password", `<form class="chx-authform" data-form="forgot-password" novalidate>
        ${auEmailField()}${AU_ERROR}
        <button class="chx-btn is-yellow" data-au-go="SENDING…" type="submit">SEND RESET LINK</button>
      </form>`, "show-signin");
    }
    if (step === "sent") {
      return auPanel("sent", "Check your email", `<p class="chx-authnote is-left" role="status">If that email has an account, a reset link is on its way. Check spam too, it likes to hide there.</p>
        <button class="chx-btn is-yellow" data-action="show-signin" type="button">BACK TO LOG IN</button>`, "show-signin");
    }
    const busy = app.busyAction === "signin";
    auPanel(`signin-${busy}`, isGuest() ? "Log in to save" : "Welcome back", `${auGoogleButton()}
      <form class="chx-authform" data-form="signin" autocomplete="off" novalidate>
        ${auEmailField()}
        <div class="chx-field"><label for="au-pass">Password</label><div class="chx-fieldrow chx-pass"><input id="au-pass" class="chx-input" name="password" type="password" autocomplete="off" aria-describedby="au-error" />${chIconButton('data-action="toggle-password"', "Show password", AU_EYE)}</div></div>
        ${AU_ERROR}
        <button class="chx-btn is-yellow" data-au-go="LOGGING IN…" type="submit" ${busy ? "disabled" : ""}>${busy ? "LOGGING IN…" : "LOG IN"}</button>
      </form>
      <div class="chx-authlinks"><button class="chx-link" data-action="forgot-password" type="button">Forgot password?</button>${isGuest() ? "" : `<button class="chx-link" data-action="au-how" type="button">Sign up</button>`}</div>`, isGuest() ? "au-save" : "show-create");
  }

  async function auSubmit(form, data) {
    const name = form.dataset.form;
    if (name === "au-join") {
      const code = String(data.code || "").trim().toUpperCase();
      if (!/^[A-HJ-NP-Z2-9]{6}$/.test(code)) return auFail("Codes are 6 letters and numbers, like K7QX2M."), true;
      chState().joinCode = app.authCode = code;
      auStore(AU_CODE_KEY, code);
      setView({ name: "create", step: "guest" });
      return true;
    }
    if (name === "au-guest") {
      const nick = auNick(data.nick);
      if (nick) await auTask(form, () => auPlayAsGuest(nick));
      return true;
    }
    if (name === "au-name") {
      const nick = auNick(data.nick);
      if (nick && !data.age) auFail("Tick the box to confirm you are 13 or older.");
      else if (nick) await auTask(form, () => auFinishAccount(nick));
      return true;
    }
    if (name === "signin") {
      if (!/^\S+@\S+\.\S+$/.test(String(data.email || "").trim())) auFail("That email looks off. Check it and try again.");
      else if (!data.password) auFail("Enter your password.");
      else await auTask(form, () => signIn(data));
      return true;
    }
    if (name === "forgot-password") {
      await auTask(form, () => sendPasswordReset(data));
      return true;
    }
    return false;
  }

  function auNick(value) {
    const nick = String(value || "").trim().replace(/\s+/g, " ");
    if (nick.length >= 2) return nick;
    auFail("Pick a nickname with at least 2 letters, or tap the dice.");
    return "";
  }

  async function auPlayAsGuest(nick) {
    if (app.fixtureMode) return showToast("Joining works with a real connection.");
    if (!app.session) {
      const captchaToken = await window.CSC_CAPTCHA();
      const { data, error } = await app.client.auth.signInAnonymously({ options: { data: { nickname: nick }, captchaToken } });
      if (error) throw error;
      app.session = data.session;
    }
    await enterApp();
    await chJoin(app.authCode);
  }

  // A first Google sign-in has no nickname yet. Friends see the nickname, so no profile is made before it is chosen.
  async function auFinishAccount(nick) {
    if (app.fixtureMode) return setView({ name: "dashboard" });
    const { data, error } = await app.client.auth.updateUser({ data: { nickname: nick, display_name: nick } });
    if (error) throw error;
    app.session.user = data.user;
    // The challenge rules read the nickname from the session token, so fetch a fresh one now.
    await app.client.auth.refreshSession();
    await enterApp();
  }

  async function auGoogle() {
    if (app.fixtureMode) return showToast("Google opens on the live app.");
    if (isGuest()) await auStartClaim();
    const { error } = await app.client.auth.signInWithOAuth({ provider: "google", options: { redirectTo: `${location.origin}${location.pathname}`, queryParams: { prompt: "select_account" } } });
    if (error) throw error;
  }

  async function auStartClaim() {
    if (!(await chOutbox().flush())) throw new Error("Your last answers are still saving. Try again in a moment.");
    auStore(AU_CLAIM_KEY, await chRpc("start_guest_claim"));
  }

  async function auClaim() {
    const token = auStore(AU_CLAIM_KEY);
    if (!token) return "";
    try {
      const { moved } = await chRpc("claim_guest", { p_token: token });
      auStore(AU_CLAIM_KEY, "");
      return moved ? `Saved. ${chCount(moved, "challenge")} moved to your account.` : "You're signed in. No guest challenges needed moving.";
    } catch (error) {
      if (["P0002", "42501"].includes(error?.code)) {
        auStore(AU_CLAIM_KEY, "");
        return readableError(error);
      }
      return "Your guest challenges haven't moved yet. Reload to try again.";
    }
  }

  // Every way in (reload, Google, email, guest) ends here, once per sign-in.
  function enterApp() {
    app.entering ||= (async () => {
      const user = app.session.user;
      if (app.enteredUser !== user.id) {
        app.ch = null;
        app.attempts = [];
        app.dirtyAttempts.clear();
        app.dirtyAnswers.clear();
        app.enteredUser = user.id;
      }
      app.authNotice = "";
      let notice = "";
      app.needsName = false;
      if (isGuest()) {
        // Back on the guest session means the sign-in did not happen: its one-time token is dropped.
        auStore(AU_CLAIM_KEY, "");
        app.profile = { user_id: user.id, name: user.user_metadata?.nickname || "Guest", nickname: user.user_metadata?.nickname || "Guest", email: "", avatar_preset: 0 };
        app.draft = null;
        app.updates = [];
      } else {
        notice = await auClaim();
        await loadUserData();
      }
      app.modal = null;
      if (app.needsName) setView({ name: "create", step: "name" });
      else setView(requestedView() || { name: "dashboard" });
      if (app.passwordRecovery) openModal("password");
      if (notice) showToast(notice);
    })().finally(() => { app.entering = null; });
    return app.entering;
  }

  async function auHandleClick(target, action) {
    if (action === "show-create" && !isGuest()) return setView({ name: "create" }), true;
    if (action === "show-signin") return setView({ name: "signin" }), true;
    if (action === "forgot-password") {
      app.resetEmail = root.querySelector("#au-email")?.value || app.resetEmail || "";
      return setView({ name: "signin", step: "forgot" }), true;
    }
    if (action === "au-how") return setView({ name: "create", step: "how" }), true;
    if (action === "au-save") return setView({ name: "create", step: "save" }), true;
    if (action === "au-google") return await auTask(target, auGoogle), true;
    if (action === "au-dice") {
      const input = root.querySelector("#au-nick");
      const left = AU_NAMES.filter((name) => name !== input.value);
      input.value = left[Math.floor(Math.random() * left.length)];
      return auFail(""), true;
    }
    if (action === "au-leave") {
      if (!target.dataset.sure) {
        target.dataset.sure = "1";
        target.textContent = "Tap again to leave. Your guest scores can't come back.";
        return true;
      }
      if (app.fixtureMode) return setView({ name: "create" }), true;
      await signOut();
      return true;
    }
    return false;
  }

  // Wide screens show the wordmark, narrow ones the icon (game.css).
  function gxBrand() {
    return `<strong class="gx-brand"><span class="gx-logo" role="img" aria-label="Syorpass"></span></strong>`;
  }

  function gxPublicPage(content, { bare = false } = {}) {
    const theme = gxTheme();
    return `
      <div class="gx" data-theme="${theme}">
        <div class="gx-page">
          <header class="gx-appbar">
            ${gxBrand()}
            <div class="gx-appbar-end"></div>
          </header>
          <main class="gx-pagebody ${bare ? "gx-center" : ""}">${content}</main>
          <p class="gx-note gx-public-note">Independent practice tool. Not affiliated with or endorsed by the Civil Service Commission.</p>
        </div>
        ${toast()}
      </div>`;
  }

  function renderSetup() {
    const draftOptions = { ...DEFAULT_OPTIONS, ...(app.draft?.options || {}) };
    const savedVersionId = draftOptions.versionId || examVersions[0]?.id;
    const paperMode = Boolean(draftOptions.paperMode);
    const shelf = gxSealShelf();
    const content = `
      <form class="gx-home" data-form="setup">
        <div class="gx-review-head">
          <div><h1>Real Exam</h1><p class="gx-muted">${examVersions.length} full mocks, each 170 questions in 3 hours 10 minutes. Pause and resume anytime. A pass needs 80%.</p></div>
        </div>
        <div class="gx-split">
          <fieldset class="gx-card gx-fieldset">
            <legend class="gx-card-head"><h2>Pick a mock <span class="gx-muted">${shelf.earned.length} of ${shelf.versions.length} passed</span></h2></legend>
            <div class="gx-version-grid">
              ${shelf.versions.map((version) => {
                const label = String(version.number).padStart(2, "0");
                const note = version.earned ? `Passed · best ${Math.round(version.best)}%` : version.active ? "In progress" : version.runs ? `Best ${Math.round(version.best)}%` : "Not taken";
                return `<label class="gx-version ${version.earned ? "is-earned" : ""}"><input type="radio" name="versionId" value="${escapeAttr(version.id)}" ${version.id === savedVersionId ? "checked" : ""} /><strong>${version.earned ? gxPassTick() : ""}Mock ${label}</strong><small>${note}</small></label>`;
              }).join("")}
            </div>
          </fieldset>
          <section class="gx-card">
            <fieldset class="gx-fieldset">
              <legend class="gx-card-head"><h2>How you'll answer</h2></legend>
              <div class="gx-choicecards">
                <label class="gx-choicecard"><input type="radio" name="answerMode" value="screen" ${paperMode ? "" : "checked"} /><strong>On screen</strong><small>Tap your answers in the app</small></label>
                <label class="gx-choicecard"><input type="radio" name="answerMode" value="paper" ${paperMode ? "checked" : ""} /><strong>Paper answer sheet</strong><small>Print, shade, scan to grade</small></label>
              </div>
            </fieldset>
            <label class="gx-switch ${paperMode ? "is-disabled" : ""}"><span>Shuffle questions</span><input type="checkbox" name="shuffleQuestions" ${!paperMode && draftOptions.shuffleQuestions ? "checked" : ""} ${paperMode ? "disabled" : ""} /><i aria-hidden="true"></i></label>
            <label class="gx-switch ${paperMode ? "is-disabled" : ""}"><span>Shuffle answer choices</span><input type="checkbox" name="shuffleAnswers" ${!paperMode && draftOptions.shuffleAnswers ? "checked" : ""} ${paperMode ? "disabled" : ""} /><i aria-hidden="true"></i></label>
            ${paperMode ? `<div class="gx-note-box"><strong>Two printable pages</strong><span>Page 1: items 1–85 · Page 2: items 86–170. Use a black pen.</span><button class="gx-btn" data-action="print-paper-sheets" type="button">Print answer sheets</button></div>` : ""}
            <p class="gx-muted">${paperMode ? "Scans stay on this device. Only your confirmed answers are saved." : "Your progress saves automatically."}</p>
            <button class="gx-btn is-primary" data-action="setup-submit" type="button" ${app.busyAction === "start" ? "disabled" : ""}>${app.busyAction === "start" ? "STARTING…" : paperMode ? "START PAPER EXAM" : "START MOCK EXAM"}</button>
          </section>
        </div>
        <section class="gx-card">
          <div class="gx-card-head"><h2>What's in each mock</h2></div>
          <div class="gx-sectionrow">
            ${SECTION_GROUPS.map((group) => `<div style="${gxToneStyle(group.section)}"><strong>${escapeHtml(group.section)}</strong><span>Items ${group.range} · ${group.end - group.start + 1} questions</span></div>`).join("")}
          </div>
        </section>
        <p class="gx-note">These mock exams are independently created and are not affiliated with or endorsed by the Civil Service Commission.</p>
      </form>`;
    root.innerHTML = gxShell(content, "setup", ["dashboard", "Home"]);
  }

  function drawExam() {
    const attempt = getAttempt(app.view.attemptId);
    if (!attempt) return setView({ name: "dashboard" });
    if (["submitted", "timed_out"].includes(attempt.status)) return openAttempt(attempt.id);
    if (isPaperAttempt(attempt) && paperPhase(attempt) !== "answering") return renderPaperWorkflow(attempt);
    materializeQuestionClock(attempt);
    const current = currentAnswer(attempt);
    if (!current) return setView({ name: "dashboard" });
    const remaining = timeRemaining(attempt);
    const linked = linkedStimulusAnswers(attempt, current);
    const isPaused = attempt.status === "paused";
    const paperMode = isPaperAttempt(attempt);
    const existingNav = root.querySelector(".gx-rail-in");
    if (existingNav) app.examNavScrollTop = existingNav.scrollTop;
    // Every action re-renders the screen, so keep the reader where they were: same question keeps the page and
    // passage scroll; a new question in the same passage set keeps the passage scroll and starts the page at the top.
    const previous = app.examScroll || {};
    const keepPage = previous.attemptId === attempt.id && previous.questionId === current.question_id;
    const keepStim = keepPage || (previous.attemptId === attempt.id && current.stimulus?.id && previous.stimulusId === current.stimulus.id);
    const pageTop = keepPage ? root.querySelector(".gx")?.scrollTop || 0 : 0;
    const stimTop = keepStim ? root.querySelector(".gx-stim")?.scrollTop || 0 : 0;
    app.examScroll = { attemptId: attempt.id, questionId: current.question_id, stimulusId: current.stimulus?.id || "" };
    ensureAttemptClock(attempt);

    const version = examVersions.find((candidate) => candidate.id === attempt.exam_version_id);
    const versionNumber = app.fixtureMode ? 7 : version?.number;
    const runLabel = attempt.mode === "practice" ? escapeHtml(attempt.title || "Practice") : `Mock Exam ${versionNumber ? String(versionNumber).padStart(2, "0") : ""}`.trim();
    root.innerHTML = gxExamScreen(attempt, current, linked, { remaining, isPaused, paperMode, runLabel });
    // Restore synchronously, before paint, so the page never flashes at the top.
    const page = root.querySelector(".gx");
    if (page && pageTop) page.scrollTop = pageTop;
    const stim = root.querySelector(".gx-stim");
    if (stim && stimTop) stim.scrollTop = stimTop;

    startExamTick(attempt);
    requestAnimationFrame(() => {
      const nav = root.querySelector(".gx-rail-in");
      if (nav) nav.scrollTop = app.examNavScrollTop;
    });
  }

  // One clock at a time: answering redraws the exam without going through render().
  function startExamTick(attempt) {
    clearInterval(app.timerId);
    app.timerId = null;
    if ((app.fixtureMode && !QA_TIMING_ENABLED) || attempt.status !== "in_progress" || app.modal === "timeout") return;
    app.timerId = setInterval(() => tickAttempt(attempt.id), 1000);
  }

  // ---- Game-style exam screen (game.css). Reuses the existing data-action / data-choice / data-goto wiring. ----
  const GX_TONES = { "General Information": "general", "Verbal Ability": "verbal", "Numerical Ability": "numerical", "Analytical Ability": "analytical" };

  // One night look for the whole app (redesign plan, 2026-11-29); the light theme was retired.
  function gxTheme() {
    return "dark";
  }

  function gxTone(section) {
    return GX_TONES[section] || "numerical";
  }

  function gxToneStyle(section) {
    const tone = gxTone(section);
    return `--tone: var(--${tone}); --tone-ink: var(--${tone}-ink); --seg-color: var(--${tone});`;
  }

  function gxIcon(name, size = 20) {
    const paths = {
      x: `<path d="M6 6l12 12M18 6L6 18"/>`,
      sun: `<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>`,
      moon: `<path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z"/>`,
      pause: `<path d="M9 5v14M15 5v14"/>`,
      flag: `<path d="M5 21V4h13l-3 4.5 3 4.5H5"/>`,
      menu: `<path d="M4 6h16M4 12h16M4 18h16"/>`,
      clock: `<circle cx="12" cy="13" r="8"/><path d="M12 9v4l2.5 2M9.5 2.5h5"/>`,
      crown: `<path d="M3 8l4.5 4L12 5l4.5 7L21 8l-2 11H5z" fill="currentColor"/>`,
      bomb: `<circle cx="10" cy="14.5" r="6.5"/><path d="M6.8 13a3.3 3.3 0 0 1 2.5-2.7"/><path d="M13.6 9.6l1.9-1.9"/><path d="M15.5 7.7c.8-1.6 2.4-2.2 3.6-1.4"/><path d="M20.5 2.5v1.6M22.5 4.7h-1.6M21.9 3.1l-1 1"/>`,
      sound: `<path d="M4 9.5v5h4l5 4v-13l-5 4z"/><path d="M16.5 9a4.5 4.5 0 0 1 0 6M19 6.5a8 8 0 0 1 0 11"/>`,
      mute: `<path d="M4 9.5v5h4l5 4v-13l-5 4z"/><path d="M17 9.5l5 5M22 9.5l-5 5"/>`,
      camera: `<path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.6"/>`,
      back: `<path d="M15 18l-6-6 6-6"/>`,
      refresh: `<path d="M20 12a8 8 0 1 1-2.3-5.6M20 4v4h-4"/>`
    };
    return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths[name] || ""}</svg>`;
  }

  function gxSectionGroups(attempt) {
    const answers = Object.values(attempt.answers).sort(byPosition);
    if (attempt.mode === "practice") {
      const section = answers[0]?.section || "Practice";
      return [{ section, label: attempt.practice_category || "Practice", start: 1, end: answers.length, answers }];
    }
    return SECTION_GROUPS.map((group) => ({ ...group, answers: answers.filter((answer) => answer.display_number >= group.start && answer.display_number <= group.end) }))
      .filter((group) => group.answers.length);
  }

  function gxPace(attempt, remaining) {
    if (attempt.mode === "practice" || !attempt.total_time_seconds || attempt.options?.showTimer === false) return null;
    const perItem = attempt.total_time_seconds / Math.max(1, attempt.total_questions);
    const left = attempt.total_questions - answeredCount(attempt);
    const minutes = Math.round((remaining - left * perItem) / 60);
    if (Math.abs(minutes) < 1) return { text: "On pace", tone: "is-ahead" };
    return minutes > 0 ? { text: `${minutes} min ahead of pace`, tone: "is-ahead" } : { text: `${-minutes} min behind pace`, tone: "is-behind" };
  }

  function gxSealSvg(groups, total, size = 140) {
    const r = 60;
    const circumference = 2 * Math.PI * r;
    let offset = 0;
    const rings = groups.map((group) => {
      const length = (group.answers.length / total) * circumference;
      const done = (group.answers.filter((answer) => answer.selected_choice).length / Math.max(1, group.answers.length)) * length;
      const tone = gxTone(group.section);
      const gap = groups.length > 1 ? 2 : 0;
      const out = `<circle cx="80" cy="80" r="${r}" stroke="var(--${tone})" stroke-opacity=".22" stroke-dasharray="${Math.max(0, length - gap).toFixed(1)} 400" stroke-dashoffset="${(-offset).toFixed(1)}"/>`
        + (done > 0 ? `<circle cx="80" cy="80" r="${r}" stroke="var(--${tone})" stroke-dasharray="${Math.max(0, Math.min(done, length - gap)).toFixed(1)} 400" stroke-dashoffset="${(-offset).toFixed(1)}"/>` : "");
      offset += length;
      return out;
    }).join("");
    const answered = groups.reduce((sum, group) => sum + group.answers.filter((answer) => answer.selected_choice).length, 0);
    return `<svg width="${size}" height="${size}" viewBox="0 0 160 160" role="img" aria-label="${answered} of ${total} answered">
      <circle cx="80" cy="80" r="74" fill="none" stroke="var(--line-strong)" stroke-width="3" stroke-dasharray="3 6"/>
      <g transform="rotate(-90 80 80)" fill="none" stroke-width="14">${rings}</g>
      <circle cx="80" cy="80" r="44" fill="var(--surface-2)"/>
      <text x="80" y="80" text-anchor="middle" font-weight="900" font-size="28" fill="var(--text)">${answered}</text>
      <text x="80" y="100" text-anchor="middle" font-weight="800" font-size="13" fill="var(--muted)">of ${total}</text>
    </svg>`;
  }

  function gxProgressBar(attempt, current, groups) {
    const segments = groups.map((group) => {
      const answered = group.answers.filter((answer) => answer.selected_choice).length;
      const isCurrent = group.answers.some((answer) => answer.position === current.position);
      return `<div class="gx-seg ${isCurrent ? "is-current" : ""}" style="flex: ${group.answers.length}; ${gxToneStyle(group.section)}"><i style="width: ${(answered / Math.max(1, group.answers.length)) * 100}%; background: var(--${gxTone(group.section)})"></i></div>`;
    }).join("");
    return `<div class="gx-segs" role="img" aria-label="${groups.map((group) => `${group.label || group.section} ${group.answers.filter((answer) => answer.selected_choice).length} of ${group.answers.length}`).join(", ")}">${segments}</div>`;
  }

  function gxRail(attempt, current, groups) {
    const openSection = app.gxOpenSection && groups.some((group) => group.section === app.gxOpenSection) ? app.gxOpenSection : current.section;
    const open = groups.find((group) => group.section === openSection) || groups[0];
    const sealLabel = attempt.mode === "practice" ? "Practice set" : "This mock";
    const sealNote = attempt.mode === "practice" ? "Fills as you answer." : "Fills as you answer. A pass needs 80% or more.";
    // Paper: answers live on the printed sheet, so the map only moves you around; no answered counts.
    const paper = isPaperAttempt(attempt);
    const range = (group) => `${group.answers[0]?.display_number || 1}–${group.answers[group.answers.length - 1]?.display_number || attempt.total_questions}`;
    const pace = paper ? gxPace(attempt, timeRemaining(attempt)) : null;
    return `
      <aside class="gx-rail ${app.examNavOpen ? "is-open" : ""}" aria-label="${paper ? "Question map" : "Progress and question map"}"><div class="gx-rail-in">
        ${paper ? `<div class="gx-jumphead"><h2>Jump to an item</h2><small>Page ${(current.display_number || current.position + 1) <= 85 ? 1 : 2}</small></div>` : `<div class="gx-seal">${gxSealSvg(groups, attempt.total_questions)}<p><strong>${sealLabel}</strong>${sealNote}</p></div>`}
        ${groups.length > 1 ? `<div class="gx-secs">${groups.map((group) => `
          <button class="gx-sec ${group.section === open.section ? "is-open" : ""}" style="${gxToneStyle(group.section)}" data-action="gx-open-section" data-section="${escapeAttr(group.section)}" type="button" aria-pressed="${group.section === open.section}">
            <span>${escapeHtml(group.label || group.section)}</span>${paper ? `<small class="gx-secrange">${range(group)}</small>` : `<strong>${group.answers.filter((answer) => answer.selected_choice).length}<small>/${group.answers.length}</small></strong>`}
          </button>`).join("")}</div>` : ""}
        <div class="gx-grid-head"><span>${escapeHtml(open.label || open.section)} · ${open.answers[0]?.display_number || 1}–${open.answers[open.answers.length - 1]?.display_number || attempt.total_questions}</span>${app.examNavOpen ? `<button class="gx-icon-btn is-bare" data-action="toggle-exam-nav" type="button" aria-label="Close question map">${gxIcon("x")}</button>` : ""}</div>
        <div class="gx-grid" style="${gxToneStyle(open.section)}">
          ${open.answers.map((answer) => {
            const states = [answer.selected_choice ? "is-answered" : "", answer.skipped && !answer.selected_choice ? "is-skipped" : "", answer.flagged ? "is-flagged" : "", answer.position === current.position ? "is-current" : ""].join(" ");
            const label = `Question ${answer.display_number}${answer.selected_choice ? ", answered" : answer.skipped ? ", skipped" : ", not answered"}${answer.flagged ? ", flagged" : ""}`;
            return `<button class="gx-cell ${states}" data-goto="${answer.position}" type="button" aria-label="${escapeAttr(label)}" ${answer.position === current.position ? "aria-current=\"step\"" : ""}>${answer.display_number}</button>`;
          }).join("")}
        </div>
        ${paper ? `<p class="gx-papernote">Yellow = flagged. Answers live on your sheet, so this map only moves you around.</p>
        <div class="gx-papertip"><img src="assets/challenge/pencil.webp" alt="" width="40" height="40" /><p>${pace ? `${escapeHtml(pace.text.replace(/^./, (c) => c.toUpperCase()))}. ` : ""}Use a black pen and fill each bubble fully.</p></div>` : `<div class="gx-key-legend"><span><i style="background: var(--${gxTone(open.section)})"></i>Answered</span><span><i style="border: 2px solid var(--line-strong)"></i>Skipped</span><span><i style="background: var(--flag); border-radius: 50%"></i>Flagged</span></div>`}
        <button class="gx-btn gx-rail-theme" data-action="${isPaperAttempt(attempt) ? "open-paper-finish" : "open-submit"}" type="button">${isPaperAttempt(attempt) ? "Finish answering" : attempt.mode === "practice" ? "Finish practice" : "Submit exam"}</button>
        <details class="gx-rail-sound"><summary class="gx-btn">${gxIcon(app.audio.sfx ? "sound" : "mute", 18)}Sound and effects</summary><div class="gx-audio">${gxSoundControls()}</div></details>
        <p class="gx-note">Independent practice tool. Not affiliated with the Civil Service Commission.</p>
      </div></aside>`;
  }

  function gxOrderingParts(prompt) {
    const patterns = [/(?:^|\s)(IV|VI|V|III|II|I)\.\s+/g, /(?:^|\s)\((\d+)\)\s+/g, /(?:^|\s)([A-F])\.\s+(?=[A-Z0-9"'])/g];
    for (const pattern of patterns) {
      const markers = [...prompt.matchAll(pattern)];
      if (markers.length < 3) continue;
      // Letter labels must run A, B, C... so an initial or "a.m. B." cannot start a false list.
      if (/^[A-F]$/.test(markers[0][1]) && markers.some((marker, index) => marker[1] !== "ABCDEF"[index])) continue;
      return {
        instruction: prompt.slice(0, markers[0].index).trim(),
        statements: markers.map((marker, index) => ({ label: marker[1], text: prompt.slice(marker.index + marker[0].length, markers[index + 1]?.index ?? prompt.length).trim() }))
      };
    }
    return null;
  }

  function gxQuestionBody(current) {
    const prompt = String(current.prompt || "");
    const selected = current.choices.find((choice) => choice.id === current.selected_choice);
    const analogy = prompt.match(/^(.+?)\s+is to\s+(.+?)\s+as\s+(.+?)\s+is to\s+_{2,}\.?\s*$/i);
    if (analogy) {
      return {
        html: `<h1 class="gx-lead">Which word completes the pair?</h1>
          <div class="gx-analogy" role="group" aria-label="${escapeAttr(prompt)}">
            <div class="gx-tile">${escapeHtml(analogy[1])}</div><span class="gx-isto">is to</span><div class="gx-tile">${escapeHtml(analogy[2])}</div>
            <div class="gx-tile"><span><small>as</small>${escapeHtml(analogy[3])}</span></div><span class="gx-isto">is to</span>
            <div class="gx-tile is-blank ${selected ? "is-filled" : ""}">${selected ? escapeHtml(selected.text).toUpperCase() : "?"}</div>
          </div>`,
        grid: true
      };
    }
    const ordering = /paragraph organization|pag-aayos ng talata|ayos ng talata|paragraph order/i.test(`${current.csc_skill || ""} ${current.subtopic || ""}`) ? gxOrderingParts(prompt) : null;
    if (ordering) {
      return {
        html: `<h1 class="gx-lead">${escapeHtml(ordering.instruction || "Arrange the sentences.")}</h1>
          <ol class="gx-order" style="${gxToneStyle(current.section)}">${ordering.statements.map((statement) => `<li><b>${escapeHtml(statement.label)}</b><span>${escapeHtml(statement.text)}</span></li>`).join("")}</ol>`,
        grid: false
      };
    }
    const shortChoices = current.choices.every((choice) => String(choice.text).length <= 28);
    if (current.stimulus?.kind === "figures") {
      const cells = toArray(current.stimulus.cells);
      return { html: `<h1 class="gx-lead">${escapeHtml(prompt)}</h1><div class="gx-figrow" role="group" aria-label="${escapeAttr(current.stimulus.description || prompt)}">${cells.map((cell, index) => `<div class="gx-tile gx-figtile">${gxFigure(cell, `Figure ${index + 1}`)}</div>`).join("")}<div class="gx-tile gx-figtile is-blank">?</div></div>`, grid: true };
    }
    if (!/number sequence|abstract reasoning/i.test(current.csc_skill || "")) {
      return { html: `<h1 class="gx-prompt ${prompt.length > 160 ? "is-long" : ""}">${escapeHtml(prompt)}</h1>`, grid: shortChoices && !current.stimulus };
    }
    const tile = (term) => /^(_{2,}|\?)$/.test(term) ? `<div class="gx-tile is-blank">?</div>` : `<div class="gx-tile">${gxGlyphs(term)}</div>`;
    const matrix = prompt.match(/^(.*?)Row 1:\s*(.+?)\.\s*Row 2:\s*(.+?)\.\s*Row 3:\s*(.+?)\s*\.?\s*$/i);
    if (matrix) {
      const rows = matrix.slice(2, 5).map((row) => row.split(/\s*,\s*/).map((cell) => cell.replace(/\.$/, "").trim()).filter(Boolean));
      if (rows.every((row) => row.length === 3)) {
        return { html: `<h1 class="gx-lead">${escapeHtml(matrix[1].trim() || "Complete the grid.")}</h1><div class="gx-matrix" role="group" aria-label="${escapeAttr(prompt)}">${rows.flat().map(tile).join("")}</div>`, grid: shortChoices };
      }
    }
    const bracketRows = [...prompt.matchAll(/\[([^\]]+)\]/g)];
    if (bracketRows.length >= 3) {
      const rows = bracketRows.map((match) => match[1].split(/\s*,\s*/));
      const before = prompt.slice(0, bracketRows[0].index).trim();
      const after = prompt.slice(bracketRows.at(-1).index + bracketRows.at(-1)[0].length).replace(/^[.\s]+/, "").trim();
      if (rows.every((row) => row.length === rows[0].length)) {
        return { html: `<h1 class="gx-lead">${escapeHtml(before)}${after ? ` ${escapeHtml(after)}` : ""}</h1><div class="gx-matrix" style="--cols: ${rows[0].length}" role="group" aria-label="${escapeAttr(prompt)}">${rows.flat().map(tile).join("")}</div>`, grid: shortChoices };
      }
    }
    // "Lead text: term, term, term, ____." sequences become a row of tiles.
    const sequence = prompt.match(/^(.*?[?:.])\s+((?:[^,]{1,14},\s*){2,}_{2,})\s*\.?\s*$/) || prompt.match(/^(.*?[?:.])\s+((?:[^,]{1,14},\s*){2,}[^,]{1,14})\s*\.?\s*$/);
    if (sequence && (sequence[2].includes("_") || /[?:]$/.test(sequence[1]))) {
      const terms = sequence[2].split(/\s*,\s*/).map((term) => term.trim()).filter(Boolean);
      return { html: `<h1 class="gx-lead">${escapeHtml(sequence[1])}</h1><div class="gx-seqrow" role="group" aria-label="${escapeAttr(prompt)}">${terms.map(tile).join("")}${terms.some((term) => /^_{2,}$/.test(term)) ? "" : tile("?")}</div>`, grid: shortChoices };
    }
    return { html: `<h1 class="gx-prompt ${prompt.length > 160 ? "is-long" : ""}">${escapeHtml(prompt)}</h1>`, grid: shortChoices && !current.stimulus };
  }

  // Figure-series questions: each cell is a hand-authored spec such as "arrow:90 dot:tl:f".
  // Token = shape[:position][:degrees][:f|o][:L|M|S]; unknown shapes draw nothing.
  function gxFigure(spec, label) {
    const POS = { c: [50, 50], tl: [25, 25], tr: [75, 25], bl: [25, 75], br: [75, 75], t: [50, 22], b: [50, 78], l: [22, 50], r: [78, 50] };
    const SIZE = { L: 30, M: 19, S: 8 };
    const POS_EDGE = { tl: [13, 13], tr: [87, 13], bl: [13, 87], br: [87, 87], t: [50, 11], b: [50, 89], l: [11, 50], r: [89, 50] };
    const SIDES = { tri: 3, dia: 4, pent: 5, hex: 6, hept: 7, oct: 8 };
    const xy = (angle, radius) => { const a = angle * Math.PI / 180; return `${(radius * Math.cos(a)).toFixed(2)},${(radius * Math.sin(a)).toFixed(2)}`; };
    const shapes = String(spec || "").trim().split(/\s+/).map((token) => {
      const [shape, ...mods] = token.split(":");
      let pos = "c", rot = 0, fill = "o", size = "";
      for (const mod of mods) {
        if (POS[mod]) pos = mod;
        else if (/^-?\d+$/.test(mod)) rot = Number(mod);
        else if (mod === "f" || mod === "o") fill = mod;
        else if (SIZE[mod]) size = mod;
      }
      const r = SIZE[size || (pos === "c" && shape !== "dot" ? "L" : "S")];
      // Small marks sit near the tile edge so they never touch a large center shape.
      const at = r === SIZE.S && pos !== "c" ? POS_EDGE[pos] : POS[pos];
      const paint = fill === "f" ? 'fill="currentColor"' : 'fill="none"';
      let body = "";
      if (SIDES[shape]) body = `<polygon points="${Array.from({ length: SIDES[shape] }, (_, i) => xy(-90 + (i * 360) / SIDES[shape], r)).join(" ")}" ${paint}/>`;
      else if (shape === "circ") body = `<circle r="${r}" ${paint}/>`;
      else if (shape === "dot") body = `<circle r="${r}" fill="currentColor"/>`;
      else if (shape === "sq") body = `<rect x="${-r * 0.82}" y="${-r * 0.82}" width="${r * 1.64}" height="${r * 1.64}" ${paint}/>`;
      else if (shape === "star") body = `<polygon points="${Array.from({ length: 10 }, (_, i) => xy(-90 + i * 36, i % 2 ? r * 0.45 : r)).join(" ")}" ${paint}/>`;
      else if (shape === "arrow") body = `<path d="M0 ${r}V${-r}M${-r * 0.55} ${-r * 0.42}L0 ${-r}L${r * 0.55} ${-r * 0.42}" fill="none" stroke-linecap="round"/>`;
      else if (shape === "line") body = `<path d="M0 ${-r}V${r}" stroke-linecap="round"/>`;
      else if (shape === "cross") body = `<path d="M0 ${-r}V${r}M${-r} 0H${r}" stroke-linecap="round"/>`;
      else return "";
      return `<g transform="translate(${at[0]} ${at[1]}) rotate(${rot})" stroke="currentColor" stroke-width="${r > 20 ? 4.5 : 3.5}" stroke-linejoin="round">${body}</g>`;
    }).join("");
    return `<svg class="gx-figure" viewBox="0 0 100 100" role="img" aria-label="${escapeAttr(label)}">${shapes}</svg>`;
  }

  // Shapes and arrows are drawn, not left to font fallback, so every glyph has the same size and weight.
  const GX_SHAPES = {
    "■": `<rect x="4" y="4" width="16" height="16" rx="1.5" fill="currentColor"/>`, "□": `<rect x="4.5" y="4.5" width="15" height="15" rx="1.5" fill="none" stroke="currentColor" stroke-width="2.2"/>`,
    "▲": `<path d="M12 3.5 21 20H3z" fill="currentColor"/>`, "△": `<path d="M12 4.5 20 19.5H4z" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linejoin="round"/>`,
    "●": `<circle cx="12" cy="12" r="8.5" fill="currentColor"/>`, "○": `<circle cx="12" cy="12" r="8" fill="none" stroke="currentColor" stroke-width="2.2"/>`,
    "◆": `<path d="M12 2.5 21.5 12 12 21.5 2.5 12z" fill="currentColor"/>`, "◇": `<path d="M12 3.5 20.5 12 12 20.5 3.5 12z" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linejoin="round"/>`,
    "★": `<path d="M12 2.5l2.9 6.1 6.6.7-5 4.5 1.4 6.6L12 17l-5.9 3.4 1.4-6.6-5-4.5 6.6-.7z" fill="currentColor"/>`, "☆": `<path d="M12 3.5l2.6 5.5 6 .6-4.5 4.1 1.3 5.9L12 16.6l-5.4 3 1.3-5.9-4.5-4.1 6-.6z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/>`
  };
  const GX_ARROWS = { "↑": 0, "↗": 45, "→": 90, "↘": 135, "↓": 180, "↙": 225, "←": 270, "↖": 315 };

  function gxGlyphs(text) {
    return escapeHtml(text).replace(/[■□▲△●○◆◇★☆↑↗→↘↓↙←↖]/g, (glyph) => {
      const inner = GX_SHAPES[glyph] || `<path d="M12 20V4M6 10l6-6 6 6" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" transform="rotate(${GX_ARROWS[glyph]} 12 12)"/>`;
      return `<svg class="gx-glyph" viewBox="0 0 24 24" role="img" aria-label="${glyph}">${inner}</svg>`;
    });
  }

  function gxChoiceText(text, stimulus) {
    const value = String(text);
    const figure = stimulus?.kind === "figures" ? stimulus.options?.[value] : null;
    if (figure) return `<span class="gx-figchoice">${gxFigure(figure, value)}</span>`;
    if (/^\s*[\dIVX]+(\s*-\s*[\dIVX]+){2,}\s*$/.test(value) || /^\s*[A-F](\s*-\s*[A-F]){2,}\s*$/.test(value)) {
      return `<span class="gx-seq">${value.split(/\s*-\s*/).map((part) => escapeHtml(part.trim())).join("<i>›</i>")}</span>`;
    }
    if (/[■□▲△●○◆◇★☆↑↗→↘↓↙←↖]/.test(value)) return `<span class="gx-glyphs">${gxGlyphs(value)}</span>`;
    return escapeHtml(value);
  }

  function gxLineChart(stimulus, series, rows) {
    // Phones get their own drawing at about real size; shrinking the wide one made its text tiny or crowded.
    const narrow = window.innerWidth <= 600;
    const width = narrow ? 340 : 640;
    const height = narrow ? 250 : 300;
    const pad = narrow ? { left: 30, right: 4, top: 26, bottom: 34 } : { left: 48, right: 30, top: 26, bottom: 40 };
    const shortLabel = (label) => narrow ? String(label).replace(/^(Mon|Tue|Wed|Thu|Fri|Sat|Sun|Jan|Feb|Mar|Apr|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*(day|uary|ch|il|ne|ly|st|ber)$/, "$1").replace(/^Week (?=\d)/, rows.length > 5 ? "Wk " : "Week ") : label;
    const values = series.flatMap((entry) => entry.values);
    // Fit the axis to the data with a round step, so small differences (97.5 vs 99.2) stay visible.
    const lo = Math.min(...values);
    const hi = Math.max(...values);
    const rawStep = (hi - lo || Math.abs(hi) || 1) / 4;
    const magnitude = 10 ** Math.floor(Math.log10(rawStep));
    const step = [1, 2, 2.5, 5, 10].map((m) => m * magnitude).find((s) => s >= rawStep);
    const min = lo >= 0 && lo - step * 1.5 <= 0 ? 0 : Math.floor(lo / step) * step - (lo % step === 0 ? step : 0);
    const max = Math.ceil(hi / step) * step + (hi % step === 0 ? step : 0);
    // Points sit in from both ends so their value labels never collide with the tick labels or clip at the edge.
    const inset = narrow ? 22 : 34;
    const x = (index) => rows.length === 1 ? width / 2 : pad.left + inset + (index * (width - pad.left - pad.right - inset * 2)) / (rows.length - 1);
    const y = (value) => pad.top + ((max - value) / (max - min || 1)) * (height - pad.top - pad.bottom);
    const ticks = [];
    for (let tick = min; tick <= max + step / 2; tick += step) ticks.push(Number(tick.toFixed(6)));
    const fmt = (value) => Number.isInteger(value) ? String(value) : String(Number(value.toFixed(2)));
    pad.left = Math.max(pad.left, narrow ? 12 + Math.max(...ticks.map((tick) => fmt(tick).length)) * 9 : 22 + Math.max(...ticks.map((tick) => fmt(tick).length)) * 13);
    return `<svg class="gx-line" viewBox="0 0 ${width} ${height}" role="img" aria-label="${escapeAttr(stimulus.alt || stimulus.altText || stimulus.title || "Line graph")}">
      ${ticks.map((tick) => `<line class="gx-line-grid" x1="${pad.left}" x2="${width - pad.right}" y1="${y(tick)}" y2="${y(tick)}"/><text x="${pad.left - 8}" y="${y(tick) + 4}" text-anchor="end">${fmt(tick)}</text>`).join("")}
      ${series.map((entry, seriesIndex) => `<polyline class="gx-draw" pathLength="1" fill="none" stroke="${entry.color}" stroke-width="4" stroke-linejoin="round" stroke-linecap="round" points="${entry.values.map((value, index) => `${x(index)},${y(value)}`).join(" ")}"/>
        ${entry.values.map((value, index) => {
          const other = series[seriesIndex === 0 ? 1 : 0]?.values[index];
          const below = series.length > 1 && other !== undefined && (seriesIndex === 0 ? value < other : value <= other);
          const dot = `<circle cx="${x(index)}" cy="${y(value)}" r="5" fill="${entry.color}"/>`;
          // Three or more crossing lines make labels collide; the exact-value table below covers them.
          if (series.length > 2) return dot;
          return `${dot}<text class="gx-line-value" x="${x(index)}" y="${y(value) + (below ? 20 : -11)}" text-anchor="middle" fill="${entry.color}">${escapeHtml(entry.rawValues?.[index] ?? fmt(value))}</text>`;
        }).join("")}`).join("")}
      ${rows.map((row, index) => `<text x="${x(index)}" y="${height - 12}" text-anchor="middle">${escapeHtml(shortLabel(row[0]))}</text>`).join("")}
    </svg>`;
  }

  function gxStimulus(attempt, current, linked) {
    const stimulus = current.stimulus;
    if (!stimulus || stimulus.kind === "figures") return "";
    const presentation = stimulusPresentation(stimulus);
    const tableData = stimulusTableData(stimulus);
    const description = String(stimulus.description || stimulus.altText || stimulus.alt || "");
    const palette = ["var(--numerical)", "var(--verbal)", "var(--analytical)", "var(--general)", "#9aa7c4"];
    // Where the chart and its table do not fit together (see game.css), one of them shows and these buttons swap them.
    const pick = app.gxSeries?.[stimulus.id];
    const asTable = pick === "table";
    const viewButton = (label, value, on, color, only = "") => `<button aria-pressed="${on}" class="${only}${on ? " is-current" : ""}" style="--tone: ${color}; --tone-ink: var(--text)" data-action="gx-series" data-stimulus="${escapeAttr(stimulus.id)}" data-series="${value}" type="button">${escapeHtml(label)}</button>`;
    const viewSwitch = (label) => `<div class="gx-linked gx-stacked-only" role="group" aria-label="Show as">${viewButton(label, "0", !asTable, "var(--numerical)")}${viewButton("Table", "table", asTable, "var(--text)")}</div>`;
    let visual = "";
    if (presentation.visual === "passage") {
      visual = `<div class="gx-passage">${description.split(/\n{2,}/).map((paragraph) => `<p>${escapeHtml(paragraph)}</p>`).join("")}</div>`;
    } else if (presentation.visual === "pie") {
      // A donut from the first value column: each slice is a stroked circle of circumference 100, so its dash is its percent.
      const rows = toArray(stimulus.rows).map((row) => [row[0], Math.max(0, Number(row[1]) || 0)]);
      const total = rows.reduce((sum, [, value]) => sum + value, 0) || 1;
      const colors = [...palette, "#e77fb3", "#a9c94a"];
      let start = 0;
      const slices = rows.map(([, value], index) => {
        const share = (value / total) * 100;
        const slice = `<circle r="15.915" cx="21" cy="21" fill="none" stroke="${colors[index % colors.length]}" stroke-width="7" stroke-dasharray="${share.toFixed(3)} ${(100 - share).toFixed(3)}" stroke-dashoffset="${(25 - start).toFixed(3)}"></circle>`;
        start += share;
        return slice;
      }).join("");
      visual = `${viewSwitch("Chart")}<figure class="gx-pie"><svg viewBox="0 0 42 42" role="img" aria-label="${escapeAttr(stimulus.alt || stimulus.title || "Pie chart")}">${slices}</svg>
        <figcaption class="gx-legend">${rows.map(([label, value], index) => `<span><i style="background: ${colors[index % colors.length]}"></i>${escapeHtml(label)}&nbsp;·&nbsp;${escapeHtml(String(value))}</span>`).join("")}</figcaption></figure>`;
    } else if (["bars", "grouped-bars", "line"].includes(presentation.visual)) {
      const series = stimulusSeries(stimulus).map((entry, index) => ({ ...entry, color: palette[index % palette.length] }));
      const rows = toArray(stimulus.rows);
      if (series.length && presentation.visual === "line") {
        visual = `${viewSwitch("Graph")}<div class="gx-legend">${series.map((entry) => `<span><i style="background: ${entry.color}"></i>${escapeHtml(entry.label)}</span>`).join("")}</div>${gxLineChart(stimulus, series, rows)}`;
      } else if (series.length) {
        const active = Math.min(Number(pick) || 0, series.length - 1);
        const entry = series[active];
        const max = Math.max(1, ...entry.values.map((value) => Math.abs(value)));
        visual = `${series.length > 1 ? `<div class="gx-linked is-measures" role="group" aria-label="Chart measure">${series.map((item, index) => viewButton(item.label, index, index === active && !asTable, item.color)).join("")}${viewButton("Table", "table", asTable, "var(--text)", "gx-stacked-only")}</div>` : viewSwitch("Chart")}
          <figure class="gx-bars" style="margin: 0"><figcaption>${escapeHtml(entry.label)}</figcaption>
            ${entry.values.map((value, index) => `<div class="gx-bar"><span>${escapeHtml(rows[index]?.[0] ?? "")}</span><div><i style="width: ${Math.max(2, (Math.abs(value) / max) * 100)}%; background: ${entry.color}"></i></div><strong>${escapeHtml(entry.rawValues[index])}</strong></div>`).join("")}
          </figure>`;
      }
    }
    const table = presentation.visual !== "passage" && tableData.headers.length
      ? `<div class="gx-tablewrap"><table class="gx-table"><thead><tr>${tableData.headers.map((header) => `<th scope="col">${escapeHtml(header)}</th>`).join("")}</tr></thead><tbody>${tableData.rows.map((row) => `<tr>${toArray(row).map((cell, index) => index === 0 ? `<th scope="row">${escapeHtml(cell)}</th>` : `<td>${escapeHtml(cell)}</td>`).join("")}</tr>`).join("")}</tbody></table></div>`
      : "";
    const [labelNoun, labelRest = ""] = String(linked.label).split(/(?= for )/);
    return `
      <section class="gx-stim ${presentation.visual === "passage" ? "" : "is-data"} ${visual && table ? asTable ? "is-table" : "is-chart" : ""}" style="${gxToneStyle(current.section)}" aria-label="${escapeAttr(linked.label)}">
        <div class="gx-stim-head">
          <span class="gx-pill">${escapeHtml(labelNoun)}<span class="gx-pill-rest">${escapeHtml(labelRest)}</span></span>
          <div class="gx-linked" aria-label="Questions using this ${presentation.noun}">${linked.items.map((item) => `<button class="${item.position === attempt.current_question_index ? "is-current" : item.selected_choice ? "is-done" : ""}" data-goto="${item.position}" type="button">${item.display_number}</button>`).join("")}</div>
        </div>
        <h2>${escapeHtml(stimulus.title || "Shared data")}</h2>
        ${presentation.visual === "passage" ? "" : description ? `<p class="gx-stim-desc">${escapeHtml(description)}</p>` : ""}
        ${visual}
        ${table}
        ${!visual && !table ? `<p class="gx-stim-desc">${escapeHtml(description)}</p>` : ""}
      </section>`;
  }

  // Practice gives instant feedback. A "check" entry in answer_history (already persisted) locks the answer.
  function gxChecked(answer) {
    return toArray(answer?.answer_history).some((entry) => entry.action === "check");
  }

  function gxStreak(attempt) {
    const checks = Object.values(attempt.answers)
      .map((answer) => ({ answer, at: [...toArray(answer.answer_history)].reverse().find((entry) => entry.action === "check")?.at }))
      .filter((row) => row.at)
      .sort((a, b) => String(b.at).localeCompare(String(a.at)));
    let streak = 0;
    for (const row of checks) {
      if (row.answer.selected_choice !== row.answer.correct_choice) break;
      streak += 1;
    }
    return streak;
  }

  function gxCheckAnswer() {
    const attempt = getAttempt(app.view.attemptId);
    const answer = currentAnswer(attempt);
    if (!attempt || !answer || attempt.mode !== "practice" || attempt.status !== "in_progress" || !answer.selected_choice || gxChecked(answer)) return;
    const correct = answer.selected_choice === answer.correct_choice;
    const at = nowIso();
    answer.answer_history = [...toArray(answer.answer_history), { action: "check", choice: answer.selected_choice, correct, at }];
    recordAttemptEvent(attempt, "answer-checked", { choice: answer.selected_choice, correct });
    touchAnswer(attempt, answer.question_id);
    touchAttempt(attempt);
    playSound(correct ? "correct" : "wrong");
    renderExam();
  }

  function gxFeedback(attempt, current, isLast) {
    const correct = current.selected_choice === current.correct_choice;
    const right = current.choices.find((choice) => choice.id === current.correct_choice);
    const streak = gxStreak(attempt);
    const title = correct ? (streak > 1 ? `Tama! That's ${streak} in a row.` : "Tama! Correct.") : "Not quite.";
    return `
      <footer class="gx-feedback ${correct ? "is-good" : "is-bad"}" role="status" aria-live="polite">
        <span class="gx-feedback-icon">${correct ? `<svg width="36" height="36" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>` : gxIcon("x", 34)}</span>
        <div class="gx-feedback-text">
          <strong>${title}</strong>
          ${correct ? "" : `<span class="gx-feedback-answer">Correct answer: ${escapeHtml(right?.id || "")}. ${escapeHtml(right?.text || "")}</span>`}
          ${current.explanation ? `<span>${escapeHtml(current.explanation)}</span>` : ""}
        </div>
        <button class="gx-btn is-primary" data-action="${isLast ? "open-submit" : "next-question"}" type="button">${isLast ? "SEE RESULTS" : "CONTINUE"}</button>
      </footer>`;
  }

  function gxExamScreen(attempt, current, linked, { remaining, isPaused, paperMode, runLabel }) {
    const groups = gxSectionGroups(attempt);
    const pace = gxPace(attempt, remaining);
    const body = gxQuestionBody(current);
    const isLast = current.position >= attempt.total_questions - 1;
    const practice = attempt.mode === "practice";
    const checked = practice && gxChecked(current);
    const locked = attempt.status !== "in_progress" || paperMode || checked;
    const theme = gxTheme();
    const primary = paperMode
      ? (isLast ? { action: "open-paper-finish", label: "FINISH ANSWERING" } : { action: "next-question", label: "NEXT" })
      : practice && current.selected_choice ? { action: "gx-check", label: "CHECK" }
        : isLast ? { action: "open-submit", label: practice ? "FINISH" : "REVIEW & SUBMIT" }
          : current.selected_choice ? { action: "next-question", label: "NEXT" } : { action: "skip-question", label: "SKIP" };
    const timerValue = attempt.mode === "practice" ? "Untimed" : attempt.options?.showTimer === false ? "Hidden" : formatDuration(remaining);
    const itemNo = current.display_number || current.position + 1;
    return `
      <div class="gx${paperMode ? " is-paper" : ""}" data-theme="${theme}">
        ${paperMode ? `<div class="gx-paperworld" aria-hidden="true"><img src="assets/challenge/town.webp" alt="" /></div>` : ""}
        <section class="gx-exam ${isPaused ? "is-paused" : ""} ${current.stimulus && current.stimulus.kind !== "figures" ? "has-stim" : ""}">
          <header class="gx-top">
            <button class="gx-icon-btn is-bare" data-action="save-exit" type="button" aria-label="Save and exit">${gxIcon("x", 24)}</button>
            ${paperMode ? `<div class="gx-paperchips"><span class="gx-paperchip">${escapeHtml(runLabel.replace("Mock Exam", "Mock"))} · Paper</span><span class="gx-paperchip is-hint">Shade on your printed sheet</span></div>` : ""}
            ${paperMode ? "" : `<div class="gx-progress">
              ${gxProgressBar(attempt, current, groups)}
              <div class="gx-progress-meta"><span class="gx-run"><span>${escapeHtml(runLabel)}</span>${gxFxComboChip(attempt)}</span><span>${paperMode ? "Paper answer sheet" : `<strong class="exam-answered-value">${answeredCount(attempt)}</strong> of ${attempt.total_questions} answered`}</span></div>
            </div>`}
            <div class="gx-timer ${gxFxTntActive(attempt, remaining) ? "is-bomb" : ""}">${gxIcon(gxFxTntActive(attempt, remaining) ? "bomb" : "clock", 24)}<div><strong class="exam-time-value">${escapeHtml(timerValue)}</strong>${pace ? `<small class="${pace.tone}">${pace.text}</small>` : `<small>${isPaused ? "Paused" : attempt.mode === "practice" ? "Practice" : "Time left"}</small>`}</div></div>
            <button class="gx-icon-btn gx-nav-toggle" data-action="toggle-exam-nav" type="button" aria-label="Open question map" aria-expanded="${app.examNavOpen ? "true" : "false"}">${gxIcon("menu")}</button>
            <div class="exam-audio-control"><button class="gx-icon-btn header-audio-button" data-action="toggle-audio-menu" type="button" aria-label="Sound and effects" aria-expanded="${app.audioMenuOpen ? "true" : "false"}">${gxIcon(app.audio.sfx ? "sound" : "mute")}</button>${audioPopover()}</div>
            <button class="gx-btn" data-action="pause-exam" type="button" aria-label="Pause" ${attempt.options?.enablePause === false || isPaused ? "disabled" : ""}>${gxIcon("pause", 18)}<span class="gx-label">Pause</span></button>
            <button class="gx-btn is-quiet gx-top-submit" data-action="${paperMode ? "open-paper-finish" : "open-submit"}" type="button">${paperMode ? "Finish" : attempt.mode === "practice" ? "Finish" : "Submit"}</button>
          </header>

          <div class="gx-body">
            <div class="gx-main">
              ${gxStimulus(attempt, current, linked)}
              <div class="gx-qcol" data-motion-purpose="question-change"${app.fixtureMode ? ` data-question-id="${escapeAttr(current.question_id)}" data-question-seconds="${Number(current.time_spent_seconds || 0).toFixed(3)}"` : ""}>
                <div class="gx-meta">
                  <span class="gx-pill" style="${gxToneStyle(current.section)}">${escapeHtml(current.section.replace(" Information", "").replace(" Ability", ""))} · ${escapeHtml(current.subtopic)}</span>
                  <span class="gx-qnum">${paperMode ? "Item" : "Question"} ${current.display_number || current.position + 1}</span>
                  <button class="gx-btn is-flag" data-action="toggle-flag" type="button" aria-pressed="${current.flagged ? "true" : "false"}">${gxIcon("flag", 16)}${current.flagged ? "Flagged" : "Flag"}</button>
                </div>
                ${body.html}
                <div class="gx-choices ${body.grid ? "is-grid" : ""}" role="radiogroup" aria-label="Answer choices">
                  ${current.choices.map((choice) => `
                    <button class="gx-choice ${checked ? (choice.id === current.correct_choice ? "is-correct" : current.selected_choice === choice.id ? "is-wrong" : "is-dim") : current.selected_choice === choice.id ? "is-selected" : ""}" ${paperMode ? "aria-disabled=\"true\" tabindex=\"-1\"" : `data-choice="${choice.id}"`} role="radio" aria-checked="${current.selected_choice === choice.id ? "true" : "false"}" type="button" ${locked ? "disabled" : ""}>
                      <span class="gx-key">${escapeHtml(choice.id)}</span><span>${gxChoiceText(choice.text, current.stimulus)}</span>
                    </button>`).join("")}
                </div>
              </div>
            </div>
            ${gxRail(attempt, current, groups)}
          </div>

          ${checked ? gxFeedback(attempt, current, isLast) : `<footer class="gx-foot">
            <div class="gx-foot-left">
              <button class="gx-btn" data-action="previous-question" type="button" ${current.position === 0 ? "disabled" : ""}>${gxIcon("back", 18)}PREV</button>
              ${!paperMode && current.selected_choice ? `<button class="gx-btn is-quiet" data-action="clear-answer" type="button">CLEAR</button>` : ""}
            </div>
            <span class="gx-hint">${paperMode ? `Shade item ${itemNo} on page ${itemNo <= 85 ? 1 : 2} of your sheet.` : `<kbd>A</kbd>–<kbd>D</kbd> answer · <kbd>Enter</kbd> next · <kbd>F</kbd> flag`}</span>
            <button class="gx-btn is-primary" data-action="${primary.action}" type="button">${primary.label}</button>
          </footer>`}
        </section>
        ${pauseModal(attempt)}
        ${submitModal(attempt)}
        ${paperFinishModal(attempt)}
        ${chartModal(attempt, current)}
        ${timeoutModal(attempt)}
        ${toast()}
      </div>`;
  }

  // ---- Game-style signed-in screens (stage 3): shared shell, Home, Results, Review. ----
  // ---- Motion: animate real changes only (new screen, question, pick, check, pop-up), never routine re-renders. ----
  // ---- Exam effects, phase 1 (2026-11-22): pick sparks, card flick, section clears, milestones, all answered. ----
  // The layer sits on <body>, outside #app, so the full re-render after every tap never cuts an effect short.
  // Everything passes taps through, never pauses the clock, and fires only when this session sees the answered
  // count go up, so reopening or refreshing an exam never replays a celebration.
  const gxFx = { particles: [], raf: 0 };
  const GX_SECTION_ROOTS = [261.63, 293.66, 329.63, 392];

  function gxFxLevel(attempt) {
    const level = app.audio.effects || "auto";
    // Auto is Full everywhere (2026-11-23, the user asked for more game feel); Subtle and Calm are opt-in.
    return level === "auto" ? "full" : level;
  }

  function gxFxLayer() {
    let layer = document.getElementById("gx-fx");
    if (!layer) {
      layer = document.createElement("div");
      layer.id = "gx-fx";
      layer.className = "gx-fx";
      layer.innerHTML = `<canvas aria-hidden="true"></canvas><div class="gx-fx-banner" role="status"></div>`;
      document.body.appendChild(layer);
    }
    return layer;
  }

  function gxFxVar(gx, name) {
    return getComputedStyle(gx).getPropertyValue(name).trim();
  }

  function gxFxCenter(element) {
    const rect = element.getBoundingClientRect();
    return { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
  }

  function gxFxBurst(x, y, colors, count, speed = 3.2, kind = "spark") {
    for (let index = 0; index < count; index += 1) {
      const angle = Math.random() * Math.PI * 2;
      const velocity = speed * (0.5 + Math.random());
      gxFx.particles.push({ x, y, vx: Math.cos(angle) * velocity, vy: Math.sin(angle) * velocity - (kind === "confetti" ? 2.5 : 0), life: 1, decay: kind === "confetti" ? 0.012 : 0.035 + Math.random() * 0.02, color: colors[index % colors.length], kind, spin: Math.random() * 0.3, turn: Math.random() * 6 });
    }
    gxFxLoop();
  }

  function gxFxRing(x, y, color, grow = 6) {
    gxFx.particles.push({ x, y, kind: "ring", life: 1, decay: 0.04, color, radius: 6, grow });
    gxFxLoop();
  }

  function gxFxLoop() {
    if (!gxFx.raf && !document.hidden) gxFx.raf = requestAnimationFrame(gxFxFrame);
  }

  function gxFxFrame() {
    gxFx.raf = 0;
    const canvas = gxFxLayer().querySelector("canvas");
    const ratio = window.devicePixelRatio || 1;
    const width = window.innerWidth;
    const height = window.innerHeight;
    if (canvas.width !== Math.round(width * ratio) || canvas.height !== Math.round(height * ratio)) {
      canvas.width = Math.round(width * ratio);
      canvas.height = Math.round(height * ratio);
    }
    const context = canvas.getContext("2d");
    context.setTransform(ratio, 0, 0, ratio, 0, 0);
    context.clearRect(0, 0, width, height);
    for (let index = gxFx.particles.length - 1; index >= 0; index -= 1) {
      const particle = gxFx.particles[index];
      particle.life -= particle.decay;
      if (particle.life <= 0) {
        gxFx.particles.splice(index, 1);
        continue;
      }
      context.globalAlpha = Math.min(1, particle.life * 1.4);
      context.fillStyle = context.strokeStyle = particle.color;
      if (particle.kind === "ring") {
        particle.radius += particle.grow || 6;
        context.lineWidth = 4 * particle.life;
        context.beginPath();
        context.arc(particle.x, particle.y, particle.radius, 0, Math.PI * 2);
        context.stroke();
        continue;
      }
      particle.x += particle.vx;
      particle.y += particle.vy;
      particle.vy += particle.kind === "confetti" ? 0.09 : 0.12;
      particle.vx *= 0.97;
      if (particle.kind === "smoke") {
        particle.vy -= 0.02;
        context.beginPath();
        context.arc(particle.x, particle.y, 6 + (1 - particle.life) * 14, 0, Math.PI * 2);
        context.fill();
        continue;
      }
      if (particle.kind === "confetti") {
        particle.turn += particle.spin;
        context.save();
        context.translate(particle.x, particle.y);
        context.rotate(particle.turn);
        context.fillRect(-4, -2.5, 8, 5);
        context.restore();
      } else {
        context.beginPath();
        context.arc(particle.x, particle.y, 2.4 * particle.life + 0.6, 0, Math.PI * 2);
        context.fill();
      }
    }
    context.globalAlpha = 1;
    // The loop stops as soon as there is nothing left to draw.
    if (gxFx.particles.length) gxFx.raf = requestAnimationFrame(gxFxFrame);
  }

  // Shake: one CSS keyframe run on the exam screen (soft, medium or hard by strength), so it plays off the main
  // thread; a per-frame JS shake restyled the whole screen and delayed taps such as Pause by ~250 ms.
  function gxFxShake(amount) {
    if (gxReducedMotion()) return;
    const target = root.querySelector(".gx-main");
    if (!target) return;
    const kind = amount >= 0.7 ? "is-shake-hard" : amount >= 0.35 ? "is-shake" : "is-shake-soft";
    target.classList.remove("is-shake-hard", "is-shake", "is-shake-soft");
    void target.offsetWidth;
    target.classList.add(kind);
    clearTimeout(gxFx.shakeTimer);
    gxFx.shakeTimer = setTimeout(() => target.classList.remove(kind), 560);
  }

  function gxFxBanner(gx, title, subtitle, accent, extra = "") {
    const banner = gxFxLayer().querySelector(".gx-fx-banner");
    const header = gx.querySelector(".gx-top");
    clearTimeout(gxFx.bannerTimer);
    banner.style.top = `${Math.round((header?.getBoundingClientRect().bottom || 80) + 10)}px`;
    banner.style.setProperty("--fx-bg", gxFxVar(gx, "--surface"));
    banner.style.setProperty("--fx-text", gxFxVar(gx, "--text-2"));
    banner.style.setProperty("--fx-accent", accent);
    banner.innerHTML = `<strong>${escapeHtml(title)}</strong><small>${escapeHtml(subtitle)}</small>${extra}`;
    banner.classList.remove("is-in", "is-out");
    void banner.offsetWidth;
    banner.classList.add("is-in");
    gxFx.bannerTimer = setTimeout(() => banner.classList.replace("is-in", "is-out"), 2000);
  }

  // NEXT and SKIP: a copy of the outgoing question flicks away while the new one slides in. The copy is made
  // before the re-render, so the button stays instant.
  function gxFxAdvance(kind) {
    playSound(kind === "skip" ? "skip" : "advance");
    const attempt = getAttempt(app.view.attemptId);
    const leaving = attempt && currentAnswer(attempt);
    if (leaving) gxFx.pending = { attemptId: attempt.id, questionId: leaving.question_id, kind };
    const column = root.querySelector(".gx-qcol");
    const gx = root.querySelector(".gx");
    if (!column || !gx || gxFxLevel(attempt) === "calm" || gxReducedMotion()) return;
    const rect = column.getBoundingClientRect();
    const wrap = document.createElement("div");
    wrap.className = "gx gx-fx-ghosts";
    wrap.dataset.theme = gx.dataset.theme || "dark";
    wrap.setAttribute("aria-hidden", "true");
    wrap.inert = true;
    const ghost = column.cloneNode(true);
    ghost.className = `gx-qcol gx-fx-ghost ${kind === "skip" ? "is-drop" : "is-flick"}`;
    Object.assign(ghost.style, { position: "absolute", left: `${rect.left}px`, top: `${rect.top}px`, width: `${rect.width}px`, margin: "0" });
    wrap.appendChild(ghost);
    document.body.appendChild(wrap);
    setTimeout(() => wrap.remove(), 260);
  }

  // ---- Impact layer (2026-11-23): screen flash, slam titles with light rays, hit-stop, answer orbs, heat edges. ----
  // One flash per moment at most (never more than three a second, WCAG 2.3.1). All of it passes taps through.
  function gxFxFlash(color = "#ffffff", strength = 0.35) {
    if (gxReducedMotion()) return;
    const flash = document.createElement("div");
    flash.className = "gx-fx-flash";
    flash.style.setProperty("--fx-flash", color);
    flash.style.setProperty("--fx-flash-max", String(strength));
    gxFxLayer().appendChild(flash);
    setTimeout(() => flash.remove(), 450);
  }

  // A big title slams into the middle of the screen over spinning rays, holds, then lifts away.
  function gxFxSlam(title, subtitle, accent, { size = "big", rays = true } = {}) {
    const layer = gxFxLayer();
    layer.querySelector(".gx-fx-slam")?.remove();
    const slam = document.createElement("div");
    slam.className = `gx-fx-slam is-${size}`;
    slam.setAttribute("role", "status");
    slam.style.setProperty("--fx-accent", accent);
    slam.innerHTML = `${rays && !gxReducedMotion() ? `<i class="gx-fx-rays" aria-hidden="true"></i>` : ""}<strong>${escapeHtml(title)}</strong>${subtitle ? `<small>${escapeHtml(subtitle)}</small>` : ""}`;
    layer.appendChild(slam);
    clearTimeout(gxFx.slamTimer);
    gxFx.slamTimer = setTimeout(() => {
      slam.classList.add("is-out");
      setTimeout(() => slam.remove(), 360);
    }, size === "big" ? 1700 : 1200);
  }

  // Hit-stop: the question area punches in and springs back.
  function gxFxImpact(gx) {
    if (gxReducedMotion()) return;
    // The question column, not the whole screen: animating large containers repaints everything and delays taps.
    const body = gx.querySelector(".gx-qcol");
    if (!body) return;
    body.classList.remove("is-impact");
    void body.offsetWidth;
    body.classList.add("is-impact");
    setTimeout(() => body.classList.remove("is-impact"), 420);
  }

  // A glowing orb flies from the picked answer into its section's progress bar, which gulps it.
  function gxFxOrb(from, segmentIndex, color) {
    const segment = root.querySelectorAll(".gx-segs .gx-seg")[segmentIndex];
    if (!from || !segment) return;
    const start = gxFxCenter(from);
    const rect = segment.getBoundingClientRect();
    const fill = segment.querySelector("i");
    const end = { x: rect.left + Math.min(rect.width - 4, Math.max(4, (fill?.offsetWidth || 0) + 6)), y: rect.top + rect.height / 2 };
    const orb = document.createElement("i");
    orb.className = "gx-fx-orb";
    orb.style.setProperty("--fx-orb", color);
    gxFxLayer().appendChild(orb);
    const mid = { x: (start.x + end.x) / 2 + (Math.random() * 120 - 60), y: Math.min(start.y, end.y) - 70 };
    const flight = orb.animate([
      { transform: `translate(${start.x}px, ${start.y}px) scale(.5)`, opacity: 1 },
      { transform: `translate(${mid.x}px, ${mid.y}px) scale(1.25)`, opacity: 1, offset: 0.45 },
      { transform: `translate(${end.x}px, ${end.y}px) scale(.55)`, opacity: 1 }
    ], { duration: 520, easing: "cubic-bezier(.45, 0, .8, .4)" });
    flight.onfinish = () => {
      orb.remove();
      const landed = root.querySelectorAll(".gx-segs .gx-seg")[segmentIndex];
      if (!landed) return;
      landed.classList.remove("is-gulp");
      void landed.offsetWidth;
      landed.classList.add("is-gulp");
      gxFxBurst(end.x, end.y, [color, "#ffffff"], 8, 2.4);
      playSound([[1180, 0.05, "sine", 0.03]]);
    };
  }

  // Heat edges: the screen border glows warmer as the flow combo climbs.
  function gxFxHeat(heat) {
    const layer = gxFxLayer();
    let edge = layer.querySelector(".gx-fx-heat");
    if (heat <= 0) {
      edge?.remove();
      return;
    }
    if (!edge) {
      edge = document.createElement("div");
      edge.className = "gx-fx-heat";
      layer.prepend(edge);
    }
    edge.style.setProperty("--fx-heat", String(heat));
  }

  function gxFxChecked(gx, attempt, current) {
    if (gxFxLevel(attempt) !== "full" || gxReducedMotion()) return;
    const correct = current.selected_choice === current.correct_choice;
    const choice = gx.querySelector(`.gx-choice.${correct ? "is-correct" : "is-wrong"}`);
    if (correct) {
      gxFxFlash(gxFxVar(gx, "--good"), 0.18);
      if (choice) {
        const point = gxFxCenter(choice);
        gxFxRing(point.x, point.y, gxFxVar(gx, "--good"), 9);
        gxFxBurst(point.x, point.y, [gxFxVar(gx, "--good"), "#ffffff", gxFxVar(gx, "--primary")], 26, 4);
      }
      gxFxShake(0.3);
    } else {
      gxFxFlash(gxFxVar(gx, "--bad"), 0.22);
      gxFxShake(0.5);
    }
  }

  function gxFxPick(gx, choice, attempt, first) {
    const level = gxFxLevel(attempt);
    if (level === "calm") return;
    choice.classList.add("is-popping");
    if (navigator.vibrate && navigator.userActivation?.hasBeenActive !== false) {
      try {
        navigator.vibrate(10);
      } catch {
        // Vibration is optional.
      }
    }
    if (level !== "full" || gxReducedMotion()) return;
    choice.classList.add("is-squash", "is-shine");
    const key = choice.querySelector(".gx-key");
    const select = gxFxVar(gx, "--select");
    if (key) {
      const point = gxFxCenter(key);
      gxFxRing(point.x, point.y, select, 4);
      gxFxBurst(point.x, point.y, [select, "#ffffff"], 12, 3.2);
    }
    gxFxShake(0.18);
    if (first && key && attempt.mode !== "practice") {
      const current = currentAnswer(attempt);
      const groups = gxSectionGroups(attempt);
      const index = groups.findIndex((group) => group.answers.some((answer) => answer.question_id === current?.question_id));
      if (index >= 0) gxFxOrb(key, index, gxFxVar(gx, `--${gxTone(groups[index].section)}`));
    }
  }

  function gxFxProgress(gx, attempt) {
    const memory = (app.gxMotion.progress ||= {});
    const groups = gxSectionGroups(attempt);
    const total = attempt.total_questions;
    const answered = answeredCount(attempt);
    const previous = memory[attempt.id];
    const fired = previous?.fired || new Set();
    memory[attempt.id] = { answered, fired };
    const complete = groups.map((group) => group.answers.length > 0 && group.answers.every((answer) => answer.selected_choice));
    const reached = [25, 50, 75, 90].filter((pct) => answered >= Math.ceil(total * pct / 100));
    if (!previous) {
      // First sight of this attempt: anything already reached counts as celebrated.
      groups.forEach((group, index) => complete[index] && fired.add(group.section));
      reached.forEach((pct) => fired.add(pct));
      if (answered === total) fired.add("all");
      return;
    }
    if (answered <= previous.answered) return;
    const level = gxFxLevel(attempt);
    const counter = gx.querySelector(".exam-answered-value");
    if (counter && level !== "calm" && answered >= Math.ceil(total * 0.9)) counter.classList.add("is-tick");
    const freshPct = reached.filter((pct) => !fired.has(pct));
    freshPct.forEach((pct) => fired.add(pct));
    if (answered === total && !fired.has("all")) {
      fired.add("all");
      groups.forEach((group) => fired.add(group.section));
      return gxFxAllAnswered(gx, attempt, level);
    }
    const index = groups.findIndex((group, position) => complete[position] && !fired.has(group.section));
    if (index >= 0) {
      fired.add(groups[index].section);
      return gxFxSectionClear(gx, groups[index], index, level);
    }
    if (freshPct.length) {
      gxFx.milestoneJustFired = true;
      gxFxMilestone(gx, attempt, freshPct[freshPct.length - 1], level);
    }
  }

  function gxFxSectionClear(gx, group, index, level) {
    if (level === "calm") return;
    const root0 = GX_SECTION_ROOTS[index % GX_SECTION_ROOTS.length];
    playSound([0, 4, 7, 12].map((step) => [root0 * 2 ** (step / 12), 0.18, "triangle", 0.06]));
    const tone = gxFxVar(gx, `--${gxTone(group.section)}`);
    const ink = gxFxVar(gx, `--${gxTone(group.section)}-ink`) || tone;
    const segment = gx.querySelectorAll(".gx-segs .gx-seg")[index];
    segment?.classList.add("is-cleared");
    const seconds = group.answers.reduce((sum, answer) => sum + Number(answer.time_spent_seconds || 0), 0);
    const label = (group.label || group.section).replace(" Information", "").replace(" Ability", "");
    const detail = `${group.answers.length}/${group.answers.length} answered · ${formatDuration(seconds)} · ${Math.round(seconds / Math.max(1, group.answers.length))} s each`;
    if (level === "full" && !gxReducedMotion()) {
      playSound("boom");
      gxFxFlash(tone, 0.32);
      gxFxImpact(gx);
      gxFxSlam(`${label} clear!`, detail, tone);
      setTimeout(() => {
        const point = segment ? gxFxCenter(segment) : { x: window.innerWidth / 2, y: 90 };
        gxFxRing(point.x, point.y, tone, 10);
        gxFxRing(window.innerWidth / 2, window.innerHeight / 2, tone, 14);
        gxFxBurst(point.x, point.y, [tone, "#ffffff", gxFxVar(gx, "--primary")], 60, 5.5);
        gxFxBurst(window.innerWidth / 2, window.innerHeight / 2, [tone, "#ffffff", gxFxVar(gx, "--primary")], 40, 7, "confetti");
        gxFxShake(0.95);
      }, 120);
      return;
    }
    setTimeout(() => gxFxBanner(gx, `${label} clear`, detail, ink), 260);
  }

  function gxFxMilestone(gx, attempt, pct, level) {
    if (level === "calm") return;
    playSound("chime");
    const total = attempt.total_questions;
    const left = total - answeredCount(attempt);
    const remaining = Math.max(0, timeRemaining(attempt));
    const accent = gx.dataset.theme === "light" ? "#9a6a00" : gxFxVar(gx, "--primary");
    const copy = {
      25: ["Quarter done", `${total - left} of ${total} answered`],
      50: ["Halfway", `${left} to go${attempt.total_time_seconds ? ` · about ${Math.round(remaining / Math.max(1, left))} s each` : ""}`],
      75: ["Final stretch", `${left} left`],
      90: [`${left} to go`, "Every answer counts down now"]
    }[pct];
    if (level === "full" && !gxReducedMotion()) {
      const bar = gx.querySelector(".gx-segs");
      const primary = gxFxVar(gx, "--primary");
      if (bar) {
        const point = gxFxCenter(bar);
        gxFxRing(point.x, point.y, primary, 8);
        gxFxBurst(point.x, point.y, [primary, "#ffffff"], pct === 50 ? 50 : 30, 4.5);
      }
      if (pct === 50) {
        playSound("boom");
        gxFxFlash(primary, 0.25);
      }
      gxFxSlam(`${copy[0]}!`, copy[1], primary, { size: pct === 50 ? "big" : "small" });
      gxFxShake(pct === 50 ? 0.7 : 0.45);
      return;
    }
    gxFxBanner(gx, copy[0], copy[1], accent);
  }

  function gxFxAllAnswered(gx, attempt, level) {
    if (level === "calm") return;
    playSound("fanfare");
    const remaining = Math.max(0, timeRemaining(attempt));
    const flags = flaggedCount(attempt);
    const accent = gx.dataset.theme === "light" ? "#9a6a00" : gxFxVar(gx, "--primary");
    const spare = attempt.total_time_seconds ? `${formatDuration(remaining)} to spare · ` : "";
    if (level === "full" && !gxReducedMotion()) {
      playSound("boom");
      const aura = document.createElement("div");
      aura.className = "gx-fx-aura";
      gxFxLayer().appendChild(aura);
      setTimeout(() => aura.remove(), 1400);
      const colors = ["--general", "--verbal", "--numerical", "--analytical", "--primary"].map((name) => gxFxVar(gx, name));
      gxFxFlash("#ffffff", 0.45);
      gxFxImpact(gx);
      gxFxSlam(`All ${attempt.total_questions} answered!`, `${spare}${flags} flagged · review or submit`, accent);
      for (let column = 0; column < 8; column += 1) gxFxBurst((window.innerWidth / 8) * (column + 0.5), -10, colors, 18, 3, "confetti");
      gxFxRing(window.innerWidth / 2, window.innerHeight / 2, accent, 16);
      gxFxShake(1);
      return;
    }
    gxFxBanner(gx, `All ${attempt.total_questions} answered`, `${spare}${flags} flagged · review or submit`, accent);
  }

  // ---- Exam effects, phase 2 (2026-11-23): flow combo with header fire, pace coach, TNT final ten minutes. ----
  // Flow (mocks): an item answered on its first visit within 25-100% of its expected seconds adds one; a skip or
  // over 150% of the budget breaks it; going back or flagging never does. Practice uses the correct-check streak.
  // Flow lives in memory only, so a refresh starts it again; nothing new is saved.
  const GX_FLOW_TIERS = [3, 5, 10, 15, 25];
  const GX_COACH_LINES = {
    ahead: [
      (m) => `${m.left} left for ${m.qLeft} questions: ${m.each} each. You're ${m.slackText} ahead. Save it for the passages.`,
      (m) => `${m.slackText} in the bank. Don't spend it all on one hard item.`,
      (m) => `Ahead by ${m.slackText}. Keep this rhythm.`,
      (m) => `${m.qLeft} to go and time to spare. Read carefully, no need to rush.`
    ],
    pace: [
      () => "Right on pace. About a minute a question and you finish with time to check.",
      (m) => `${m.qLeft} to go, ${m.each} each. Steady.`,
      (m) => `On track: ${m.left} for ${m.qLeft} questions.`
    ],
    behind: [
      (m) => `${m.slackText} behind. ${m.qLeft} left, ${m.left} on the clock: ${m.each} each. If one stalls past a minute, flag it and move on.`,
      (m) => `You need ${m.each} a question from here. Do the quick ones first.`,
      (m) => `Pick up the pace a little: ${m.each} each for the last ${m.qLeft}.`
    ],
    catchup: [
      (m) => `${m.slackText} behind. Answer every quick one first, flag the long ones, then come back.`,
      (m) => `${m.qLeft} left and ${m.left} on the clock. Skip anything slow; a guess beats a blank.`
    ],
    final: [
      (m) => `${m.left} left, ${m.qLeft} blank. A blank can't score, so give every item an answer.`
    ],
    done: [
      (m) => `All answered with ${m.left} to spare. Spend it on your ${m.flags} flag${m.flags === 1 ? "" : "s"}.`
    ]
  };
  const GX_COACH_TITLES = { ahead: "Cruising", pace: "On pace", behind: "Catch up", catchup: "Speed up", final: "Final minutes", done: "All answered" };

  function gxFlowCount(attempt) {
    if (!attempt) return 0;
    if (attempt.mode === "practice") return gxStreak(attempt);
    return gxFx.flow?.[attempt.id]?.count || 0;
  }

  function gxFlowTier(count) {
    return GX_FLOW_TIERS.filter((tier) => count >= tier).length;
  }

  // Sits in the progress row, not the header, so the phone header stays on one line.
  function gxFxComboChip(attempt) {
    if (isPaperAttempt(attempt)) return "";
    const count = gxFlowCount(attempt);
    // Practice keeps its correct-answer streak at every effects level; it was shown before effects existed.
    if (attempt.mode === "practice") return count > 1 ? `<b class="gx-combo ${count >= 10 && gxFxLevel(attempt) === "full" ? "is-hot" : ""}">${count} in a row</b>` : "";
    if (gxFxLevel(attempt) === "calm" || count < 3) return "";
    const label = count >= 25 ? "Inferno" : count >= 10 ? "On fire" : "Flow";
    return `<b class="gx-combo ${count >= 10 ? "is-hot" : ""}" title="Answered on pace in a row">×${count} ${label}</b>`;
  }

  function gxFxExpectedSeconds(attempt, answer) {
    const fromBank = Number(questionsById.get(answer.question_id)?.expectedSeconds);
    if (fromBank > 0) return fromBank;
    return attempt.total_time_seconds ? attempt.total_time_seconds / Math.max(1, attempt.total_questions) : 67;
  }

  function gxFxScoreFlow(gx, attempt, advance) {
    const memo = (gxFx.flow ||= {})[attempt.id] ||= { count: 0 };
    const answer = attempt.answers[advance.questionId];
    if (!answer) return;
    const before = memo.count;
    const expected = gxFxExpectedSeconds(attempt, answer);
    const spent = Number(answer.time_spent_seconds || 0);
    if (advance.kind === "skip" || !answer.selected_choice || spent > expected * 1.5) memo.count = 0;
    else if ((answer.visit_count || 0) <= 1 && spent >= expected * 0.25 && spent <= expected) memo.count += 1;
    gxFxFlowChanged(gx, attempt, before, memo.count);
  }

  function gxFxFlowChanged(gx, attempt, before, after) {
    const level = gxFxLevel(attempt);
    if (before === after) return;
    // Flow is scored after the render (the item's time is final only then), so the chip is refreshed in place.
    const run = gx.querySelector(".gx-run");
    if (run) {
      run.querySelector(".gx-combo")?.remove();
      run.insertAdjacentHTML("beforeend", gxFxComboChip(attempt));
    }
    if (level === "calm") return;
    if (after === 0 && before >= 5) {
      playSound("fizz");
      if (level === "full" && !gxReducedMotion()) gxFxSmoke(gx.querySelector(".gx-top"), 14);
      return;
    }
    if (gxFlowTier(after) > gxFlowTier(before)) {
      playSound([[520 + gxFlowTier(after) * 120, 0.2, "triangle", 0.05], [780 + gxFlowTier(after) * 120, 0.25, "triangle", 0.05]]);
      if (level === "full" && !gxReducedMotion()) {
        const words = { 1: "Flow!", 2: "Heating up!", 3: "On fire!", 4: "Blazing!", 5: "Inferno!" }[gxFlowTier(after)];
        gxFxSlam(`×${after} ${words}`, attempt.mode === "practice" ? "correct in a row" : "on pace in a row", "#ff8a1f", { size: "small" });
        gxFxShake(0.25 + gxFlowTier(after) * 0.12);
        if (gxFlowTier(after) >= 3) gxFxFlash("#ff7a1a", 0.2);
      }
      const chip = gx.querySelector(".gx-combo");
      if (chip) {
        chip.classList.add("is-pop");
        if (level === "full" && !gxReducedMotion()) {
          const point = gxFxCenter(chip);
          gxFxBurst(point.x, point.y, ["#ffb25e", "#ffc93c"], 10 + gxFlowTier(after) * 4, 3);
        }
      }
    }
  }

  // Header fire: one canvas kept across re-renders and moved into each new header, drawn behind its content.
  function gxFxFire(gx, attempt) {
    const level = gxFxLevel(attempt);
    const count = gxFlowCount(attempt);
    const header = gx.querySelector(".gx-top");
    const strength = level !== "full" || !header ? 0 : count >= 25 ? 3 : count >= 15 ? 2.4 : count >= 10 ? 1.6 : count >= 5 ? 0.5 : 0;
    header?.classList.toggle("is-ember", strength > 0 && gxReducedMotion());
    header?.classList.toggle("has-fire", strength > 0);
    gxFx.fireStrength = gxReducedMotion() ? 0 : strength;
    if (gxFx.fireStrength > 0) {
      if (!gxFx.fireCanvas) {
        gxFx.fireCanvas = document.createElement("canvas");
        gxFx.fireCanvas.className = "gx-fx-fire";
        gxFx.fireCanvas.setAttribute("aria-hidden", "true");
      }
      if (gxFx.fireCanvas.parentElement !== header) header.prepend(gxFx.fireCanvas);
      if (!gxFx.fireRaf) gxFx.fireRaf = requestAnimationFrame(gxFxFireFrame);
    }
    gxFxInferno(level === "full" && count >= 25 && !gxReducedMotion());
    gxFxHeat(level === "full" ? (count >= 25 ? 1 : count >= 15 ? 0.75 : count >= 10 ? 0.55 : count >= 5 ? 0.3 : 0) : 0);
  }

  function gxFxFireFrame() {
    gxFx.fireRaf = 0;
    const canvas = gxFx.fireCanvas;
    const flames = (gxFx.flames ||= []);
    if (!canvas?.isConnected || document.hidden) {
      flames.length = 0;
      return;
    }
    const ratio = window.devicePixelRatio || 1;
    const width = canvas.clientWidth;
    const height = canvas.clientHeight;
    if (canvas.width !== Math.round(width * ratio) || canvas.height !== Math.round(height * ratio)) {
      canvas.width = Math.round(width * ratio);
      canvas.height = Math.round(height * ratio);
    }
    const context = canvas.getContext("2d");
    context.setTransform(ratio, 0, 0, ratio, 0, 0);
    context.clearRect(0, 0, width, height);
    const strength = gxFx.fireStrength || 0;
    const spawn = strength < 1 ? (Math.random() < 0.6 ? 1 : 0) : Math.round(strength * 3.2);
    for (let index = 0; index < spawn; index += 1) {
      flames.push({ x: Math.random() * width, y: height + 4, vy: -(1 + Math.random() * 1.6) * (strength < 1 ? 0.5 : 0.7 + strength * 0.25), vx: (Math.random() - 0.5) * 0.6, life: 1, decay: 0.018 + Math.random() * 0.02, size: (strength < 1 ? 3 : 7 + strength * 4) * (0.6 + Math.random() * 0.6) });
    }
    context.globalCompositeOperation = "lighter";
    for (let index = flames.length - 1; index >= 0; index -= 1) {
      const flame = flames[index];
      flame.life -= flame.decay;
      if (flame.life <= 0) {
        flames.splice(index, 1);
        continue;
      }
      flame.x += flame.vx + Math.sin((flame.y + flame.x) * 0.05) * 0.4;
      flame.y += flame.vy;
      const radius = flame.size * flame.life;
      const hue = 12 + flame.life * 22;
      const gradient = context.createRadialGradient(flame.x, flame.y, 0, flame.x, flame.y, radius);
      gradient.addColorStop(0, `hsla(${hue}, 100%, 58%, ${flame.life * 0.5})`);
      gradient.addColorStop(1, `hsla(${hue - 10}, 100%, 45%, 0)`);
      context.fillStyle = gradient;
      context.beginPath();
      context.arc(flame.x, flame.y, radius, 0, Math.PI * 2);
      context.fill();
    }
    context.globalCompositeOperation = "source-over";
    // Keeps burning only while the combo holds; the last flames die out after it breaks.
    if (strength > 0 || flames.length) gxFx.fireRaf = requestAnimationFrame(gxFxFireFrame);
  }

  // At x25 a rainbow ring spins around the screen for 8 s, then settles to a still, dim glow while the combo holds.
  function gxFxInferno(on) {
    const layer = gxFxLayer();
    let ring = layer.querySelector(".gx-fx-inferno");
    if (!on) {
      ring?.remove();
      return;
    }
    if (ring) return;
    ring = document.createElement("div");
    ring.className = "gx-fx-inferno";
    layer.appendChild(ring);
    setTimeout(() => ring.classList.add("is-dim"), 8000);
  }

  function gxFxSmoke(element, count) {
    if (!element) return;
    const rect = element.getBoundingClientRect();
    for (let index = 0; index < count; index += 1) {
      gxFx.particles.push({ x: rect.left + Math.random() * rect.width, y: rect.top + rect.height * (0.4 + Math.random() * 0.5), vx: (Math.random() - 0.5), vy: -0.6, life: 1, decay: 0.02, kind: "smoke", color: "rgba(160, 165, 180, .5)" });
    }
    gxFxLoop();
  }

  // Pace coach: speaks only right after NEXT/SKIP, at milestones, every 30 minutes of clock and when the pace state
  // changes; at most once per 8 answers and never before 10 are answered.
  function gxFxPaceMath(attempt) {
    const total = attempt.total_time_seconds;
    const remaining = Math.max(0, timeRemaining(attempt));
    const qLeft = attempt.total_questions - answeredCount(attempt);
    const slack = remaining - qLeft * (total / Math.max(1, attempt.total_questions));
    return { remaining, qLeft, slack, elapsed: total - remaining, left: formatDuration(remaining), each: qLeft ? `${Math.round(remaining / qLeft)} s` : "–", slackText: `${Math.max(1, Math.round(Math.abs(slack) / 60))} min`, flags: flaggedCount(attempt) };
  }

  function gxFxPaceState(math, previous) {
    if (math.qLeft === 0) return "done";
    if (math.remaining <= 600) return "final";
    const at = (slack) => slack >= 300 ? "ahead" : slack > -180 ? "pace" : slack > -600 ? "behind" : "catchup";
    const raw = at(math.slack);
    // A minute of hysteresis so the state does not flicker on a boundary.
    if (previous && previous !== raw && (at(math.slack - 60) === previous || at(math.slack + 60) === previous)) return previous;
    return raw;
  }

  function gxFxCoachCheck(gx, attempt, milestone) {
    if (attempt.mode === "practice" || !attempt.total_time_seconds || attempt.options?.showTimer === false) return;
    const math = gxFxPaceMath(attempt);
    const answered = attempt.total_questions - math.qLeft;
    const memo = (gxFx.coach ||= {})[attempt.id] ||= { lastAt: -99, state: null, block: Math.floor(math.elapsed / 1800), turn: {} };
    const state = gxFxPaceState(math, memo.state);
    const block = Math.floor(math.elapsed / 1800);
    const reason = milestone || block > memo.block || (memo.state !== null && state !== memo.state);
    memo.block = block;
    memo.state = state;
    if (!reason || answered < 10 || answered - memo.lastAt < 8) return;
    memo.lastAt = answered;
    const lines = GX_COACH_LINES[state];
    const index = memo.turn[state] = ((memo.turn[state] ?? -1) + 1) % lines.length;
    setTimeout(() => gxFxCoach(gx, attempt, state, lines[index](math)), milestone ? 900 : 0);
  }

  function gxFxCoach(gx, attempt, state, text) {
    const level = gxFxLevel(attempt);
    const layer = gxFxLayer();
    let card = layer.querySelector(".gx-fx-coach");
    if (!card) {
      card = document.createElement("div");
      card.className = "gx-fx-coach";
      card.setAttribute("role", "status");
      layer.appendChild(card);
    }
    const live = root.querySelector(".gx") || gx;
    const tones = { ahead: "--good", pace: "--select", behind: "--warn", catchup: "--bad", final: "--bad", done: "--primary" };
    const footer = live.querySelector(".gx-foot, .gx-feedback");
    card.style.bottom = `${Math.round(window.innerHeight - (footer?.getBoundingClientRect().top || window.innerHeight) + 10)}px`;
    card.style.setProperty("--fx-bg", gxFxVar(live, "--surface"));
    card.style.setProperty("--fx-text", gxFxVar(live, "--text"));
    card.style.setProperty("--fx-accent", gxFxVar(live, tones[state]));
    card.innerHTML = `<span class="gx-fx-coach-face" aria-hidden="true">${state === "ahead" || state === "done" ? "★" : state === "pace" ? "♪" : "!"}</span><span><strong>${escapeHtml(GX_COACH_TITLES[state])}</strong>${escapeHtml(text)}</span>`;
    card.className = "gx-fx-coach";
    void card.offsetWidth;
    card.classList.add(level === "calm" ? "is-calm" : state === "behind" || state === "catchup" ? "is-wobble" : "is-in");
    playSound(state === "behind" || state === "catchup" || state === "final" ? "warning" : "coach");
    clearTimeout(gxFx.coachTimer);
    gxFx.coachTimer = setTimeout(() => card.classList.add("is-out"), 4200);
  }

  // TNT: under ten minutes with blanks left, the timer becomes a bomb and a fuse burns across the top of the
  // screen in step with the clock. At zero: a puff of smoke, then the normal Time's up dialog.
  function gxFxTntActive(attempt, remaining) {
    return Boolean(attempt && attempt.mode !== "practice" && !isPaperAttempt(attempt) && attempt.total_time_seconds && attempt.options?.showTimer !== false && attempt.status === "in_progress" && remaining > 0 && remaining <= 600 && answeredCount(attempt) < attempt.total_questions && gxFxLevel(attempt) !== "calm");
  }

  function gxFxTnt(attempt, remaining) {
    const active = app.view.name === "exam" && gxFxTntActive(attempt, remaining);
    const layer = gxFxLayer();
    let fuse = layer.querySelector(".gx-fx-fuse");
    const timerBox = root.querySelector(".gx-timer");
    if (timerBox && timerBox.classList.contains("is-bomb") !== active) {
      timerBox.classList.toggle("is-bomb", active);
      timerBox.querySelector("svg")?.replaceWith(document.createRange().createContextualFragment(gxIcon(active ? "bomb" : "clock", 24)));
    }
    if (!active) {
      if (fuse && gxFx.tntWasActive && remaining <= 0 && timerBox) {
        playSound("puff");
        if (!gxReducedMotion()) gxFxSmoke(timerBox, 24);
      }
      fuse?.remove();
      gxFx.tntWasActive = false;
      return;
    }
    if (!fuse) {
      fuse = document.createElement("div");
      fuse.className = "gx-fx-fuse";
      fuse.innerHTML = "<i></i>";
      layer.appendChild(fuse);
    }
    gxFx.tntWasActive = true;
    gxFx.tntFraction = remaining / 600;
    gxFx.tntSparks = gxFxLevel(attempt) === "full" && !gxReducedMotion();
    gxFx.tntFinal = remaining <= 60;
    fuse.firstChild.style.transform = `scaleX(${gxFx.tntFraction.toFixed(4)})`;
    if (gxFx.tntSparks && !gxFx.tntRaf) gxFx.tntRaf = requestAnimationFrame(gxFxTntFrame);
  }

  function gxFxTntFrame() {
    gxFx.tntRaf = 0;
    if (!gxFx.tntWasActive || !gxFx.tntSparks || document.hidden) return;
    const x = window.innerWidth * gxFx.tntFraction;
    for (let index = 0; index < (gxFx.tntFinal ? 4 : 2); index += 1) {
      gxFx.particles.push({ x, y: 3, vx: (Math.random() - 0.5) * 3, vy: Math.random() * 2.2, life: 1, decay: 0.06, kind: "spark", color: Math.random() < 0.5 ? "#ffc93c" : "#ff7a1a" });
    }
    gxFxLoop();
    gxFx.tntRaf = requestAnimationFrame(gxFxTntFrame);
  }

  function gxFxTimerTick(attempt, remaining) {
    gxFxTnt(attempt, remaining);
    if (!gxFxTntActive(attempt, remaining)) return;
    if (remaining % 60 === 0) playSound("thump");
    else if (remaining < 60 && gxFxLevel(attempt) === "full") playSound("tick");
  }

  // Everything the exam screen owns stops when the exam is no longer on screen.
  function gxFxLeaveExam() {
    gxFx.fireStrength = 0;
    gxFxInferno(false);
    gxFxHeat(0);
    gxFx.tntWasActive = false;
    const layer = document.getElementById("gx-fx");
    layer?.querySelector(".gx-fx-fuse")?.remove();
    layer?.querySelector(".gx-fx-coach")?.remove();
  }

  function gxFxAfterExam(gx, attempt, current) {
    if (!attempt || isPaperAttempt(attempt) || attempt.status === "submitted") return gxFxLeaveExam();
    const advance = gxFx.pending;
    let milestone = false;
    if (advance && advance.attemptId === attempt.id && advance.questionId !== current?.question_id) {
      gxFx.pending = null;
      if (attempt.mode !== "practice") gxFxScoreFlow(gx, attempt, advance);
      milestone = Boolean(gxFx.milestoneJustFired);
      gxFx.milestoneJustFired = false;
      gxFxCoachCheck(gx, attempt, milestone);
    }
    if (attempt.mode === "practice") {
      const streak = gxStreak(attempt);
      const memo = (gxFx.flow ||= {})[attempt.id] ||= { count: streak };
      if (streak !== memo.count) gxFxFlowChanged(gx, attempt, memo.count, streak);
      memo.count = streak;
    }
    gxFxFire(gx, attempt);
    gxFxTnt(attempt, Math.max(0, Math.floor(timeRemaining(attempt))));
  }

  function gxReducedMotion() {
    return Boolean(window.matchMedia?.("(prefers-reduced-motion: reduce)").matches);
  }

  function gxStimMore(panel) {
    panel.classList.toggle("has-more", panel.scrollHeight - panel.scrollTop - panel.clientHeight > 4);
  }

  // Marks where a long word may break ("partici-pating"), as near its middle as a syllable allows.
  function gxSoftHyphen(word) {
    let at = 0;
    for (let index = 3; index <= word.length - 4; index += 1) {
      const syllable = /^[^aeiou][aeiou]/i.test(word.slice(index)) && !/[cpst]/i.test(word[index - 1]);
      if (syllable && Math.abs(index - word.length / 2) < Math.abs(at - word.length / 2)) at = index;
    }
    return at ? `${word.slice(0, at)}\u00ad${word.slice(at)}` : word;
  }

  // Only a table too wide for the screen gets broken words; one that still does not fit scrolls, also by keyboard.
  function gxFitTable(wrap) {
    const wide = () => wrap.scrollWidth > wrap.clientWidth + 1;
    if (!wide()) return;
    wrap.classList.add("is-tight");
    wrap.querySelectorAll("th").forEach((cell) => { cell.textContent = cell.textContent.replace(/[a-z]{8,}/gi, gxSoftHyphen); });
    if (wide()) Object.entries({ tabindex: "0", role: "region", "aria-label": "Table, scrolls sideways" }).forEach(([name, value]) => wrap.setAttribute(name, value));
  }

  function gxAfterRender() {
    const gx = root.querySelector(".gx");
    if (!gx) return;
    gx.querySelectorAll(".gx-tablewrap").forEach(gxFitTable);
    gx.querySelectorAll(".gx-stim").forEach(gxStimMore);
    const view = app.view || {};
    const attempt = view.attemptId ? getAttempt(view.attemptId) : null;
    const motion = app.gxMotion || (app.gxMotion = {});
    const screen = [view.name, view.attemptId || "", app.practiceReviewTab || "", app.recentTab || "", view.name === "review" ? app.reviewFilter : ""].join("|");
    const current = view.name === "exam" && attempt ? currentAnswer(attempt) : null;
    const question = current ? current.question_id : view.name === "review" ? String(view.index || 0) : "";
    if (screen !== motion.screen) {
      gx.classList.add("is-entering");
      gxCountUp(gx);
      if (view.name === "results") gxCelebrate(gx);
    } else if (question && question !== motion.question) {
      gx.querySelector(".gx-qcol, .gx-review-main")?.classList.add("is-next");
      const stimulus = current?.stimulus?.id || "";
      if (stimulus && stimulus !== motion.stimulus) gx.querySelector(".gx-stim")?.classList.add("is-next");
    }
    if (current) {
      const sameQuestion = question === motion.question;
      if (sameQuestion && current.selected_choice && current.selected_choice !== motion.choice) {
        const picked = gx.querySelector(`.gx-choice[data-choice="${current.selected_choice}"]`);
        if (picked) gxFxPick(gx, picked, attempt, !motion.choice);
      }
      const checked = attempt.mode === "practice" && gxChecked(current);
      if (checked && !(sameQuestion && motion.checked)) {
        gx.querySelector(".gx-qcol")?.classList.add("is-just-checked");
        gxFxChecked(gx, attempt, current);
      }
      if (sameQuestion && current.flagged !== motion.flagged) gx.querySelector(".gx-btn.is-flag")?.classList.add("is-popping");
      motion.choice = current.selected_choice;
      motion.checked = checked;
      motion.flagged = current.flagged;
      motion.stimulus = current.stimulus?.id || "";
    }
    if (attempt && view.name === "exam" && attempt.mode !== "practice" && !isPaperAttempt(attempt)) gxFxProgress(gx, attempt);
    if (view.name === "exam") gxFxAfterExam(gx, attempt, current);
    else gxFxLeaveExam();
    // The pause dialog follows the attempt's status rather than app.modal.
    const modal = app.modal || (attempt?.status === "paused" ? "paused" : "");
    if (modal && modal !== motion.modal) gx.querySelector(".gx-backdrop")?.classList.add("is-entering");
    if (app.toast && app.toast !== motion.toast) gx.querySelector(".toast")?.classList.add("is-entering");
    // Safety net: if the browser pauses animations (background tab, throttled pane), never leave content hidden.
    clearTimeout(motion.cleanup);
    motion.cleanup = setTimeout(() => gx.querySelectorAll(".is-entering, .is-next, .is-popping, .is-just-checked").forEach((element) => element.classList.remove("is-entering", "is-next", "is-popping", "is-just-checked")) || gx.classList.remove("is-entering"), 1700);
    motion.modal = modal;
    motion.toast = app.toast;
    motion.screen = screen;
    motion.question = question;
  }

  // Counts plain numbers ("87%", "12", "3 of 20") up from zero; times like 1:23:45 are left alone.
  function gxCountUp(scope) {
    if (gxReducedMotion()) return;
    const targets = scope.querySelectorAll(".gx-stats strong, .gx-meter > strong, .gx-seal-num, .gx-streak b, [data-count]");
    targets.forEach((element) => {
      const node = [...element.childNodes].find((child) => child.nodeType === 3 && /\d/.test(child.nodeValue));
      const match = node?.nodeValue.match(/^(\D*?)(\d[\d,]*)(\D*)$/);
      if (!match) return;
      const end = Number(match[2].replace(/,/g, ""));
      if (!Number.isFinite(end) || end < 2) return;
      const started = performance.now();
      const duration = 700 + Math.min(500, end * 4);
      const step = (now) => {
        const t = Math.min(1, (now - started) / duration);
        const value = Math.round(end * (1 - (1 - t) ** 3));
        node.nodeValue = `${match[1]}${value.toLocaleString("en-US")}${match[3]}`;
        if (t < 1 && node.isConnected) requestAnimationFrame(step);
      };
      // Start from the first painted frame, and always land on the true value even if frames are throttled.
      const finalText = node.nodeValue;
      requestAnimationFrame(step);
      setTimeout(() => { if (node.isConnected) node.nodeValue = finalText; }, duration + 150);
    });
  }

  // A passed mock gets its tick: stamp the ring, burst confetti once, play the fanfare.
  function gxCelebrate(scope) {
    const hero = scope.querySelector(".gx-result-hero.is-passed");
    if (!hero) return;
    playSound("fanfare");
    if (gxReducedMotion()) return;
    const colors = ["var(--primary)", "var(--general)", "var(--verbal)", "var(--numerical)", "var(--analytical)"];
    const burst = document.createElement("div");
    burst.className = "gx-confetti";
    burst.setAttribute("aria-hidden", "true");
    burst.innerHTML = Array.from({ length: 36 }, (_, i) => `<i style="--x: ${(Math.random() * 2 - 1).toFixed(2)}; --y: ${(0.6 + Math.random() * 0.8).toFixed(2)}; --r: ${Math.round(Math.random() * 720 - 360)}deg; --d: ${(Math.random() * 0.25).toFixed(2)}s; background: ${colors[i % colors.length]}"></i>`).join("");
    hero.appendChild(burst);
    setTimeout(() => burst.remove(), 2200);
  }

  function gxStudyStreak() {
    const days = new Set();
    for (const attempt of app.attempts || []) {
      for (const stamp of [attempt.started_at, attempt.submitted_at, attempt.updated_at]) {
        if (!stamp) continue;
        const date = new Date(stamp);
        if (!Number.isNaN(date.getTime())) days.add(date.toDateString());
      }
    }
    const cursor = new Date();
    if (!days.has(cursor.toDateString())) cursor.setDate(cursor.getDate() - 1);
    let streak = 0;
    while (days.has(cursor.toDateString())) {
      streak += 1;
      cursor.setDate(cursor.getDate() - 1);
    }
    return streak;
  }

  // Every remaining page (Progress, Results, Review, mock setup, practice) sits in the hub's world and top bar.
  // A page under a tab: a back arrow to its parent and the page name, the same on every page (see chTop for the rule).
  function pageBack([action, label], extra = "") {
    return `<nav class="chx-backrow" aria-label="Back">${chIconButton(`data-action="${action}"`, `Back to ${label}`, CH_BACK)}<span>${escapeHtml(label)}</span>${extra}</nav>`;
  }

  // Where a page reached from more than one tab goes back to.
  function backToTab() {
    return { recent: ["recent-page", "Progress"], friends: ["ch-list", "Friends"] }[app.cameFrom] || ["dashboard", "Home"];
  }

  function gxShell(content, active = "dashboard", back = null, kind = "") {
    return `
      <div class="gx chx is-shell ${kind}" data-theme="dark">
        <div class="chx-world" aria-hidden="true"><img class="chx-moon" src="assets/challenge/moon.webp" alt="" /><img class="chx-town" src="assets/challenge/town.webp" alt="" /></div>
        <header class="chx-top">${hubTop(["results", "review", "recent"].includes(active) ? "recent" : "dashboard")}</header>
        <main class="gx-pagebody">${back ? pageBack(back) : ""}${content}</main>
        ${profileModal()}${passwordModal()}${confirmationModal()}${toast()}
      </div>`;
  }

  function gxPassTick() {
    return `<svg class="gx-tick" width="20" height="20" viewBox="0 0 24 24" role="img" aria-label="Passed"><circle cx="12" cy="12" r="11" fill="#3ee0a8"/><path d="M6.5 12.5l3.6 3.6 7.4-8" fill="none" stroke="#1f2433" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
  }

  function gxSealRing(segments, size, center) {
    const r = 60;
    const circumference = 2 * Math.PI * r;
    const total = segments.reduce((sum, segment) => sum + segment.total, 0) || 1;
    let offset = 0;
    const rings = segments.map((segment) => {
      const length = (segment.total / total) * circumference;
      const done = (segment.done / Math.max(1, segment.total)) * length;
      const gap = segments.length > 1 ? 2 : 0;
      const tone = `var(--${gxTone(segment.section)})`;
      const out = `<circle cx="80" cy="80" r="${r}" stroke="${tone}" stroke-opacity=".22" stroke-dasharray="${Math.max(0, length - gap).toFixed(1)} 400" stroke-dashoffset="${(-offset).toFixed(1)}"/>`
        + (done > 0 ? `<circle cx="80" cy="80" r="${r}" stroke="${tone}" stroke-dasharray="${Math.max(0, Math.min(done, length - gap)).toFixed(1)} 400" stroke-dashoffset="${(-offset).toFixed(1)}"/>` : "");
      offset += length;
      return out;
    }).join("");
    return `<svg width="${size}" height="${size}" viewBox="0 0 160 160" aria-hidden="true">
      <circle cx="80" cy="80" r="74" fill="none" stroke="var(--line-strong)" stroke-width="3" stroke-dasharray="3 6"/>
      <g transform="rotate(-90 80 80)" fill="none" stroke-width="14">${rings}</g>
      ${center}
    </svg>`;
  }

  function gxSealShelf() {
    const fullAttempts = completedAttempts().filter((attempt) => attempt.mode === "full");
    const active = (app.attempts || []).find((attempt) => (attempt.status === "in_progress" || attempt.status === "paused") && attempt.mode === "full");
    const versions = examVersions.map((version, index) => {
      const runs = fullAttempts.filter((attempt) => attempt.exam_version_id === version.id);
      const best = runs.reduce((max, attempt) => Math.max(max, resultPercent(attempt)), 0);
      return { id: version.id, number: version.number || index + 1, runs: runs.length, best, earned: runs.length > 0 && best >= PASSING_PERCENT, active: active?.exam_version_id === version.id };
    });
    const earned = versions.filter((version) => version.earned);
    return { versions, earned };
  }

  function gxSectionTotals() {
    const totals = new Map(SECTION_GROUPS.map((group) => [group.section, { section: group.section, label: group.label, correct: 0, total: 0 }]));
    for (const attempt of completedAttempts()) {
      for (const stat of sectionStats(attempt)) {
        const row = totals.get(stat.section);
        if (!row) continue;
        row.correct += stat.correct;
        row.total += stat.total;
      }
    }
    return [...totals.values()].map((row) => ({ ...row, percent: row.total ? (row.correct / row.total) * 100 : null }));
  }

  function gxSlowTypes(attempt) {
    const target = attempt.total_time_seconds ? attempt.total_time_seconds / Math.max(1, attempt.total_questions) : TOTAL_TIME_SECONDS / 170;
    const groups = new Map();
    for (const answer of Object.values(attempt.answers)) {
      const key = answer.subtopic || answer.section;
      const row = groups.get(key) || { label: key, count: 0, wrong: 0, time: 0 };
      row.count += 1;
      row.time += answer.time_spent_seconds || 0;
      if (answer.selected_choice !== answer.correct_choice) row.wrong += 1;
      groups.set(key, row);
    }
    const rows = [...groups.values()].filter((row) => row.count >= 2).map((row) => ({ ...row, average: row.time / row.count }));
    return { target, rows: rows.sort((a, b) => b.average - a.average).slice(0, 3) };
  }

  function renderResults() {
    const attempt = getAttempt(app.view.attemptId);
    if (!attempt) return setView({ name: "dashboard" });
    const score = scoreAttempt(attempt);
    const pct = resultPercent(attempt);
    const isPractice = attempt.mode === "practice";
    const passed = pct >= PASSING_PERCENT;
    const insights = performanceInsights(attempt);
    const weakestSection = insights.weakest?.section || "Verbal Ability";
    const stats = sectionStats(attempt);
    const ordered = isPractice ? stats.filter((stat) => stat.total > 0) : SECTION_GROUPS.map((group) => stats.find((stat) => stat.section === group.section) || { section: group.section, correct: 0, total: group.end - group.start + 1, averageTime: 0 });
    const version = examVersions.find((candidate) => candidate.id === attempt.exam_version_id);
    const versionLabel = String(app.fixtureMode ? 7 : version?.number || 1).padStart(2, "0");
    const previous = completedAttempts()
      .filter((other) => other.id !== attempt.id && other.mode === attempt.mode && new Date(other.submitted_at || other.started_at) < new Date(attempt.submitted_at || attempt.started_at))
      .sort((a, b) => new Date(b.submitted_at || b.started_at) - new Date(a.submitted_at || a.started_at))[0];
    const delta = previous ? Math.round(pct - resultPercent(previous)) : null;
    const shelf = gxSealShelf();
    const spare = attempt.total_time_seconds ? Math.max(0, attempt.total_time_seconds - (attempt.elapsed_seconds || 0)) : null;
    const slow = gxSlowTypes(attempt);
    const segments = ordered.map((stat) => ({ section: stat.section, total: stat.total, done: stat.correct }));
    const center = passed && !isPractice
      ? `<circle cx="80" cy="80" r="44" fill="var(--primary)"/><path d="M62 81l12 12 24-26" fill="none" stroke="var(--on-primary)" stroke-width="9" stroke-linecap="round" stroke-linejoin="round"/>`
      : `<circle cx="80" cy="80" r="44" fill="var(--surface-2)"/><text x="80" y="90" text-anchor="middle" font-weight="900" font-size="30" fill="var(--text)">${Math.round(pct)}%</text>`;
    // The message follows the actual score: "so close" only when it really is close to the 80% pass mark.
    const needed = Math.max(1, Math.ceil(attempt.total_questions * PASSING_PERCENT / 100) - score);
    const weakLabel = escapeHtml(sectionLabel(weakestSection));
    const tier = pct >= PASSING_PERCENT ? "passed" : pct >= 70 ? "close" : pct >= 50 ? "building" : "start";
    const title = isPractice ? "Practice complete"
      : { passed: `Mock ${versionLabel} passed!`, close: "So close!", building: "Getting there", start: "Keep building" }[tier];
    const subtitle = isPractice
      ? `${score} of ${attempt.total_questions} correct in ${escapeHtml(attempt.practice_category || attempt.title || "this set")}.`
      : {
        passed: `You passed Mock Exam ${versionLabel} with ${Math.round(pct)}%. The real exam needs 80%.`,
        close: `You scored ${Math.round(pct)}% on Mock Exam ${versionLabel}. ${needed} more correct answer${needed === 1 ? "" : "s"} would have passed it.`,
        building: `You scored ${Math.round(pct)}% on Mock Exam ${versionLabel}; a pass needs 80%. Your biggest gains are in ${weakLabel}.`,
        start: `You scored ${Math.round(pct)}% on Mock Exam ${versionLabel}; a pass needs 80%. Start with short practice sets in ${weakLabel}, then try another mock.`
      }[tier];
    const reviewHref = routeHref("review", { attempt: attempt.id });
    const practiceHref = routeHref("practice", { category: weakestSection });
    const retakeHref = routeHref("setup", { version: attempt.exam_version_id });
    const content = `
      <div class="gx-home">
        <section class="gx-card gx-hero gx-result-hero ${passed && !isPractice ? "is-passed" : ""}">
          ${gxSealRing(segments, 200, center)}
          <div class="gx-hero-text">
            <h1>${title}${isPaperAttempt(attempt) ? ` <span class="gx-tag">Paper</span>` : ""}</h1>
            <p>${subtitle}</p>
            <div class="gx-stats">
              <div><strong>${score}<small>/${attempt.total_questions}</small></strong><span>correct</span></div>
              <div><strong>${formatDuration(attempt.elapsed_seconds || 0)}</strong><span>${spare !== null ? `${Math.round(spare / 60)} min to spare` : "time used"}</span></div>
              ${delta !== null ? `<div><strong class="${delta >= 0 ? "is-good" : "is-warn"}">${delta >= 0 ? "+" : ""}${delta}%</strong><span>vs. your last ${isPractice ? "set" : "mock"}</span></div>` : ""}
              ${isPractice ? "" : `<div><strong class="gx-accent">${shelf.earned.length ? gxPassTick() : ""}${shelf.earned.length} of ${shelf.versions.length}</strong><span>mocks passed</span></div>`}
            </div>
            ${gxLevelBlock(gxXp(), gxXp(attempt.id))}
            ${gxUnlockLine(attempt.id)}
          </div>
        </section>
        <div class="gx-row">
          <a class="gx-btn is-primary" data-action="review-answers" href="${escapeAttr(reviewHref)}">${score === attempt.total_questions ? "REVIEW ANSWERS" : `REVIEW ${attempt.total_questions - score} MISTAKE${attempt.total_questions - score === 1 ? "" : "S"}`}</a>
          ${isPractice
            ? `<button class="gx-btn" data-action="repeat-practice" type="button">Repeat this set</button><button class="gx-btn" data-action="change-practice" type="button">Change practice</button>`
            : `<a class="gx-btn" data-action="practice-weakest" href="${escapeAttr(practiceHref)}">Practice ${escapeHtml(weakestSection.replace(" Information", "").replace(" Ability", ""))}</a><a class="gx-btn" data-action="retake-same-version" href="${escapeAttr(retakeHref)}">Retake this mock</a>`}
        </div>

        <div class="gx-split">
          <section class="gx-card">
            <div class="gx-card-head"><h2>How each section went</h2></div>
            <div class="gx-meters">
              ${ordered.map((stat) => {
                const percent = Math.round((stat.correct / Math.max(1, stat.total)) * 100);
                return `<div class="gx-meter" style="${gxToneStyle(stat.section)}">
                  <span class="gx-meter-label">${escapeHtml(stat.section.replace(" Information", "").replace(" Ability", ""))}</span>
                  <div class="gx-meter-bar"><i style="width: ${percent}%"></i><b style="left: ${PASSING_PERCENT}%"></b></div>
                  <strong class="${percent < PASSING_PERCENT ? "is-warn" : ""}">${stat.correct}/${stat.total}</strong>
                  <span class="gx-muted">${formatDuration(stat.averageTime || 0)}</span>
                </div>`;
              }).join("")}
            </div>
            <p class="gx-muted">White line = 80% pass mark. Last column = average time per question.</p>
          </section>
          <section class="gx-card gx-sidecard">
            <div class="gx-card-head"><h2>Where your time went</h2></div>
            ${slow.rows.length ? slow.rows.map((row) => `<div class="gx-timerow"><span><b>${escapeHtml(row.label)}</b><small>${row.count} items · ${row.wrong} wrong</small></span><strong class="${row.average > slow.target ? "is-warn" : ""}">${formatDuration(row.average)} each</strong></div>`).join("") : `<p class="gx-muted">Not enough timing data in this run.</p>`}
            <p class="gx-muted">Target pace is about ${formatDuration(slow.target)} per question.</p>
          </section>
        </div>

      </div>`;
    root.innerHTML = gxShell(content, "results", app.cameFromResults || ["dashboard", "Home"]);
  }

  function renderReview() {
    const attempt = getAttempt(app.view.attemptId);
    if (!attempt) return setView({ name: "dashboard" });
    const filtered = filteredReviewAnswers(attempt, app.reviewFilter);
    const index = Math.min(app.view.index || 0, Math.max(0, filtered.length - 1));
    const answer = filtered[index];
    const score = scoreAttempt(attempt);
    const state = (item) => item.selected_choice === item.correct_choice ? "is-right" : item.selected_choice ? "is-wrong" : "is-blank";
    let question = `<div class="gx-card gx-empty"><h2>Nothing here</h2><p>No questions match this filter. Pick another filter above.</p></div>`;
    if (answer) {
      const correct = answer.selected_choice === answer.correct_choice;
      const body = gxQuestionBody(answer);
      const stimulus = answer.stimulus ? gxStimulus(attempt, answer, { ...linkedStimulusAnswers(attempt, answer), items: [] }) : "";
      question = `
        <div class="gx-main gx-review-main ${answer.stimulus && answer.stimulus.kind !== "figures" ? "has-stim" : ""}">
          ${stimulus}
          <div class="gx-qcol">
            <div class="gx-meta">
              <span class="gx-pill" style="${gxToneStyle(answer.section)}">${escapeHtml(answer.section.replace(" Information", "").replace(" Ability", ""))} · ${escapeHtml(answer.subtopic)}</span>
              <span class="gx-qnum">Question ${answer.display_number || answer.position + 1}</span>
              <span class="gx-verdict ${state(answer)}">${correct ? "Correct" : answer.selected_choice ? "Wrong" : "Not answered"}</span>
            </div>
            ${body.html}
            <div class="gx-choices ${body.grid ? "is-grid" : ""}">
              ${answer.choices.map((choice) => {
                const cls = choice.id === answer.correct_choice ? "is-correct" : choice.id === answer.selected_choice ? "is-wrong" : "is-dim";
                const note = choice.id === answer.correct_choice ? "Correct answer" : choice.id === answer.selected_choice ? "Your answer" : "";
                return `<div class="gx-choice ${cls}"><span class="gx-key">${escapeHtml(choice.id)}</span><span>${gxChoiceText(choice.text, answer.stimulus)}</span>${note ? `<em class="gx-choice-note">${note}</em>` : ""}</div>`;
              }).join("")}
            </div>
            <section class="gx-explain">
              <h2>Why</h2>
              <p>${escapeHtml(answer.explanation || "No explanation provided.")}</p>
              <div class="gx-explain-meta">
                <span>Time spent <b>${formatDuration(answer.time_spent_seconds || 0)}</b></span>
                <span>${isPaperAttempt(attempt) ? "Answered on <b>paper</b>" : `Answer changes <b>${answer.answer_changes || 0}</b>`}</span>
                ${answer.flagged ? `<span class="gx-accent">Flagged</span>` : ""}
              </div>
            </section>
          </div>
        </div>`;
    }
    const content = `
      <div class="gx-home gx-review">
        <div class="gx-review-head">
          <div><h1>Answer review</h1><p class="gx-muted">${escapeHtml(examTitle(attempt))} · ${Math.round(resultPercent(attempt))}% · ${score} of ${attempt.total_questions} correct</p></div>
          <div class="gx-filters" role="group" aria-label="Filter questions">
            ${["all", "wrong", "correct", "flagged"].map((filter) => `<button aria-pressed="${app.reviewFilter === filter}" class="${app.reviewFilter === filter ? "is-active" : ""}" data-review-filter="${filter}" type="button">${filterLabel(filter)} <small>${filteredReviewAnswers(attempt, filter).length}</small></button>`).join("")}
          </div>
        </div>
        <div class="gx-review-strip" role="group" aria-label="Questions">
          ${filtered.map((item, itemIndex) => `<button class="gx-cell ${state(item)} ${itemIndex === index ? "is-current" : ""} ${item.flagged ? "is-flagged" : ""}" style="${gxToneStyle(item.section)}" data-review-index="${itemIndex}" type="button" aria-label="Question ${item.display_number}, ${item.selected_choice === item.correct_choice ? "correct" : item.selected_choice ? "wrong" : "not answered"}" ${itemIndex === index ? "aria-current=\"step\"" : ""}>${item.display_number}</button>`).join("")}
        </div>
        ${question}
        <div class="gx-row gx-review-nav">
          <button class="gx-btn" data-action="review-prev" type="button" ${index <= 0 ? "disabled" : ""}>${gxIcon("back", 18)}PREV</button>
          <button class="gx-btn is-quiet" data-action="back-results" type="button">Results</button>
          <button class="gx-btn is-primary" data-action="review-next" type="button" ${index >= filtered.length - 1 ? "disabled" : ""}>NEXT</button>
        </div>
      </div>`;
    root.innerHTML = gxShell(content, "review", ["back-results", "Results"]);
    requestAnimationFrame(() => root.querySelector(".gx-review-strip .is-current")?.scrollIntoView({ block: "nearest", inline: "center" }));
  }

  function gxEmpty(title, body) {
    return `<section class="gx-card gx-empty"><h2>${escapeHtml(title)}</h2><p>${escapeHtml(body)}</p><div class="gx-row"><button class="gx-btn is-primary" data-action="open-setup" type="button">START MOCK EXAM</button><button class="gx-btn" data-action="practice-page" type="button">Practice</button></div></section>`;
  }

  // Progress charts appear only once they can show a trend; until then an unlock card says what is missing.
  const PROGRESS_MIN = { mocks: 3, mockDays: 2, practiceDays: 5, dayAnswers: 20, sectionAnswers: 20 };
  const dayKey = (value) => new Date(value).toLocaleDateString("en-CA");

  function gxUnlock(title, body, done, need) {
    return `<div class="gx-unlock"><b>${escapeHtml(title)}</b><p class="gx-muted">${escapeHtml(body)}</p><div class="gx-unlockdots" role="img" aria-label="${done} of ${need}">${Array.from({ length: need }, (_, index) => `<i class="${index < done ? "is-on" : ""}"></i>`).join("")}</div></div>`;
  }

  function gxTrendChart(values, label, mark = null) {
    const width = 640;
    const height = 240;
    // Labels render at 22px on phones (viewBox scaled ~0.5), so the padding leaves room for "100%" and top values.
    const pad = { left: 70, right: 18, top: 36, bottom: 20 };
    const inset = 36;
    // Axis floor sits 10+ points under the lowest score (and the pass line), so close scores do not flatten into one line.
    const floor = Math.max(0, Math.floor((Math.min(...values, PASSING_PERCENT) - 10) / 10) * 10);
    const x = (index) => pad.left + inset + (index * (width - pad.left - pad.right - inset * 2)) / Math.max(1, values.length - 1);
    const y = (value) => pad.top + ((100 - value) / (100 - floor)) * (height - pad.top - pad.bottom);
    const points = values.map((value, index) => ({ x: x(index), y: y(value), value: Math.round(value) }));
    return `<svg class="gx-line" viewBox="0 0 ${width} ${height}" role="img" aria-label="${escapeAttr(label)}: ${points.map((point) => `${point.value}%`).join(", ")}">
      ${[floor, Math.round((floor + 100) / 20) * 10, 100].map((tick) => `<line class="gx-line-grid" x1="${pad.left}" x2="${width - pad.right}" y1="${y(tick)}" y2="${y(tick)}"/><text x="${pad.left - 8}" y="${y(tick) + 4}" text-anchor="end">${tick}%</text>`).join("")}
      ${mark === null ? "" : `<line x1="${pad.left}" x2="${width - pad.right}" y1="${y(mark)}" y2="${y(mark)}" stroke="var(--primary)" stroke-width="2" stroke-dasharray="6 6"/>`}
      <polyline class="gx-draw" pathLength="1" fill="none" stroke="var(--select)" stroke-width="4" stroke-linejoin="round" stroke-linecap="round" points="${points.map((point) => `${point.x},${point.y}`).join(" ")}"/>
      ${points.map((point) => `<circle cx="${point.x}" cy="${point.y}" r="6" fill="var(--select)"/><text class="gx-line-value" x="${point.x}" y="${point.y - 12}" text-anchor="middle">${point.value}</text>`).join("")}
    </svg>`;
  }

  // Full mocks only: a 5-question set moves 20 points per answer and would drown the mock trend.
  function gxScoreChart(completed) {
    const mocks = completed.filter((attempt) => attempt.mode === "full").sort((a, b) => new Date(a.submitted_at || a.started_at) - new Date(b.submitted_at || b.started_at));
    const days = new Set(mocks.map((attempt) => dayKey(attempt.submitted_at || attempt.started_at))).size;
    if (mocks.length < PROGRESS_MIN.mocks || days < PROGRESS_MIN.mockDays) {
      const left = Math.max(PROGRESS_MIN.mocks - mocks.length, 0);
      const body = left ? `Finish ${left} more ${left === 1 ? "mock" : "mocks"} to see your score line.` : "Take your next mock on another day to see your score line.";
      return `${mocks.length ? `<div class="gx-bigscores">${mocks.map((attempt) => `<span><b class="${resultPercent(attempt) >= PASSING_PERCENT ? "is-good" : ""}">${Math.round(resultPercent(attempt))}%</b><small>${escapeHtml(examTitle(attempt))}</small></span>`).join("")}</div>` : ""}${gxUnlock("Score line locked", body, Math.min(mocks.length, PROGRESS_MIN.mocks), PROGRESS_MIN.mocks)}`;
    }
    const runs = mocks.slice(-12);
    return `${gxTrendChart(runs.map(resultPercent), `Scores for your last ${runs.length} mocks`, PASSING_PERCENT)}<p class="gx-muted">Your last ${runs.length} mock exams. The dashed line is the 80% pass mark.</p>`;
  }

  // Practice accuracy per day (Quick Play, practice sets, Fix), counted only on days with enough answers to mean something.
  function gxDailyAccuracy(completed) {
    const byDay = new Map();
    for (const attempt of completed.filter((run) => run.mode !== "full")) {
      for (const answer of Object.values(attempt.answers || {})) {
        if (!answer.selected_choice) continue;
        const key = dayKey(attempt.submitted_at || attempt.started_at);
        const day = byDay.get(key) || { key, answered: 0, right: 0 };
        day.answered += 1;
        if (answer.selected_choice === answer.correct_choice) day.right += 1;
        byDay.set(key, day);
      }
    }
    const days = [...byDay.values()].filter((day) => day.answered >= PROGRESS_MIN.dayAnswers).sort((a, b) => a.key.localeCompare(b.key));
    if (days.length < PROGRESS_MIN.practiceDays) {
      return gxUnlock("Daily accuracy locked", `Answer ${PROGRESS_MIN.dayAnswers}+ practice questions on ${PROGRESS_MIN.practiceDays - days.length} more ${PROGRESS_MIN.practiceDays - days.length === 1 ? "day" : "days"} to see it.`, days.length, PROGRESS_MIN.practiceDays);
    }
    const shown = days.slice(-14);
    return `${gxTrendChart(shown.map((day) => (day.right / day.answered) * 100), `Practice accuracy on your last ${shown.length} play days`)}<p class="gx-muted">Right answers in practice, per day. Last ${shown.length} days you played.</p>`;
  }

  // One sentence that answers "am I ready?".
  function gxReadiness(completed, sections) {
    const mocks = completed.filter((attempt) => attempt.mode === "full").sort((a, b) => new Date(b.submitted_at || b.started_at) - new Date(a.submitted_at || a.started_at)).slice(0, 3);
    const weakest = sections.filter((row) => row.percent !== null).sort((a, b) => a.percent - b.percent)[0];
    const drag = weakest && weakest.percent < PASSING_PERCENT && sections.filter((row) => row.percent !== null).length >= 2 ? ` ${weakest.category.label} is pulling you down most.` : "";
    if (!completed.length) return "Nothing to measure yet. Play a Quick Play round and your progress starts here.";
    if (mocks.length < PROGRESS_MIN.mocks) return `Take ${PROGRESS_MIN.mocks - mocks.length} more ${PROGRESS_MIN.mocks - mocks.length === 1 ? "mock" : "mocks"} to see if you're ready.${drag}`;
    const average = Math.round(mocks.reduce((sum, attempt) => sum + resultPercent(attempt), 0) / mocks.length);
    return average >= PASSING_PERCENT
      ? `Your last 3 mocks average ${average}%. That's a pass. Keep it there.${drag}`
      : `Your last 3 mocks average ${average}%, ${PASSING_PERCENT - average} points from passing.${drag}`;
  }

  function isPaperAttempt(attempt) {
    return Boolean(attempt?.options?.paperMode);
  }

  function paperPhase(attempt) {
    return attempt?.options?.paperPhase || "answering";
  }

  function paperFinishModal(attempt) {
    if (app.modal !== "paper-finish") return "";
    return `
      <div class="gx-backdrop static-backdrop" data-static-backdrop="true">
        <section class="gx-modal" role="dialog" aria-modal="true" aria-labelledby="paper-finish-title" tabindex="-1">
          <h2 id="paper-finish-title">Done with the paper sheet?</h2>
          <p>The timer stops now. Next you'll scan both pages of your answer sheet and confirm any unclear marks.</p>
          <div class="gx-modal-actions">
            <button class="gx-btn is-quiet" data-action="close-modal" type="button">Keep answering</button>
            <button class="gx-btn is-primary" data-action="confirm-paper-finish" type="button">STOP AND SCAN</button>
          </div>
        </section>
      </div>
    `;
  }

  function renderPaperWorkflow(attempt) {
    clearInterval(app.timerId);
    app.timerId = null;
    const review = paperPhase(attempt) === "review";
    const detections = normalizedPaperDetections();
    const summary = paperDetectionSummary(detections);
    const version = examVersions.find((candidate) => candidate.id === attempt.exam_version_id);
    const versionLabel = `Mock ${String(version?.number || 1).padStart(2, "0")}`;
    // Corrections re-render the page; keep the reader at the item they just fixed.
    const keepScroll = root.querySelector(".gx-paper")?.dataset.phase === (review ? "review" : "scan") ? root.querySelector(".gx")?.scrollTop || 0 : 0;
    const steps = [["Scan sheets", !review, review], ["Confirm answers", review, false], ["Results", false, false]];
    root.innerHTML = `
      <div class="gx chx is-shell is-paperflow" data-theme="dark">
        <div class="chx-world" aria-hidden="true"><img class="chx-town" src="assets/challenge/town.webp" alt="" /></div>
        <header class="chx-top">
          <button class="chx-icon" data-action="paper-save-exit" type="button" aria-label="Save and exit. Your sheets stay on this device.">${gxIcon("back", 24)}</button>
          <strong class="chx-title">${escapeHtml(versionLabel)} · Paper</strong>
          <ol class="gx-steps" aria-label="Paper grading steps">${steps.map(([label, current, done], index) => `<li class="${current ? "is-current" : done ? "is-done" : ""}"${current ? ' aria-current="step"' : ""}><b>${done ? "✓" : index + 1}</b><span>${label}</span></li>`).join("")}</ol>
          <button class="chx-pill gx-paperprint" data-action="print-paper-sheets" type="button">Print sheets</button>
        </header>
        <main class="gx-pagebody"><div class="gx-home gx-paper" data-phase="${review ? "review" : "scan"}">
          ${app.paperSyncError ? `<div class="gx-error gx-paper-sync" role="alert"><span><strong>Not saved online yet.</strong> ${escapeHtml(app.paperSyncError)}</span><button class="gx-btn" data-action="retry-paper-sync" type="button">Retry</button></div>` : ""}
          ${review ? renderPaperConfirmation(attempt, detections, summary) : `
          <div class="gx-paperhead"><img src="assets/challenge/pencil.webp" alt="" width="72" height="72" /><div><h1>Pens down! Scan both answer sheets.</h1><p>Timer stopped at ${formatDuration(attempt.elapsed_seconds)}. A phone photo or CamScanner JPG works. The photos stay on this device.</p></div></div>
          ${renderPaperUploadStage(attempt)}`}
        </div></main>
        ${toast()}
      </div>`;
    if (keepScroll) root.querySelector(".gx").scrollTop = keepScroll;
    requestAnimationFrame(() => renderPaperScanCanvases());
    syncPaperSubmissionPoll(attempt);
  }

  function renderPaperUploadStage(attempt) {
    const ready = app.paperScans.every(Boolean);
    return `
      <div class="gx-paper-pages">
        ${[0, 1].map((pageIndex) => {
          const scan = app.paperScans[pageIndex];
          const range = pageIndex === 0 ? "Items 1–85" : "Items 86–170";
          const status = scan ? scan.alignmentConfidence >= 0.55 ? ["is-good", "Corners found"] : ["is-warn", "Check corners"] : ["", "Needed"];
          return `<section class="gx-card gx-paper-page">
            <div class="gx-card-head"><h2>Page ${pageIndex + 1} <small class="gx-muted">${range}</small></h2><span class="gx-chip ${status[0]}">${status[1]}</span></div>
            <div class="gx-paper-canvas ${scan ? "" : "is-empty"}">
              ${scan ? `<canvas data-paper-canvas="${pageIndex}" aria-label="Page ${pageIndex + 1} alignment preview"></canvas>` : `<p>${gxIcon("camera", 56)}<strong>No photo yet</strong><span>Lay page ${pageIndex + 1} flat in bright light with all four corner squares showing.</span></p>`}
            </div>
            <p class="gx-muted">${scan ? "Drag each numbered dot onto its matching corner square if it slipped." : "No scanner app needed. Your phone camera is enough."}</p>
            <div class="gx-row">
              <label class="gx-btn ${scan ? "" : "is-primary"} gx-file">${scan ? "Replace" : "Take photo"}<input data-paper-file="${pageIndex}" type="file" accept="image/jpeg,image/png" capture="environment"></label>
              <label class="gx-btn gx-file">Choose file<input data-paper-file="${pageIndex}" type="file" accept="image/jpeg,image/png"></label>
              ${scan ? `<button class="gx-btn is-quiet" data-action="rotate-paper-scan" data-paper-page="${pageIndex}" type="button">Rotate</button><button class="gx-btn is-quiet" data-action="reset-paper-corners" data-paper-page="${pageIndex}" type="button">Reset corners</button>` : ""}
            </div>
          </section>`;
        }).join("")}
      </div>
      <div class="gx-paper-actions"><span class="gx-papertipline">For a clean read: flat, bright light, no shadows across the bubbles.</span><span class="gx-paperstatus">${ready ? "Both pages are in." : `Add ${app.paperScans[0] ? "page 2" : app.paperScans[1] ? "page 1" : "both pages"} to continue.`}</span><button class="gx-btn is-primary" data-action="analyze-paper-sheets" type="button" ${ready ? "" : "disabled"}>READ 170 ANSWERS</button></div>
    `;
  }

  function renderPaperConfirmation(attempt, detections, summary) {
    const unresolved = detections.filter((item) => (item.state === "multiple" || item.state === "low") && !item.reviewed).length;
    const blanks = detections.filter((item) => !item.choice).length;
    const stateLabel = { confident: "Read clearly", blank: "Blank", multiple: "Two marks", low: "Faint mark" };
    const total = detections.length;
    // An unclear mark with no letter is counted once, as unclear, not again as a blank.
    const plainBlanks = detections.filter((item) => !item.choice && !((item.state === "multiple" || item.state === "low") && !item.reviewed)).length;
    const left = unresolved + (plainBlanks && !app.paperBlankConfirmed ? plainBlanks : 0);
    // Fixed items stay in the list (marked fixed) so rows never jump while you work through them.
    const toCheck = detections.filter((item) => item.reviewed || item.state !== "confident");
    const row = (item) => {
      const open = (item.state === "multiple" || item.state === "low") && !item.reviewed;
      const why = item.reviewed ? ["is-fixed", "✓ Fixed"] : open ? [item.state === "multiple" ? "is-two" : "is-faint", stateLabel[item.state]] : ["is-blank", "Blank"];
      return `<div class="gx-paperfix ${why[0]}">
        <span class="gx-paperfix-num">${item.number}</span><span class="gx-paperfix-why">${why[1]}</span>
        <div role="group" aria-label="Item ${item.number} answer">${["A", "B", "C", "D"].map((choice) => `<button class="${item.choice === choice ? "is-selected" : ""}" data-paper-fix="${item.number}" data-paper-choice="${choice}" type="button" aria-pressed="${item.choice === choice ? "true" : "false"}" aria-label="Item ${item.number}: ${choice}">${choice}</button>`).join("")}<button class="is-dash ${!item.choice ? "is-selected" : ""}" data-paper-fix="${item.number}" data-paper-choice="" type="button" aria-pressed="${!item.choice ? "true" : "false"}" aria-label="Item ${item.number}: blank">–</button></div>
      </div>`;
    };
    const map = (from, to) => `<div class="gx-papermap" role="img" aria-label="Items ${from}–${to}: ${detections.slice(from - 1, to).filter((item) => item.state === "confident" && !item.reviewed).length} read clearly">${detections.slice(from - 1, to).map((item) => `<i class="${item.reviewed ? "is-fixed" : item.state === "confident" ? "" : `is-${item.state}`}"></i>`).join("")}</div>`;
    return `
      <div class="gx-paperconfirm">
        <section class="gx-card gx-papercheck" aria-labelledby="paper-check-title">
          <div><h1 id="paper-check-title">${left ? `We read ${total - left} of ${total}. Check ${left === 1 ? "this one" : `these ${left}`}.` : `We read all ${total}. Ready to grade.`}</h1>
          <p class="gx-muted">${toCheck.length ? "Tap the letter you meant. Pick – if you really left it blank." : "Every mark was clear. Look over the full list below if you like, then grade."}</p></div>
          ${toCheck.length ? `<div class="gx-paperfixes">${toCheck.map(row).join("")}</div>` : ""}
        </section>
        <div class="gx-paperside">
          <section class="gx-card" aria-labelledby="paper-read-title">
            <h2 id="paper-read-title">What we read</h2>
            <div class="gx-paper-summary">
              <div class="is-good"><strong>${summary.confident}</strong><span>read clearly</span></div>
              <div><strong>${summary.blank}</strong><span>blank</span></div>
              <div class="is-bad"><strong>${summary.multiple}</strong><span>two marks</span></div>
              <div class="is-warn"><strong>${summary.low}</strong><span>faint marks</span></div>
            </div>
            <p class="gx-muted">Page 1 · items 1–85</p>${map(1, Math.min(85, total))}
            ${total > 85 ? `<p class="gx-muted">Page 2 · items 86–${total}</p>${map(86, total)}` : ""}
            <a class="gx-paperall" href="#paper-all">See all ${total} answers</a>
          </section>
          <section class="gx-card gx-papergrade">
            <label class="gx-switch ${blanks ? "" : "is-disabled"}"><span>${blanks ? `${blanks} blank item${blanks === 1 ? " is" : "s are"} correct` : "No blank items"}<small class="gx-muted">Blank answers are graded as unanswered.</small></span><input data-paper-confirm-blanks type="checkbox" ${app.paperBlankConfirmed || !blanks ? "checked" : ""} ${blanks ? "" : "disabled"}><i aria-hidden="true"></i></label>
            <p class="gx-muted">After grading, the answers are locked like any finished mock.</p>
            <button class="gx-btn is-primary" data-action="confirm-paper-grade" type="button" ${unresolved || (blanks && !app.paperBlankConfirmed) ? "disabled" : ""}>GRADE MY SHEET${left ? ` · ${left} LEFT` : ""}</button>
            <button class="gx-btn is-quiet" data-action="paper-back-upload" type="button">Back to photos</button>
          </section>
        </div>
      </div>
      <section class="gx-card gx-paperallcard" id="paper-all">
        <div class="gx-card-head"><h2>All ${total} answers</h2><span class="gx-muted">Tap a letter, or – for blank, to correct an item</span></div>
        <div class="gx-paper-grid">
          ${detections.map((item) => {
            const flagged = (item.state === "multiple" || item.state === "low") && !item.reviewed;
            return `<article class="gx-paper-item is-${item.state} ${item.reviewed ? "is-reviewed" : ""}">
              <span class="gx-paper-num">${item.number}<small>${item.reviewed ? "Checked" : flagged ? stateLabel[item.state] : item.choice ? "" : "Blank"}</small></span>
              <div>${["A", "B", "C", "D"].map((choice) => `<button class="${item.choice === choice ? "is-selected" : ""}" data-paper-answer="${item.number}" data-paper-choice="${choice}" type="button" aria-pressed="${item.choice === choice ? "true" : "false"}" aria-label="Item ${item.number}: ${choice}">${choice}</button>`).join("")}<button class="is-blank ${!item.choice ? "is-selected" : ""}" data-paper-answer="${item.number}" data-paper-choice="" type="button" aria-pressed="${!item.choice ? "true" : "false"}" aria-label="Item ${item.number}: blank">–</button></div>
            </article>`;
          }).join("")}
        </div>
      </section>
    `;
  }

  // ---- Friends' challenge (2026-11-24) ----
  // Asynchronous rounds against friends. Everyone plays the same questions (same order, same choice order); points
  // depend on speed; other players' results stay hidden until everyone finishes, the deadline passes or the host ends
  // it, then a race replay plays them back. All writes go through the Supabase functions in supabase/challenges.sql,
  // which own the rules (RLS, write-once answers, server-computed points).
  const CH_SKILLS = [
    ["Word meaning", "Word meaning", "Verbal Ability"],
    ["Sentence completion", "Sentence completion", "Verbal Ability"],
    ["Error recognition", "Error spotting", "Verbal Ability"],
    ["Sentence structure", "Sentence structure", "Verbal Ability"],
    ["Word analogy", "Analogies", "Analytical Ability"],
    ["Symbolic logic / abstract reasoning", "Figures and symbols", "Analytical Ability"],
    ["Number sequence", "Number sequences", "Numerical Ability"],
    ["Basic operations", "Basic operations", "Numerical Ability"],
    ["Philippine Constitution", "Constitution", "General Information"],
    ["RA 6713 / Code of Conduct", "RA 6713", "General Information"],
    ["Environment management and protection", "Environment", "General Information"],
    ["Peace and human rights", "Peace and human rights", "General Information"]
  ];
  // Friends' rounds are a speed game, not a mock (docs/Challenge_Question_Fit_Audit.md): per type, the most characters of
  // question plus choices, the longest choice, an extra filter, and the game timer in seconds. Types not listed never play.
  const chFigure = (question) => question.stimulus?.kind === "figures";
  const CH_GAME_RULES = {
    "Word analogy": { max: 160, secs: 20 },
    "Sentence completion": { max: 160, secs: 20 },
    "Number sequence": { max: 160, secs: 20 },
    "Word meaning": { max: 200, choice: 30, secs: 20 },
    "Error recognition": { max: 200, choice: 30, secs: 30 },
    "Basic operations": { max: 140, secs: 30 },
    "Symbolic logic / abstract reasoning": { max: 200, secs: (question) => chFigure(question) ? 45 : 30 },
    "Philippine Constitution": { max: 240, choice: 40, secs: 30 },
    "RA 6713 / Code of Conduct": { max: 240, choice: 40, secs: 30 },
    "Environment management and protection": { max: 240, choice: 40, secs: 30 },
    "Peace and human rights": { max: 240, choice: 40, secs: 30 },
    "Word problems": { max: 140, secs: 45, ok: (question) => question.difficulty !== "hard" },
    // Short syllogisms only; ordering puzzles take too long for a timed round.
    "Identifying assumptions and drawing conclusions": { max: 200, secs: 45, ok: (question) => !/\bslots?\b|order|arrange|before|after/i.test(String(question.prompt || "")) }
  };
  // The friends' type picker: the fast types minus Sentence structure, plus Quick math and Logic.
  const CH_GAME_SKILLS = [
    ...CH_SKILLS.filter((skill) => CH_GAME_RULES[skill[0]]),
    ["Word problems", "Quick math", "Numerical Ability"],
    ["Identifying assumptions and drawing conclusions", "Logic", "Analytical Ability"]
  ];
  const CH_DEFAULT_SKILLS = ["Word meaning", "Word analogy", "Number sequence"];
  // Solo topic practice adds the two types that come as a set around one passage, table or chart.
  const SO_SKILLS = [...CH_SKILLS, ["Reading comprehension", "Reading passages", "Verbal Ability"], ["Data interpretation", "Charts and tables", "Analytical Ability"]];
  const CH_SECTIONS = [["General Information", "General"], ["Verbal Ability", "Verbal"], ["Numerical Ability", "Numerical"], ["Analytical Ability", "Analytical"]];
  // One colour per section across the app: gold, coral, teal, sky blue (no purple, no red).
  const CH_SECTION_TONE = { "General Information": "#ffc93c", "Verbal Ability": "#ff9a7a", "Numerical Ability": "#2bbfa4", "Analytical Ability": "#7fc4ff" };
  // Each player gets an animal by join order, the same one for everybody watching.
  const CH_CAST = ["chick", "cat", "fox", "owl", "hamster", "panda", "frog", "penguin", "koala"];
  const CH_COLORS = ["#ffc93c", "#5eddb0", "#ff8a78", "#8fb2ff", "#c9a2ff", "#ffb35c", "#8fe07a", "#7fd8ea", "#d9c7b0"];
  const CH_PLACES = ["1st", "2nd", "3rd"];
  // A challenge has 5 to 200 questions, a live one at most 100 (supabase/challenges_late_join_and_counts.sql);
  // these are the quick picks, and the Custom field takes any count in range.
  const CH_COUNTS = [10, 20, 50, 100];
  const CH_MIN = 5;
  const CH_MAX = 200;
  const CH_MAX_LIVE = 100;

  // Marks the quick pick that matches the count, and says how long it takes.
  function chCountShown(draft) {
    root.querySelectorAll("[data-ch-count]").forEach((button) => button.setAttribute("aria-pressed", String(Number(button.dataset.chCount) === draft.count)));
    root.querySelector("[data-ch-custom]")?.setAttribute("aria-invalid", String(!chCountOk(draft)));
    const length = root.querySelector("[data-ch-length]");
    if (length) length.textContent = chLength(draft);
  }

  function chMaxCount(draft) {
    return draft.mode === "live" ? CH_MAX_LIVE : CH_MAX;
  }

  function chCountOk(draft) {
    return Number.isInteger(draft.count) && draft.count >= CH_MIN && draft.count <= chMaxCount(draft);
  }

  // Game timers are 20 to 45 s (CH_GAME_RULES). About 30 s a question on your own; about 45 s live, with the 3-2-1,
  // answer and board screens (59 s at the very most, so 100 questions fit the 3 hours a live game stays open).
  function chLength(draft) {
    if (!chCountOk(draft)) return `Type a number from ${CH_MIN} to ${chMaxCount(draft)}.`;
    const live = draft.mode === "live";
    const minutes = Math.max(1, Math.round((draft.count * (live ? 45 : 30)) / 60));
    const time = minutes < 60 ? `${minutes} min` : `${Math.floor(minutes / 60)} h${minutes % 60 ? ` ${minutes % 60} min` : ""}`;
    return `About ${time} ${live ? "for the whole game" : "to play"}.`;
  }

  function chState() {
    app.ch ||= { list: [], loaded: false, loading: null, error: "", draft: { skills: new Set(CH_DEFAULT_SKILLS), count: 10, hours: 24, title: "", mode: "async" }, created: null, joinCode: "", confirmEnd: null, busy: "", feedback: null, play: null, finishError: "" };
    return app.ch;
  }

  // Answers wait here until the database has them (app/challenge-outbox.js).
  function chOutbox() {
    app.chOutbox ||= window.CSC_CHALLENGE_OUTBOX.create({
      storage: chStorage(),
      userId: chUserId,
      send: (row) => chRpc("submit_challenge_answer", { p_challenge: row.challenge_id, p_question_index: row.question_index, p_choice: row.choice, p_answer_ms: row.answer_ms, p_correct: row.correct }),
      onRejected: (row, error) => {
        showToast(`Question ${row.question_index + 1} wasn't counted. ${readableError(error)}`);
        chLoad(true).then(() => ["challenge", "challenge-play", "friends"].includes(app.view.name) && render());
      },
      onChange: () => {
        chSaveStatus();
        const challenge = app.view.name === "challenge-play" && chFind(app.view.challengeId);
        if (challenge && root.querySelector("[data-chx-saving]") && !chOutbox().pending(challenge.id).length) chFinish(challenge);
      }
    });
    return app.chOutbox;
  }

  function chStorage() {
    try {
      return window.localStorage;
    } catch {
      return null;
    }
  }

  function chSaveStatus() {
    const chip = root.querySelector("[data-chx-save]");
    if (chip) chip.hidden = !chOutbox().failing();
  }

  // ---- Music, effects and confetti ----
  function chBand() {
    app.chBand ||= new window.CSC_CHALLENGE_FX.Band();
    app.chBand.set(app.audio.sfx, Math.min(1, Number(app.audio.sfxVolume) * 2));
    return app.chBand;
  }

  function chMusic(mood) {
    if (mood) chBand().play(mood);
    else app.chBand?.play(null);
  }

  function chFx(name) {
    if (app.chBand) chBand().fx(name);
  }

  function chMotion() {
    return !gxReducedMotion() && gxFxLevel(null) !== "calm";
  }

  function chConfetti(element, big) {
    if (chMotion() && element) window.CSC_CHALLENGE_FX.confetti(element.getBoundingClientRect(), big && gxFxLevel(null) === "full");
  }

  // Leaving the challenge screens stops every timer, the music and the confetti.
  function chLeave(nextView) {
    if (!["challenge", "challenge-play", "solo"].includes(nextView)) {
      chMusic(null);
      window.CSC_CHALLENGE_FX?.clear();
    }
    if (nextView !== "challenge-play") chLiveStop();
    if (nextView !== "challenge-play" && nextView !== "solo") {
      clearInterval(app.chTimer);
      clearTimeout(app.chWait);
      if (app.ch) {
        app.ch.play = null;
        app.ch.feedback = null;
      }
    }
    app.chReplay?.stop();
  }

  function chUserId() {
    return app.session?.user?.id || "";
  }

  function chRevealed(challenge) {
    return Boolean(challenge.ended_at) || new Date(challenge.deadline) <= new Date();
  }

  function chMine(challenge) {
    return challenge.players.find((player) => player.user_id === chUserId());
  }

  function chAnswersOf(challenge, userId) {
    return challenge.answers.filter((answer) => answer.user_id === userId).sort((a, b) => a.question_index - b.question_index);
  }

  function chFace(challenge, userId, size = "") {
    const index = Math.max(0, challenge.players.findIndex((player) => player.user_id === userId));
    return `<img class="chx-face ${size}" src="assets/challenge/${CH_CAST[index % CH_CAST.length]}.webp" alt="" />`;
  }

  function chColor(challenge, userId) {
    return CH_COLORS[Math.max(0, challenge.players.findIndex((player) => player.user_id === userId)) % CH_COLORS.length];
  }

  function chName(challenge, userId) {
    return challenge.players.find((player) => player.user_id === userId)?.display_name || "Player";
  }

  function chCount(count, word) {
    return `${count} ${word}${count === 1 ? "" : "s"}`;
  }

  // Points as the database computes them; the streak bonus (+100 from the third correct answer in a row) is shown
  // in the app only, from the same stored answers, so every player sees the same totals.
  function chPoints(correct, ms, timerSeconds) {
    if (!correct || ms > timerSeconds * 1000) return 0;
    return Math.max(500, Math.min(1000, Math.round(1000 * (1 - ms / (timerSeconds * 1000) / 2))));
  }

  function chScore(challenge, userId) {
    const rows = new Map(challenge.answers.filter((row) => row.user_id === userId).map((row) => [row.question_index, row]));
    return chTally((index) => rows.get(index), challenge.question_ids.length);
  }

  // rowAt(index) is the answer to that question ({ correct, points }) or nothing: not reached yet, or missed in a live
  // game. A missed question breaks the streak, the same as in chRounds().
  function chTally(rowAt, count) {
    let streak = 0;
    let bestStreak = 0;
    let total = 0;
    let right = 0;
    let last = -1;
    for (let index = 0; index < count; index += 1) {
      const answer = rowAt(index);
      if (answer && index > last + 1) streak = 0;
      if (answer) last = index;
      if (answer?.correct) {
        streak += 1;
        right += 1;
        bestStreak = Math.max(bestStreak, streak);
        total += answer.points + (streak >= 3 ? 100 : 0);
      } else if (answer) {
        streak = 0;
      }
    }
    return { total, right, bestStreak, streak };
  }

  function chQuestion(challenge, index) {
    const question = questionsById.get(challenge.question_ids[index]);
    if (!question) return null;
    const shuffled = shuffledChoices(question, true, challenge.choice_seed);
    return { id: question.id, prompt: question.prompt, explanation: question.explanation || "", choices: shuffled.choices, correct: shuffled.correctChoice, section: question.section, subtopic: question.subtopic, csc_skill: question.cscSkill || question.subtopic, stimulus: question.stimulus || null, selected_choice: null };
  }

  function chTimeLeft(challenge) {
    const ms = new Date(challenge.deadline) - new Date();
    if (ms <= 0) return "now";
    const hours = Math.floor(ms / 3600000);
    const minutes = Math.floor((ms % 3600000) / 60000);
    return hours ? `${hours} h ${minutes} m` : `${minutes} m`;
  }

  function chLive(challenge) {
    return challenge?.mode === "live" && !chRevealed(challenge);
  }

  function chStatus(challenge) {
    const mine = chMine(challenge);
    if (chRevealed(challenge)) return { key: "results", label: "Results are in" };
    if (chLive(challenge)) return { key: "play", label: challenge.live_phase === "lobby" ? "In the lobby" : "Live now" };
    if (!mine?.finished_at) return { key: "play", label: chAnswersOf(challenge, chUserId()).length ? "Keep going" : "Your turn" };
    const waiting = challenge.players.filter((player) => !player.finished_at).length;
    return { key: "waiting", label: `Waiting for ${waiting}` };
  }

  async function chLoad(force = false) {
    const state = chState();
    if (state.loading) return state.loading;
    if (state.loaded && !force) return state.list;
    if (app.fixtureMode) {
      state.list ||= [];
      state.loaded = true;
      return state.list;
    }
    state.loading = (async () => {
      try {
        const [challenges, players, answers] = await Promise.all([
          readAll(() => app.client.from("challenges").select("*").order("created_at", { ascending: false }).order("id")),
          readAll(() => app.client.from("challenge_players").select("*").order("challenge_id").order("user_id")),
          readAll(() => app.client.from("challenge_answers").select("*").order("challenge_id").order("user_id").order("question_index"))
        ]);
        state.list = challenges.map((challenge) => {
          const saved = answers.filter((answer) => answer.challenge_id === challenge.id);
          // Answers still waiting to be saved count as given, so a refresh never asks the same question twice.
          const waiting = chOutbox().pending(challenge.id).filter((row) => !saved.some((answer) => answer.user_id === row.user_id && answer.question_index === row.question_index));
          return {
            ...challenge,
            players: players.filter((player) => player.challenge_id === challenge.id).sort((a, b) => String(a.joined_at).localeCompare(String(b.joined_at))),
            answers: [...saved, ...waiting]
          };
        });
        state.error = "";
        chOutbox().flush();
      } catch (error) {
        // Fail visibly: the list says it could not load instead of showing an empty, wrong state.
        state.error = readableError(error);
      } finally {
        state.loaded = true;
        state.loading = null;
      }
      return state.list;
    })();
    return state.loading;
  }

  function chFind(id) {
    return chState().list.find((challenge) => challenge.id === id);
  }

  async function chRpc(name, args) {
    const { data, error } = await app.client.rpc(name, args);
    if (error) throw error;
    return data;
  }

  // Questions are drawn at random from the chosen fast types. Ones the host has met before (in mocks, practice, or
  // any challenge they are in) go last, so they repeat only once the fresh ones run out. Items with a long shared
  // stimulus (reading passages, tables, charts) never qualify, and neither do long ones: a friends' round should read
  // in a glance. Each type has its own reading limit and game timer (CH_GAME_RULES, about 1,700 items qualify).
  function chShort(question) {
    const rule = CH_GAME_RULES[question.cscSkill];
    if (!rule) return false;
    const texts = toArray(question.choices).map((choice) => String(choice.text || ""));
    return String(question.prompt || "").length + texts.reduce((sum, text) => sum + text.length, 0) <= rule.max
      && (!rule.choice || Math.max(...texts.map((text) => text.length)) <= rule.choice)
      && (!rule.ok || rule.ok(question));
  }

  function chGameSeconds(question) {
    const secs = CH_GAME_RULES[question.cscSkill]?.secs;
    return typeof secs === "function" ? secs(question) : secs || 30;
  }

  function chDraw(skills, count, short = true) {
    const seen = new Set([
      ...(app.attempts || []).flatMap((attempt) => Object.values(attempt.answers || {}).map((answer) => answer.question_id)),
      ...chState().list.flatMap((challenge) => toArray(challenge.question_ids))
    ]);
    const inSet = (question) => question.stimulus && question.stimulus.kind !== "figures";
    const pool = questionBank.filter((question) => skills.includes(question.cscSkill) && (!short || !inSet(question)) && toArray(question.choices).length >= 4 && (!short || chShort(question)));
    const seed = Math.floor(Math.random() * 2147483647);
    const source = [...seededShuffle(pool.filter((question) => !seen.has(question.id)), seed), ...seededShuffle(pool.filter((question) => seen.has(question.id)), seed + 1)];
    const picked = short ? window.CSC_PICK.distinct(source, count) : chDrawSets(source, pool, count);
    return { ids: picked.map((question) => question.id), timers: picked.map((question) => short ? chGameSeconds(question) : Math.max(10, Math.min(180, Math.round(Number(question.expectedSeconds) || 60)))) };
  }

  // A passage, table or chart comes with all its questions, in bank order; the last set may be cut to fit the count.
  function chDrawSets(source, pool, count) {
    const setKey = (question) => question.stimulus && question.stimulus.kind !== "figures" ? `${question.version}|${question.stimulus.id}` : "";
    const picked = [], used = new Set();
    for (const question of source) {
      if (picked.length >= count) break;
      const key = setKey(question);
      if (key) {
        if (used.has(key)) continue;
        used.add(key);
        picked.push(...pool.filter((other) => setKey(other) === key));
      } else if (!picked.some((other) => !setKey(other) && window.CSC_PICK.similar(other, question))) picked.push(question);
    }
    return picked.slice(0, count);
  }

  async function chCreate() {
    const state = chState();
    const skills = [...state.draft.skills];
    if (!skills.length) return showToast("Pick at least one question type.");
    if (!chCountOk(state.draft)) return showToast(chLength(state.draft));
    await chLoad();
    const draw = chDraw(skills, state.draft.count);
    if (draw.ids.length < state.draft.count) return showToast(`Not enough questions in those types (${draw.ids.length}). Add another type or pick fewer.`);
    const title = String(state.draft.title || "").trim() || "Speed round";
    const live = state.draft.mode === "live";
    // A live game has 3 hours to start and finish; an abandoned one then shows its results like any other.
    const hours = live ? 3 : state.draft.hours;
    if (app.fixtureMode) {
      const id = `fixture-ch-${Date.now()}`;
      state.list.unshift({ id, code: "K7QX2M", host_id: chUserId(), title, question_ids: draw.ids, question_timers: draw.timers, question_types: skills, choice_seed: 12345, created_at: nowIso(), deadline: new Date(Date.now() + hours * 3600000).toISOString(), ended_at: null, mode: state.draft.mode, live_phase: live ? "lobby" : null, live_index: null, live_phase_at: null, live_answered: 0, players: [{ challenge_id: id, user_id: chUserId(), display_name: firstName(displayName(app.profile)), badge: Number(app.profile?.avatar_preset || 0), joined_at: nowIso(), finished_at: null }], answers: [] });
      state.created = { id, code: "K7QX2M" };
    } else {
      // Async calls keep the original five arguments, so they also work against a database without live_challenges.sql.
      state.created = await chRpc("create_challenge", { p_title: title, p_question_ids: draw.ids, p_question_timers: draw.timers, p_question_types: skills, p_hours: hours, ...(live ? { p_mode: "live" } : {}) });
      await chLoad(true);
    }
    if (live) {
      const id = state.created.id;
      state.created = null;
      setView({ name: "challenge-play", challengeId: id });
    }
  }

  async function chJoin(code) {
    const clean = String(code || "").trim().toUpperCase();
    if (!/^[A-HJ-NP-Z2-9]{6}$/.test(clean)) return showToast("Codes are 6 letters and numbers, like K7QX2M.");
    if (app.fixtureMode) return showToast("Joining works with a real account.");
    const data = await chRpc("join_challenge", { p_code: clean });
    chState().joinCode = "";
    await chLoad(true);
    setView({ name: "challenge", challengeId: data.id });
  }

  function chShareLink(challenge) {
    return routeHref("join", { code: challenge.code });
  }

  async function chCopy(text) {
    try {
      await navigator.clipboard.writeText(text);
      showToast("Copied.");
    } catch {
      showToast(`Copy this: ${text}`);
    }
  }

  // ---- World shell: the night town behind every challenge screen ----
  function chWorld(key, { top = "", body = "", kind = "" }) {
    // The same screen is never rebuilt (a toast must not restart the race or wipe a typed code).
    const current = root.querySelector(".chx");
    if (current?.dataset.key === key) {
      current.querySelector("[data-chx-toast]").innerHTML = toast();
      return false;
    }
    root.innerHTML = `
      <div class="gx chx ${kind} ${chMotion() ? "" : "is-calm"}" data-theme="dark" data-key="${escapeAttr(key)}">
        <div class="chx-world" aria-hidden="true">
          ${[[7, 20], [22, 12], [38, 7], [48, 15], [71, 11], [94, 24], [86, 6]].map(([x, y], index) => `<i class="chx-star ${index % 2 ? "is-late" : ""}" style="left: ${x}%; top: ${y}%"></i>`).join("")}
          <img class="chx-moon" src="assets/challenge/moon.webp" alt="" /><img class="chx-cloud" src="assets/challenge/cloud.webp" alt="" />
          <img class="chx-town" src="assets/challenge/town.webp" alt="" /><i class="chx-loop" data-chx-loop></i>
        </div>
        <header class="chx-top">${top}</header>
        ${body}
        <div data-chx-toast>${toast()}</div>
      </div>`;
    chSaveStatus();
    return true;
  }

  function chIconButton(attributes, label, svg) {
    return `<button class="chx-icon" ${attributes} type="button" aria-label="${escapeAttr(label)}">${svg}</button>`;
  }

  const CH_X = `<svg width="24" height="24" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 5l14 14M19 5L5 19" stroke="currentColor" stroke-width="4" stroke-linecap="round"/></svg>`;
  const CH_BACK = `<svg width="24" height="24" viewBox="0 0 24 24" aria-hidden="true"><path d="M15 4l-8 8 8 8" fill="none" stroke="currentColor" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/></svg>`;

  function chSoundIcon() {
    return app.audio.sfx
      ? `<svg width="26" height="26" viewBox="0 0 24 24" aria-hidden="true"><path d="M3 9h4l5-4v14l-5-4H3z" fill="currentColor"/><path d="M16 8a5 5 0 010 8M19 5a9 9 0 010 14" stroke="currentColor" stroke-width="2.6" fill="none" stroke-linecap="round"/></svg>`
      : `<svg width="26" height="26" viewBox="0 0 24 24" aria-hidden="true"><path d="M3 9h4l5-4v14l-5-4H3z" fill="currentColor"/><path d="M16 9l6 6M22 9l-6 6" stroke="currentColor" stroke-width="2.8" stroke-linecap="round"/></svg>`;
  }

  function chSoundButton() {
    return chIconButton('data-action="ch-sound" data-chx-sound', app.audio.sfx ? "Turn sound off" : "Turn sound on", chSoundIcon());
  }

  // One rule for the top-left control: a page gets a back arrow to where it came from; a screen inside a running game
  // (exit = true) gets an X. Tabs (Play, Friends, Progress) use hubTop and have neither.
  function chTop(title, back = "ch-list", extra = "", exit = false) {
    const label = exit ? "Leave the game" : back === "ch-home" ? "Back to home" : "Back to challenges";
    return `${chIconButton(`data-action="${back}"`, label, exit ? CH_X : CH_BACK)}<strong class="chx-title">${escapeHtml(title)}</strong><span class="chx-grow"></span>${extra}${chSoundButton()}`;
  }

  const CH_NOTE = `<p class="chx-legal">Independent practice tool. Not affiliated with or endorsed by the Civil Service Commission. <a href="privacy.html">Privacy</a></p>`;

  // ---- Friends: your challenges, a new one, or a code ----
  function renderFriends() {
    const state = chState();
    const step = app.view.step || "list";
    if (!state.loaded) {
      chWorld("friends-loading", { kind: isGuest() ? "" : "is-hub", top: isGuest() ? "" : hubTop("friends"), body: `<main class="chx-main"><section class="chx-sheet is-small"><p>Loading your challenges…</p></section></main>` });
      chLoad().then(() => app.view.name === "friends" && render());
      return;
    }
    const draft = state.draft;
    const created = state.created && chFind(state.created.id);
    if (step === "new" && created) {
      chWorld(`friends-ready-${created.id}`, {
        top: chTop("Challenge ready"),
        body: `<main class="chx-main"><section class="chx-sheet is-small chx-center">
          <div class="chx-crew"><img src="assets/challenge/cat.webp" alt="" /><img src="assets/challenge/chick.webp" alt="" /><img src="assets/challenge/fox.webp" alt="" /></div>
          <h1>Send this to your friends</h1>
          ${chCodeBlocks(created.code)}
          <p>Results unlock when everyone finishes, or in ${chTimeLeft(created)}.</p>
          <div class="chx-row"><button class="chx-btn is-sky" data-ch-copy="${escapeAttr(created.code)}" type="button">Copy code</button><button class="chx-btn is-sky" data-ch-copy="${escapeAttr(chShareLink(created))}" type="button">Copy link</button></div>
          <button class="chx-btn is-mint is-big" data-ch-play="${created.id}" type="button">PLAY NOW</button>
        </section></main>`
      });
      return;
    }
    if (step === "new") {
      const live = draft.mode === "live";
      chWorld(`friends-new-${state.busy}-${draft.mode}`, {
        top: chTop("New challenge"),
        body: `<main class="chx-main"><section class="chx-sheet">
          <div class="chx-fields">
            <div>
              <h2>Which questions?</h2>
              <div class="chx-sections" role="group" aria-label="Sections">${CH_SECTIONS.map(([group, label]) => {
                const keys = CH_GAME_SKILLS.filter((skill) => skill[2] === group).map((skill) => skill[0]);
                const on = keys.filter((key) => draft.skills.has(key)).length;
                return `<button class="chx-section" data-ch-section="${escapeAttr(group)}" aria-pressed="${on > 0}" style="--tone: ${CH_SECTION_TONE[group]}" type="button"><b>${label}</b><small>${on === keys.length ? "All types" : on ? `${on} of ${keys.length} types` : "Off"}</small></button>`;
              }).join("")}</div>
              <details class="chx-exact"${(app.chExactOpen ?? matchMedia("(min-width: 900px)").matches) ? " open" : ""}><summary>Pick exact types</summary>
                ${CH_SECTIONS.map(([group, label]) => `<div class="chx-chips" role="group" aria-label="${escapeAttr(label)}"><span class="chx-chiplabel">${label}</span>${CH_GAME_SKILLS.filter((skill) => skill[2] === group).map(([key, name]) => `<button class="chx-chip" data-ch-skill="${escapeAttr(key)}" aria-pressed="${draft.skills.has(key)}" type="button">${escapeHtml(name)}</button>`).join("")}</div>`).join("")}
              </details>
            </div>
            <div class="chx-side">
              <h2>How to play</h2>
              <div class="chx-seg" role="group" aria-label="How to play">${[["async", "Anytime"], ["live", "Live"]].map(([mode, label]) => `<button data-ch-mode="${mode}" aria-pressed="${draft.mode === mode}" type="button">${label}</button>`).join("")}</div>
              <p class="chx-hint">${live ? "Everyone plays together, right now. You start the game when your friends are in." : "Everyone plays when they like. Results unlock when all finish."}</p>
              <h2 id="chx-count-label">How many questions?</h2>
              <div class="chx-seg" role="group" aria-labelledby="chx-count-label">${CH_COUNTS.filter((count) => count <= chMaxCount(draft)).map((count) => `<button data-ch-count="${count}" aria-pressed="${draft.count === count}" type="button">${count}</button>`).join("")}</div>
              <label class="chx-label">Custom, ${CH_MIN} to ${chMaxCount(draft)}<input class="chx-input" data-ch-custom type="number" inputmode="numeric" min="${CH_MIN}" max="${chMaxCount(draft)}" step="1" placeholder="e.g. 35" aria-describedby="chx-length" aria-invalid="${!chCountOk(draft)}" value="${CH_COUNTS.includes(draft.count) || Number.isNaN(draft.count) ? "" : escapeAttr(String(draft.count))}" /></label>
              <p class="chx-hint" id="chx-length" data-ch-length aria-live="polite">${chLength(draft)}</p>
              ${live ? "" : `<h2>Results unlock in</h2>
              <div class="chx-seg" role="group" aria-label="Deadline">${[[6, "6 h"], [24, "24 h"], [48, "2 days"], [72, "3 days"]].map(([hours, label]) => `<button data-ch-hours="${hours}" aria-pressed="${draft.hours === hours}" type="button">${label}</button>`).join("")}</div>`}
              <label class="chx-label">Name it<input class="chx-input" data-ch-title maxlength="60" placeholder="Speed round" value="${escapeAttr(draft.title)}" /></label>
            </div>
          </div>
          <div class="chx-go"><button class="chx-btn is-mint is-big" data-action="ch-create" type="button">CREATE CHALLENGE</button></div>
        </section></main>`
      });
      return;
    }
    if (step === "join") {
      chWorld("friends-join", {
        top: chTop("Join a challenge"),
        body: `<main class="chx-main"><section class="chx-sheet is-small chx-center">
          <div class="chx-crew"><img src="assets/challenge/owl.webp" alt="" /><img src="assets/challenge/chick.webp" alt="" /><img src="assets/challenge/hamster.webp" alt="" /></div>
          <h1><label for="chx-code">Got a code?</label></h1>
          <input id="chx-code" class="chx-input is-code" data-ch-code maxlength="6" autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="CODE" value="${escapeAttr(state.joinCode)}" />
          <button class="chx-btn is-mint is-big" data-action="ch-join" type="button">JOIN</button>
        </section></main>`
      });
      return;
    }
    chWorld(`friends-${state.error}-${state.list.map((challenge) => `${challenge.id}${chStatus(challenge).label}${challenge.players.length}`).join()}`, {
      top: isGuest()
        ? `<strong class="chx-title">Hi, ${escapeHtml(displayName(app.profile))}</strong><span class="chx-grow"></span>${chIconButton('data-action="ch-refresh"', "Refresh challenges", gxIcon("refresh", 24))}${chSoundButton()}`
        : hubTop("friends"),
      kind: isGuest() ? "" : "is-hub",
      body: `<main class="chx-main">
        <div class="chx-two">
          ${isGuest()
            ? `<button class="chx-door is-mint" data-action="au-save" type="button"><img src="assets/challenge/trophy.webp" alt="" /><span><b>Save my progress</b><small>Clear this browser and it's gone.</small></span></button>`
            : `<button class="chx-door is-mint" data-action="ch-new" type="button"><img src="assets/challenge/trophy.webp" alt="" /><span><b>New challenge</b><small>Pick the questions, send the code.</small></span></button>`}
          <button class="chx-door is-yellow" data-action="ch-join-open" type="button"><img src="assets/challenge/fox.webp" alt="" /><span><b>Join with a code</b><small>A friend dared you? Go.</small></span></button>
        </div>
        <section class="chx-sheet" aria-labelledby="chx-yours">
          <div class="chx-sheethead"><h2 id="chx-yours">Your challenges</h2>${isGuest() ? "" : chIconButton('data-action="ch-refresh"', "Refresh challenges", gxIcon("refresh", 22))}</div>
          ${state.error ? `<p class="chx-error" role="alert">Couldn't load your challenges: ${escapeHtml(state.error)} <button class="chx-link" data-action="ch-refresh" type="button">Try again</button></p>` : ""}
          ${state.list.length ? `<div class="chx-list">${state.list.map((challenge) => {
            const status = chStatus(challenge);
            return `<div class="chx-item"><span class="chx-faces">${challenge.players.slice(0, 4).map((player) => chFace(challenge, player.user_id)).join("")}</span><span class="chx-what"><b>${escapeHtml(challenge.title)}</b><small>${chCount(challenge.players.length, "player")} · ${chCount(challenge.question_ids.length, "question")} · ${escapeHtml(challenge.code)}</small></span><em class="is-${status.key}">${escapeHtml(status.label)}</em><button class="chx-btn ${status.key === "play" ? "is-mint" : status.key === "results" ? "is-yellow" : "is-sky"}" data-ch-open="${challenge.id}" type="button">${status.key === "play" ? "PLAY" : status.key === "results" ? "WATCH" : "OPEN"}</button></div>`;
          }).join("")}</div>` : state.error ? "" : `<div class="chx-center"><img class="chx-face is-large" src="assets/challenge/chick.webp" alt="" /><p>${isGuest() ? "No challenges yet. Ask a friend for a code." : "No challenges yet. Start one and drop the code in the group chat."}</p></div>`}
        </section>
        ${CH_NOTE}
      </main>`
    });
  }

  function chCodeBlocks(code) {
    return `<div class="chx-code" role="img" aria-label="Challenge code ${escapeAttr(code.split("").join(" "))}">${[...code].map((letter, index) => `<b style="--c: ${CH_COLORS[index % 4]}">${escapeHtml(letter)}</b>`).join("")}</div>`;
  }

  // ---- Play ----
  function chStartKey(challenge, index) {
    return `csc-ch-start-${challenge.id}-${index}`;
  }

  // The start time of each question is remembered on this device, so leaving and coming back does not reset its timer.
  function chQuestionStart(challenge, index, peek = false) {
    const key = chStartKey(challenge, index);
    try {
      const saved = Number(localStorage.getItem(key));
      if (saved > 0) return saved;
      if (peek) return 0;
      const now = Date.now();
      localStorage.setItem(key, String(now));
      return now;
    } catch {
      if (peek) return (app.chStarts || {})[key] || 0;
      return (app.chStarts ||= {})[key] ||= Date.now();
    }
  }

  function chNextIndex(challenge) {
    const answered = new Set(chAnswersOf(challenge, chUserId()).map((answer) => answer.question_index));
    for (let index = 0; index < challenge.question_ids.length; index += 1) if (!answered.has(index)) return index;
    return -1;
  }

  function renderChallengePlay() {
    const challenge = chFind(app.view.challengeId);
    if (!challenge) {
      chWorld("play-loading", { top: chTop("Challenge"), body: `<main class="chx-main"><section class="chx-sheet is-small"><p>Loading the challenge…</p></section></main>` });
      chLoad(true).then(() => (chFind(app.view.challengeId) ? render() : setView({ name: "friends" })));
      return;
    }
    const state = chState();
    if (chMine(challenge)?.finished_at || chRevealed(challenge)) return setView({ name: "challenge", challengeId: challenge.id });
    if (chLive(challenge)) return chLivePage(challenge);
    const index = state.feedback?.index ?? chNextIndex(challenge);
    if (index < 0) return chSavingPage(challenge);
    if (state.play?.id !== challenge.id) return chReadyPage(challenge, index);
    if (state.play.count) return;
    const question = chQuestion(challenge, index);
    const feedback = state.feedback?.index === index ? state.feedback : null;
    const timer = challenge.question_timers[index];
    const start = chQuestionStart(challenge, index);
    const score = chScore(challenge, chUserId());
    if (question && feedback) question.selected_choice = feedback.choice;
    const fresh = chWorld(`play-${challenge.id}-${index}-${feedback ? "done" : "ask"}`, chPlayScreen({
      index, total: challenge.question_ids.length, question, feedback, timer, score: feedback ? feedback.before : score.total,
      verdict: feedback && chVerdict(chFace(challenge, chUserId()), question, feedback, chNextIndex(challenge) < 0)
    }));
    if (!fresh) return;
    chFit();
    if (feedback) {
      chDrawTime(timer, Math.max(0, timer * 1000 - feedback.ms));
      chRollScore(feedback.before, score.total);
      root.querySelector('[data-action="ch-next"]')?.focus({ preventScroll: true });
    } else {
      chMusic("think");
      chTick(() => app.view.name === "challenge-play" && app.view.challengeId === challenge.id, () => chAnswer(challenge, index, null), timer, start);
    }
  }

  // The one game screen. timer 0 means no clock and no points (Study).
  function chPlayScreen({ index, total, question, feedback, timer, score, verdict, leave = "ch-leave", leaveLabel = "Leave the challenge for now", label = "", extra = "", topic = "", stimulus = "" }) {
    const sizes = stimulus ? { q: "is-l", t: "is-xl" } : chSizes(question);
    const card = `<div class="chx-paper"><div class="chx-card ${sizes.q}"><div class="chx-fit">${feedback ? verdict : `<p class="chx-topic">${escapeHtml(topic || [...SO_SKILLS, ...CH_GAME_SKILLS].find((skill) => skill[0] === question?.csc_skill)?.[1] || question?.csc_skill || "")}</p>${question ? gxQuestionBody(question).html : `<p class="chx-error">This question is missing from this copy of the app. Refresh the page to load the latest questions.</p>`}`}</div></div></div>`;
    const tiles = `<div class="chx-tiles ${sizes.t}" role="group" aria-label="Answers">${(question?.choices || []).map((choice, position) => {
          const mark = !feedback ? "" : choice.id === question.correct ? "is-right" : choice.id === feedback.choice ? "is-wrong" : "is-out";
          return `<button class="chx-tile ${mark}" data-ch-choice="${choice.id}" style="--i: ${position}" type="button" ${feedback ? "disabled" : ""}><b class="chx-let" aria-hidden="true">${"ABCD"[position]}</b><span>${gxChoiceText(choice.text, question.stimulus)}</span>${mark === "is-right" ? `<i class="chx-mark"><svg width="60%" height="60%" viewBox="0 0 24 24" role="img" aria-label="Correct answer"><path d="M4 13l5 5L20 6" fill="none" stroke="#128a63" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/></svg></i>` : mark === "is-wrong" ? `<i class="chx-mark"><svg width="56%" height="56%" viewBox="0 0 24 24" role="img" aria-label="Your answer, wrong"><path d="M5 5l14 14M19 5L5 19" fill="none" stroke="#c22843" stroke-width="5" stroke-linecap="round"/></svg></i>` : ""}</button>`;
        }).join("")}</div>`;
    return {
      kind: stimulus ? "is-play is-split" : "is-play",
      top: `${chIconButton(`data-action="${leave}"`, leaveLabel, CH_X)}
        <span class="chx-chip-top">${label || `<span class="chx-sr">Question </span>${index + 1} of ${total}`}</span>
        ${timer ? `<div class="chx-penbox"><div class="chx-num" role="timer" aria-label="Seconds left" data-chx-seconds></div><div class="chx-pen" data-chx-pen aria-hidden="true"><img src="assets/challenge/pen-end.webp" alt="" /><i></i><img src="assets/challenge/pen-tip.webp" alt="" /></div></div>
        <span class="chx-chip-top is-score"><b data-chx-score>${score.toLocaleString()}</b><small>points</small></span>` : `<span class="chx-grow"></span>`}
        ${extra}
        <span class="chx-chip-top is-warn" data-chx-save role="status" hidden>Not saved yet, retrying</span>
        ${chSoundButton()}`,
      body: stimulus
        ? `<div class="chx-split"><section class="chx-stimbox" tabindex="0" aria-label="${escapeAttr(question.stimulus.title || "Passage")}">${stimulus}</section><div class="chx-ask"><main class="chx-stage">${card}</main>${tiles}</div></div>`
        : `<main class="chx-stage">${card}</main>
        ${tiles}`
    };
  }

  // Type follows the length, so a two-word question and a long one both fill the screen.
  function chSizes(question) {
    if (!question) return { q: "is-l", t: "is-m" };
    const prompt = String(question.prompt || "").length;
    const figure = question.stimulus?.kind === "figures" || question.choices.some((choice) => /[■□▲△●○◆◇★☆↑↗→↘↓↙←↖]/.test(choice.text));
    const longest = Math.max(...question.choices.map((choice) => String(choice.text).length));
    return { q: prompt < 48 ? "is-s" : prompt < 105 ? "is-m" : "is-l", t: figure ? "is-fig" : longest <= 6 ? "is-s" : longest <= 20 ? "is-m" : longest <= 90 ? "is-l" : "is-xl" };
  }

  function chReadyPage(challenge, index) {
    const answered = chAnswersOf(challenge, chUserId()).length;
    const running = chQuestionStart(challenge, index, true) > 0;
    const others = challenge.players.filter((player) => player.user_id !== chUserId());
    chWorld(`play-ready-${challenge.id}`, {
      top: chTop(challenge.title),
      body: `<main class="chx-main"><section class="chx-sheet is-small chx-center">
        <div class="chx-crew">${challenge.players.slice(0, 5).map((player) => chFace(challenge, player.user_id)).join("")}</div>
        <h1>${escapeHtml(challenge.title)}</h1>
        <p>${answered ? `${answered} of ${challenge.question_ids.length} answered.${running ? ` Heads up: the clock on question ${index + 1} is still running.` : ""}` : `${chCount(challenge.question_ids.length, "question")}${others.length ? ` against ${escapeHtml(others.slice(0, 3).map((player) => player.display_name).join(", "))}${others.length > 3 ? ` and ${others.length - 3} more` : ""}` : ""}. Fast and right beats slow and right. Every question has its own clock, and there's no going back.`}</p>
        <button class="chx-btn is-mint is-big" data-action="ch-start" type="button">${answered ? "CONTINUE" : "START"}</button>
      </section></main>`
    });
  }

  function chStart() {
    const challenge = chFind(app.view.challengeId);
    if (challenge) chCountIn(challenge.id, challenge.title, chAnswersOf(challenge, chUserId()).length > 0);
  }

  // 3, 2, 1 and go. Continuing a started run goes straight in: that question's clock is already running.
  function chCountIn(id, title, continuing, back = "ch-list") {
    const state = chState();
    const view = app.view.name;
    const band = chBand();
    band.wake();
    band.play("lobby");
    state.feedback = null;
    state.finishError = "";
    state.play = { id, count: 0 };
    if (continuing) return render();
    state.play.count = 3;
    const show = () => {
      const count = `<b class="chx-count">${state.play.count}</b>`;
      // Build the world once and swap only the number, so the drifting cloud and stars never restart mid-count.
      if (!chWorld(`play-count-${id}`, { top: chTop(title, back, "", true), body: `<main class="chx-main chx-countbox" role="status">${count}</main>` })) root.querySelector(".chx-countbox").innerHTML = count;
      chFx("count");
      app.chWait = setTimeout(() => {
        if (app.view.name !== view || state.play?.id !== id) return;
        state.play.count -= 1;
        if (state.play.count) return show();
        chFx("go");
        render();
      }, chMotion() ? 850 : 600);
    };
    show();
  }

  // The few items too tall for the card (a 3-row grid, a long explanation) shrink a little instead of scrolling.
  function chFit() {
    const card = root.querySelector(".chx-card");
    const inner = card?.querySelector(".chx-fit");
    if (!inner) return;
    const shrink = () => {
      let zoom = 1;
      inner.style.zoom = "";
      while ((card.scrollHeight > card.clientHeight + 1 || inner.scrollWidth > inner.clientWidth + 1) && zoom > 0.62) {
        zoom -= 0.04;
        inner.style.zoom = zoom.toFixed(2);
      }
    };
    shrink();
    // Once more when the font is in, and whenever the window changes.
    document.fonts?.ready.then(() => inner.isConnected && shrink());
    window.onresize = () => (inner.isConnected ? shrink() : (window.onresize = null));
  }

  function chDrawTime(timer, left) {
    const pen = root.querySelector("[data-chx-pen]");
    const seconds = root.querySelector("[data-chx-seconds]");
    if (!pen || !seconds) return;
    pen.style.setProperty("--left", String(Math.max(0, Math.min(1, left / (timer * 1000)))));
    seconds.textContent = String(Math.max(0, Math.ceil(left / 1000)));
  }

  function chTick(isHere, timeUp, timer, start) {
    clearInterval(app.chTimer);
    let lastSecond = 99;
    const update = () => {
      if (!isHere()) return clearInterval(app.chTimer);
      const left = timer * 1000 - (Date.now() - start);
      const second = Math.ceil(left / 1000);
      chDrawTime(timer, left);
      const low = left <= 5000;
      root.querySelector(".chx-penbox")?.classList.toggle("is-low", low);
      if (low && second > 0 && second !== lastSecond) {
        lastSecond = second;
        chMusic("rush");
        chFx("tick");
      }
      if (left <= 0) {
        clearInterval(app.chTimer);
        timeUp();
      }
    };
    app.chTimer = setInterval(update, 100);
    update();
  }

  function chRollScore(from, to) {
    const box = root.querySelector("[data-chx-score]");
    if (!box || from === to) return;
    if (!chMotion()) {
      box.textContent = to.toLocaleString();
      return;
    }
    const began = performance.now();
    const roll = () => {
      if (!box.isConnected) return;
      const part = Math.min(1, (performance.now() - began) / 700);
      box.textContent = Math.round(from + (to - from) * (1 - Math.pow(1 - part, 3))).toLocaleString();
      if (part < 1) requestAnimationFrame(roll);
    };
    roll();
  }

  function chAnswer(challenge, index, choice) {
    const state = chState();
    if (state.feedback) return;
    clearInterval(app.chTimer);
    const question = chQuestion(challenge, index);
    const timer = challenge.question_timers[index];
    const ms = Math.round(Math.max(0, Math.min(timer * 1000, Date.now() - chQuestionStart(challenge, index))));
    const correct = Boolean(choice) && choice === question?.correct;
    // Same formula as submit_challenge_answer(), so the tile reacts at once and the save runs behind it.
    const points = chPoints(correct, ms, timer);
    const before = chScore(challenge, chUserId()).total;
    const row = { challenge_id: challenge.id, user_id: chUserId(), question_index: index, choice, answer_ms: ms, correct: correct && points > 0, points };
    if (!app.fixtureMode) chOutbox().add(row);
    if (!challenge.answers.some((answer) => answer.user_id === row.user_id && answer.question_index === index)) challenge.answers.push(row);
    const score = chScore(challenge, chUserId());
    state.feedback = { index, choice, correct: row.correct, points, ms, before, streak: score.streak, bonus: row.correct && score.streak >= 3 ? 100 : 0 };
    chMusic(null);
    chFx("tap");
    chFx(row.correct ? "right" : "wrong");
    if (state.feedback.bonus) chFx("streak");
    render();
    if (row.correct) chConfetti(root.querySelector(".chx-tile.is-right"), state.feedback.bonus > 0);
    else window.CSC_CHALLENGE_FX.clear();
    if (!app.fixtureMode) chOutbox().flush();
  }

  function chBlocks(text, good) {
    let n = 0;
    const colors = good ? ["#ffc93c", "#7faaff", "#ff7d8d", "#3ee0a8"] : ["#b9c6ea", "#a6b5e2"];
    return `<div class="chx-blocks" aria-hidden="true">${text.split(" ").map((word) => `<span>${[...word].map((letter) => {
      const j = n;
      n += 1;
      return `<b style="background: ${colors[j % colors.length]}; animation-delay: ${j * 45}ms; --r: ${[-4, 3, -2, 5, -3][j % 5]}deg; --y: ${[0, -3, 2, -2, 3][j % 5]}px">${escapeHtml(letter)}</b>`;
    }).join("")}</span>`).join("")}</div>`;
  }

  function chVerdict(face, question, feedback, last, timed = true, button = `<button class="chx-btn is-violet is-big" data-action="ch-next" type="button">${last ? "FINISH" : "NEXT"}</button>`) {
    const say = feedback.correct ? (feedback.streak >= 3 ? "On fire!" : ["Tama!", "Syor na syor!", "Ayos!", "Galing!", "Panalo!"][feedback.index % 5]) : feedback.choice ? "Sayang!" : "Ubos oras!";
    const right = question?.choices.find((choice) => choice.id === question.correct);
    const why = question?.explanation || `The answer is ${right?.text || ""}.`;
    return `<div class="chx-verdict" role="status" aria-label="${escapeAttr(timed ? `${say} ${feedback.correct ? `${feedback.points + feedback.bonus} points.` : "0 points."}` : `${say} ${feedback.correct ? "Right." : "Wrong."}`)}">
        <div class="chx-mug ${feedback.correct ? "is-hop" : "is-sad"}">${face}</div>
        <div class="chx-say">${chBlocks(say, feedback.correct)}
          ${timed ? `<div class="chx-gains"><span class="chx-gain ${feedback.correct ? "" : "is-none"}">+${feedback.points}</span>${feedback.correct ? `<span class="chx-fast">in ${(feedback.ms / 1000).toFixed(1)} s</span>` : ""}${feedback.bonus ? `<span class="chx-bonus">${feedback.streak} in a row, +100</span>` : ""}</div>` : ""}
        </div>
      </div>
      <div class="chx-foot"><p class="chx-note"><b>Bakit?</b><span>${escapeHtml(why)}</span></p>${button}</div>`;
  }

  function chNext() {
    chState().feedback = null;
    window.CSC_CHALLENGE_FX.clear();
    render();
  }

  // The last answer is in: wait until everything is saved, then finish. Never finish with an answer still unsaved.
  function chSavingPage(challenge) {
    const state = chState();
    chWorld(`play-saving-${challenge.id}-${state.finishError}`, {
      top: chTop(challenge.title),
      body: `<main class="chx-main" data-chx-saving><section class="chx-sheet is-small chx-center" role="status">
        <img class="chx-face is-large" src="assets/challenge/owl.webp" alt="" />
        <h1>${state.finishError ? "Not saved yet" : "Saving your answers…"}</h1>
        ${state.finishError ? `<p class="chx-error">${escapeHtml(state.finishError)} Your answers are safe on this device and we keep trying. Stay on this page or come back later.</p><button class="chx-btn is-mint is-big" data-action="ch-retry" type="button">TRY AGAIN</button>` : ""}
      </section></main>`
    });
    if (!state.finishError) chFinish(challenge);
  }

  async function chFinish(challenge) {
    const state = chState();
    if (state.busy === "finish") return;
    state.busy = "finish";
    let problem = "";
    try {
      if (app.fixtureMode) {
        const mine = chMine(challenge);
        if (mine) mine.finished_at = nowIso();
        // Same rule as finish_challenge(): the last player to finish reveals the results.
        if (challenge.players.every((player) => player.finished_at)) challenge.ended_at = nowIso();
      } else {
        const outbox = chOutbox();
        if (!(await outbox.flush())) throw new Error("We couldn't reach the server.");
        await chRpc("finish_challenge", { p_challenge: challenge.id });
        await chLoad(true);
      }
    } catch (error) {
      problem = readableError(error);
    } finally {
      state.busy = "";
      state.finishError = problem;
    }
    if (app.view.name !== "challenge-play" || app.view.challengeId !== challenge.id) return;
    if (problem) return render();
    chFx("done");
    setView({ name: "challenge", challengeId: challenge.id });
  }

  async function chEnd(challenge) {
    if (app.fixtureMode) {
      challenge.ended_at = nowIso();
      return render();
    }
    await chRpc("end_challenge", { p_challenge: challenge.id });
    await chLoad(true);
    render();
  }

  // ---- Live games (2026-12-11) ----
  // Everyone sees the same step at the same moment. The database holds the step (supabase/live_challenges.sql): the
  // lobby, then for each question a 3-2-1, the question, and the answer screen (verdict, then leaderboard), then done.
  // Phones hear each change over Realtime and also check every 2 seconds. Any phone may move the game on once a step is
  // due, so the game keeps going if the host's phone drops; the database moves it only once.
  const CH_LIVE_VERDICT_MS = 5000;
  // The host's phone leaves the answer screen after 10 s; the database lets the other phones do it after 12 s.
  const CH_LIVE_ANSWER_MS = 10000;
  const CH_LIVE_FALLBACK_MS = 12500;

  function chServerNow() {
    return Date.now() + (app.chLive?.offset || 0);
  }

  function chLiveAt(challenge) {
    return new Date(challenge.live_phase_at || 0).getTime();
  }

  function chLiveStop() {
    const sync = app.chLive;
    if (!sync) return;
    app.chLive = null;
    clearInterval(sync.poll);
    clearInterval(sync.tick);
    if (sync.channel) app.client?.removeChannel?.(sync.channel);
  }

  // The server's clock, from a round trip: every phone counts down to the same moment.
  function chLiveClock(sentAt, serverTime) {
    if (app.chLive && serverTime) app.chLive.offset = new Date(serverTime).getTime() - (sentAt + Date.now()) / 2;
  }

  function chLiveStart(challenge) {
    if (app.chLive?.id === challenge.id) return app.chLive;
    chLiveStop();
    // offset stays null until the server's clock is known: a phone whose own clock is wrong must not call time.
    // from is the first question whose answers may still change; earlier ones are closed and already here.
    const sync = app.chLive = { id: challenge.id, offset: app.fixtureMode ? 0 : null, from: 0, busy: 0, pressed: "", pressedAt: 0, screen: "", picked: null };
    if (!app.fixtureMode) {
      const refresh = () => {
        const sentAt = Date.now();
        if (sync.offset === null) chRpc("challenge_clock").then((now) => app.chLive === sync && chLiveClock(sentAt, now)).catch(() => {});
        return chLiveFetch(challenge.id);
      };
      sync.channel = app.client.channel?.(`live-${challenge.id}`)
        .on("postgres_changes", { event: "UPDATE", schema: "public", table: "challenges", filter: `id=eq.${challenge.id}` }, refresh)
        .on("postgres_changes", { event: "INSERT", schema: "public", table: "challenge_players", filter: `challenge_id=eq.${challenge.id}` }, refresh)
        .subscribe();
      sync.poll = setInterval(refresh, 2000);
      refresh();
    }
    sync.tick = setInterval(chLiveTick, 250);
    return sync;
  }

  // Counts the steps of a game, so an answer from the server that arrives late never moves the screen backwards.
  function chLiveStep(row) {
    if (row.ended_at || row.live_phase === "done") return Infinity;
    return row.live_phase === "question" ? row.live_index * 2 + 1 : row.live_phase === "answer" ? row.live_index * 2 + 2 : 0;
  }

  // One game's step, players and the answers that may be new. This runs every 2 seconds on every phone, so it leaves out
  // the question list and the answers to questions that already closed.
  async function chLiveFetch(id) {
    const sync = app.chLive;
    const known = chFind(id);
    // A request that hangs (a phone changing networks) stops blocking the next check after 8 seconds.
    if (!sync || sync.id !== id || !known || Date.now() - sync.busy < 8000) return;
    const began = sync.busy = Date.now();
    const from = sync.from;
    const closed = known.live_index ?? 0;
    let fresh = null;
    let players = [];
    let rows = [];
    try {
      const [row, people, answers] = await Promise.all([
        app.client.from("challenges").select("id,live_index,live_phase,live_phase_at,live_answered,ended_at,deadline").eq("id", id),
        app.client.from("challenge_players").select("*").eq("challenge_id", id),
        readAll(() => app.client.from("challenge_answers").select("*").eq("challenge_id", id).gte("question_index", from).order("question_index").order("user_id"))
      ]);
      if (row.error || people.error) throw row.error || people.error;
      fresh = (row.data || []).find((item) => item.id === id);
      players = (people.data || []).filter((player) => player.challenge_id === id).sort((a, b) => String(a.joined_at).localeCompare(String(b.joined_at)));
      rows = answers.filter((answer) => answer.challenge_id === id && answer.question_index >= from);
    } catch {
      // The next check tries again; the screen keeps the last step it knew.
    }
    if (sync.busy !== began) return;
    sync.busy = 0;
    const challenge = chFind(id);
    if (!fresh || !challenge || app.chLive !== sync || chLiveStep(fresh) < chLiveStep(challenge)) return;
    // An answer this phone just sent may not be in a read that started before it was saved.
    const kept = challenge.answers.filter((answer) => answer.question_index < from || (answer.user_id === chUserId() && !rows.some((row) => row.user_id === answer.user_id && row.question_index === answer.question_index)));
    Object.assign(challenge, fresh, { players, answers: [...kept, ...rows] });
    // Every question before the one that was on when the request left had closed by then, so its answers are complete.
    sync.from = closed;
    if (app.view.name === "challenge-play" && app.view.challengeId === id) render();
  }

  function chLiveMine(challenge, index) {
    return challenge.answers.find((answer) => answer.user_id === chUserId() && answer.question_index === index);
  }

  // What this phone should show now.
  function chLiveScreen(challenge) {
    if (app.chLive?.offset === null && ["question", "answer"].includes(challenge.live_phase)) return "sync";
    const now = chServerNow();
    const at = chLiveAt(challenge);
    // Joined after this question closed: straight to the leaderboard, not "time's up" for a question they never saw.
    if (challenge.live_phase === "answer" && new Date(chMine(challenge)?.joined_at || 0) >= at && !chLiveMine(challenge, challenge.live_index)) return `board-${challenge.live_index}`;
    if (challenge.live_phase === "question") return `${now < at ? "count" : "ask"}-${challenge.live_index}`;
    if (challenge.live_phase === "answer") return `${now < at + CH_LIVE_VERDICT_MS ? "verdict" : "board"}-${challenge.live_index}`;
    return challenge.live_phase || "lobby";
  }

  function chLiveTick() {
    const sync = app.chLive;
    const challenge = sync && chFind(sync.id);
    if (!challenge || app.view.name !== "challenge-play" || app.view.challengeId !== sync.id) return;
    if (!chLive(challenge)) {
      // Done: load everything for the race replay.
      chLoad(true).then(() => app.view.name.startsWith("challenge") && render());
      return render();
    }
    const now = chServerNow();
    const at = chLiveAt(challenge);
    const host = challenge.host_id === chUserId();
    if (sync.offset === null) {
      // Not in step yet: never move the game on by this phone's own clock.
    } else if (challenge.live_phase === "question") {
      const timer = challenge.question_timers[challenge.live_index] * 1000;
      const everyone = challenge.live_answered >= challenge.players.length;
      // The host's phone closes the question; the others wait a moment longer in case it has dropped.
      if (everyone ? now >= at : now >= at + timer + (host ? 1000 : 2500)) chLiveAdvance(challenge);
    } else if (challenge.live_phase === "answer" && now >= at + (host ? CH_LIVE_ANSWER_MS : CH_LIVE_FALLBACK_MS)) {
      chLiveAdvance(challenge);
    }
    if (chLiveScreen(challenge) !== sync.screen) render();
    else chLiveUpdate(challenge);
  }

  // Asks the database to move from the step this phone sees. A step that already moved on is left alone there.
  async function chLiveAdvance(challenge, pressed = false) {
    const sync = app.chLive;
    if (!sync) return;
    const step = `${challenge.live_index}-${challenge.live_phase}`;
    if (sync.pressed === step && Date.now() - sync.pressedAt < 1500) return;
    sync.pressed = step;
    sync.pressedAt = Date.now();
    if (app.fixtureMode) {
      chLiveLocal(challenge);
      return render();
    }
    const sentAt = Date.now();
    try {
      const next = await chRpc("live_advance", { p_challenge: challenge.id, p_index: challenge.live_index, p_phase: challenge.live_phase });
      chLiveClock(sentAt, next.server_now);
      if (chLiveStep(next) <= chLiveStep(challenge)) return;
      Object.assign(challenge, { live_phase: next.live_phase, live_index: next.live_index, live_phase_at: next.live_phase_at, live_answered: next.live_answered, ended_at: next.ended_at });
      render();
      chLiveFetch(challenge.id);
    } catch (error) {
      if (pressed) showToast(readableError(error));
    }
  }

  // QA fixtures only: the same steps as live_advance(), without a database.
  function chLiveLocal(challenge) {
    const soon = (seconds) => new Date(Date.now() + seconds * 1000).toISOString();
    if (challenge.live_phase === "lobby") Object.assign(challenge, { live_phase: "question", live_index: 0, live_phase_at: soon(4), live_answered: 0 });
    else if (challenge.live_phase === "question") Object.assign(challenge, { live_phase: "answer", live_phase_at: soon(0) });
    else if (challenge.live_index >= challenge.question_ids.length - 1) Object.assign(challenge, { live_phase: "done", ended_at: nowIso() });
    else Object.assign(challenge, { live_phase: "question", live_index: challenge.live_index + 1, live_phase_at: soon(3), live_answered: 0 });
  }

  async function chLiveAnswer(challenge, choice) {
    const sync = app.chLive;
    const index = challenge.live_index;
    if (!sync || challenge.live_phase !== "question" || chServerNow() < chLiveAt(challenge) || sync.picked?.index === index || chLiveMine(challenge, index)) return;
    clearInterval(app.chTimer);
    const question = chQuestion(challenge, index);
    const timer = challenge.question_timers[index];
    const correct = Boolean(choice) && choice === question?.correct;
    const ms = Math.max(0, Math.round(chServerNow() - chLiveAt(challenge)));
    sync.picked = { index, choice, ms };
    chFx("tap");
    const keep = (points, answerMs) => {
      if (!challenge.answers.some((answer) => answer.user_id === chUserId() && answer.question_index === index)) {
        challenge.answers.push({ challenge_id: challenge.id, user_id: chUserId(), question_index: index, choice, answer_ms: answerMs, correct: correct && points > 0, points });
      }
    };
    if (app.fixtureMode) {
      keep(chPoints(correct, ms, timer), ms);
      challenge.live_answered += 1;
      return render();
    }
    render();
    try {
      // The database times the answer itself; its points are the ones that count.
      const saved = await chRpc("submit_challenge_answer", { p_challenge: challenge.id, p_question_index: index, p_choice: choice, p_answer_ms: ms, p_correct: correct });
      keep(saved.points, saved.answer_ms ?? ms);
      chLiveFetch(challenge.id);
    } catch (error) {
      // No code means it never reached the database: unlock the choices while the question is still open.
      if (choice && !error?.code && app.chLive === sync && challenge.live_phase === "question" && challenge.live_index === index) {
        sync.picked = null;
        render();
        return showToast("That answer didn't send. Tap it again.");
      }
      showToast(`That answer didn't count. ${readableError(error)}`);
    }
  }

  function chLivePage(challenge) {
    const sync = chLiveStart(challenge);
    const state = chState();
    const screen = chLiveScreen(challenge);
    sync.screen = screen;
    const host = challenge.host_id === chUserId();
    const total = challenge.question_ids.length;
    const index = challenge.live_index ?? 0;
    const confirm = state.confirmEnd === challenge.id;
    const endButton = host ? `<button class="chx-btn ${confirm ? "is-coral" : "is-plain"}" data-ch-end="${challenge.id}" type="button">${confirm ? "TAP AGAIN TO END" : "End the game"}</button>` : "";
    chBand().wake();

    if (screen === "lobby") {
      chMusic("lobby");
      chWorld(`live-lobby-${challenge.id}-${challenge.players.map((player) => player.user_id).join()}-${confirm}`, {
        top: chTop(challenge.title),
        body: `<main class="chx-main"><section class="chx-sheet">
          <div class="chx-fields">
            <div class="chx-center">
              <h1>${host ? "Your friends are joining" : "You're in!"}</h1>
              <p>${chCount(total, "question")}, played live.${host ? " Start when everyone is here." : ` Waiting for ${escapeHtml(chName(challenge, challenge.host_id))} to start.`}</p>
              <div class="chx-room">${challenge.players.map((player) => `<div class="chx-mate is-done">${chFace(challenge, player.user_id)}<b>${escapeHtml(player.display_name)}${player.user_id === chUserId() ? " (you)" : ""}</b><small>${player.user_id === challenge.host_id ? "Host" : "Ready"}</small></div>`).join("")}</div>
              ${host ? `<button class="chx-btn is-mint is-big" data-action="ch-live-next" type="button">START · ${chCount(challenge.players.length, "player")}</button>${endButton}` : ""}
            </div>
            <div class="chx-side chx-center">
              <h2>Invite friends</h2>
              ${chCodeBlocks(challenge.code)}
              <div class="chx-row"><button class="chx-btn is-sky" data-ch-copy="${escapeAttr(challenge.code)}" type="button">Copy code</button><button class="chx-btn is-sky" data-ch-copy="${escapeAttr(chShareLink(challenge))}" type="button">Copy link</button></div>
              <p>Up to 20 players. Friends can still join after you start; they come in at the current question.</p>
            </div>
          </div>
        </section>${CH_NOTE}</main>`
      });
      return;
    }

    if (screen.startsWith("count")) {
      const left = Math.max(1, Math.min(3, Math.ceil((chLiveAt(challenge) - chServerNow()) / 1000)));
      if (chWorld(`live-count-${challenge.id}-${index}`, { top: chTop(`Question ${index + 1} of ${total}`, "ch-list", "", true), body: `<main class="chx-main chx-countbox" role="status"><b class="chx-count" data-chx-live-count>${left}</b></main>` })) {
        chMusic(null);
        chFx("count");
      }
      return;
    }

    if (screen === "sync") {
      chWorld(`live-sync-${challenge.id}`, { top: chTop(challenge.title, "ch-list", "", true), body: `<main class="chx-main"><section class="chx-sheet is-small chx-center" role="status"><img class="chx-face is-large" src="assets/challenge/owl.webp" alt="" /><h1>Catching up…</h1><p>Getting you to the question everyone is on.</p></section></main>` });
      return;
    }

    const question = chQuestion(challenge, index);
    const timer = challenge.question_timers[index];
    const leave = { leave: "ch-list", leaveLabel: "Leave the game for now. It goes on without you." };

    if (screen.startsWith("ask")) {
      // Back after a refresh: an answer given before it still stands.
      const given = chLiveMine(challenge, index);
      if (given && sync.picked?.index !== index) sync.picked = { index, choice: given.choice, ms: given.answer_ms };
      const picked = sync.picked?.index === index ? sync.picked : null;
      const fresh = chWorld(`live-ask-${challenge.id}-${index}-${picked ? "locked" : "open"}`, chPlayScreen({
        index, total, question, feedback: null, timer, score: chScore(challenge, chUserId()).total, ...leave,
        extra: `<span class="chx-chip-top" data-chx-answered></span>`
      }));
      chLiveUpdate(challenge);
      if (!fresh) return;
      chFit();
      if (picked) {
        chMusic(null);
        chDrawTime(timer, timer * 1000 - picked.ms);
        root.querySelectorAll(".chx-tile").forEach((tile) => {
          tile.disabled = true;
          tile.classList.add(tile.dataset.chChoice === picked.choice ? "is-picked" : "is-out");
        });
      } else {
        chMusic("think");
        chTick(() => app.chLive === sync && sync.screen === screen && sync.picked?.index !== index, () => chLiveAnswer(challenge, null), timer, chLiveAt(challenge) - sync.offset);
      }
      return;
    }

    const last = index >= total - 1;
    const mine = chLiveMine(challenge, index);
    const before = chTally((n) => chLiveMine(challenge, n), index).total;
    const score = chTally((n) => chLiveMine(challenge, n), index + 1);

    if (screen.startsWith("verdict")) {
      const feedback = { index, choice: mine?.choice ?? null, correct: Boolean(mine?.correct), points: mine?.points || 0, ms: mine?.answer_ms || 0, before, streak: score.streak, bonus: mine?.correct && score.streak >= 3 ? 100 : 0 };
      if (question) question.selected_choice = feedback.choice;
      const fresh = chWorld(`live-verdict-${challenge.id}-${index}`, chPlayScreen({
        index, total, question, feedback, timer, score: before, ...leave,
        verdict: chVerdict(chFace(challenge, chUserId()), question, feedback, last, true, `<p class="chx-hint" data-chx-next></p>`)
      }));
      if (fresh) {
        chFit();
        chMusic(null);
        chDrawTime(timer, Math.max(0, timer * 1000 - feedback.ms));
        chRollScore(before, score.total);
        root.querySelector(".chx-tiles")?.classList.add("is-votes");
        root.querySelectorAll(".chx-tile").forEach((tile) => tile.insertAdjacentHTML("beforeend", `<em class="chx-votes" data-chx-votes="${tile.dataset.chChoice}" hidden></em>`));
        chFx(feedback.correct ? "right" : "wrong");
        if (feedback.bonus) chFx("streak");
        if (feedback.correct) chConfetti(root.querySelector(".chx-tile.is-right"), feedback.bonus > 0);
      }
      chLiveUpdate(challenge);
      return;
    }

    // The leaderboard after this question.
    const { rounds } = chRounds(challenge);
    const round = rounds[index];
    const me = chUserId();
    const at = round.rank.indexOf(me);
    const row = (id) => {
      const position = round.rank.indexOf(id);
      const climbed = round.was.indexOf(id) - position;
      return `<li class="chx-lb ${id === me ? "is-me" : ""}"><span class="chx-lb-rank">${chOrdinal(position)}</span>${chFace(challenge, id)}<span class="chx-what"><b>${escapeHtml(chName(challenge, id))}${id === me ? " (you)" : ""}</b><small>+${round.gains[id].toLocaleString()}${climbed > 0 ? ` · up ${climbed}` : ""}</small></span><em>${round.totals[id].toLocaleString()}</em></li>`;
    };
    if (chWorld(`live-board-${challenge.id}-${index}-${confirm}-${challenge.answers.length}-${challenge.players.length}`, {
      top: chTop(`After question ${index + 1} of ${total}`, "ch-list", "", true),
      body: `<main class="chx-main"><section class="chx-sheet is-small">
        <h1 class="chx-center">${escapeHtml(chCall(challenge, round, last))}</h1>
        <ol class="chx-lbs">${round.rank.slice(0, 5).map(row).join("")}${at >= 5 ? row(me) : ""}</ol>
        <div class="chx-center">${host ? `<button class="chx-btn is-mint is-big" data-action="ch-live-next" type="button">${last ? "SHOW THE PODIUM" : "NEXT QUESTION"}</button>` : ""}<p class="chx-hint" data-chx-next></p>${endButton}</div>
      </section></main>`
    })) chMusic("lobby");
    chLiveUpdate(challenge);
  }

  // Small changes inside the current screen, without rebuilding it.
  function chLiveUpdate(challenge) {
    const now = chServerNow();
    const at = chLiveAt(challenge);
    const count = root.querySelector("[data-chx-live-count]");
    if (count) {
      const left = String(Math.max(1, Math.min(3, Math.ceil((at - now) / 1000))));
      if (count.textContent !== left) {
        count.textContent = left;
        chFx("count");
      }
    }
    const answered = root.querySelector("[data-chx-answered]");
    if (answered) answered.textContent = `${app.chLive?.picked?.index === challenge.live_index ? "Locked in · " : ""}${Math.min(challenge.live_answered, challenge.players.length)} of ${challenge.players.length} answered`;
    root.querySelectorAll("[data-chx-votes]").forEach((box) => {
      const votes = challenge.answers.filter((answer) => answer.question_index === challenge.live_index && answer.choice === box.dataset.chxVotes).length;
      box.textContent = String(votes);
      box.setAttribute("aria-label", `${chCount(votes, "player")} picked this`);
      box.hidden = !votes;
    });
    const next = root.querySelector("[data-chx-next]");
    if (next && challenge.live_phase === "answer") {
      const seconds = Math.max(0, Math.ceil((at + CH_LIVE_ANSWER_MS - now) / 1000));
      next.textContent = `${challenge.live_index >= challenge.question_ids.length - 1 ? "Final results" : "Next question"} in ${seconds} s`;
    }
  }

  // ---- Challenge page: before the reveal, the waiting room; after it, the race ----
  function renderChallenge() {
    const challenge = chFind(app.view.challengeId);
    if (!challenge) {
      chWorld("challenge-loading", { top: chTop("Challenge"), body: `<main class="chx-main"><section class="chx-sheet is-small"><p>Loading the challenge…</p></section></main>` });
      chLoad(true).then(() => (chFind(app.view.challengeId) ? render() : setView({ name: "friends" })));
      return;
    }
    if (chRevealed(challenge)) chReplayPage(challenge);
    else if (chLive(challenge)) setView({ name: "challenge-play", challengeId: challenge.id });
    else chWaitingPage(challenge);
  }

  function chWaitingPage(challenge) {
    const state = chState();
    const mine = chMine(challenge);
    const score = chScore(challenge, chUserId());
    const rows = chAnswersOf(challenge, chUserId());
    const isHost = challenge.host_id === chUserId();
    const confirm = state.confirmEnd === challenge.id;
    chWorld(`waiting-${challenge.id}-${mine?.finished_at}-${confirm}-${challenge.players.map((player) => player.user_id + player.finished_at).join()}`, {
      top: chTop(challenge.title, "ch-list", chIconButton('data-action="ch-refresh"', "Check for new results", gxIcon("refresh", 24))),
      body: `<main class="chx-main"><section class="chx-sheet">
        <div class="chx-fields">
          <div class="chx-center">
            ${mine?.finished_at
              ? `<h1>Your score</h1><strong class="chx-huge">${score.total.toLocaleString()}</strong><p>${score.right} of ${challenge.question_ids.length} right. Everyone else's score stays secret until the race.</p>`
              : `<h1>${rows.length ? "Keep going" : "Your turn"}</h1><p>${rows.length ? `${rows.length} of ${challenge.question_ids.length} answered.` : `${chCount(challenge.question_ids.length, "question")}. Faster right answers score more.`}</p><button class="chx-btn is-mint is-big" data-ch-play="${challenge.id}" type="button">${rows.length ? "CONTINUE" : "PLAY NOW"}</button>`}
            <div class="chx-room">${challenge.players.map((player) => `<div class="chx-mate ${player.finished_at ? "is-done" : ""}">${chFace(challenge, player.user_id)}<b>${escapeHtml(player.display_name)}${player.user_id === chUserId() ? " (you)" : ""}</b><small>${player.finished_at ? "Finished" : "Still playing"}</small></div>`).join("")}</div>
          </div>
          <div class="chx-side chx-center">
            <h2>Invite friends</h2>
            ${chCodeBlocks(challenge.code)}
            <div class="chx-row"><button class="chx-btn is-sky" data-ch-copy="${escapeAttr(challenge.code)}" type="button">Copy code</button><button class="chx-btn is-sky" data-ch-copy="${escapeAttr(chShareLink(challenge))}" type="button">Copy link</button></div>
            <p>The race unlocks in ${chTimeLeft(challenge)}, or when everyone finishes.</p>
            ${isHost ? `<button class="chx-btn ${confirm ? "is-coral" : "is-plain"}" data-ch-end="${challenge.id}" type="button">${confirm ? "TAP AGAIN TO REVEAL" : "End now and reveal"}</button>${confirm ? `<p>Anyone who hasn't finished keeps the answers they gave so far.</p>` : ""}` : ""}
          </div>
        </div>
      </section>${CH_NOTE}</main>`
    });
  }

  // ---- Race replay ----
  function chRounds(challenge) {
    const players = challenge.players;
    const ids = players.map((player) => player.user_id);
    const zero = () => Object.fromEntries(ids.map((id) => [id, 0]));
    const totals = zero();
    const streaks = zero();
    const best = zero();
    const rankOf = (table) => ids.slice().sort((a, b) => table[b] - table[a]);
    const given = new Map(challenge.answers.map((answer) => [`${answer.question_index} ${answer.user_id}`, answer]));
    let previous = rankOf(totals);
    const rounds = challenge.question_ids.map((questionId, index) => {
      const before = { ...totals };
      const picks = {};
      const gains = {};
      for (const id of ids) {
        const row = given.get(`${index} ${id}`);
        picks[id] = row ? { choice: row.choice, ms: row.answer_ms, correct: row.correct } : null;
        streaks[id] = row?.correct ? streaks[id] + 1 : 0;
        best[id] = Math.max(best[id], streaks[id]);
        gains[id] = row?.correct ? row.points + (streaks[id] >= 3 ? 100 : 0) : 0;
        totals[id] += gains[id];
      }
      const was = previous;
      const rank = rankOf(totals);
      previous = rank;
      return { index, question: chQuestion(challenge, index), picks, gains, before, totals: { ...totals }, was, rank };
    });
    return { rounds, best };
  }

  function chCall(challenge, round, last) {
    const name = (id) => chName(challenge, id);
    const [lead, second] = round.rank;
    if (challenge.players.length < 2) return round.picks[lead]?.correct ? "Nice one!" : "Naku!";
    const gap = round.totals[lead] - round.totals[second];
    const changed = round.was[0] !== lead && round.totals[lead] > 0;
    if (gap === 0 && round.totals[lead] > 0) return `${name(lead)} and ${name(second)} are tied!`;
    if (last) return changed ? `${name(lead)} steals it at the finish!` : `${name(lead)} holds on!`;
    if (round.totals[lead] === 0) return "Nobody's off the line yet!";
    if (round.index === 0) return `${name(lead)} is off to a flying start!`;
    if (changed) return `${name(lead)} takes the lead!`;
    if (gap <= 60) return `Only ${gap} points between ${name(lead)} and ${name(second)}!`;
    const right = round.rank.filter((id) => round.picks[id]?.correct);
    if (!right.length) return "That one stumped everyone!";
    if (right.length === 1 && challenge.players.length > 2) return `Only ${name(right[0])} got it!`;
    const climber = round.rank.find((id) => round.was.indexOf(id) > round.rank.indexOf(id));
    if (climber) return `${name(climber)} climbs to ${chOrdinal(round.rank.indexOf(climber))}!`;
    const missed = round.rank.find((id) => !round.picks[id]?.correct);
    return missed ? `Naku, ${name(missed)}!` : "Everyone got it!";
  }

  function chOrdinal(position) {
    return CH_PLACES[position] || `${position + 1}th`;
  }

  function chReplayPage(challenge) {
    try {
      localStorage.setItem(`csc-ch-watched-${challenge.id}`, "1");
    } catch {
      // Watched state is only a convenience for the Home card.
    }
    if (app.chReplay?.id === challenge.id && app.chReplay.live && root.querySelector(".chx")) {
      root.querySelector("[data-chx-toast]").innerHTML = toast();
      return;
    }
    chWorld(`race-ready-${challenge.id}`, {
      top: chTop(challenge.title),
      body: `<main class="chx-main"><section class="chx-sheet is-small chx-center">
        <div class="chx-crew">${challenge.players.slice(0, 5).map((player) => chFace(challenge, player.user_id)).join("")}</div>
        <h1>Results are in!</h1>
        <p>${challenge.players.length > 1 ? "Watch who pulled ahead, who choked, and who won." : "Just you this time. Watch your run."}</p>
        <button class="chx-btn is-mint is-big" data-action="ch-watch" type="button">WATCH THE RACE</button>
        <button class="chx-link" data-ch-replay="end" type="button">Skip to the podium</button>
      </section></main>`
    });
  }

  function chRace(challenge, toPodium = false) {
    app.chReplay?.stop();
    const all = chRounds(challenge);
    const best = all.best;
    // A game that ended early, by the host or the clock, races only up to the last question anyone answered.
    const rounds = all.rounds.slice(0, Math.max(0, ...challenge.answers.map((answer) => answer.question_index + 1)));
    const ids = challenge.players.map((player) => player.user_id);
    const topScore = Math.max(1, ...Object.values(rounds.at(-1)?.totals || {}));
    // Up to 20 players: a full room reveals its picks faster, so a round stays short.
    const beat = Math.min(520, 3600 / ids.length);
    const steps = [1500, 800 + ids.length * beat, 2300, 2100];
    const timers = new Set();
    const race = app.chReplay = { id: challenge.id, live: true, playing: true, speed: rounds.length > 30 ? 2 : 1, round: 0, step: 0 };
    let nextTimer = 0;
    const later = (fn, ms) => { const id = setTimeout(() => { timers.delete(id); if (app.chReplay === race && race.live) fn(); }, ms); timers.add(id); return id; };
    const hush = () => { timers.forEach(clearTimeout); timers.clear(); };
    race.stop = () => { race.live = false; hush(); };
    const $ = (selector) => root.querySelector(selector);
    const band = chBand();
    band.wake();

    const build = () => {
      chWorld(`race-${challenge.id}-${Date.now()}`, {
        kind: "is-race",
        top: chTop(challenge.title, "ch-list", `<div class="chx-dots ${rounds.length > 15 ? "is-long" : ""}" role="group" aria-label="Jump to a question">${rounds.map((round, index) => `<button class="chx-dot" data-ch-jump="${index}" type="button" aria-label="Question ${index + 1}">${index + 1}</button>`).join("")}</div>${chIconButton('data-ch-replay="play" data-chx-play', "Pause", "")}${chIconButton('data-ch-replay="speed" data-chx-speed aria-pressed="false"', "Double speed", "2×")}${chIconButton('data-ch-replay="end"', "Skip to the podium", `<svg width="26" height="26" viewBox="0 0 24 24" aria-hidden="true"><path d="M3 4l9 8-9 8zM12 4l9 8-9 8z" fill="currentColor"/></svg>`)}`),
        body: `<div class="chx-callbox"><div class="chx-call" data-chx-call role="status" hidden></div></div>
          <main class="chx-road" aria-label="Race standings">${ids.map((id) => `<div class="chx-lane" data-p="${id}" style="--c: ${chColor(challenge, id)}"><span class="chx-rank"></span><div class="chx-track"><i class="chx-trail" aria-hidden="true"></i><div class="chx-run">${chFace(challenge, id)}<span class="chx-tag"><b>${escapeHtml(chName(challenge, id))}</b><i data-score>0</i><em data-gain hidden></em></span></div></div></div>`).join("")}</main>
          <section class="chx-board" aria-label="This question"><div class="chx-qbox"><p data-chx-q></p><span class="chx-ans" data-chx-a></span></div><div class="chx-picks">${ids.map((id) => `<div class="chx-pick" data-pick="${id}">${chFace(challenge, id)}<b>${escapeHtml(chName(challenge, id))}</b><span></span></div>`).join("")}</div></section>`
      });
      // In a full room, start with your own lane in view.
      const road = $(".chx-road");
      const mine = $(`.chx-lane[data-p="${chUserId()}"]`);
      if (mine && road.scrollHeight > road.clientHeight) road.scrollTop = mine.offsetTop - road.clientHeight / 2;
      controls();
    };
    const controls = () => {
      const play = $("[data-chx-play]");
      if (!play) return;
      play.setAttribute("aria-label", race.playing ? "Pause" : "Play");
      play.innerHTML = race.playing ? `<svg width="24" height="24" viewBox="0 0 24 24" aria-hidden="true"><path d="M7 4v16M17 4v16" stroke="currentColor" stroke-width="5" stroke-linecap="round"/></svg>` : `<svg width="24" height="24" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 3l15 9-15 9z" fill="currentColor"/></svg>`;
      const speed = $("[data-chx-speed]");
      speed.textContent = race.speed === 1 ? "2×" : "1×";
      speed.setAttribute("aria-label", race.speed === 1 ? "Double speed" : "Normal speed");
      speed.setAttribute("aria-pressed", String(race.speed === 2));
    };
    const place = (round, after, hop) => {
      const totals = after ? round.totals : round.before;
      const rank = after ? round.rank : round.was;
      const scored = Object.values(totals).some(Boolean);
      for (const id of ids) {
        const lane = $(`.chx-lane[data-p="${id}"]`);
        const part = (totals[id] / topScore) * 0.985;
        lane.style.setProperty("--x", part.toFixed(4));
        lane.querySelector(".chx-run").className = `chx-run ${hop ? (round.gains[id] ? "is-hop" : "is-oops") : ""}`;
        const badge = lane.querySelector(".chx-rank");
        badge.textContent = scored ? chOrdinal(rank.indexOf(id)) : "";
        badge.classList.toggle("is-lead", scored && rank[0] === id);
        const gain = lane.querySelector("[data-gain]");
        gain.hidden = !hop;
        gain.textContent = `+${round.gains[id]}`;
        // Measured with the final score and the gain badge in place (roll() counts up from the old score afterwards).
        lane.querySelector("[data-score]").textContent = totals[id].toLocaleString();
        // The name sits inside the bar when the bar can hold it, otherwise on the empty road after the runner.
        const tag = lane.querySelector(".chx-tag");
        const track = lane.querySelector(".chx-track").clientWidth;
        const run = lane.querySelector(".chx-run").offsetWidth;
        const behind = (track - run) * part;
        tag.classList.toggle("is-flip", behind < tag.offsetWidth + 16 && track - behind - run > behind);
      }
      const loop = $("[data-chx-loop]");
      if (loop) loop.style.setProperty("--shift", String((round.index + (after ? 1 : 0)) / rounds.length));
    };
    const roll = (round) => {
      if (!chMotion()) return;
      const began = performance.now();
      const frame = () => {
        if (app.chReplay !== race || !race.live || race.step !== 2) return;
        const part = Math.min(1, (performance.now() - began) / 1400);
        const eased = 1 - Math.pow(1 - part, 3);
        ids.forEach((id) => { const box = $(`.chx-lane[data-p="${id}"] [data-score]`); if (box) box.textContent = Math.round(round.before[id] + round.gains[id] * eased).toLocaleString(); });
        if (part < 1) requestAnimationFrame(frame);
      };
      frame();
    };
    const picks = (round, open) => {
      const order = ids.filter((id) => round.picks[id]).sort((a, b) => round.picks[a].ms - round.picks[b].ms);
      for (const id of ids) {
        const box = $(`[data-pick="${id}"]`);
        const pick = round.picks[id];
        box.className = "chx-pick";
        box.style.animationDelay = "";
        box.querySelector("span").textContent = "…";
        if (!open) continue;
        const position = order.indexOf(id);
        const choice = round.question?.choices.findIndex((item) => item.id === pick?.choice);
        void box.offsetWidth;
        box.style.animationDelay = `${(position < 0 ? order.length : position) * beat / race.speed}ms`;
        box.classList.add("is-in", pick?.correct ? "is-hit" : pick ? "is-miss" : "is-skip");
        box.querySelector("span").textContent = !pick ? "No answer" : pick.choice ? `${"ABCD"[choice] || "?"} ${pick.correct ? "✓" : "✗"} ${(pick.ms / 1000).toFixed(1)} s` : "Time's up";
        if (position >= 0) later(() => chFx(pick.correct ? "good" : "tap"), 200 + (position * beat) / race.speed);
      }
    };
    const go = (index, step) => {
      hush();
      if (step === steps.length) { index += 1; step = 0; }
      if (index >= rounds.length) return podium();
      const round = rounds[index];
      const right = round.question?.choices.findIndex((choice) => choice.id === round.question.correct);
      race.round = index;
      race.step = step;
      if (!$(".chx-road")) build();
      root.querySelectorAll(".chx-dot").forEach((dot, n) => { dot.classList.toggle("is-on", n === index); dot.classList.toggle("is-past", n < index); if (n === index) dot.setAttribute("aria-current", "step"); else dot.removeAttribute("aria-current"); });
      const dots = $(".chx-dots.is-long");
      if (dots) dots.scrollLeft = dots.children[index].offsetLeft - dots.clientWidth / 2;
      $("[data-chx-q]").textContent = `${index + 1}. ${round.question?.prompt || "Question unavailable"}`;
      $("[data-chx-a]").innerHTML = step && round.question ? `${"ABCD"[right]}. ${gxChoiceText(round.question.choices[right].text, round.question.stimulus)}` : "Who got it?";
      const call = $("[data-chx-call]");
      call.hidden = step !== 3;
      if (step === 0) { place(round, false, false); picks(round, false); chFx("count"); }
      if (step === 1) { place(round, false, false); picks(round, true); }
      if (step === 2) { place(round, true, true); roll(round); chFx("dash"); }
      if (step === 3) { place(round, true, false); call.textContent = chCall(challenge, round, index === rounds.length - 1); chFx(round.was[0] !== round.rank[0] ? "streak" : "go"); }
      if (race.playing) queue();
    };
    const queue = () => { clearTimeout(nextTimer); nextTimer = later(() => go(race.round, race.step + 1), steps[race.step] / race.speed); };
    const podium = () => {
      hush();
      race.step = 9;
      race.playing = false;
      chMusic(null);
      const last = rounds.at(-1);
      const order = last ? last.rank : ids;
      const total = (id) => (last?.totals[id] || 0).toLocaleString();
      // Nobody finishes a live game on their own, so one that ran out of time has no "didn't finish".
      const unfinished = (id) => challenge.mode !== "live" && !challenge.players.find((player) => player.user_id === id)?.finished_at;
      const solo = ids.length === 1;
      const right = challenge.answers.filter((answer) => answer.correct);
      const fast = right.slice().sort((a, b) => a.answer_ms - b.answer_ms)[0];
      const streak = ids.slice().sort((a, b) => best[b] - best[a])[0];
      const rise = ids.map((id) => ({ id, from: Math.max(...rounds.map((round) => round.rank.indexOf(id))), to: order.indexOf(id) })).sort((a, b) => (b.from - b.to) - (a.from - a.to))[0];
      const tough = rounds.slice().sort((a, b) => ids.filter((id) => a.picks[id]?.correct).length - ids.filter((id) => b.picks[id]?.correct).length)[0];
      const awards = [
        fast && [fast.user_id, "Fastest fingers", `${chName(challenge, fast.user_id)}, right in ${(fast.answer_ms / 1000).toFixed(1)} s`],
        best[streak] >= 2 && [streak, "Hottest streak", `${chName(challenge, streak)}, ${best[streak]} in a row`],
        rise && rise.from - rise.to >= 1 && [rise.id, "Biggest comeback", `${chName(challenge, rise.id)}, from ${chOrdinal(rise.from)} to ${chOrdinal(rise.to)}`],
        tough?.question && [null, "Toughest question", `Number ${tough.index + 1}: ${ids.filter((id) => tough.picks[id]?.correct).length} of ${ids.length} got it`]
      ].filter(Boolean).slice(0, 3);
      chWorld(`podium-${challenge.id}-${Date.now()}`, {
        kind: "is-podium",
        top: chTop(challenge.title),
        body: `<main class="chx-stagewrap" aria-label="Final standings"><div class="chx-pod"><img src="assets/challenge/podium.webp" alt="" data-chx-pod /></div></main>
          <section class="chx-after">${order.length > 3 ? `<p class="chx-rest">${order.slice(3).map((id, n) => `<span>${chFace(challenge, id)}${chOrdinal(n + 3)} <b>${escapeHtml(chName(challenge, id))}</b> ${total(id)}${unfinished(id) ? " (didn't finish)" : ""}</span>`).join("")}</p>` : ""}
            <div class="chx-awards" data-chx-awards></div>
            <div class="chx-row"><button class="chx-btn is-violet" data-action="ch-watch" type="button">REPLAY</button><button class="chx-btn is-sky" data-action="ch-list" type="button">CHALLENGES</button><button class="chx-btn is-mint" data-action="ch-new" type="button">REMATCH</button></div>
          </section>`
      });
      chFx("roll");
      const spots = [[50, 48.2], [32, 57.6], [68, 64.2]];
      const drop = (position) => {
        const id = order[position];
        $(".chx-pod")?.insertAdjacentHTML("beforeend", `<div class="chx-win ${position ? "" : "is-first"}" style="left: ${spots[position][0]}%; top: ${spots[position][1]}%">${chFace(challenge, id)}<b>${escapeHtml(chName(challenge, id))}<i>${total(id)}${unfinished(id) ? " · didn't finish" : ""}</i></b></div>`);
        if (position) return chFx("good");
        chFx("done");
        chMusic("lobby");
        $("[data-chx-awards]").innerHTML = solo ? `<div class="chx-award">${chFace(challenge, id)}<div><b>Your run</b><span>${right.length} of ${rounds.length} right${fast ? `, fastest ${(fast.answer_ms / 1000).toFixed(1)} s` : ""}</span></div></div>` : awards.map(([who, title, text], n) => `<div class="chx-award" style="animation-delay: ${n * 150}ms">${who ? chFace(challenge, who) : `<img class="chx-face" src="assets/challenge/trophy.webp" alt="" />`}<div><b>${title}</b><span>${escapeHtml(text)}</span></div></div>`).join("");
        later(() => chConfetti($(".chx-win.is-first"), true), 500);
      };
      const reveal = [2, 1, 0].filter((position) => position < order.length);
      const waits = chMotion() ? [900, 1900, 3300] : [200, 400, 600];
      reveal.forEach((position, n) => later(() => drop(position), waits[n + 3 - reveal.length]));
    };
    race.control = (action, value) => {
      if (action === "end") return podium();
      if (action === "jump") return go(Number(value), 0);
      if (action === "play") {
        race.playing = !race.playing;
        if (race.playing) go(race.round, race.step + 1);
        else hush();
      }
      if (action === "speed") {
        race.speed = race.speed === 1 ? 2 : 1;
        if (race.playing) queue();
      }
      controls();
    };
    if (toPodium || !rounds.length) return podium();
    chMusic("race");
    go(0, 0);
  }

  // Home card: a challenge waiting on you, or results you haven't watched.
  // ---- Home hub and solo play (redesign step 2, 2026-11-30) ----
  // Quick Play, Speed and Study run on the friends' game screen above and are saved as ordinary practice attempts
  // (options.solo), so mistakes, progress and XP all read them from the same history.
  const SO_TITLES = { quick: "Quick Play", speed: "Speed practice", study: "Study practice", fix: "Fix my mistakes" };
  // Section names on the paper, darkened for 4.5:1 against it.
  const SO_INK = { "General Information": "#7a5600", "Verbal Ability": "#a8432a", "Numerical Ability": "#16665f", "Analytical Ability": "#1f5fa8" };
  const HUB_TABS = [
    ["dashboard", "Play", "dashboard", `<path d="M7 4l13 8-13 8z" fill="currentColor"/>`],
    ["friends", "Friends", "ch-list", `<circle cx="8" cy="9" r="4" fill="currentColor"/><circle cx="17" cy="10" r="3" fill="currentColor"/><path d="M1 21c0-4 3-7 7-7s7 3 7 7zM14 21c0-2 0-4-1-6 4-1 9 1 10 6z" fill="currentColor"/>`],
    ["recent", "Progress", "recent-page", `<path d="M3 20h18M6 17V11M11 17V6M16 17v-4M21 17V8" stroke="currentColor" stroke-width="3" stroke-linecap="round" fill="none"/>`]
  ];

  function soRun(attempt) {
    return attempt?.options?.solo || null;
  }

  function soAnswers(attempt) {
    return Object.values(attempt?.answers || {}).sort(byPosition);
  }

  function soDone(answer) {
    return Boolean(answer.selected_choice) || Boolean(answer.skipped);
  }

  function soMs(answer) {
    return Number(toArray(answer.answer_history).filter((entry) => entry.ms != null).pop()?.ms || 0);
  }

  function soScore(attempt) {
    const list = soAnswers(attempt);
    const timers = soRun(attempt)?.timers;
    return chTally((index) => {
      const answer = list[index];
      if (!answer || !soDone(answer)) return null;
      const correct = answer.selected_choice === answer.correct_choice;
      return { correct, points: timers ? chPoints(correct, soMs(answer), timers[index]) : 0 };
    }, list.length);
  }

  function soQuestion(answer) {
    return { id: answer.question_id, prompt: answer.prompt, explanation: answer.explanation || "", choices: answer.choices, correct: answer.correct_choice, section: answer.section, subtopic: answer.subtopic, csc_skill: answer.csc_skill, stimulus: answer.stimulus || null, selected_choice: null };
  }

  function soFace() {
    return `<img class="chx-face" src="assets/${window.CSC_LOCKER.item(gxLocker().wearing.avatar).art}.webp" alt="" />`;
  }

  function soDraft() {
    app.so ||= { skills: new Set(CH_DEFAULT_SKILLS), kind: "speed", count: 10, failed: "" };
    return app.so;
  }

  // The weakest measured section, or none before the first finished run.
  function soWeakest() {
    return gxSectionTotals().filter((row) => row.percent !== null).sort((a, b) => a.percent - b.percent)[0] || null;
  }

  function soQuickSkills() {
    const weak = soWeakest();
    return weak ? CH_SKILLS.filter((skill) => skill[2] === weak.section).map((skill) => skill[0]) : CH_DEFAULT_SKILLS;
  }

  // XP is recomputed from saved history (app/progression.js). exceptId leaves one finished run out, to show its gain.
  function gxXp(exceptId = "") {
    return Object.values(gxXpParts(exceptId)).reduce((sum, value) => sum + value, 0);
  }

  function gxXpParts(exceptId = "") {
    const xp = window.CSC_XP;
    const days = new Set();
    const parts = { practice: 0, fix: 0, exam: 0, friends: 0, days: 0 };
    for (const attempt of completedAttempts()) {
      if (attempt.id === exceptId) continue;
      days.add(new Date(attempt.submitted_at || attempt.updated_at || attempt.started_at).toDateString());
      if (attempt.mode === "full") parts.exam += xp.exam(answeredCount(attempt), resultPercent(attempt) >= PASSING_PERCENT);
      else if (soRun(attempt)?.kind === "fix") parts.fix += xp.fix(scoreAttempt(attempt));
      else parts.practice += xp.practice(soAnswers(attempt).map((answer) => Boolean(answer.selected_choice) && answer.selected_choice === answer.correct_choice));
    }
    for (const challenge of app.ch?.loaded ? app.ch.list : []) {
      const mine = chMine(challenge);
      // A live game that ran out of its 3 hours has no finish time, but the answers given in it still count.
      const done = mine?.finished_at || (challenge.mode === "live" && chRevealed(challenge) && chAnswersOf(challenge, chUserId()).length && challenge.deadline);
      if (!done) continue;
      days.add(new Date(done).toDateString());
      const me = chScore(challenge, chUserId());
      const best = Math.max(...challenge.players.map((player) => chScore(challenge, player.user_id).total));
      parts.friends += xp.challenge(me.right, chRevealed(challenge) && me.total > 0 && me.total >= best);
    }
    parts.days = days.size * xp.DAY_BONUS;
    return parts;
  }

  // The level bar shared by Progress and Results: before is the XP without this run, to show its gain.
  function gxLevelBlock(total, before = total) {
    const now = window.CSC_XP.level(total);
    const was = window.CSC_XP.level(before);
    return `<div class="gx-levelrow">
      <div class="gx-levelhead"><b>${escapeHtml(now.title)} · <span>Level ${now.level}</span></b>${total > before ? `<span class="gx-xpgain">+${total - before} XP${now.level > was.level ? `, level ${now.level} reached` : ""}</span>` : ""}<span class="gx-muted">${now.into} / ${now.need} XP</span></div>
      <div class="gx-levelbar" role="progressbar" aria-label="XP to level ${now.level + 1}" aria-valuemin="0" aria-valuemax="${now.need}" aria-valuenow="${now.into}"><i style="width: ${Math.round((now.into / now.need) * 100)}%"></i></div>
    </div>`;
  }

  function chWatched(challenge) {
    try {
      return localStorage.getItem(`csc-ch-watched-${challenge.id}`) === "1";
    } catch {
      return false;
    }
  }

  function hubTop(active) {
    const name = displayName(app.profile) || "Reviewer";
    const streak = gxStudyStreak();
    const turns = chState().loaded ? chState().list.filter((challenge) => chStatus(challenge).key === "play").length : 0;
    return `<button class="chx-brand" data-action="dashboard" type="button" aria-label="Syorpass home"><img src="assets/challenge/logo.webp" alt="" /></button>
      <nav class="chx-tabs" aria-label="Main">${HUB_TABS.map(([key, label, action, icon]) => `<button class="chx-tab" data-action="${action}" type="button" ${key === active ? `aria-current="page"` : ""}><svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true">${icon}</svg><span>${label}</span>${key === "friends" && turns ? `<b class="chx-tabbadge"><span class="chx-sr">, </span>${turns}<span class="chx-sr"> waiting on you</span></b>` : ""}</button>`).join("")}</nav>
      <span class="chx-grow"></span>
      ${streak ? `<span class="chx-chip-top is-streak"><img src="assets/challenge/flame.webp" alt="" />${streak}<span class="chx-unit"> ${streak === 1 ? "day" : "days"}</span><span class="chx-sr"> in a row</span></span>` : ""}
      ${chSoundButton()}
      <button class="chx-me" data-action="me-open" type="button" aria-label="Me: your locker and account, ${escapeAttr(name)}" ${active === "me" ? `aria-current="page"` : ""}>${gxAvatar("is-top")}</button>`;
  }

  function hubWorld(key, top, body) {
    const content = `${body}${profileModal()}${passwordModal()}${confirmationModal()}`;
    // The hub has no running state, so it is rebuilt whenever its content changes (a modal, the challenges arriving).
    return chWorld(`${key}-${hashCode(top + content)}`, { kind: "is-hub", top, body: content });
  }

  function renderDashboard() {
    const state = chState();
    if (!state.loaded && !app.fixtureMode) chLoad().then(() => app.view.name === "dashboard" && render());
    const attempts = app.attempts || [];
    const exam = attempts.find((attempt) => (attempt.status === "in_progress" || attempt.status === "paused") && attempt.mode === "full");
    const solo = attempts.find((attempt) => attempt.status === "in_progress" && soRun(attempt));
    const toFix = fxPile().length;
    const weak = soWeakest();
    const level = window.CSC_XP.level(gxXp());
    const name = firstName(displayName(app.profile)) || "Reviewer";
    const turns = state.list.filter((challenge) => chStatus(challenge).key === "play").length;
    const results = state.list.some((challenge) => chRevealed(challenge) && chMine(challenge) && !chWatched(challenge));
    let examLine = "170 questions in 3 hours 10 minutes, on screen or on paper.";
    if (exam) {
      const version = examVersions.find((candidate) => candidate.id === exam.exam_version_id);
      examLine = `Mock ${String(app.fixtureMode ? 7 : version?.number || 1).padStart(2, "0")} · ${answeredCount(exam)} of ${exam.total_questions}${exam.total_time_seconds ? ` · ${formatDuration(timeRemaining(exam))} left` : ""}`;
    }
    const soloDone = solo ? soAnswers(solo).filter(soDone).length : 0;
    const modes = [
      ["is-yellow", "mode-topic", "Practice a topic", "Pick the question types. With a clock or without.", "START", `data-action="so-setup"`],
      [`is-coral${toFix ? "" : " is-quiet"}`, "mode-fix", "Fix my mistakes", "Your wrong and flagged questions, back for a rematch.", toFix ? `${toFix} to fix` : "Nothing to fix yet", `data-action="fx-open"`],
      ["is-blue", "mode-friends", "Play with friends", "Send a code. Race the group chat.", turns ? `${turns} waiting on you` : results ? "Results are in" : "Start one", `data-action="ch-list"`],
      ["is-mint", "mode-exam", "Real Exam", examLine, exam ? "CONTINUE" : "START", `data-action="${exam ? "resume-exam" : "open-setup"}"`]
    ];
    const body = `<main class="chx-main chx-hub">
        <div class="chx-hubtop">
          <section class="chx-sheet chx-quick" aria-labelledby="hub-quick">
            <img class="chx-quickart" src="assets/challenge/quick.webp" alt="" />
            <div class="chx-quicktext">
              <span class="chx-hubtag">${solo ? `${soloDone} of ${solo.total_questions} answered` : weak ? `Picked from your weak spot: ${escapeHtml(weak.label)}` : "A mix of fast question types"}</span>
              <h1 id="hub-quick">${solo ? escapeHtml(solo.title) : "Quick Play"}</h1>
              <p>${solo ? "Pick up where you left off." : "10 fast questions, a clock on each one."}</p>
            </div>
            <button class="chx-btn is-mint is-big" ${solo ? `data-action="so-continue" data-so-attempt="${escapeAttr(solo.id)}"` : `data-action="so-quick"`} type="button">${solo ? "CONTINUE" : "PLAY"}</button>
          </section>
          <section class="chx-levelcard" aria-label="Your level">
            <div class="chx-levelhead"><span class="chx-me is-large" aria-hidden="true">${gxAvatar("is-lg")}</span><div><b>${escapeHtml(name)}</b><small>${escapeHtml(level.title)} · Level ${level.level}</small></div></div>
            <div><div class="chx-xprow"><span>XP to level ${level.level + 1}</span><span>${level.into} / ${level.need}</span></div>
            <div class="chx-xpbar" role="progressbar" aria-label="XP to level ${level.level + 1}" aria-valuemin="0" aria-valuemax="${level.need}" aria-valuenow="${level.into}"><i style="width: ${Math.round((level.into / level.need) * 100)}%"></i></div></div>
            <button class="chx-btn is-violet" data-action="me-open" type="button">OPEN LOCKER</button>
          </section>
        </div>
        <div class="chx-modes">${modes.map(([tone, art, title, line, pill, attrs]) => `<button class="chx-mode ${tone}" ${attrs} type="button"><img src="assets/challenge/${art}.webp?v=20261209-02" alt="" /><b>${title}</b><small>${escapeHtml(line)}</small><span class="chx-pill">${escapeHtml(pill)}</span></button>`).join("")}</div>
        ${hubToday(weak)}
        ${CH_NOTE}
      </main>
      <div class="chx-crowd is-hub" aria-hidden="true"><div>${["cat", "fox", "owl"].map((pet) => `<img src="assets/challenge/${pet}.webp" alt="" />`).join("")}</div><div>${["challenge/hamster", "locker/sloth", "locker/carabao"].map((pet) => `<img src="assets/${pet}.webp" alt="" />`).join("")}</div></div>`;
    hubWorld("hub", hubTop("dashboard"), body);
  }

  // The hub's Today strip: this week's answers, the weakest section and the last Real Exam, all from saved attempts.
  function hubToday(weak) {
    const since = Date.now() - 7 * 86400000;
    const done = completedAttempts();
    const stamp = (attempt) => new Date(attempt.submitted_at || attempt.updated_at || attempt.started_at).getTime() || 0;
    const week = done.filter((attempt) => stamp(attempt) >= since);
    const right = week.reduce((sum, attempt) => sum + scoreAttempt(attempt), 0);
    const answered = week.reduce((sum, attempt) => sum + answeredCount(attempt), 0);
    const percent = answered ? Math.round((right / answered) * 100) : 0;
    const mock = done.filter((attempt) => attempt.mode === "full").sort((a, b) => stamp(b) - stamp(a))[0];
    const mockPercent = mock ? Math.round(resultPercent(mock)) : 0;
    return `<section class="chx-today" aria-label="Today">
        <div><small>This week</small><b>${answered ? `${right} right of ${answered}` : "Nothing yet"}${answered ? `<span class="chx-todaybar" aria-hidden="true"><i style="width: ${percent}%"></i></span><span class="chx-todaypct">${percent}%</span>` : ""}</b></div>
        <div><small>Needs work</small><b>${weak ? escapeHtml(weak.label) : "Play to find out"}</b></div>
        <div><small>Last Real Exam</small><b>${mock ? `${mockPercent}% · ${mockPercent >= PASSING_PERCENT ? "Passed" : "Not yet"}` : "None yet"}</b></div>
      </section>`;
  }

  function renderPlaySetup() {
    const draft = soDraft();
    const groups = SECTION_GROUPS.map((group) => [group, SO_SKILLS.filter((skill) => skill[2] === group.section)]).filter(([, skills]) => skills.length);
    const kinds = [
      ["speed", "is-yellow", `<circle cx="12" cy="13" r="8" fill="none" stroke="currentColor" stroke-width="2.4"/><path d="M12 9v4l3 2M9 2h6" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" fill="none"/>`, "Speed", "A clock on every question. Points and streaks."],
      ["study", "is-blue", `<path d="M4 5c3-1 6-1 8 1 2-2 5-2 8-1v14c-3-1-6-1-8 1-2-2-5-2-8-1z" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linejoin="round"/><path d="M12 6v14" stroke="currentColor" stroke-width="2.2"/>`, "Study", "No clock. Read the explanation after each one."]
    ];
    hubWorld("play-setup", chTop("Practice a topic", "ch-home"), `<main class="chx-main"><section class="chx-sheet chx-setup" aria-label="Set up your practice">
      <div class="chx-fields">
        <div>
          <h2>What do you want to practise?</h2>
          ${groups.map(([group, skills]) => `<div class="chx-group" role="group" aria-label="${escapeAttr(group.label)}"><span style="color: ${SO_INK[group.section]}">${escapeHtml(group.label === "General" ? "General information" : group.label)}</span><div class="chx-chips">${skills.map(([key, label]) => `<button class="chx-chip" data-so-skill="${escapeAttr(key)}" aria-pressed="${draft.skills.has(key)}" type="button">${escapeHtml(label)}</button>`).join("")}</div></div>`).join("")}
        </div>
        <div>
          <h2>How?</h2>
          ${kinds.map(([key, tone, icon, title, line]) => `<button class="chx-kind ${tone}" data-so-kind="${key}" aria-pressed="${draft.kind === key}" type="button"><svg width="52" height="52" viewBox="0 0 24 24" aria-hidden="true">${icon}</svg><span><b>${title}</b><small>${line}</small></span></button>`).join("")}
          <h2>How many?</h2>
          <div class="chx-seg" role="group" aria-label="Number of questions">${[5, 10, 20].map((count) => `<button data-so-count="${count}" aria-pressed="${draft.count === count}" type="button">${count}</button>`).join("")}</div>
          <p class="chx-hint">Questions you haven't seen come first. No word repeats in one set.</p>
          <button class="chx-btn is-mint is-big chx-go" data-action="so-start" type="button">START</button>
        </div>
      </div>
    </section></main>`);
  }

  async function soStart(kind, skills, count) {
    if (!skills.length) return showToast("Pick at least one question type.");
    await chLoad();
    const draw = chDraw(skills, count, false); // solo topic practice keeps long questions; only friends' rounds are short
    if (draw.ids.length < count) return showToast("Not enough questions in those types. Add another type.");
    await soCreate(kind, draw.ids.map((id) => questionsById.get(id)), { skills, timers: kind === "study" ? null : draw.timers });
  }

  // A solo run is a practice attempt; solo holds what the game screen needs (timers null: no clock, no points).
  async function soCreate(kind, list, solo) {
    const questions = list.map((question, index) => ({ question, displayNumber: index + 1 }));
    const tally = new Map();
    list.forEach((question) => tally.set(question.section, (tally.get(question.section) || 0) + 1));
    const attempt = await createAttempt({
      mode: "practice",
      title: SO_TITLES[kind],
      examVersionId: `solo-${kind}-${Date.now()}`,
      practiceCategory: [...tally].sort((a, b) => b[1] - a[1])[0][0],
      totalTimeSeconds: null,
      questions,
      options: { solo: { kind, skills: [], timers: null, ...solo }, showTimer: false, enablePause: false, shuffleQuestions: false, shuffleAnswers: true, count: list.length }
    });
    chState().feedback = null;
    setView({ name: "solo", attemptId: attempt.id });
    chCountIn(attempt.id, attempt.title, !soRun(attempt).timers, "ch-home");
  }

  function renderSolo() {
    const attempt = getAttempt(app.view.attemptId);
    if (!attempt || !soRun(attempt)) return setView({ name: "dashboard" });
    if (attempt.status !== "in_progress") return setView({ name: "solo-end", attemptId: attempt.id });
    const state = chState();
    const list = soAnswers(attempt);
    const index = state.feedback?.index ?? list.findIndex((answer) => !soDone(answer));
    if (index < 0) return soFinish(attempt);
    if (state.play?.id !== attempt.id) return soReady(attempt, index);
    if (state.play.count) return;
    const answer = list[index];
    const question = soQuestion(answer);
    const feedback = state.feedback?.index === index ? state.feedback : null;
    const timer = soRun(attempt).timers?.[index] || 0;
    const start = chQuestionStart({ id: attempt.id }, index);
    if (feedback) question.selected_choice = feedback.choice;
    const run = soRun(attempt);
    const fix = run.kind === "fix";
    const long = question.stimulus && question.stimulus.kind !== "figures";
    const fixedNow = fix ? list.filter((row) => soDone(row) && row.selected_choice === row.correct_choice).length : 0;
    const fresh = chWorld(`solo-${attempt.id}-${index}-${feedback ? "done" : "ask"}-${long ? hashCode(JSON.stringify(app.gxSeries || {})) : ""}`, chPlayScreen({
      index, total: list.length, question, feedback, timer, score: feedback ? feedback.before : soScore(attempt).total,
      verdict: feedback && chVerdict(soFace(), question, feedback, list.every(soDone), Boolean(timer)),
      leave: "ch-home", leaveLabel: "Leave for now. Your answers are kept.",
      label: fix ? `Fix ${index + 1} of ${list.length}` : "",
      extra: fix ? `<span class="chx-chip-top is-fixed"><img src="assets/challenge/pencil.webp" alt="" />${fixedNow}<span class="chx-unit"> fixed</span></span>` : "",
      topic: fix ? `${SO_SKILLS.find((skill) => skill[0] === question.csc_skill)?.[1] || question.csc_skill || ""} · ${run.from?.[answer.question_id] || "From your mistakes"}` : "",
      stimulus: long ? gxStimulus({ current_question_index: -1 }, question, { label: question.stimulus.label || "Passage", items: [] }) : ""
    }));
    if (!fresh) return;
    chFit();
    if (feedback) {
      if (timer) {
        chDrawTime(timer, Math.max(0, timer * 1000 - feedback.ms));
        chRollScore(feedback.before, soScore(attempt).total);
      }
      root.querySelector('[data-action="ch-next"]')?.focus({ preventScroll: true });
    } else if (timer) {
      chMusic("think");
      chTick(() => app.view.name === "solo" && app.view.attemptId === attempt.id, () => soAnswer(attempt, index, null), timer, start);
    }
  }

  // Coming back to a run that was left part-way.
  function soReady(attempt, index) {
    const done = soAnswers(attempt).filter(soDone).length;
    const running = soRun(attempt).timers && chQuestionStart({ id: attempt.id }, index, true) > 0;
    chWorld(`solo-ready-${attempt.id}`, {
      top: chTop(attempt.title, "ch-home"),
      body: `<main class="chx-main"><section class="chx-sheet is-small chx-center">
        <div class="chx-crew">${soFace()}</div>
        <h1>${escapeHtml(attempt.title)}</h1>
        <p>${done} of ${attempt.total_questions} answered.${running ? ` Heads up: the clock on question ${index + 1} is still running.` : ""}</p>
        <button class="chx-btn is-mint is-big" data-action="so-continue" data-so-attempt="${escapeAttr(attempt.id)}" type="button">CONTINUE</button>
      </section></main>`
    });
  }

  function soAnswer(attempt, index, choice) {
    const state = chState();
    if (state.feedback || attempt.status !== "in_progress") return;
    clearInterval(app.chTimer);
    const answer = soAnswers(attempt)[index];
    if (!answer || soDone(answer)) return;
    const timer = soRun(attempt).timers?.[index] || 0;
    const started = chQuestionStart({ id: attempt.id }, index);
    const ms = Math.round(Math.max(0, timer ? Math.min(timer * 1000, Date.now() - started) : Date.now() - started));
    const before = soScore(attempt).total;
    const now = nowIso();
    answer.selected_choice = choice || null;
    answer.skipped = !choice;
    answer.time_spent_seconds = ms / 1000;
    answer.visit_count = Math.max(1, Number(answer.visit_count) || 0);
    answer.first_seen_at ||= new Date(started).toISOString();
    answer.last_seen_at = now;
    answer.first_answered_at ||= now;
    answer.last_answered_at = now;
    answer.answer_history = [...toArray(answer.answer_history), { action: choice ? "select" : "timeout", choice: choice || null, at: now, ms }];
    attempt.current_question_index = Math.min(index + 1, attempt.total_questions - 1);
    touchAnswer(attempt, answer.question_id);
    touchAttempt(attempt);
    const correct = Boolean(choice) && choice === answer.correct_choice;
    const score = soScore(attempt);
    const points = timer ? chPoints(correct, ms, timer) : 0;
    state.feedback = { index, choice, correct, points, ms, before, streak: score.streak, bonus: timer && correct && score.streak >= 3 ? 100 : 0 };
    chMusic(null);
    chFx("tap");
    chFx(correct ? "right" : "wrong");
    if (state.feedback.bonus) chFx("streak");
    render();
    if (correct) chConfetti(root.querySelector(".chx-tile.is-right"), state.feedback.bonus > 0);
    else window.CSC_CHALLENGE_FX.clear();
    // Save each answer now, like a challenge answer; a failure stays queued and retries.
    flushDirty({ immediate: true });
  }

  // Same finish as a practice set: submitted, scored, saved. The end screen says when the save has not landed yet.
  function soFinish(attempt) {
    const list = soAnswers(attempt);
    attempt.elapsed_seconds = list.reduce((sum, answer) => sum + Number(answer.time_spent_seconds || 0), 0);
    attempt.status = "submitted";
    attempt.submitted_at = nowIso();
    attempt.score = scoreAttempt(attempt);
    attempt.percent = resultPercent(attempt);
    touchAttempt(attempt);
    list.forEach((answer) => touchAnswer(attempt, answer.question_id));
    chState().feedback = null;
    chFx("done");
    setView({ name: "solo-end", attemptId: attempt.id });
    soSave(attempt);
  }

  async function soSave(attempt) {
    const draft = soDraft();
    draft.failed = "";
    try {
      await flushDirty({ immediate: true, throwOnError: true });
    } catch (error) {
      draft.failed = readableError(error);
    }
    if (app.view.name === "solo-end" && app.view.attemptId === attempt.id) render();
  }

  function soUnsaved(attempt) {
    return app.dirtyAttempts.has(attempt.id) || [...app.dirtyAnswers].some((key) => key.startsWith(`${attempt.id}|`));
  }

  function renderSoloEnd() {
    const attempt = getAttempt(app.view.attemptId);
    if (!attempt || !soRun(attempt)) return setView({ name: "dashboard" });
    const list = soAnswers(attempt);
    const right = scoreAttempt(attempt);
    const timed = Boolean(soRun(attempt).timers);
    const score = soScore(attempt);
    const beforeXp = gxXp(attempt.id);
    const afterXp = gxXp();
    const before = window.CSC_XP.level(beforeXp);
    const after = window.CSC_XP.level(afterXp);
    const up = after.level > before.level;
    const unsaved = !app.fixtureMode && soUnsaved(attempt);
    const failed = soDraft().failed;
    const missed = list.length - right;
    const choiceText = (answer, id) => answer.choices.find((choice) => choice.id === id)?.text || "";
    const fix = soRun(attempt).kind === "fix";
    const pileBefore = fix ? fxPile(attempt.id).length : 0;
    const pileAfter = fix ? fxPile().length : 0;
    const stats = fix
      ? [[`${right} of ${list.length}`, "fixed"], [`+${afterXp - beforeXp}`, "XP", "is-good"], [String(pileAfter), "left to fix"]]
      : [timed && [score.total.toLocaleString(), "points"], [`+${afterXp - beforeXp}`, "XP", "is-good"], [formatDuration(attempt.elapsed_seconds), "time"]].filter(Boolean);
    const headline = fix ? (right ? `${right} fixed!` : "Not this time") : `${right} of ${list.length}${right === list.length ? ", perfect!" : right >= list.length / 2 ? "!" : ""}`;
    const subline = fix ? (pileBefore === pileAfter ? "They stay in the pile and come back later." : `The pile went from ${pileBefore} to ${pileAfter}.`) : score.bestStreak > 1 ? `Best streak ${score.bestStreak}.` : "Every set makes the next one easier.";
    const fresh = hubWorld(`solo-end-${attempt.id}-${unsaved}-${failed}`, chTop(attempt.title, "ch-home"), `<main class="chx-main chx-end">
      <section class="chx-sheet chx-endsheet" aria-labelledby="so-end">
        <div class="chx-endhead"><span class="chx-endface">${fix ? `<img src="assets/challenge/pencil.webp" alt="" />` : gxAvatar("is-lg")}</span><div><h1 id="so-end">${headline}</h1><p>${subline}</p></div></div>
        <div class="chx-stats">${stats.map(([value, label, tone = ""]) => `<div class="chx-stat"><b class="${tone}">${value}</b><small>${label}</small></div>`).join("")}</div>
        <div>
          <div class="chx-xprow"><span>${up ? `Level ${before.level} → ${after.level}` : `Level ${after.level}`}</span><span>${after.into} / ${after.need} XP</span></div>
          <div class="chx-xpbar is-paper" role="progressbar" aria-label="XP to level ${after.level + 1}" aria-valuemin="0" aria-valuemax="${after.need}" aria-valuenow="${after.into}"><i style="width: ${Math.round((after.into / after.need) * 100)}%"></i></div>
          ${up ? `<p class="chx-levelup" role="status">Level ${after.level} reached.${after.title !== before.title ? ` You're now a <b>${escapeHtml(after.title)}</b>.` : ""}</p>` : ""}
        </div>
        ${gxUnlockLine(attempt.id)}
        ${unsaved || failed ? `<p class="chx-saveline" role="status">${failed ? `Not saved online yet. ${escapeHtml(failed)} It's kept on this device.` : "Saving…"}</p>${failed ? `<button class="chx-link" data-action="so-retry" type="button">Try saving again</button>` : ""}` : ""}
        <div class="chx-row">
          ${fix && !pileAfter ? "" : `<button class="chx-btn ${fix ? "is-coral" : "is-mint"} is-big" data-action="so-again" data-so-attempt="${escapeAttr(attempt.id)}" type="button">${fix ? `FIX ${Math.min(10, pileAfter)} MORE` : "PLAY AGAIN"}</button>`}
          <button class="chx-btn is-plain is-big" data-action="ch-home" type="button">HOME</button>
        </div>
      </section>
      <section class="chx-sheet chx-answers" aria-labelledby="so-answers">
        <h2 id="so-answers">${fix ? "This round" : "Your answers"}</h2>
        <ol>${list.map((answer, index) => {
          const good = answer.selected_choice === answer.correct_choice;
          return `<li><details class="chx-qa ${good ? "is-right" : "is-wrong"}"><summary><i>${index + 1}</i><span>${escapeHtml(answer.prompt)}</span><b>${fix ? (good ? "Fixed" : "Not yet") : good ? "Right" : answer.selected_choice ? "Wrong" : "Time up"}</b></summary>
            <div>${good ? "" : `<p>${answer.selected_choice ? `You picked: ${escapeHtml(choiceText(answer, answer.selected_choice))}. ` : ""}Answer: <b>${escapeHtml(choiceText(answer, answer.correct_choice))}</b></p>`}<p>${escapeHtml(answer.explanation || "")}</p></div></details></li>`;
        }).join("")}</ol>
        <p class="chx-hint">${!missed ? "Open any one for its explanation." : fix ? `Open any one for its explanation. The ${missed === 1 ? "one" : missed} you missed ${missed === 1 ? "stays" : "stay"} in the pile and ${missed === 1 ? "comes" : "come"} back later.` : `Open any one for its explanation. The ${missed === 1 ? "one" : missed} you missed ${missed === 1 ? "goes" : "go"} to Fix my mistakes.`}</p>
      </section>
    </main>`);
    if (fresh && up && app.soCelebrated !== attempt.id) {
      app.soCelebrated = attempt.id;
      chConfetti(root.querySelector(".chx-levelup"), true);
    }
  }

  // ---- Fix my mistakes (redesign step 3, 2026-11-30) ----
  // The pile: every question whose latest finished try was wrong (unanswered counts), plus questions flagged in a run
  // and not answered right in a later one. One entry per question, oldest first. Nothing is stored: a right answer in
  // any later run takes it off. The rematch uses the question as it is in the bank today.
  const FX_BAR = { "General Information": "#ffc93c", "Verbal Ability": "#ff9a7a", "Numerical Ability": "#2bbfa4", "Analytical Ability": "#7fc4ff" };

  function fxState() {
    app.fx ||= { section: "" };
    return app.fx;
  }

  function fxFrom(attempt) {
    if (attempt.mode !== "full") return attempt.title || "Practice";
    const version = examVersions.find((candidate) => candidate.id === attempt.exam_version_id);
    return `Mock ${String(app.fixtureMode ? 7 : version?.number || 1).padStart(2, "0")}`;
  }

  function fxPile(exceptId = "") {
    const rows = new Map();
    for (const attempt of completedAttempts()) {
      if (attempt.id === exceptId) continue;
      const at = Date.parse(attempt.submitted_at || attempt.updated_at || attempt.started_at) || 0;
      for (const answer of Object.values(attempt.answers)) {
        const row = rows.get(answer.question_id) || { last: -1, right: false, flagAt: -1 };
        if (at >= row.last) Object.assign(row, { last: at, right: answer.selected_choice === answer.correct_choice, attempt });
        if (answer.flagged) row.flagAt = Math.max(row.flagAt, at);
        rows.set(answer.question_id, row);
      }
    }
    return [...rows].filter(([id, row]) => questionsById.has(id) && (!row.right || row.last <= row.flagAt))
      .map(([id, row]) => ({ id, flagged: row.right, at: row.last, section: questionsById.get(id).section, prompt: questionsById.get(id).prompt, from: fxFrom(row.attempt) }))
      .sort((a, b) => a.at - b.at);
  }

  function fxShown(pile) {
    const section = fxState().section;
    return section ? pile.filter((item) => item.section === section) : pile;
  }

  function renderFix() {
    const pile = fxPile();
    const shown = fxShown(pile);
    const fixed = completedAttempts().filter((attempt) => soRun(attempt)?.kind === "fix").reduce((sum, attempt) => sum + scoreAttempt(attempt), 0);
    const top = chTop("Fix my mistakes", "ch-home");
    if (!pile.length) {
      hubWorld("fix-empty", top, `<main class="chx-main"><section class="chx-sheet is-small chx-center">
        <img class="chx-fixart" src="assets/challenge/pencil.webp" alt="" />
        <h1>Nothing to fix</h1>
        <p>${fixed ? `You fixed ${fixed}. ` : ""}Every question you get wrong or flag lands here for a rematch.</p>
        <div class="chx-row"><button class="chx-btn is-mint is-big" data-action="so-quick" type="button">QUICK PLAY</button><button class="chx-btn is-plain is-big" data-action="ch-home" type="button">HOME</button></div>
      </section></main>`);
      return;
    }
    const wrong = pile.filter((item) => !item.flagged).length;
    const sections = SECTION_GROUPS.map((group) => ({ group, count: pile.filter((item) => item.section === group.section).length })).filter((row) => row.count);
    const size = Math.min(10, shown.length);
    hubWorld("fix", top, `<main class="chx-main chx-fix">
      <section class="chx-sheet chx-fixsheet" aria-labelledby="fx-h">
        <div class="chx-fixhead"><img class="chx-fixart" src="assets/challenge/pencil.webp" alt="" /><div><h1 id="fx-h">${pile.length} to fix</h1>
          <p>${[wrong && `${wrong} you got wrong`, pile.length - wrong && `${pile.length - wrong} you flagged`].filter(Boolean).join(", ")}.${fixed ? ` ${fixed} fixed so far.` : ""}</p></div></div>
        <div class="chx-fixrows">${sections.map(({ group, count }) => `<div class="chx-fixrow"><span style="color: ${SO_INK[group.section]}">${escapeHtml(group.label === "General" ? "General information" : group.label)}</span><div class="chx-xpbar is-paper" aria-hidden="true"><i style="width: ${Math.round((count / pile.length) * 100)}%; background: ${FX_BAR[group.section]}"></i></div><b>${count}</b></div>`).join("")}</div>
        ${sections.length > 1 ? `<div class="chx-group" role="group" aria-label="Fix from"><span>Fix from</span><div class="chx-chips">${[["", "All"], ...sections.map(({ group }) => [group.section, group.label])].map(([key, label]) => `<button class="chx-chip" data-fx-section="${escapeAttr(key)}" aria-pressed="${fxState().section === key}" type="button">${escapeHtml(label)}</button>`).join("")}</div></div>` : ""}
        <div class="chx-fixgo"><button class="chx-btn is-coral is-big" data-action="fx-start" type="button">FIX ${size}</button><p class="chx-hint">No clock. Get it right and it leaves the pile, +15 XP each. Miss it again and it comes back later.</p></div>
      </section>
      <section class="chx-sheet chx-fixnext" aria-labelledby="fx-next">
        <h2 id="fx-next">Up next</h2>
        <ol>${shown.slice(0, 5).map((item) => `<li><span class="chx-fixtag ${item.flagged ? "is-flag" : ""}">${item.flagged ? "Flagged" : "Wrong"}</span><span class="chx-fixtext">${escapeHtml(item.prompt)}</span><small>${escapeHtml(item.from)}</small></li>`).join("")}</ol>
        <p class="chx-hint">Oldest mistakes first. Reading passages and charts come with their passage.</p>
        <button class="chx-link is-left" data-action="mistakes-page" type="button">See every mistake by exam</button>
      </section>
    </main>`);
  }

  async function fxStart() {
    const items = fxShown(fxPile()).slice(0, 10);
    if (!items.length) return render();
    await soCreate("fix", items.map((item) => questionsById.get(item.id)), { from: Object.fromEntries(items.map((item) => [item.id, item.from === SO_TITLES.fix ? "Missed again" : `${item.flagged ? "Flagged" : "Missed"} in ${item.from}`])) });
  }

  // ---- Me and the locker (redesign step 6, 2026-11-30) ----
  // Unlocks come from saved history (app/locker.js); only what you wear is stored, in your account's user_metadata, so
  // the database is unchanged. Avatars, borders and banners replace the seal badge.
  function gxFeatStats(exceptId = "") {
    const L = window.CSC_LOCKER;
    const s = { quickDone: 0, perfectQuick: 0, practiceDone: 0, practice90of20: false, right: 0, answered: 0, bestRun: 0, fastRun: 0, mocksDone: 0, mocksPassed: 0, mockBest: 0, passSpare: 0, timeBender: false, rainbow: false, comeback: false, fixes: 0, challengesDone: 0, wins: 0, bigWins: 0 };
    const failed = new Set();
    const runs = completedAttempts().filter((attempt) => attempt.id !== exceptId)
      .sort((a, b) => (Date.parse(a.submitted_at || a.started_at) || 0) - (Date.parse(b.submitted_at || b.started_at) || 0));
    for (const attempt of runs) {
      const list = soAnswers(attempt);
      const rights = list.map((answer) => Boolean(answer.selected_choice) && answer.selected_choice === answer.correct_choice);
      const right = rights.filter(Boolean).length;
      const run = soRun(attempt);
      s.right += right;
      s.answered += list.filter((answer) => answer.selected_choice).length;
      s.bestRun = Math.max(s.bestRun, L.longestRun(rights));
      if (run?.timers) s.fastRun = Math.max(s.fastRun, L.longestRun(list.map((answer, index) => rights[index] && soMs(answer) > 0 && soMs(answer) < 3000)));
      if (attempt.mode === "full") {
        const pct = resultPercent(attempt);
        const spare = attempt.total_time_seconds ? Math.max(0, attempt.total_time_seconds - (attempt.elapsed_seconds || 0)) : 0;
        s.mocksDone += 1;
        s.mockBest = Math.max(s.mockBest, pct);
        if (pct >= PASSING_PERCENT) {
          s.mocksPassed += 1;
          s.passSpare = Math.max(s.passSpare, spare);
          if (failed.has(attempt.exam_version_id)) s.comeback = true;
        } else failed.add(attempt.exam_version_id);
        if (spare >= 3600 && pct >= 70) s.timeBender = true;
        const sections = sectionStats(attempt).filter((row) => row.total);
        if (sections.length === 4 && sections.every((row) => row.correct / row.total >= 0.85)) s.rainbow = true;
      } else if (run?.kind === "fix") {
        s.fixes += right;
      } else {
        s.practiceDone += 1;
        if (attempt.total_questions >= 20 && resultPercent(attempt) >= 90) s.practice90of20 = true;
        if (run?.kind === "quick") {
          s.quickDone += 1;
          if (list.length >= 10 && right === list.length) s.perfectQuick += 1;
        }
      }
    }
    for (const challenge of app.ch?.loaded ? app.ch.list : []) {
      if (!chMine(challenge)?.finished_at) continue;
      s.challengesDone += 1;
      const me = chScore(challenge, chUserId());
      const best = Math.max(...challenge.players.map((player) => chScore(challenge, player.user_id).total));
      if (chRevealed(challenge) && me.total > 0 && me.total >= best) {
        s.wins += 1;
        if (challenge.players.length >= 3) s.bigWins += 1;
      }
    }
    return s;
  }

  function gxLocker(exceptId = "") {
    const open = window.CSC_LOCKER.unlocked(gxFeatStats(exceptId));
    return { open, wearing: window.CSC_LOCKER.wearing(app.session?.user?.user_metadata?.locker, open) };
  }

  // Your avatar in its border. look overrides one part, for previews in the locker.
  function gxAvatar(size = "", look = {}) {
    const L = window.CSC_LOCKER;
    const wearing = { ...gxLocker().wearing, ...look };
    const avatar = L.item(wearing.avatar);
    const border = L.item(wearing.border);
    // Each avatar has its own loop (-a.webp) and each border is drawn live (frames.js); reduced motion and Calm get the stills.
    // The tiny top-bar face is a plain circle: a frame with its crest and wings would not read at 52 px.
    const a = size !== "is-top" && chMotion() ? "-a" : "";
    const frame = size === "is-top" ? "" : gxFrame(border);
    return `<span class="lk-av lk-${border.id} ${size}${frame ? " is-framed" : ""}"><i class="lk-in"><img src="assets/${avatar.art}${a}.webp?v=20261217-av5" alt="" decoding="async" /></i>${frame}</span>`;
  }

  function gxFrame(border) {
    const still = `assets/${border.art}.webp?v=20261224-fr5`;
    return chMotion()
      ? `<canvas class="lk-frame" data-frame="${border.id}" style="background-image: url('${still}')" aria-hidden="true"></canvas>`
      : `<img class="lk-frame" src="${still}" alt="" decoding="async" />`;
  }

  function gxNewUnlocks(exceptId) {
    const before = gxLocker(exceptId).open;
    const now = gxLocker().open;
    return window.CSC_LOCKER.ITEMS.filter((item) => now.has(item.id) && !before.has(item.id));
  }

  function gxUnlockLine(exceptId) {
    const fresh = gxNewUnlocks(exceptId);
    return fresh.length ? `<p class="lk-new" role="status">New in your locker: <b>${fresh.map((item) => escapeHtml(item.name)).join(", ")}</b> <button class="chx-link" data-action="me-open" type="button">Open locker</button></p>` : "";
  }

  function renderMe() {
    const L = window.CSC_LOCKER;
    const { open, wearing } = gxLocker();
    const tab = app.lockerTab || "avatar";
    const level = window.CSC_XP.level(gxXp());
    const name = displayName(app.profile) || "Reviewer";
    const banner = L.item(wearing.banner);
    const kinds = [["avatar", "Avatars"], ["border", "Borders"], ["banner", "Banners"]];
    const items = L.ITEMS.filter((item) => item.kind === tab);
    // A border is shown on its own, on an empty plate; with your avatar inside, every preview was mostly your face.
    const preview = (item) => item.kind === "banner" ? `<img class="lk-bannerthumb" src="assets/${item.art}${chMotion() ? "-a" : ""}.webp?v=20261217-bn1" alt="" />`
      : item.kind === "border" ? `<span class="lk-av lk-${item.id} is-md is-plate is-framed"><i class="lk-in"></i>${gxFrame(item)}</span>`
      : gxAvatar("is-md", { [item.kind]: item.id });
    hubWorld("me", hubTop("me"), `<main class="chx-main lk-page">
      ${pageBack(app.cameFrom === "me" ? ["dashboard", "Home"] : backToTab())}
      <section class="lk-card" aria-labelledby="me-h">
        <img class="lk-banner" src="assets/${banner.art}${chMotion() ? "-a" : ""}.webp?v=20261217-bn1" alt="" />
        <div class="lk-cardbody">
          ${gxAvatar("is-xl")}
          <h1 id="me-h">${escapeHtml(name)}</h1>
          <p>${escapeHtml(level.title)} · Level ${level.level}</p>
          <div class="chx-xprow"><span>XP to level ${level.level + 1}</span><span>${level.into} / ${level.need}</span></div>
          <div class="chx-xpbar" role="progressbar" aria-label="XP to level ${level.level + 1}" aria-valuemin="0" aria-valuemax="${level.need}" aria-valuenow="${level.into}"><i style="width: ${Math.round((level.into / level.need) * 100)}%"></i></div>
          <p class="lk-wearing">Wearing ${escapeHtml(L.item(wearing.avatar).name)}, ${escapeHtml(L.item(wearing.border).name)} and ${escapeHtml(banner.name)}.</p>
          <button class="chx-btn is-plain" data-action="account-settings" type="button">Account and settings</button>
          <button class="chx-link" data-action="signout" type="button">Log out</button>
        </div>
      </section>
      <section class="chx-sheet lk-locker" aria-labelledby="lk-h">
        <div class="lk-head"><h2 id="lk-h">Your locker</h2>
          <div class="chx-seg lk-tabs" role="group" aria-label="Locker shelf">${kinds.map(([key, label]) => `<button data-lk-tab="${key}" aria-pressed="${tab === key}" type="button">${label} <small>${L.ITEMS.filter((item) => item.kind === key && open.has(item.id)).length}/${L.ITEMS.filter((item) => item.kind === key).length}</small></button>`).join("")}</div>
        </div>
        <ul class="lk-grid ${tab === "banner" ? "is-banners" : ""}">${items.map((item) => {
          const has = open.has(item.id);
          const on = wearing[item.kind] === item.id;
          return `<li class="lk-item ${has ? "" : "is-locked"} ${on ? "is-on" : ""}">
            <div class="lk-preview">${preview(item)}${has ? "" : `<img class="lk-lock" src="assets/locker/lock.webp" alt="" />`}</div>
            <b>${escapeHtml(item.name)}</b><small class="lk-tier is-${item.tier.toLowerCase()}">${escapeHtml(item.tier)}</small>
            ${on ? `<span class="lk-state">Wearing</span>` : has ? `<button class="chx-btn is-mint lk-wear" data-lk-wear="${item.id}" type="button">WEAR<span class="chx-sr"> ${escapeHtml(item.name)}</span></button>` : `<span class="lk-rule"><span class="chx-sr">Locked. </span>${escapeHtml(item.rule)}</span>`}
          </li>`;
        }).join("")}</ul>
        <p class="chx-hint">Unlocks come from what you do: answers, streaks, mocks and challenges. Nothing is bought.</p>
      </section>
    </main>`);
  }

  async function lkWear(id) {
    const item = window.CSC_LOCKER.item(id);
    const { open, wearing } = gxLocker();
    if (!item || !open.has(id) || !app.session?.user) return;
    const user = app.session.user;
    const previous = user.user_metadata?.locker;
    const next = { ...wearing, [item.kind]: id };
    user.user_metadata = { ...(user.user_metadata || {}), locker: next };
    render();
    if (app.fixtureMode) return;
    const { data, error } = await app.client.auth.updateUser({ data: { locker: next } });
    if (error) {
      user.user_metadata = { ...(user.user_metadata || {}), locker: previous };
      render();
      return showToast(`That didn't save, so you're still wearing what you had. ${readableError(error)}`);
    }
    if (data?.user && app.session) app.session.user = data.user;
  }

  async function soHandleClick(target, action) {
    const draft = soDraft();
    if (target.dataset.soSkill) {
      const key = target.dataset.soSkill;
      if (draft.skills.has(key)) draft.skills.delete(key);
      else draft.skills.add(key);
      target.setAttribute("aria-pressed", String(draft.skills.has(key)));
      return true;
    }
    if (target.dataset.soKind || target.dataset.soCount) {
      if (target.dataset.soKind) draft.kind = target.dataset.soKind;
      else draft.count = Number(target.dataset.soCount);
      target.parentElement.querySelectorAll(target.dataset.soKind ? "[data-so-kind]" : "[data-so-count]").forEach((button) => button.setAttribute("aria-pressed", String(button === target)));
      return true;
    }
    if (target.dataset.chChoice && app.view.name === "solo") {
      const attempt = getAttempt(app.view.attemptId);
      const index = soAnswers(attempt).findIndex((answer) => !soDone(answer));
      if (attempt && index >= 0) soAnswer(attempt, index, target.dataset.chChoice);
      return true;
    }
    if (target.dataset.fxSection != null) {
      fxState().section = target.dataset.fxSection;
      render();
      return true;
    }
    if (action === "fx-open") return setView({ name: "fix" }) || true;
    if (action === "me-open") return setView({ name: "me" }) || true;
    if (target.dataset.lkTab) {
      app.lockerTab = target.dataset.lkTab;
      render();
      return true;
    }
    if (target.dataset.lkWear) {
      await lkWear(target.dataset.lkWear);
      return true;
    }
    if (!["so-setup", "so-quick", "so-start", "so-again", "so-continue", "so-retry", "fx-start"].includes(action)) return false;
    if (action === "so-setup") return setView({ name: "play-setup" }) || true;
    if (action === "so-retry") {
      soSave(getAttempt(app.view.attemptId));
      return true;
    }
    if (action === "so-continue") {
      const attempt = getAttempt(target.dataset.soAttempt);
      if (!attempt) return true;
      chBand().wake();
      if (app.view.name !== "solo") setView({ name: "solo", attemptId: attempt.id });
      chCountIn(attempt.id, attempt.title, true, "ch-home");
      return true;
    }
    // Wake the sound inside the tap; the countdown starts after the save.
    chBand().wake();
    const previous = getAttempt(target.dataset.soAttempt);
    const run = soRun(previous);
    const label = target.textContent;
    target.disabled = true;
    target.textContent = "GETTING READY…";
    try {
      if (action === "fx-start" || run?.kind === "fix") await fxStart();
      else if (action === "so-quick" || run?.kind === "quick") await soStart("quick", soQuickSkills(), 10);
      else if (run) await soStart(run.kind, run.skills, previous.total_questions);
      else await soStart(draft.kind, [...draft.skills], draft.count);
    } finally {
      if (target.isConnected) {
        target.disabled = false;
        target.textContent = label;
      }
    }
    return true;
  }

  // Click handling for every challenge control. Returns true when it handled the click.
  async function chHandleClick(target, action) {
    const state = chState();
    if (target.dataset.practiceReviewTab === "challenges") {
      setView({ name: "friends" });
      return true;
    }
    if (target.dataset.chSkill || target.dataset.chSection) {
      const keys = target.dataset.chSection ? CH_GAME_SKILLS.filter((skill) => skill[2] === target.dataset.chSection).map((skill) => skill[0]) : [target.dataset.chSkill];
      const allOn = keys.every((key) => state.draft.skills.has(key));
      keys.forEach((key) => (allOn ? state.draft.skills.delete(key) : state.draft.skills.add(key)));
      state.draft.title = root.querySelector("[data-ch-title]")?.value ?? state.draft.title;
      app.chExactOpen = Boolean(root.querySelector(".chx-exact")?.open);
      // Redraw so the section cards and the exact types stay in step.
      root.querySelector(".chx").dataset.key = "";
      render();
      return true;
    }
    if (target.dataset.chCount) {
      state.draft.count = Math.max(CH_MIN, Math.min(chMaxCount(state.draft), Number(target.dataset.chCount)));
      const custom = root.querySelector("[data-ch-custom]");
      if (custom) custom.value = "";
      chCountShown(state.draft);
      return true;
    }
    if (target.dataset.chHours) {
      state.draft.hours = Number(target.dataset.chHours);
      target.closest("[role=group]").querySelectorAll("button").forEach((button) => button.setAttribute("aria-pressed", String(button === target)));
      return true;
    }
    if (target.dataset.chMode) {
      state.draft.title = root.querySelector("[data-ch-title]")?.value || state.draft.title;
      state.draft.mode = target.dataset.chMode;
      if (state.draft.mode === "live" && state.draft.count > CH_MAX_LIVE) state.draft.count = CH_MAX_LIVE;
      render();
      return true;
    }
    if (target.dataset.chCopy) {
      await chCopy(target.dataset.chCopy);
      return true;
    }
    if (target.dataset.chOpen) {
      const challenge = chFind(target.dataset.chOpen);
      if (challenge && (chLive(challenge) || chStatus(challenge).key === "play")) setView({ name: "challenge-play", challengeId: challenge.id });
      else setView({ name: "challenge", challengeId: target.dataset.chOpen });
      return true;
    }
    if (target.dataset.chPlay) {
      state.created = null;
      setView({ name: "challenge-play", challengeId: target.dataset.chPlay });
      return true;
    }
    if (target.dataset.chChoice && app.view.name === "challenge-play" && chLive(chFind(app.view.challengeId))) {
      chLiveAnswer(chFind(app.view.challengeId), target.dataset.chChoice);
      return true;
    }
    if (target.dataset.chChoice && app.view.name === "challenge-play") {
      const challenge = chFind(app.view.challengeId);
      const index = challenge ? chNextIndex(challenge) : -1;
      if (index >= 0) chAnswer(challenge, index, target.dataset.chChoice);
      return true;
    }
    if (target.dataset.chEnd) {
      const challenge = chFind(target.dataset.chEnd);
      if (state.confirmEnd !== target.dataset.chEnd) {
        state.confirmEnd = target.dataset.chEnd;
        render();
        return true;
      }
      state.confirmEnd = null;
      if (challenge) await chEnd(challenge);
      return true;
    }
    if (target.dataset.chReplay === "end" && !root.querySelector(".chx-road")) {
      chRace(chFind(app.view.challengeId), true);
      return true;
    }
    if (target.dataset.chReplay) {
      app.chReplay?.control(target.dataset.chReplay);
      return true;
    }
    if (target.dataset.chJump) {
      app.chReplay?.control("jump", target.dataset.chJump);
      return true;
    }
    if (action === "ch-live-next") {
      chBand().wake();
      const challenge = chFind(app.view.challengeId);
      if (challenge) chLiveAdvance(challenge, true);
      return true;
    }
    if (action === "ch-watch") {
      chRace(chFind(app.view.challengeId));
      return true;
    }
    if (action === "ch-start") {
      chStart();
      return true;
    }
    if (action === "ch-next") {
      chNext();
      return true;
    }
    if (action === "ch-retry") {
      state.finishError = "";
      render();
      return true;
    }
    if (action === "ch-sound") {
      app.audio.sfx = !app.audio.sfx;
      saveAudioPreferences();
      chBand();
      root.querySelectorAll("[data-chx-sound]").forEach((button) => {
        button.innerHTML = chSoundIcon();
        button.setAttribute("aria-label", app.audio.sfx ? "Turn sound off" : "Turn sound on");
      });
      return true;
    }
    if (action === "ch-create" || action === "ch-join") {
      const create = action === "ch-create";
      if (create) state.draft.title = root.querySelector("[data-ch-title]")?.value || "";
      else state.joinCode = root.querySelector("[data-ch-code]")?.value || "";
      const label = target.textContent;
      target.disabled = true;
      target.textContent = create ? "CREATING…" : "JOINING…";
      try {
        await (create ? chCreate() : chJoin(state.joinCode));
      } finally {
        target.disabled = false;
        target.textContent = label;
      }
      if (create && state.created && app.view.name === "friends") render();
      return true;
    }
    if (action === "ch-refresh") {
      await chLoad(true);
      render();
      return true;
    }
    if (["ch-list", "ch-leave", "ch-new", "ch-join-open"].includes(action)) {
      state.created = null;
      state.feedback = null;
      setView({ name: "friends", step: action === "ch-new" ? "new" : action === "ch-join-open" ? "join" : "list" });
      return true;
    }
    if (action === "ch-home") {
      setView({ name: "dashboard" });
      return true;
    }
    return false;
  }

  // QA fixtures: a waiting challenge, one ready to play, and a revealed one with four players for the replay.
  function chFixtures(state) {
    const me = "fixture-user";
    const ids = questionBank.filter((question) => ["Word meaning", "Word analogy", "Number sequence"].includes(question.cscSkill) && !question.stimulus).slice(0, 10).map((question) => question.id);
    const timers = ids.map((id) => Math.max(10, Math.min(180, Math.round(Number(questionsById.get(id)?.expectedSeconds) || 50))));
    const people = [[me, "John", 5], ["fx-mara", "Mara", 2], ["fx-jun", "Jun", 3], ["fx-ana", "Ana", 4]];
    const base = (id, title, ended) => ({ id, code: "K7QX2M", host_id: me, title, question_ids: ids, question_timers: timers, question_types: ["Word meaning"], choice_seed: 777, created_at: nowIso(), deadline: new Date(Date.now() + 18 * 3600000).toISOString(), ended_at: ended ? nowIso() : null });
    const revealed = { ...base("fx-revealed", "Saturday Speed Round", true), players: people.map(([id, name, badge]) => ({ challenge_id: "fx-revealed", user_id: id, display_name: name, badge, joined_at: nowIso(), finished_at: nowIso() })), answers: [] };
    const plan = { [me]: [1, 1, 1, 1, 1, 0, 1, 0, 1, 1], "fx-mara": [1, 1, 0, 1, 0, 0, 1, 0, 1, 1], "fx-jun": [1, 1, 1, 0, 0, 1, 1, 1, 1, 0], "fx-ana": [0, 1, 1, 1, 1, 1, 1, 0, 1, 1] };
    const speed = { [me]: 6, "fx-mara": 4, "fx-jun": 9, "fx-ana": 7 };
    for (const [userId] of people) {
      ids.forEach((id, index) => {
        const question = chQuestion(revealed, index);
        const right = plan[userId][index] === 1;
        const wrong = question.choices.find((choice) => choice.id !== question.correct)?.id || "A";
        const ms = Math.round((speed[userId] + ((index * 7 + userId.length) % 9)) * 1000);
        revealed.answers.push({ challenge_id: "fx-revealed", user_id: userId, question_index: index, choice: right ? question.correct : wrong, answer_ms: ms, correct: right, points: chPoints(right, ms, timers[index]) });
      });
    }
    const waiting = { ...base("fx-waiting", "Weeknight sprint", false), players: [{ challenge_id: "fx-waiting", user_id: me, display_name: "John", badge: 5, joined_at: nowIso(), finished_at: nowIso() }, { challenge_id: "fx-waiting", user_id: "fx-mara", display_name: "Mara", badge: 2, joined_at: nowIso(), finished_at: null }], answers: [] };
    ids.forEach((id, index) => waiting.answers.push({ challenge_id: "fx-waiting", user_id: me, question_index: index, choice: "A", answer_ms: 5000, correct: index % 3 !== 0, points: index % 3 !== 0 ? chPoints(true, 5000, timers[index]) : 0 }));
    const play = { ...base("fx-play", "Lunch break round", false), players: [{ challenge_id: "fx-play", user_id: "fx-ana", display_name: "Ana", badge: 4, joined_at: nowIso(), finished_at: nowIso() }, { challenge_id: "fx-play", user_id: me, display_name: "John", badge: 5, joined_at: nowIso(), finished_at: null }], answers: [], host_id: "fx-ana" };
    // A live game: the lobby by default; ?fixture=challenge-live-<ask|verdict|board|guest|late> shows its other steps.
    const live = { ...base("fx-live", "Friday night live", false), mode: "live", live_phase: "lobby", live_index: null, live_phase_at: null, live_answered: 0, players: people.map(([userId, name, badge]) => ({ challenge_id: "fx-live", user_id: userId, display_name: name, badge, joined_at: nowIso(), finished_at: null })), answers: [] };
    state.list = [live, revealed, waiting, play];
    state.loaded = true;
  }

  function chLiveFixture(step) {
    const live = chFind("fx-live");
    const ago = (seconds) => new Date(Date.now() - seconds * 1000).toISOString();
    if (step === "guest" || step === "late") live.host_id = "fx-mara";
    if (step === "ask") Object.assign(live, { live_phase: "question", live_index: 2, live_phase_at: ago(6), live_answered: 2 });
    if (step === "verdict" || step === "board" || step === "late") {
      Object.assign(live, { live_phase: "answer", live_index: 2, live_phase_at: ago(step === "verdict" ? 0.5 : 6), live_answered: 4 });
      // Three questions answered by everyone, the same way the race fixture does it.
      for (const [userId, speed, misses] of [["fixture-user", 6, [1]], ["fx-mara", 4, []], ["fx-jun", 9, [0, 2]], ["fx-ana", 7, [2]]]) {
        for (let index = 0; index <= 2; index += 1) {
          const question = chQuestion(live, index);
          // late: you joined during question 3, so questions 1 and 2 stay unanswered.
          if (step === "late" && userId === "fixture-user" && index < 2) continue;
          const right = !misses.includes(index);
          const ms = (speed + index) * 1000;
          live.answers.push({ challenge_id: "fx-live", user_id: userId, question_index: index, choice: right ? question.correct : question.choices.find((choice) => choice.id !== question.correct).id, answer_ms: ms, correct: right, points: chPoints(right, ms, live.question_timers[index]) });
        }
      }
    }
    return setView({ name: "challenge-play", challengeId: "fx-live" });
  }

  function renderPractice() {
    const tab = app.practiceReviewTab || "practice";
    const content = `
      <div class="gx-home">
        <div class="gx-review-head">
          <div><h1>Practice</h1><p class="gx-muted">Short sets with instant feedback, your mistakes and flags, and challenges with friends.</p></div>
          ${practiceReviewTabs(tab)}
        </div>
        ${tab === "mistakes" ? mistakesTabContent() : tab === "flagged" ? flaggedTabContent() : practiceTabContent()}
      </div>`;
    root.innerHTML = gxShell(content, "practice", ["dashboard", "Home"]);
  }

  function renderRecentAttempts() {
    const attempts = app.attempts;
    const completed = completedAttempts();
    const average = averagePercent(completed);
    const highest = completed.reduce((best, attempt) => Math.max(best, resultPercent(attempt)), 0);
    const stats = categoryPerformance(completed);
    // A section counts as measured only after enough answers; before that its bar shows how many more it needs.
    const sections = practiceCategoriesForDisplay().map((category) => {
      const answered = stats[category.section]?.answered || 0;
      return { category, answered, percent: answered >= PROGRESS_MIN.sectionAnswers ? categoryPercent(stats[category.section], category.section) : null };
    });
    const measured = sections.filter((row) => row.percent !== null);
    const weakest = measured.length >= 2 ? measured.sort((a, b) => a.percent - b.percent)[0] : null;
    const rows = filteredAttemptsByTab(attempts, app.recentTab);
    const done = (attempt) => attempt.status === "submitted" || attempt.status === "timed_out";
    const xp = gxXp();
    const level = window.CSC_XP.level(xp);
    const passed = gxSealShelf().earned.length;
    const strongest = measured.length >= 2 ? [...measured].sort((a, b) => b.percent - a.percent)[0] : null;
    const runArt = (attempt) => attempt.mode === "full" ? "mode-exam" : soRun(attempt)?.kind === "fix" ? "mode-fix" : "mode-topic";
    const runTone = (attempt) => !done(attempt) ? "#7fc4ff" : resultPercent(attempt) >= PASSING_PERCENT ? "#2bbfa4" : resultPercent(attempt) >= 50 ? "#ffc93c" : "#ff9a7a";
    const content = `
      <div class="gx-home pg">
        <div class="gx-review-head"><div><h1>Progress</h1><p class="gx-readiness">${escapeHtml(gxReadiness(completed, sections))}</p></div></div>
        ${completed.length ? "" : `<button class="gx-btn is-primary gx-firststep" data-action="so-quick" type="button">QUICK PLAY</button>`}
        <section class="pg-hero">
          <div class="pg-ring" style="--p: ${Math.round((level.into / level.need) * 100)}%">${gxAvatar("is-xl")}</div>
          <div class="pg-who">
            ${gxLevelBlock(xp)}
            <div class="gx-xpparts"${xp ? "" : " hidden"}>${[["practice", "Quick Play and practice"], ["fix", "Fix my mistakes"], ["exam", "Real Exam"], ["friends", "Friends' challenges"], ["days", "Days you played"]].map(([key, label]) => `<div><strong>${gxXpParts()[key].toLocaleString()} XP</strong><span>from ${label.replace(/^Days/, "days")}</span></div>`).join("")}</div>
          </div>
          ${completed.length ? `<div class="pg-stats">
            <div style="--c: #ffc93c"><strong>${completed.length}</strong><span>finished runs</span></div>
            <div style="--c: #ff9a7a"><strong>${average == null ? "–" : `${Math.round(average)}%`}</strong><span>average score</span></div>
            <div style="--c: #2bbfa4"><strong>${Math.round(highest)}%</strong><span>best score</span></div>
            <div style="--c: #7fc4ff"><strong>${passed} of ${examVersions.length}</strong><span>mocks passed</span></div>
          </div>` : ""}
        </section>
        <div class="pg-sechead"><h2>By section</h2><button class="gx-btn is-primary" data-action="so-quick" type="button">Quick Play${weakest ? `: ${escapeHtml(weakest.category.label)}` : ""}</button></div>
        <div class="pg-secs">
          ${sections.map(({ category, percent, answered }) => {
            const tag = weakest && category.section === weakest.category.section ? "Work on this" : strongest && percent !== null && category.section === strongest.category.section ? "Strongest" : "";
            return `<section class="pg-sec" style="${gxToneStyle(category.section)}">
              ${tag ? `<span class="pg-tag">${tag}</span>` : ""}
              <h3>${escapeHtml(category.label)}</h3>
              ${percent === null
                ? `<strong class="is-pending">${PROGRESS_MIN.sectionAnswers - answered} more</strong><div class="pg-track"><i style="width: ${Math.round((answered / PROGRESS_MIN.sectionAnswers) * 100)}%"></i></div><small>answers until we can score it</small>`
                : `<strong>${percent}%</strong><div class="pg-track" role="img" aria-label="${percent}%, pass line ${PASSING_PERCENT}%"><i style="width: ${percent}%"></i><b style="left: ${PASSING_PERCENT}%"></b></div><small>${percent >= PASSING_PERCENT ? `Above the ${PASSING_PERCENT}% pass line` : `${PASSING_PERCENT - percent} points to the pass line`} · ${answered} answered</small>`}
            </section>`;
          }).join("")}
        </div>
        <div class="pg-two">
          <section class="gx-card pg-panel"><div class="gx-card-head"><h2>Mock scores</h2><span class="gx-muted">Pass line ${PASSING_PERCENT}%</span></div>${gxScoreChart(completed)}</section>
          <section class="gx-card pg-panel"><div class="gx-card-head"><h2>Daily practice</h2></div>${gxDailyAccuracy(completed)}</section>
        </div>
        <section class="gx-card pg-panel">
          <div class="gx-card-head"><h2>All runs</h2>
            <div class="gx-row">
              <div class="gx-filters" role="group" aria-label="Filter runs">${[["all", "All"], ["full", "Mock exams"], ["practice", "Practice"]].map(([key, label]) => `<button aria-pressed="${app.recentTab === key}" class="${app.recentTab === key ? "is-active" : ""}" data-recent-tab="${key}" type="button">${label}</button>`).join("")}</div>
              <button class="gx-icon-btn" data-action="refresh-attempts" type="button" aria-label="Refresh runs">${gxIcon("refresh", 18)}</button>
            </div>
          </div>
          ${rows.length ? `<div class="gx-list pg-runs">${rows.map((attempt) => `<div class="gx-listrow pg-run" style="--c: ${runTone(attempt)}">
            <img src="assets/challenge/${runArt(attempt)}.webp?v=20261209-02" alt="" />
            <span><b>${escapeHtml(examTitle(attempt))}${done(attempt) && attempt.mode === "full" && resultPercent(attempt) >= PASSING_PERCENT ? ` ${gxPassTick()}` : ""}</b><small>${attempt.mode === "practice" ? "Practice" : "Mock exam"} · ${formatDate(attempt.started_at)} · ${answeredCount(attempt)}/${attempt.total_questions} answered</small></span>
            <strong class="pg-score">${done(attempt) ? `${Math.round(resultPercent(attempt))}%` : escapeHtml(statusLabel(attempt.status))}</strong>
            <span class="gx-rowactions">
              <button class="gx-btn ${done(attempt) ? "" : "is-primary"}" data-attempt-open="${attempt.id}" type="button">${done(attempt) ? "Results" : "Continue"}</button>
              <button class="gx-icon-btn" data-overflow="${attempt.id}" type="button" aria-label="More actions for ${escapeAttr(examTitle(attempt))}" aria-expanded="${app.modal === `overflow:${attempt.id}`}"><svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><circle cx="5" cy="12" r="2"/><circle cx="12" cy="12" r="2"/><circle cx="19" cy="12" r="2"/></svg></button>
              ${app.modal === `overflow:${attempt.id}` ? overflowMenu(attempt) : ""}
            </span>
          </div>`).join("")}</div>` : gxEmpty("No runs yet", "Start a mock exam or a practice set to see it here.")}
        </section>
      </div>`;
    root.innerHTML = gxShell(content, "recent", null, "is-ink");
  }

  function renderMistakePicker() {
    app.practiceReviewTab = "mistakes";
    renderPractice();
  }

  function renderBookmarks() {
    app.practiceReviewTab = "flagged";
    renderPractice();
  }

  function practiceReviewTabs(active) {
    const mistakes = wrongAnswerCount(completedAttempts());
    const flagged = app.attempts.reduce((sum, attempt) => sum + flaggedCount(attempt), 0);
    return `<div class="gx-filters" role="group" aria-label="Practice and review">
      ${[["practice", "Practice", ""], ["mistakes", "Mistakes", mistakes], ["flagged", "Flagged", flagged], ["challenges", "Challenges", ""]].map(([key, label, count]) => `<button aria-pressed="${active === key}" class="${active === key ? "is-active" : ""}" data-practice-review-tab="${key}" type="button">${label}${count !== "" ? ` <small>${count}</small>` : ""}</button>`).join("")}
    </div>`;
  }

  function practiceTabContent() {
    const categories = practiceCategoriesForDisplay();
    const selectedCategory = app.practiceCategoryDraft || categories[0]?.section;
    const stats = categoryPerformance(completedAttempts());
    const selected = categories.find((category) => category.section === selectedCategory) || categories[0];
    return `
      <form class="gx-split" data-form="custom-practice">
        <fieldset class="gx-card gx-fieldset">
          <legend class="gx-card-head"><h2>Pick a section</h2></legend>
          <div class="gx-choicecards is-sections">
            ${categories.map((category) => {
              const group = SECTION_GROUPS.find((entry) => entry.section === category.section);
              const available = group ? group.end - group.start + 1 : category.poolSize;
              const pct = stats[category.section] ? categoryPercent(stats[category.section], category.section) : null;
              return `<label class="gx-choicecard" style="${gxToneStyle(category.section)}"><input type="radio" name="category" value="${escapeAttr(category.section)}" ${category.section === selectedCategory ? "checked" : ""} /><strong>${escapeHtml(category.section)}</strong><small>${available} per mock${pct !== null ? ` · you score ${pct}%` : ""}</small></label>`;
            }).join("")}
          </div>
        </fieldset>
        <section class="gx-card">
          <div class="gx-card-head"><h2>Set it up</h2></div>
          <div class="gx-segment" role="radiogroup" aria-label="Number of questions"><span>Questions</span>${[10, 20, 30, 40].map((count) => `<label><input type="radio" name="count" value="${count}" ${count === 20 ? "checked" : ""} /><b>${count}</b></label>`).join("")}</div>
          <div class="gx-segment" role="radiogroup" aria-label="Difficulty"><span>Difficulty</span>${[["mixed", "Mixed"], ["easy", "Easy"], ["medium", "Medium"], ["hard", "Hard"]].map(([value, label], index) => `<label><input type="radio" name="difficulty" value="${value}" ${index === 0 ? "checked" : ""} /><b>${label}</b></label>`).join("")}</div>
          <p class="gx-summary"><span class="gx-pill" data-practice-profile-section style="${gxToneStyle(selected.section)}">${escapeHtml(selected.label)}</span> <span><b data-practice-count>20</b> questions · <b data-practice-difficulty>Mixed</b></span></p>
          <p class="gx-muted">Press CHECK after each answer to see if you got it right, with the explanation.</p>
          <button class="gx-btn is-primary" data-action="custom-practice-submit" type="button" ${app.busyAction === "start" ? "disabled" : ""}>${app.busyAction === "start" ? "STARTING…" : "START PRACTICE"}</button>
        </section>
      </form>`;
  }

  function mistakesTabContent() {
    const completed = completedAttempts();
    const withMistakes = completed.map((attempt) => ({ attempt, mistakes: wrongAnswers(attempt) })).filter((item) => item.mistakes.length);
    if (!withMistakes.length) return gxEmpty("No mistakes yet", completed.length ? "Your finished runs have no wrong answers." : "Finish a mock or practice set and your wrong answers will show up here.");
    return `
      <section class="gx-card">
        <div class="gx-card-head"><h2>Runs with mistakes</h2><span class="gx-muted">${withMistakes.reduce((sum, item) => sum + item.mistakes.length, 0)} questions to review</span></div>
        <div class="gx-list">
          ${withMistakes.map(({ attempt, mistakes }) => `<div class="gx-listrow">
            <span><b>${escapeHtml(examTitle(attempt))}</b><small>${attempt.mode === "practice" ? "Practice" : "Mock exam"} · ${formatDate(attempt.submitted_at || attempt.started_at)} · ${Math.round(resultPercent(attempt))}%</small></span>
            <strong class="is-warn">${mistakes.length} wrong</strong>
            <button class="gx-btn" data-review-mistakes="${attempt.id}" type="button">Review</button>
          </div>`).join("")}
        </div>
      </section>`;
  }

  function flaggedTabContent() {
    const flagged = app.attempts.flatMap((attempt) => Object.values(attempt.answers).filter((answer) => answer.flagged).map((answer) => ({ attempt, answer })));
    if (!flagged.length) return gxEmpty("No flagged questions", "Press Flag (or F) during an exam and the question will be saved here.");
    const grouped = practiceCategoriesForDisplay().map((category) => ({ category, rows: flagged.filter((item) => item.answer.section === category.section) })).filter((group) => group.rows.length);
    return `
      <section class="gx-card">
        <div class="gx-card-head"><h2>Flagged questions</h2><span class="gx-muted">${flagged.length} saved</span></div>
        ${grouped.map(({ category, rows }) => `
          <h3 class="gx-grouphead" style="${gxToneStyle(category.section)}">${escapeHtml(category.label)} <small>${rows.length}</small></h3>
          <div class="gx-list">${rows.map(({ attempt, answer }) => {
            const state = answer.selected_choice ? answer.selected_choice === answer.correct_choice ? "Correct" : "Wrong" : "Not answered";
            return `<div class="gx-listrow">
              <span><b>Question ${answer.display_number} · ${escapeHtml(answer.subtopic || "Review item")}</b><small>${escapeHtml(examTitle(attempt))} · ${formatDate(attempt.started_at)}</small></span>
              <strong class="${state === "Correct" ? "is-good" : state === "Wrong" ? "is-warn" : ""}">${state}</strong>
              <button class="gx-btn" data-open-review="${attempt.id}" data-review-question="${answer.question_id}" type="button">Review</button>
            </div>`;
          }).join("")}</div>`).join("")}
      </section>`;
  }

  function progressTrendSvg(attempts) {
    const rows = attempts.slice().sort((a, b) => new Date(a.started_at) - new Date(b.started_at)).slice(-12);
    const points = rows.map((attempt, index) => {
      const x = rows.length === 1 ? 300 : 24 + (index * 552) / (rows.length - 1);
      const y = 176 - (Math.max(0, Math.min(100, resultPercent(attempt))) * 1.42);
      return { x, y, score: Math.round(resultPercent(attempt)) };
    });
    const polyline = points.map((point) => `${point.x},${point.y}`).join(" ");
    return `<div class="trend-chart"><svg viewBox="0 0 600 210" role="img" aria-label="${rows.length ? "Completed-attempt score trend" : "No completed attempts yet"}"><defs><linearGradient id="trend-fill" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#24e8ff" stop-opacity=".34"/><stop offset="1" stop-color="#24e8ff" stop-opacity="0"/></linearGradient></defs><g class="trend-grid"><path d="M24 34H576M24 105H576M24 176H576"/><text x="2" y="39">100</text><text x="8" y="110">50</text><text x="14" y="181">0</text></g>${points.length > 1 ? `<path class="trend-area" d="M${points[0].x} 176 L${polyline.replaceAll(" ", " L")} L${points[points.length - 1].x} 176Z"/><polyline class="trend-line" points="${polyline}"/>` : ""}${points.map((point) => `<g class="trend-point"><circle cx="${point.x}" cy="${point.y}" r="5"/><text x="${point.x}" y="${point.y - 12}">${point.score}%</text></g>`).join("")}${rows.length ? "" : `<text class="trend-empty" x="300" y="108">NO ATTEMPTS YET</text>`}</svg></div>`;
  }

  function emptyInline(title, body) {
    return `<div class="empty-inline"><strong>${escapeHtml(title)}</strong><span>${escapeHtml(body)}</span></div>`;
  }

  function cockpitFrame(content, className = "") {
    return `<div class="cockpit-viewport ${escapeAttr(className)}"><div class="cockpit-frame">${content}</div></div>`;
  }

  function mobileBottomNav(active) {
    const items = [
      ["dashboard", "Home", "dashboard", "home"],
      ["setup", "Mock Exam", "setup-page", "play"],
      ["practice", "Practice", "practice-page", "brain"],
      ["recent", "Progress", "recent-page", "stats"]
    ];
    const route = active === "results" || active === "review" ? "recent" : active;
    return `<nav class="mobile-bottom-nav" aria-label="Mobile navigation">${items.map(([key, label, action, glyph]) => `<button class="${route === key ? "active" : ""}" data-action="${action}" type="button">${icon(glyph)}<span>${label}</span></button>`).join("")}</nav>`;
  }

  function sideNavItem(route, label, iconName, active) {
    const action = route === "dashboard" ? "dashboard" : `${route}-page`;
    return `<button class="${active === route ? "active" : ""}" data-action="${action}" type="button">${icon(iconName)} ${escapeHtml(label)}</button>`;
  }

  function avatar(profile, size = "") {
    const label = initials(profile?.name || profile?.email || "Reviewer");
    const preset = avatarOption(profile?.avatar_preset);
    if (preset) return `<span class="avatar ${size} tone-account has-preset" aria-label="${escapeAttr(`${preset.name} avatar`)}"><span class="avatar-sprite" style="--avatar-x:${preset.x}%;--avatar-y:${preset.y}%" aria-hidden="true"></span></span>`;
    return `<span class="avatar ${size} tone-account" aria-label="Initials ${escapeAttr(label)}">${escapeHtml(label)}</span>`;
  }

  function avatarOption(value) {
    const index = Number(value || 0) - 1;
    const option = AVATAR_OPTIONS[index];
    return option ? {
      id: index + 1,
      name: option.replace(/\b\w/g, (letter) => letter.toUpperCase()),
      column: index % 5,
      row: Math.floor(index / 5),
      x: AVATAR_SPRITE_COLUMNS[index % 5],
      y: AVATAR_SPRITE_ROWS[Math.floor(index / 5)]
    } : null;
  }

  function displayName(profile) {
    return String(profile?.nickname || profile?.name || "Account").trim() || "Account";
  }

  function profileModal() {
    if (app.modal !== "profile" && !(app.modal === "password" && app.modalReturn === "profile")) return "";
    const profile = app.profile;
    return `
      <div class="gx-backdrop is-drawer">
        <section class="gx-modal is-drawer" role="dialog" aria-modal="true" aria-labelledby="account-settings-title" tabindex="-1">
          <button class="gx-icon-btn is-bare gx-modal-close" data-action="close-modal" type="button" aria-label="Close">${gxIcon("x")}</button>
          <h2 id="account-settings-title">Account</h2>
          <form class="gx-form" data-form="profile">
            <div class="gx-profile-head"><span class="gx-profile-preview">${gxAvatar("is-md")}</span><div><strong>${escapeHtml(displayName(profile))}</strong><small>${escapeHtml(profile.email)}</small></div></div>
            <label class="gx-field">Nickname<input name="nickname" value="${escapeAttr(profile.nickname || firstName(profile.name))}" maxlength="24" placeholder="What should we call you?" /></label>
            <label class="gx-field">Full name<input name="name" value="${escapeAttr(profile.name)}" required /></label>
            <label class="gx-field">Email <small>(used to sign in)</small><input name="email" value="${escapeAttr(profile.email)}" disabled /></label>
            ${app.session?.user?.app_metadata?.providers?.includes("email") === false ? "" : `<button class="gx-btn" data-action="open-password" type="button">Change password</button>`}
            <div class="gx-audio-settings">${audioSettingsBlock()}</div>
            <a class="gx-link" href="privacy.html">Privacy</a>
            <div class="gx-modal-actions">
              <button class="gx-btn is-quiet" data-action="signout" type="button">Log out</button>
              <button class="gx-btn is-primary" data-action="profile-submit" type="button" ${app.busyAction === "profile" ? "disabled" : ""}>${app.busyAction === "profile" ? "SAVING…" : "SAVE CHANGES"}</button>
            </div>
            <button class="gx-btn" data-action="download-data" type="button" ${app.busyAction === "download-data" ? "disabled" : ""}>${app.busyAction === "download-data" ? "GATHERING…" : "Download my data"}</button>
            <button class="gx-btn is-danger-link" data-action="delete-profile" type="button">Delete account</button>
          </form>
        </section>
      </div>`;
  }

  function passwordModal() {
    if (app.modal !== "password") return "";
    const field = (name, label, autocomplete) => `<label class="gx-field">${label}<span class="gx-pass"><input name="${name}" type="password" minlength="8" autocomplete="${autocomplete}" required /><button class="password-toggle gx-icon-btn is-bare" data-action="toggle-password" type="button" aria-label="Show password"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true"><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/></svg></button></span></label>`;
    return `
      <div class="gx-backdrop">
        <section class="gx-modal" role="dialog" aria-modal="true" aria-labelledby="password-title" tabindex="-1">
          <button class="gx-icon-btn is-bare gx-modal-close" data-action="close-modal" type="button" aria-label="Close">${gxIcon("x")}</button>
          <h2 id="password-title">${app.passwordRecovery ? "Set a New Password" : "Change Password"}</h2>
          <p>${app.passwordRecovery ? "You opened a password reset link. Choose a new password for this account." : "Use your current password to confirm this change."}</p>
          ${app.dialogError ? `<p class="gx-error" role="alert">${escapeHtml(app.dialogError)}</p>` : ""}
          <form class="gx-form" data-form="change-password">
            ${app.passwordRecovery ? "" : field("currentPassword", "Current password", "current-password")}
            ${field("newPassword", "New password", "new-password")}
            ${field("confirmNewPassword", "Confirm new password", "new-password")}
            <div class="gx-modal-actions"><button class="gx-btn is-quiet" data-action="close-modal" type="button">Cancel</button><button class="gx-btn is-primary" data-action="password-submit" type="button" ${app.busyAction === "password" ? "disabled" : ""}>${app.busyAction === "password" ? "UPDATING…" : "UPDATE PASSWORD"}</button></div>
          </form>
        </section>
      </div>`;
  }

  // Sound effects plus the exam effects level; background music was retired (2026-11-22).
  function audioSettingsBlock() {
    return `<section class="gx-audio">
      <div class="gx-card-head"><strong>Sound and effects</strong></div>
      ${gxSoundControls()}
    </section>`;
  }

  function gxSoundControls() {
    const level = app.audio.effects;
    return `<button class="gx-sfx ${app.audio.sfx ? "is-on" : ""}" data-action="toggle-sfx" type="button" aria-pressed="${app.audio.sfx ? "true" : "false"}"><span>Sound effects<small>Taps, answers and celebrations</small></span><b>${app.audio.sfx ? "On" : "Off"}</b></button>
      <label class="gx-range">Effects volume<input data-audio-volume="sfxVolume" type="range" min="0" max="1" step="0.05" value="${escapeAttr(app.audio.sfxVolume)}" /></label>
      <div class="gx-fx-level"><span>Exam effects</span>
        <div class="gx-filters" role="group" aria-label="Exam effects">${GX_FX_LEVELS.map(([key, label]) => `<button class="${level === key ? "is-active" : ""}" data-fx-level="${key}" type="button" aria-pressed="${level === key ? "true" : "false"}">${label}</button>`).join("")}</div>
        <small>${GX_FX_HINTS[level]}</small>
      </div>`;
  }

  function pauseModal(attempt) {
    if (attempt.status !== "paused") return "";
    return `
      <div class="gx-backdrop static-backdrop" data-static-backdrop="true">
        <section class="gx-modal" role="dialog" aria-modal="true" aria-labelledby="pause-title" tabindex="-1">
          <span class="gx-modal-badge">${gxIcon("pause", 30)}</span>
          <h2 id="pause-title">Exam paused</h2>
          <p>Your progress is saved and the clock is stopped.</p>
          <div class="gx-modal-stats">
            <div><strong>${formatDuration(timeRemaining(attempt))}</strong><span>time left</span></div>
            <div><strong>${attempt.current_question_index + 1}</strong><span>current question</span></div>
            <div><strong>${answeredCount(attempt)}</strong><span>answered</span></div>
          </div>
          <div class="gx-modal-actions">
            <button class="gx-btn" data-action="save-exit" type="button">SAVE AND EXIT</button>
            <button class="gx-btn is-primary" data-action="resume-paused" type="button">RESUME</button>
          </div>
        </section>
      </div>
    `;
  }

  function submitModal(attempt) {
    if (app.modal !== "submit") return "";
    const unanswered = unansweredCount(attempt);
    const skipped = skippedCount(attempt);
    const flagged = flaggedCount(attempt);
    const practice = attempt.mode === "practice";
    return `
      <div class="gx-backdrop">
        <section class="gx-modal" role="dialog" aria-modal="true" aria-labelledby="submit-title" tabindex="-1">
          <h2 id="submit-title">${practice ? "Finish practice?" : "Submit your exam?"}</h2>
          <p>${unanswered ? `You still have <strong>${unanswered}</strong> unanswered question${unanswered === 1 ? "" : "s"}. ` : "Every question has an answer. "}You can't change answers after submitting.</p>
          <div class="gx-modal-stats">
            <div class="is-good"><strong>${answeredCount(attempt)}</strong><span>answered</span></div>
            <div class="${unanswered ? "is-warn" : ""}"><strong>${unanswered}</strong><span>unanswered${skipped ? `, including ${skipped} skipped` : ""}</span></div>
            <div class="${flagged ? "is-warn" : ""}"><strong>${flagged}</strong><span>flagged</span></div>
          </div>
          <div class="gx-modal-actions is-wrap">
            ${unanswered ? `<button class="gx-btn" data-action="review-unanswered" type="button">Go to unanswered</button>` : ""}
            ${flagged ? `<button class="gx-btn" data-action="review-flagged" type="button">Go to flagged</button>` : ""}
            <button class="gx-btn is-quiet" data-action="close-modal" type="button">Keep answering</button>
            <button class="gx-btn is-primary" data-action="confirm-submit" type="button">${practice ? "FINISH" : "SUBMIT EXAM"}</button>
          </div>
        </section>
      </div>
    `;
  }

  function chartModal(attempt, answer) {
    if (app.modal !== "chart" || !answer?.stimulus) return "";
    return `
      <div class="gx-backdrop">
        <section class="gx-modal is-wide" role="dialog" aria-modal="true" aria-label="Expanded shared data" tabindex="-1">
          <button class="gx-icon-btn is-bare gx-modal-close" data-action="close-modal" type="button" aria-label="Close">${gxIcon("x")}</button>
          ${gxStimulus(attempt, answer, linkedStimulusAnswers(attempt, answer))}
        </section>
      </div>
    `;
  }

  function timeoutModal(attempt) {
    if (app.modal !== "timeout") return "";
    return `
      <div class="gx-backdrop static-backdrop" data-static-backdrop="true">
        <section class="gx-modal" role="alertdialog" aria-modal="true" aria-labelledby="timeout-title" tabindex="-1">
          <span class="gx-modal-badge is-warn">${gxIcon("clock", 30)}</span>
          <h2 id="timeout-title">Time's up!</h2>
          <p>Your answers are being submitted automatically. Please keep this page open for a moment.</p>
          <div class="gx-loader" role="progressbar" aria-label="Submitting"><i></i></div>
          <p class="gx-note">${answeredCount(attempt)} of ${attempt.total_questions} answered</p>
        </section>
      </div>
    `;
  }

  function confirmationModal() {
    if (app.modal !== "delete-account" && app.modal !== "delete-attempt") return "";
    const deletingAccount = app.modal === "delete-account";
    const attempt = deletingAccount ? null : getAttempt(app.dialogTarget);
    const target = deletingAccount ? app.profile?.name || "this account" : examTitle(attempt || {});
    return `
      <div class="gx-backdrop">
        <section class="gx-modal" role="alertdialog" aria-modal="true" aria-labelledby="confirm-title" tabindex="-1">
          <span class="gx-modal-badge is-danger">${gxIcon("x", 30)}</span>
          <h2 id="confirm-title">${deletingAccount ? (isGuest() ? "Delete your guest data?" : "Delete your account?") : "Delete this run?"}</h2>
          <p><strong>${escapeHtml(target)}</strong> ${deletingAccount ? "and every saved run, answer and result" : "and its answers"} will be permanently removed. This can't be undone.${deletingAccount ? " Challenges you hosted stay for the friends who joined them, without you." : ""}</p>
          ${deletingAccount ? `<label class="gx-field"><span>Type <b>DELETE</b> to confirm</span><input data-delete-confirm name="deleteConfirmation" autocomplete="off" spellcheck="false" placeholder="DELETE" /></label>` : ""}
          <div class="gx-modal-actions"><button class="gx-btn is-quiet" data-action="close-modal" type="button">Cancel</button><button class="gx-btn is-danger" data-action="${deletingAccount ? "confirm-delete-account" : "confirm-delete-attempt"}" type="button" ${deletingAccount ? "disabled" : ""}>${deletingAccount ? (app.busyAction === "delete-account" ? "DELETING…" : isGuest() ? "DELETE MY DATA" : "DELETE ACCOUNT") : "DELETE RUN"}</button></div>
        </section>
      </div>`;
  }

  function updatesPopover() {
    if (app.modal !== "updates") return "";
    return `
      <div class="updates-popover">
        <strong>App Updates</strong>
        ${app.updates.length ? app.updates.map((update) => `<p>${escapeHtml(update.title)}<small>${escapeHtml(update.body || "")}</small></p>`).join("") : `<p>No active updates yet.<small>This area is reserved for future deployed-app announcements.</small></p>`}
      </div>
    `;
  }

  function overflowMenu(attempt) {
    return `<div class="gx-menu" role="menu">
      <button role="menuitem" data-attempt-review="${attempt.id}" type="button">Review answers</button>
      <button role="menuitem" data-attempt-retake="${attempt.id}" type="button">Set up a retake</button>
      <button role="menuitem" class="is-danger" data-attempt-delete="${attempt.id}" type="button">Delete run</button>
    </div>`;
  }

  function categoryPercent(stats, section) {
    if (stats) return Math.round(stats.percent);
    return 0;
  }

  function practiceCategoriesForDisplay() {
    const order = ["General Information", "Verbal Ability", "Numerical Ability", "Analytical Ability"];
    return order.map((section) => PRACTICE_CATEGORIES.find((category) => category.section === section)).filter(Boolean);
  }

  function dashboardCategoryCard(category, stats) {
    const percent = categoryPercent(stats, category.section);
    return `
      <button class="dashboard-category ${category.tone}" data-practice-category="${escapeAttr(category.section)}" type="button">
        <span class="category-symbol">${categorySymbol(category.section)}</span>
        <strong>${escapeHtml(category.label)}</strong>
        <div class="progress-line"><i style="width:${percent}%"></i></div>
        <small>${percent}%</small>
        <em>Practice ${icon("arrow")}</em>
      </button>
    `;
  }

  function progressBarRow(category, percent) {
    return `
      <div class="performance-row ${category.tone}">
        <span>${localIcon(sectionIconName(category.section))}<b>${escapeHtml(category.label)}</b></span>
        <i><b style="width:${percent}%"></b></i>
        <strong>${percent}%</strong>
        <em>${percent ? "Recorded accuracy" : "No result yet"}</em>
      </div>
    `;
  }

  function renderQuestionPrompt(answer) {
    const prompt = String(answer?.prompt || "");
    const organization = /paragraph organization|pag-aayos ng talata|ayos ng talata/i.test(`${answer?.csc_skill || ""} ${answer?.subtopic || ""}`);
    if (!organization) return `<p class="prompt">${escapeHtml(prompt)}</p>`;
    const patterns = [/(?:^|\s)(IV|VI|V|III|II|I)\.\s+/g, /(?:^|\s)\((\d+)\)\s+/g];
    for (const pattern of patterns) {
      const markers = [...prompt.matchAll(pattern)];
      if (markers.length < 3) continue;
      const instruction = prompt.slice(0, markers[0].index).trim();
      const statements = markers.map((marker, index) => ({
        label: pattern === patterns[1] ? `(${marker[1]})` : `${marker[1]}.`,
        text: prompt.slice(marker.index + marker[0].length, markers[index + 1]?.index ?? prompt.length).trim()
      }));
      return `<div class="prompt ordering-prompt"><p>${escapeHtml(instruction)}</p><ol>${statements.map((statement) => `<li><b>${escapeHtml(statement.label)}</b><span>${escapeHtml(statement.text)}</span></li>`).join("")}</ol></div>`;
    }
    return `<p class="prompt">${escapeHtml(prompt)}</p>`;
  }

  function setupFact(iconName, tone, label, value) {
    return `<div class="instrument-cell ${escapeAttr(tone)}"><span class="instrument-icon">${localIcon(iconName)}</span><strong>${escapeHtml(value)}</strong><span>${escapeHtml(label)}</span></div>`;
  }

  function telemetryMetric(iconName, label, value) {
    return `<metric><span class="telemetry-icon">${localIcon(iconName)}</span><span>${escapeHtml(label)}</span><strong>${escapeHtml(value)}</strong></metric>`;
  }

  function sectionIconName(section) {
    return {
      "Verbal Ability": "book-open-text",
      "Numerical Ability": "calculator",
      "Analytical Ability": "brain-circuit",
      "General Information": "notebook-tabs"
    }[section] || "target";
  }

  function quickPracticeModule(category, stats) {
    return `<button class="quick-practice-module ${category.tone}" data-practice-category="${escapeAttr(category.section)}" type="button"><span class="section-hud-icon">${localIcon(sectionIconName(category.section))}</span><span><strong>${escapeHtml(category.label)}</strong><small>20-item mixed drill${stats ? ` / ${Math.round(stats.percent)}% average` : ""}</small></span><b>Start ${icon("arrow")}</b></button>`;
  }

  function dashboardRecentTable(attempts, fallbackAttempt) {
    const rows = attempts.length ? attempts : (fallbackAttempt ? [fallbackAttempt] : []);
    if (!rows.length) return `<p class="empty-note">No attempts yet. Start a full mock exam to build your history.</p>`;
    return `
      <div class="dashboard-attempt-list">
        ${rows.map((attempt) => `
          <button class="dashboard-attempt-row" data-attempt-open="${attempt.id}" type="button">
            <span><strong>${escapeHtml(examTitle(attempt))}</strong><small>${attempt.mode === "practice" ? "Practice" : "Mock Exam"} / ${formatDate(attempt.submitted_at || attempt.started_at)}</small></span>
            <em>${attempt.status === "submitted" || attempt.status === "timed_out" ? `${Math.round(resultPercent(attempt))}%` : statusLabel(attempt.status)}</em>
            <b>${answeredCount(attempt)}/${attempt.total_questions}</b>
            ${icon("arrow")}
          </button>
        `).join("")}
      </div>
    `;
  }

  function emptyState(title, body, action, label, secondaryAction = "", secondaryLabel = "") {
    return `
      <div class="empty-state">
        <span class="card-icon document-icon">${icon("review")}</span>
        <strong>${escapeHtml(title)}</strong>
        <p>${escapeHtml(body)}</p>
        ${action ? `<div class="empty-state-actions"><button class="btn primary" data-action="${escapeAttr(action)}" type="button">${label ? escapeHtml(label) : "Continue"}</button>${secondaryAction ? `<button class="btn secondary" data-action="${escapeAttr(secondaryAction)}" type="button">${escapeHtml(secondaryLabel || "Continue")}</button>` : ""}</div>` : ""}
      </div>
    `;
  }

  function categorySymbol(section) {
    return {
      "Verbal Ability": "Aa",
      "Numerical Ability": "123",
      "Analytical Ability": "<>",
      "General Information": "i"
    }[section] || ".";
  }

  function categoryMiniCard(category, stats) {
    const value = stats ? `${Math.round(stats.percent)}%` : "--";
    return `
      <button class="category-mini ${category.tone}" data-practice-category="${escapeAttr(category.section)}" type="button">
        <strong>${escapeHtml(category.label)}</strong>
        <span>${category.poolSize} questions</span>
        <small>${value} avg</small>
      </button>
    `;
  }

  function categoryPracticeCard(category, stats) {
    return `
      <section class="category-card ${category.tone}">
        <div class="category-icon">${icon(category.tone)}</div>
        <h2>${escapeHtml(category.label)}</h2>
        <p>${escapeHtml(category.description)}</p>
        <div class="category-meta">
          <span>${category.poolSize} questions</span>
          <span>${stats ? `${Math.round(stats.percent)}% avg` : "No score yet"}</span>
          <span>${stats ? `Last: ${formatDate(stats.last)}` : "Not practiced"}</span>
        </div>
        <button class="btn primary" data-practice-category="${escapeAttr(category.section)}" type="button">Start Practice</button>
      </section>
    `;
  }

  function attemptList(attempts) {
    return `<div class="attempt-list">${attempts.map((attempt) => `
      <button class="attempt-row" data-attempt-open="${attempt.id}" type="button">
        <strong>${escapeHtml(examTitle(attempt))}</strong>
        <span>${statusLabel(attempt.status)} / ${formatDuration(attempt.elapsed_seconds)}</span>
        <small>${attempt.status === "submitted" || attempt.status === "timed_out" ? `${Math.round(resultPercent(attempt))}%` : `${answeredCount(attempt)}/${attempt.total_questions} answered`}</small>
      </button>
    `).join("") || `<p class="empty-note">No attempts yet.</p>`}</div>`;
  }

  function toggleControl(name, label, checked, disabled = false) {
    return `
      <label class="toggle-row ${disabled ? "disabled" : ""}">${escapeHtml(label)}
        <input type="checkbox" name="${escapeAttr(name)}" ${checked ? "checked" : ""} ${disabled ? "disabled" : ""}>
        <span></span>
      </label>
    `;
  }

  function groupNavigator(attempt) {
    const answers = Object.values(attempt.answers).sort(byPosition);
    if (attempt.mode === "practice") {
      return `
        <details class="question-group" open>
          <summary><span><strong>${escapeHtml(attempt.practice_category || "Practice")}</strong><small>Questions 1-${attempt.total_questions}</small></span><em>${answeredCount(attempt)}/${attempt.total_questions} answered</em><b class="group-chevron">${icon("chev")}</b></summary>
          <div class="chip-grid">${answers.map((answer) => navChip(answer, attempt)).join("")}</div>
        </details>
      `;
    }

    return navGroupsForAttempt(attempt).map((group) => {
      const groupAnswers = answers.filter((answer) => answer.display_number >= group.start && answer.display_number <= group.end);
      const hasCurrent = groupAnswers.some((answer) => answer.position === attempt.current_question_index);
      const answered = groupAnswers.filter((answer) => answer.selected_choice).length;
      const skipped = groupAnswers.filter((answer) => answer.skipped && !answer.selected_choice).length;
      const flagged = groupAnswers.filter((answer) => answer.flagged).length;
      const expandedFull = app.expandedNavGroups.has(group.section);
      const previewAnswers = expandedFull ? groupAnswers : navPreviewAnswers(groupAnswers, attempt.current_question_index);
      const stimulusBody = renderStimulusNavigator(group, groupAnswers, attempt, expandedFull);
      return `
        <details class="question-group ${group.tone}" data-nav-section="${escapeAttr(group.section)}" ${navGroupOpen(group, hasCurrent) ? "open" : ""}>
          <summary>
            <span><strong>${escapeHtml(group.section)}</strong><small>Questions ${group.range}</small></span>
            <em>${answered}/${groupAnswers.length} answered</em>
            <b class="group-chevron">${icon("chev")}</b>
          </summary>
          ${stimulusBody || `
            <div class="group-counts">
              <span>${answered} answered</span>
              <span>${groupAnswers.length - answered} unanswered</span>
              <span>${skipped} skipped</span>
              <span>${flagged} flagged</span>
            </div>
            <div class="chip-grid">
              ${previewAnswers.map((answer) => navChip(answer, attempt)).join("")}
              ${!expandedFull && groupAnswers.length > previewAnswers.length ? `<button class="question-chip more-chip" data-action="toggle-nav-full" data-nav-group="${escapeAttr(group.section)}" type="button">More</button>` : ""}
              ${expandedFull && groupAnswers.length > 10 ? `<button class="question-chip more-chip" data-action="toggle-nav-full" data-nav-group="${escapeAttr(group.section)}" type="button">Less</button>` : ""}
            </div>
          `}
        </details>
      `;
    }).join("");
  }

  function navGroupsForAttempt(attempt) {
    return SECTION_GROUPS;
  }

  function navGroupOpen(group, hasCurrent) {
    if (app.fixtureState === "exam") {
      return group.section === "General Information"
        || app.openNavGroups.has(group.section)
        || app.expandedNavGroups.has(group.section);
    }
    if (app.fixtureState === "graph") return group.section === "Numerical Ability";
    return hasCurrent || app.openNavGroups.has(group.section);
  }

  function renderStimulusNavigator(group, groupAnswers, attempt, expandedFull = false) {
    if (app.fixtureMode && app.fixtureState === "graph" && group.section === "Numerical Ability") {
      const setA = groupAnswers.filter((answer) => answer.display_number >= 81 && answer.display_number <= 85);
      const setB = groupAnswers.filter((answer) => answer.display_number >= 86 && answer.display_number <= 90);
      const setC = groupAnswers.filter((answer) => answer.display_number >= 91 && answer.display_number <= 100);
      return `
        <div class="stimulus-nav">
          <details class="stimulus-set" open>
            <summary class="stimulus-set-head"><strong>Chart Set A</strong><span>Questions 81-85</span><em>3/5 answered</em><b class="group-chevron">${icon("chev")}</b></summary>
            <div class="chip-grid set-grid">${setA.map((answer) => navChip(answer, attempt)).join("")}</div>
          </details>
          <details class="stimulus-set">
            <summary class="stimulus-set-head"><strong>Numerical Set B</strong><span>Questions 86-90</span><em>2/5 answered</em><b class="group-chevron">${icon("chev")}</b></summary>
            <div class="chip-grid set-grid">${setB.map((answer) => navChip(answer, attempt)).join("")}</div>
          </details>
          <details class="stimulus-set">
            <summary class="stimulus-set-head"><strong>Numerical Set C</strong><span>Questions 91-100</span><em>7/10 answered</em><b class="group-chevron">${icon("chev")}</b></summary>
            <div class="chip-grid set-grid">${setC.map((answer) => navChip(answer, attempt)).join("")}</div>
          </details>
        </div>
      `;
    }

    const stimulusGroups = new Map();
    for (const answer of groupAnswers) {
      const stimulusId = answer.stimulus?.id;
      if (!stimulusId) continue;
      if (!stimulusGroups.has(stimulusId)) stimulusGroups.set(stimulusId, []);
      stimulusGroups.get(stimulusId).push(answer);
    }
    const sharedStimulusIds = new Set(
      [...stimulusGroups.entries()].filter(([, items]) => items.length > 1).map(([stimulusId]) => stimulusId)
    );
    if (!sharedStimulusIds.size) return "";

    const blocks = [];
    const renderedStimuli = new Set();
    let individualItems = [];
    const flushIndividualItems = () => {
      if (!individualItems.length) return;
      blocks.push({ type: "individual", items: individualItems });
      individualItems = [];
    };
    for (const answer of groupAnswers) {
      const stimulusId = answer.stimulus?.id;
      if (!stimulusId || !sharedStimulusIds.has(stimulusId)) {
        individualItems.push(answer);
        continue;
      }
      flushIndividualItems();
      if (renderedStimuli.has(stimulusId)) continue;
      renderedStimuli.add(stimulusId);
      blocks.push({ type: "stimulus", items: stimulusGroups.get(stimulusId) });
    }
    flushIndividualItems();

    let stimulusIndex = 0;
    const labeledBlocks = blocks.map((block) => ({
      ...block,
      label: block.type === "individual"
        ? "Individual Items"
        : `${group.section === "Verbal Ability" ? "Reading Set" : "Data Set"} ${String.fromCharCode(65 + stimulusIndex++)}`
    }));
    const currentBlock = labeledBlocks.find((block) => block.items.some((item) => item.position === attempt.current_question_index)) || labeledBlocks[0];
    const visibleBlocks = expandedFull ? labeledBlocks : currentBlock ? [currentBlock] : [];
    return `
      <div class="stimulus-nav">
        ${visibleBlocks.map((block) => {
          const items = expandedFull ? block.items : navPreviewAnswers(block.items, attempt.current_question_index);
          const fullItems = block.items;
          const answered = fullItems.filter((item) => item.selected_choice).length;
          const range = `Questions ${fullItems[0].display_number}-${fullItems[fullItems.length - 1].display_number}`;
          return `
            <section class="stimulus-set open ${block.type === "individual" ? "individual-question-set" : "shared-question-set"}">
              <div class="stimulus-set-head"><strong>${block.label}</strong><span>${range}</span><em>${answered}/${fullItems.length} answered</em></div>
              <div class="chip-grid set-grid">${items.map((answer) => navChip(answer, attempt)).join("")}</div>
            </section>
          `;
        }).join("")}
        ${groupAnswers.length > 10 ? `<button class="question-chip more-chip navigator-disclosure" data-action="toggle-nav-full" data-nav-group="${escapeAttr(group.section)}" type="button">${expandedFull ? "Less" : "More"}</button>` : ""}
      </div>
    `;
  }

  function navPreviewAnswers(groupAnswers, currentIndex) {
    if (groupAnswers.length <= 10) return groupAnswers;
    const currentPosition = groupAnswers.findIndex((answer) => answer.position === currentIndex);
    const blockStart = currentPosition >= 0 ? Math.floor(currentPosition / 10) * 10 : 0;
    return groupAnswers.slice(blockStart, blockStart + 10);
  }

  function navChip(answer, attempt) {
    return `<button class="question-chip ${answerStatus(answer)} ${answer.flagged ? "flagged" : ""} ${answer.position === attempt.current_question_index ? "current" : ""}" data-goto="${answer.position}" type="button">${answer.display_number}</button>`;
  }

  function renderStimulusPanel(attempt, answer, linked, reviewMode = false) {
    const stimulus = answer.stimulus;
    if (!stimulus) return "";
    const presentation = stimulusPresentation(stimulus);
    const tableData = stimulusTableData(stimulus);
    const groupedChart = presentation.visual === "grouped-bars" ? renderGroupedBarChart(stimulus) : "";
    const seriesChart = ["bars", "line"].includes(presentation.visual) ? renderTabularSeriesChart(stimulus, presentation.visual) : "";
    const description = stimulus.description || stimulus.altText || stimulus.alt || "";
    const passage = presentation.visual === "passage"
      ? `<article class="passage-copy" aria-label="Passage text">${String(description).split(/\n{2,}/).map((paragraph) => `<p>${escapeHtml(paragraph)}</p>`).join("")}</article>`
      : "";
    const directTable = presentation.visual === "table" ? renderStimulusDataTable(tableData) : "";
    const exactValues = !["table", "passage"].includes(presentation.visual) ? renderExactValues(tableData) : "";
    return `
      <section class="stimulus-panel ${presentation.className}" data-stimulus-kind="${presentation.visual}">
        <header class="stimulus-head">
          <div>
            <span>${escapeHtml(stimulus.label || linked.label)}</span>
            <h2>${escapeHtml(stimulus.title || "Shared data set")}</h2>
            ${presentation.visual === "passage" ? "" : `<p>${escapeHtml(description)}</p>`}
          </div>
          ${reviewMode ? "" : `<button class="btn tiny" data-action="open-chart" type="button" aria-label="Open ${presentation.noun} in a larger view">${icon("open")} ${presentation.openLabel}</button>`}
        </header>
        <div class="stimulus-content">
          ${passage || groupedChart || seriesChart || directTable || `<p class="stimulus-fallback">${escapeHtml(description)}</p>`}
          ${exactValues}
        </div>
        <footer class="linked-items">
          <strong>${escapeHtml(linked.label)}</strong>
          <div>${linked.items.map((item) => `<button class="${item.position === attempt.current_question_index ? "active" : ""}" data-goto="${item.position}" type="button">${item.display_number}</button>`).join("")}</div>
          <p>These questions use the same ${presentation.noun}.</p>
        </footer>
      </section>
    `;
  }

  function stimulusPresentation(stimulus) {
    const kind = String(stimulus?.kind || "").toLowerCase();
    const chartType = String(stimulus?.chartType || "").toLowerCase();
    if (kind === "passage" || kind === "reading") return { visual: "passage", noun: "passage", openLabel: "Open Passage", className: "passage-stimulus" };
    if (chartType === "line" || kind === "line-table") return { visual: "line", noun: "graph", openLabel: "Open Graph", className: "line-stimulus" };
    if (chartType === "grouped-bars" || chartType === "bar") return { visual: "grouped-bars", noun: "chart", openLabel: "Open Chart", className: "grouped-stimulus" };
    if (kind === "bar-table") return { visual: "bars", noun: "chart", openLabel: "Open Chart", className: "bar-stimulus" };
    if (kind === "pie-table") return { visual: "pie", noun: "chart", openLabel: "Open Chart", className: "pie-stimulus" };
    if (toArray(stimulus?.headers).length && toArray(stimulus?.rows).length) return { visual: "table", noun: "table", openLabel: "Open Table", className: "table-stimulus" };
    return { visual: "reference", noun: "reference", openLabel: "Open Reference", className: "reference-stimulus" };
  }

  function stimulusTableData(stimulus) {
    const headers = toArray(stimulus.headers);
    const rows = toArray(stimulus.rows);
    if (headers.length && rows.some((row) => toArray(row).length > 1)) return { headers, rows };
    const series = toArray(stimulus.series);
    if (!rows.length || !series.length) return { headers: [], rows: [] };
    return {
      headers: [stimulus.xLabel || "Category", ...series.map((entry) => entry.label)],
      rows: rows.map((row, index) => [row[0], ...series.map((entry) => toArray(entry.values)[index])])
    };
  }

  function renderStimulusDataTable(tableData) {
    if (!tableData.headers.length || !tableData.rows.length) return "";
    return `<div class="data-table-wrap" tabindex="0"><table><thead><tr>${tableData.headers.map((header) => `<th>${escapeHtml(header)}</th>`).join("")}</tr></thead><tbody>${tableData.rows.map((row) => `<tr>${row.map((cell) => `<td>${escapeHtml(cell)}</td>`).join("")}</tr>`).join("")}</tbody></table></div>`;
  }

  function renderExactValues(tableData) {
    const table = renderStimulusDataTable(tableData);
    return table ? `<details class="exact-values"><summary>Exact values</summary>${table}</details>` : "";
  }

  function stimulusSeries(stimulus) {
    const rows = toArray(stimulus.rows);
    const colors = ["#20d6d0", "#2f86ff", "#58d568", "#ffb020", "#a855f7"];
    const authored = toArray(stimulus.series).map((entry, index) => ({
      label: entry.label,
      color: entry.color || colors[index % colors.length],
      rawValues: toArray(entry.values),
      values: toArray(entry.values).map(Number)
    }));
    const headers = toArray(stimulus.headers);
    const derived = headers.slice(1).map((label, index) => ({
      label,
      color: colors[index % colors.length],
      rawValues: rows.map((row) => row[index + 1]),
      values: rows.map((row) => Number(row[index + 1]))
    }));
    const valid = (authored.length ? authored : derived).filter((entry) => entry.values.length === rows.length && entry.values.every(Number.isFinite));
    const legendLabels = toArray(stimulus.legend).map((entry) => String(entry).split(":").slice(1).join(":").trim().toLowerCase()).filter(Boolean);
    if (!legendLabels.length) return valid;
    const normalize = (value) => String(value).toLowerCase().replace(/\([^)]*\)/g, "").replace(/\b(line|bars?)\b/g, "").trim();
    const matched = valid.filter((entry) => legendLabels.some((label) => normalize(entry.label).includes(normalize(label)) || normalize(label).includes(normalize(entry.label))));
    return matched.length ? matched : valid;
  }

  function renderTabularSeriesChart(stimulus, visual) {
    const rows = toArray(stimulus.rows);
    const series = stimulusSeries(stimulus);
    if (!rows.length || !series.length) return "";
    if (visual === "line") return renderMultiLineChart(stimulus, series, rows);

    return `
      <div class="series-visual-grid bar-series-grid" role="group" aria-label="${escapeAttr(stimulus.altText || stimulus.alt || stimulus.title || "Data visualization")}">
        ${series.map((entry) => renderSeriesBars(entry, rows)).join("")}
      </div>
    `;
  }

  function renderSeriesBars(series, rows) {
    const max = Math.max(1, ...series.values.map((value) => Math.abs(value)));
    return `
      <section class="metric-series">
        <h3><i style="background:${escapeAttr(series.color)}"></i>${escapeHtml(series.label)}</h3>
        <div class="metric-bars">
          ${series.values.map((value, index) => `
            <div><span>${escapeHtml(rows[index][0])}</span><i><b style="width:${Math.max(4, Math.round((Math.abs(value) / max) * 100))}%;background:${escapeAttr(series.color)}"></b></i><strong>${escapeHtml(series.rawValues[index])}</strong></div>
          `).join("")}
        </div>
      </section>
    `;
  }

  function renderMultiLineChart(stimulus, series, rows) {
    const values = series.flatMap((entry) => entry.values);
    const rawMin = Math.min(...values);
    const rawMax = Math.max(...values);
    const span = Math.max(1, rawMax - rawMin);
    const roughStep = span / 5;
    const magnitude = 10 ** Math.floor(Math.log10(roughStep));
    const normalizedStep = roughStep / magnitude;
    const step = (normalizedStep <= 1 ? 1 : normalizedStep <= 2 ? 2 : normalizedStep <= 5 ? 5 : 10) * magnitude;
    const min = Math.floor((rawMin - step * 0.35) / step) * step;
    const max = Math.ceil((rawMax + step * 0.35) / step) * step;
    const ticks = Array.from({ length: Math.round((max - min) / step) + 1 }, (_, index) => max - index * step);
    const width = 620;
    const height = 330;
    const plot = { left: 66, right: 20, top: 30, bottom: 64 };
    const plotWidth = width - plot.left - plot.right;
    const plotHeight = height - plot.top - plot.bottom;
    const formatNumber = (value) => Number.isInteger(value) ? String(value) : value.toFixed(1).replace(/\.0$/, "");
    const xFor = (index) => rows.length === 1 ? plot.left + plotWidth / 2 : plot.left + (index * plotWidth) / (rows.length - 1);
    const yFor = (value) => plot.top + ((max - value) / Math.max(step, max - min)) * plotHeight;
    return `
      <div class="line-chart" role="group" aria-label="${escapeAttr(stimulus.altText || stimulus.alt || stimulus.title || "Line graph")}">
        <div class="chart-legend">${series.map((entry) => `<span><i style="background:${escapeAttr(entry.color)}"></i>${escapeHtml(entry.label)}</span>`).join("")}</div>
        <div class="line-chart-viewport" tabindex="0">
          <svg class="line-chart-svg" viewBox="0 0 ${width} ${height}" preserveAspectRatio="xMidYMid meet" role="img">
            <title>${escapeHtml(stimulus.title || "Line graph")}</title>
            <desc>${escapeHtml(stimulus.altText || stimulus.alt || "Values are labeled at every point.")}</desc>
            ${ticks.map((tick) => {
              const y = yFor(tick);
              return `<g class="chart-grid"><line x1="${plot.left}" y1="${y}" x2="${width - plot.right}" y2="${y}"></line><text x="${plot.left - 10}" y="${y + 4}" text-anchor="end">${formatNumber(tick)}</text></g>`;
            }).join("")}
            <text class="chart-axis-title chart-y-title" x="18" y="${plot.top + plotHeight / 2}" text-anchor="middle" transform="rotate(-90 18 ${plot.top + plotHeight / 2})">${escapeHtml(stimulusAxisLabel(stimulus, series))}</text>
            ${series.map((entry) => {
              const points = entry.values.map((value, index) => ({ x: xFor(index), y: yFor(value), value }));
              return `<g class="line-series-path" data-series="${escapeAttr(entry.label)}"><polyline points="${points.map((point) => `${point.x},${point.y}`).join(" ")}" stroke="${escapeAttr(entry.color)}"></polyline>${points.map((point, index) => `<circle cx="${point.x}" cy="${point.y}" r="4.5" fill="${escapeAttr(entry.color)}"><title>${escapeHtml(`${entry.label}, ${rows[index][0]}: ${formatNumber(point.value)}`)}</title></circle><text class="chart-value" x="${point.x}" y="${Math.max(plot.top + 12, point.y - 9)}" text-anchor="middle">${formatNumber(point.value)}</text>`).join("")}</g>`;
            }).join("")}
            ${rows.map((row, index) => `<text class="chart-category" x="${xFor(index)}" y="${plot.top + plotHeight + 28}" text-anchor="middle">${escapeHtml(row[0])}</text>`).join("")}
            <text class="chart-axis-title chart-x-title" x="${plot.left + plotWidth / 2}" y="${height - 8}" text-anchor="middle">${escapeHtml(stimulus.xLabel || "")}</text>
          </svg>
        </div>
      </div>
    `;
  }

  function stimulusAxisLabel(stimulus, series) {
    if (stimulus.yLabel) return stimulus.yLabel;
    const unit = String(stimulus.description || "").match(/\bunit:\s*([^.;]+)/i)?.[1]?.trim();
    if (unit) return unit;
    const units = series.map((entry) => String(entry.label || "").match(/\(([^)]+)\)/)?.[1]?.trim()).filter(Boolean);
    return units.length && units.every((entry) => entry === units[0]) ? units[0] : "Reported value";
  }

  function renderGroupedBarChart(stimulus) {
    const rows = toArray(stimulus.rows);
    const series = toArray(stimulus.series);
    if (!rows.length || !series.length) return "";
    const values = series.flatMap((entry) => toArray(entry.values).map(Number).filter(Number.isFinite));
    const rawMax = Math.max(1, ...values);
    const roughStep = rawMax / 6;
    const magnitude = 10 ** Math.floor(Math.log10(roughStep));
    const normalizedStep = roughStep / magnitude;
    const step = (normalizedStep <= 1 ? 1 : normalizedStep <= 2 ? 2 : normalizedStep <= 5 ? 5 : 10) * magnitude;
    const max = Math.ceil(rawMax / step) * step;
    const ticks = Array.from({ length: Math.round(max / step) + 1 }, (_, index) => index * step).reverse();
    const width = 560;
    const height = 330;
    const plot = { left: 58, right: 14, top: 24, bottom: 62 };
    const plotWidth = width - plot.left - plot.right;
    const plotHeight = height - plot.top - plot.bottom;
    const plotBottom = plot.top + plotHeight;
    const groupWidth = plotWidth / rows.length;
    const clusterWidth = Math.min(90, groupWidth * 0.76);
    const barGap = Math.min(6, clusterWidth * 0.06);
    const barWidth = Math.max(4, (clusterWidth - barGap * (series.length - 1)) / series.length);
    const formatNumber = (value) => Number.isInteger(value) ? String(value) : value.toFixed(1).replace(/\.0$/, "");
    return `
      <div class="grouped-chart" role="group" aria-label="${escapeAttr(stimulus.alt || stimulus.title || "Grouped bar chart")}">
        <div class="chart-legend">${series.map((entry) => `<span><i style="background:${escapeAttr(entry.color)}"></i>${escapeHtml(entry.label)}</span>`).join("")}</div>
        <div class="grouped-chart-viewport" tabindex="0">
          <svg class="grouped-chart-svg" viewBox="0 0 ${width} ${height}" preserveAspectRatio="xMidYMid meet" role="img"
            aria-label="${escapeAttr(stimulus.alt || stimulus.title || "Grouped bar chart")}" data-plot-top="${plot.top}" data-plot-bottom="${plotBottom}">
            <title>${escapeHtml(stimulus.title || "Grouped bar chart")}</title>
            <desc>${escapeHtml(stimulus.alt || "Grouped values are labeled above each bar.")}</desc>
            ${ticks.map((tick) => {
              const y = plot.top + plotHeight - (tick / max) * plotHeight;
              return `<g class="chart-grid${tick === 0 ? " baseline" : ""}" data-value="${tick}"><line x1="${plot.left}" y1="${y}" x2="${width - plot.right}" y2="${y}"></line><text x="${plot.left - 10}" y="${y + 4}" text-anchor="end">${formatNumber(tick)}</text></g>`;
            }).join("")}
            <text class="chart-axis-title chart-y-title" x="17" y="${plot.top + plotHeight / 2}" text-anchor="middle" transform="rotate(-90 17 ${plot.top + plotHeight / 2})">${escapeHtml(stimulus.yLabel || "")}</text>
            ${rows.map((row, rowIndex) => {
              const clusterX = plot.left + rowIndex * groupWidth + (groupWidth - clusterWidth) / 2;
              return `
                <g class="chart-group" data-row="${rowIndex}">
                  ${series.map((entry, seriesIndex) => {
                    const rawValue = Number(toArray(entry.values)[rowIndex]);
                    const value = Number.isFinite(rawValue) ? Math.max(0, rawValue) : 0;
                    const renderedHeight = value ? Math.max(2, (value / max) * plotHeight) : 0;
                    const x = clusterX + seriesIndex * (barWidth + barGap);
                    const y = plotBottom - renderedHeight;
                    return `<rect class="chart-bar" data-value="${value}" data-series="${escapeAttr(entry.label)}" x="${x}" y="${y}" width="${barWidth}" height="${renderedHeight}" rx="2" fill="${escapeAttr(entry.color)}"><title>${escapeHtml(`${entry.label}, ${row[0]}: ${formatNumber(value)}`)}</title></rect><text class="chart-value" x="${x + barWidth / 2}" y="${Math.max(plot.top + 11, y - 6)}" text-anchor="middle">${formatNumber(value)}</text>`;
                  }).join("")}
                  <text class="chart-category" x="${plot.left + rowIndex * groupWidth + groupWidth / 2}" y="${plotBottom + 27}" text-anchor="middle">${escapeHtml(row[0])}</text>
                </g>
              `;
            }).join("")}
            <text class="chart-axis-title chart-x-title" x="${plot.left + plotWidth / 2}" y="${height - 8}" text-anchor="middle">${escapeHtml(stimulus.xLabel || "")}</text>
          </svg>
        </div>
      </div>
    `;
  }

  function insightCard(title, value, detail) {
    return `<div class="insight-card"><span>${escapeHtml(title)}</span><strong>${escapeHtml(value)}</strong><p>${escapeHtml(detail)}</p></div>`;
  }

  function resultInsight(iconName, title, value, detail, tone) {
    return `<article class="result-insight ${escapeAttr(tone)}"><span>${localIcon(iconName)}</span><div><small>${escapeHtml(title)}</small><strong>${escapeHtml(value)}</strong><p>${escapeHtml(detail)}</p></div></article>`;
  }

  function loadAudioPreferences() {
    const defaults = { sfx: true, sfxVolume: 0.38, effects: "auto" };
    try {
      const saved = JSON.parse(localStorage.getItem(AUDIO_PREFS_KEY) || "null") || {};
      return {
        sfx: saved.sfx === undefined ? defaults.sfx : Boolean(saved.sfx),
        sfxVolume: Number.isFinite(Number(saved.sfxVolume)) ? Number(saved.sfxVolume) : defaults.sfxVolume,
        effects: GX_FX_LEVELS.some(([key]) => key === saved.effects) ? saved.effects : defaults.effects
      };
    } catch {
      return defaults;
    }
  }

  function saveAudioPreferences() {
    try {
      localStorage.setItem(AUDIO_PREFS_KEY, JSON.stringify(app.audio));
    } catch {
      // Private mode or blocked storage: the choice still applies for this visit.
    }
  }

  function playSound(kind = "navigation") {
    if (!app.audio.sfx) return;
    const definitions = {
      navigation: [[420, 0.045, "sine", 0.035]],
      selection: [[620, 0.055, "triangle", 0.04], [820, 0.045, "triangle", 0.025]],
      confirmation: [[520, 0.07, "sine", 0.04], [780, 0.1, "sine", 0.035]],
      warning: [[220, 0.11, "triangle", 0.045], [180, 0.13, "triangle", 0.035]],
      correct: [[660, 0.07, "triangle", 0.05], [880, 0.08, "triangle", 0.05], [1175, 0.16, "sine", 0.04]],
      wrong: [[196, 0.12, "square", 0.025], [147, 0.2, "triangle", 0.04]],
      pop: [[900, 0.04, "sine", 0.03]],
      advance: [[480, 0.05, "sine", 0.035], [760, 0.07, "sine", 0.03]],
      skip: [[300, 0.07, "triangle", 0.03]],
      chime: [[880, 0.16, "sine", 0.045], [1320, 0.3, "sine", 0.03]],
      coach: [[740, 0.12, "sine", 0.04]],
      boom: [[90, 0.3, "sine", 0.16], [58, 0.5, "sine", 0.14]],
      thump: [[90, 0.2, "sine", 0.12]],
      tick: [[1500, 0.03, "square", 0.012]],
      fizz: [[700, 0.08, "sawtooth", 0.012], [420, 0.12, "sawtooth", 0.01], [260, 0.2, "sawtooth", 0.008]],
      puff: [[160, 0.25, "triangle", 0.05], [110, 0.35, "sine", 0.04]],
      fanfare: [[523, 0.12, "triangle", 0.05], [659, 0.12, "triangle", 0.05], [784, 0.12, "triangle", 0.05], [1047, 0.35, "sine", 0.05]]
    };
    const sequence = Array.isArray(kind) ? kind : definitions[kind] || definitions.navigation;
    const AudioContextClass = window.AudioContext || window.webkitAudioContext;
    if (!AudioContextClass) return;
    app.audioContext ||= new AudioContextClass();
    const context = app.audioContext;
    if (context.state === "suspended") context.resume().catch(() => {});
    let offset = 0;
    for (const [frequency, duration, type, gainValue] of sequence) {
      const oscillator = context.createOscillator();
      const gain = context.createGain();
      const start = context.currentTime + offset;
      oscillator.type = type;
      oscillator.frequency.setValueAtTime(frequency, start);
      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.exponentialRampToValueAtTime(Math.max(0.0001, gainValue * app.audio.sfxVolume), start + 0.008);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
      oscillator.connect(gain).connect(context.destination);
      oscillator.start(start);
      oscillator.stop(start + duration + 0.01);
      offset += duration * 0.62;
    }
  }

  function audioPopover() {
    if (!app.audioMenuOpen) return "";
    return `<section class="gx-pop" aria-label="Sound and effects">${gxSoundControls()}</section>`;
  }

  function refreshAudioUi() {
    const active = document.activeElement;
    const focusAction = active?.dataset?.action || "";
    const focusLevel = active?.dataset?.fxLevel || "";
    const drawer = root.querySelector(".gx-modal.is-drawer, .account-settings-modal");
    const drawerScrollTop = drawer?.scrollTop || 0;
    root.querySelectorAll(".header-audio-control, .exam-audio-control").forEach((container) => {
      container.innerHTML = container.closest(".gx") ? `<button class="gx-icon-btn header-audio-button" data-action="toggle-audio-menu" type="button" aria-label="Sound and effects" aria-expanded="${app.audioMenuOpen ? "true" : "false"}">${gxIcon(app.audio.sfx ? "sound" : "mute")}</button>${audioPopover()}` : `<button class="icon-only header-audio-button" data-action="toggle-audio-menu" type="button" aria-label="Sound and effects" aria-expanded="${app.audioMenuOpen ? "true" : "false"}">${icon(app.audio.sfx ? "music" : "volume-off")}</button>${audioPopover()}`;
    });
    const accountAudio = root.querySelector(".gx-audio-settings .gx-audio, .account-audio-settings");
    if (accountAudio) accountAudio.outerHTML = audioSettingsBlock();
    root.querySelectorAll(".gx-rail-sound .gx-audio").forEach((block) => { block.innerHTML = gxSoundControls(); });
    requestAnimationFrame(() => {
      if (drawer) drawer.scrollTop = drawerScrollTop;
      const nextFocus = focusAction
        ? root.querySelector(`[data-action="${focusAction}"]`)
        : focusLevel
          ? root.querySelector(`[data-fx-level="${focusLevel}"]`)
          : null;
      nextFocus?.focus({ preventScroll: true });
    });
  }

  function handlePointerDown(event) {
    root.dataset.inputMode = "pointer";
    const paperCanvas = event.target.closest?.("canvas[data-paper-canvas]");
    if (paperCanvas && event.button === 0) {
      const pageIndex = Number(paperCanvas.dataset.paperCanvas);
      const scan = app.paperScans[pageIndex];
      if (!scan) return;
      const point = paperCanvasPoint(paperCanvas, event);
      const scale = paperCanvas.width / Math.max(1, paperCanvas.clientWidth);
      let handle = -1;
      let distance = Number.POSITIVE_INFINITY;
      scan.markers.forEach((marker, index) => {
        const candidate = Math.hypot(marker.x - point.x, marker.y - point.y);
        if (candidate < distance && candidate <= 30 * scale) {
          handle = index;
          distance = candidate;
        }
      });
      if (handle >= 0) {
        event.preventDefault();
        app.paperDrag = { pageIndex, handle, canvas: paperCanvas, pointerId: event.pointerId };
        paperCanvas.setPointerCapture?.(event.pointerId);
      }
      return;
    }
    const nav = event.target.closest(".exam-nav");
    if (!nav || event.button !== 0 || event.target.closest("button, summary, input, select, textarea, a")) return;
    app.examNavDrag = { nav, pointerId: event.pointerId, startY: event.clientY, startScroll: nav.scrollTop, moved: false };
    nav.classList.add("is-dragging");
    nav.setPointerCapture?.(event.pointerId);
  }

  function handlePointerMove(event) {
    if (app.paperDrag && app.paperDrag.pointerId === event.pointerId) {
      event.preventDefault();
      const { pageIndex, handle, canvas } = app.paperDrag;
      const scan = app.paperScans[pageIndex];
      const point = paperCanvasPoint(canvas, event);
      scan.markers[handle] = {
        x: Math.max(0, Math.min(scan.canvas.width - 1, point.x)),
        y: Math.max(0, Math.min(scan.canvas.height - 1, point.y))
      };
      scan.manuallyAdjusted = true;
      drawPaperAlignmentCanvas(pageIndex);
      return;
    }
    const drag = app.examNavDrag;
    if (!drag || drag.pointerId !== event.pointerId) return;
    const delta = event.clientY - drag.startY;
    if (Math.abs(delta) > 4) drag.moved = true;
    if (!drag.moved) return;
    event.preventDefault();
    drag.nav.scrollTop = drag.startScroll - delta;
    app.examNavScrollTop = drag.nav.scrollTop;
  }

  function handlePointerUp(event) {
    if (app.paperDrag && (event.pointerId === undefined || app.paperDrag.pointerId === event.pointerId)) {
      app.paperDrag = null;
      return;
    }
    const drag = app.examNavDrag;
    if (!drag || (event.pointerId !== undefined && drag.pointerId !== event.pointerId)) return;
    drag.nav.classList.remove("is-dragging");
    app.examNavScrollTop = drag.nav.scrollTop;
    app.examNavDrag = null;
  }

  function toast() {
    return app.toast ? `<div class="toast" role="status">${escapeHtml(app.toast)}</div>` : "";
  }

  async function handleSubmit(event) {
    const form = event.target.closest("form");
    if (!form) return;
    event.preventDefault();
    const data = Object.fromEntries(new FormData(form).entries());
    const formName = form.dataset.form;

    try {
      if (await auSubmit(form, data)) return;
      if (formName === "setup" && !app.busyAction) { const options = formOptions(form); await runStart(() => startFullExam(options)); }
      if (formName === "profile") await runBusy("profile", () => saveProfile(form));
      if (formName === "change-password") await runBusy("password", () => changePassword(data));
      if (formName === "custom-practice" && !app.busyAction) await runStart(() => startPractice(data.category, Number(data.count), data.difficulty));
    } catch (error) {
      if (formName === "change-password") {
        app.dialogError = readableError(error);
        render();
        return;
      }
      showToast(readableError(error));
    }
  }

  function handleFixtureClick(target, action) {
    const active = getAttempt("fixture-active");
    const submitted = getAttempt("fixture-submitted");
    if (action === "reload-app") return true;
    if (action === "dashboard") {
      app.fixtureState = "dashboard";
      app.modal = null;
      return setView({ name: "dashboard" }) || true;
    }
    if (action === "open-setup" || action === "setup-page" || action === "retake-setup") {
      app.fixtureState = "setup";
      app.modal = null;
      return setView({ name: "setup" }) || true;
    }
    if (action === "setup-submit") {
      const options = formOptions(target.closest("form"));
      active.options = { ...(active.options || {}), ...options };
      active.status = "in_progress";
      active.current_question_index = 0;
      app.fixtureState = options.paperMode ? "paper-exam" : "exam";
      app.modal = null;
      return setView({ name: "exam", attemptId: active.id }) || true;
    }
    if (action === "save-setup" || action === "resume-exam") {
      active.status = "in_progress";
      active.current_question_index = action === "resume-exam" ? 42 : 0;
      app.fixtureState = action === "resume-exam" ? "exam-collapsed" : "exam";
      app.modal = null;
      return setView({ name: "exam", attemptId: active.id }) || true;
    }
    if (action === "practice-page") {
      app.fixtureState = "practice";
      app.practiceReviewTab = "practice";
      app.modal = null;
      return setView({ name: "practice" }) || true;
    }
    if (action === "recent-page" || action === "results-history-page") {
      app.fixtureState = "recent";
      app.modal = null;
      return setView({ name: "recent" }) || true;
    }
    if (action === "mistakes-page") {
      app.fixtureState = "practice";
      app.practiceReviewTab = "mistakes";
      return setView({ name: "practice" }) || true;
    }
    if (action === "bookmarks-page") {
      app.fixtureState = "practice";
      app.practiceReviewTab = "flagged";
      return setView({ name: "practice" }) || true;
    }
      if (action === "manage-profile" || action === "switch-account" || action === "account-settings") {
        app.fixtureState = "profile-modal";
        app.modal = "profile";
        return setView({ name: "dashboard" }) || true;
    }
    if (action === "close-modal") {
      if (app.modal === "password" && app.modalReturn === "profile") {
        app.modal = "profile";
        app.modalReturn = null;
        return render() || true;
      }
      app.modal = null;
      app.modalReturn = null;
      app.fixtureState = app.view.name === "exam" ? "exam-collapsed" : "dashboard";
      render();
      return true;
    }
    if (action === "toggle-exam-nav") {
      app.examNavOpen = !app.examNavOpen;
      return renderExam() || true;
    }
    if (action === "pause-exam") {
      active.status = "paused";
      app.fixtureState = "pause";
      return renderExam() || true;
    }
    if (action === "resume-paused") {
      active.status = "in_progress";
      app.fixtureState = "exam-collapsed";
      return renderExam() || true;
    }
    if (action === "save-exit") {
      active.status = "paused";
      app.modal = null;
      app.fixtureState = "dashboard";
      return setView({ name: "dashboard" }) || true;
    }
    if (action === "open-submit") {
      app.modal = "submit";
      app.fixtureState = "submit";
      return renderExam() || true;
    }
    if (action === "confirm-submit") {
      app.modal = null;
      app.fixtureState = "results";
      return setView({ name: "results", attemptId: submitted.id }) || true;
    }
    if (action === "review-unanswered" || action === "review-flagged") return false;
    if (action === "review-answers") {
      app.fixtureState = "review";
      const viewedAttempt = getAttempt(app.view.attemptId);
      const reviewAttempt = isPaperAttempt(viewedAttempt) ? viewedAttempt : submitted;
      return setView({ name: "review", attemptId: reviewAttempt.id, index: isPaperAttempt(reviewAttempt) ? 0 : 42 }) || true;
    }
    if (target.dataset.practiceReviewTab) {
      app.practiceReviewTab = target.dataset.practiceReviewTab;
      app.fixtureState = "practice";
      return setView({ name: "practice" }) || true;
    }
    if (action === "back-results") {
      app.fixtureState = "results";
      return setView({ name: "results", attemptId: submitted.id }) || true;
    }
    if (action === "custom-practice-submit" || target.dataset.practiceCategory) {
      const practice = getAttempt("fixture-practice");
      app.fixtureState = "results";
      return setView({ name: "results", attemptId: practice.id }) || true;
    }
    if (action === "repeat-practice" || action === "change-practice" || action === "practice-weakest") {
      if (action === "change-practice" || action === "practice-weakest") {
        app.practiceReviewTab = "practice";
        app.fixtureState = "practice";
        return setView({ name: "practice" }) || true;
      }
      app.fixtureState = "exam-collapsed";
      return setView({ name: "exam", attemptId: active.id }) || true;
    }
    if (action === "retake-same-version") {
      app.fixtureState = "setup";
      return setView({ name: "setup" }) || true;
    }
    if (action === "delete-profile") {
      app.fixtureState = "delete-account";
      app.modal = "delete-account";
      return render() || true;
    }
    if (action === "confirm-delete-account") {
      app.fixtureState = "select";
      app.modal = null;
      return setView({ name: "signin" }) || true;
    }
    if (action === "confirm-delete-attempt") {
      app.attempts = app.attempts.filter((attempt) => attempt.id !== app.dialogTarget);
      app.modal = null;
      app.fixtureState = "progress";
      return render() || true;
    }
    if (action === "password-submit" || action === "profile-submit") {
      showToast("Fixture mode: no Supabase data is changed.");
      return true;
    }
    if (action === "open-password") {
      app.modal = "password";
      app.modalReturn = "profile";
      return render() || true;
    }
    if (action === "signout") {
      app.fixtureState = "select";
      return setView({ name: "signin" }) || true;
    }
    if (target.dataset.attemptResults || target.dataset.attemptOpen || target.dataset.attemptReview) {
      app.fixtureState = target.dataset.attemptReview ? "review" : "results";
      return setView({ name: target.dataset.attemptReview ? "review" : "results", attemptId: submitted.id, index: 0 }) || true;
    }
    if (target.dataset.attemptDelete) {
      app.dialogTarget = target.dataset.attemptDelete;
      app.modal = "delete-attempt";
      app.fixtureState = "delete-attempt";
      return render() || true;
    }
    return false;
  }

  async function handleClick(event) {
    const target = event.target.closest("button, a[data-action]");
    if (!target) return;
    if (target.tagName === "A" && (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey)) return;
    if (target.tagName === "A") event.preventDefault();
    const action = target.dataset.action;
    try {
      if (action === "crash-retry") {
        app.modal = null;
        return render();
      }
      if (action === "crash-skip") {
        const { current_question_index: index, total_questions: total } = getAttempt(app.view.attemptId);
        app.modal = null;
        return gotoQuestion(index < total - 1 ? index + 1 : index - 1);
      }
      if (await soHandleClick(target, action)) return;
      if (await chHandleClick(target, action)) return;
      if (await auHandleClick(target, action)) return;
      if (app.fixtureMode && handleFixtureClick(target, action)) return;
      if (target.dataset.fxLevel) {
        app.audio.effects = target.dataset.fxLevel;
        saveAudioPreferences();
        return refreshAudioUi();
      }
      if (action === "toggle-audio-menu") {
        app.audioMenuOpen = !app.audioMenuOpen;
        return refreshAudioUi();
      }
      if (action === "toggle-sfx") {
        app.audio.sfx = !app.audio.sfx;
        saveAudioPreferences();
        refreshAudioUi();
        if (app.audio.sfx) playSound("confirmation");
        return;
      }
      if (!target.disabled && !target.dataset.choice && !["confirm-submit", "confirm-delete-account", "confirm-delete-attempt", "next-question", "skip-question"].includes(action)) playSound("navigation");
      if (action === "reload-app") return location.reload();
      if (action === "toggle-password") return togglePasswordVisibility(target);
      if (action === "setup-submit") {
        if (app.busyAction) return;
        const options = formOptions(target.closest("form"));
        return await runStart(() => startFullExam(options));
      }
      if (action === "print-paper-sheets") return printPaperSheets(target.closest("form"));
      if (action === "profile-submit") return await runBusy("profile", () => saveProfile(target.closest("form")));
      if (action === "password-submit") return await runBusy("password", () => changePassword(formDataFromButton(target)));
      if (action === "custom-practice-submit") {
        if (app.busyAction) return;
        const values = formDataFromButton(target);
        return await runStart(() => startPractice(values.category, Number(values.count), values.difficulty));
      }
      if (action === "reset-practice") {
        const form = target.closest("form");
        form?.reset();
        return syncPracticeProfile(form);
      }
      if (action === "dashboard") return setView({ name: "dashboard" });
      if (action === "open-setup" || action === "setup-page" || action === "retake-setup") return setView({ name: "setup" });
      if (action === "practice-page") {
        app.practiceReviewTab = "practice";
        return setView({ name: "practice" });
      }
      if (action === "recent-page") return setView({ name: "recent" });
      if (action === "refresh-attempts") {
        await loadUserData();
        renderRecentAttempts();
        return showToast("Attempt records refreshed for this account.");
      }
      if (action === "mistakes-page") {
        app.practiceReviewTab = "mistakes";
        return setView({ name: "practice" });
      }
      if (action === "bookmarks-page") {
        app.practiceReviewTab = "flagged";
        return setView({ name: "practice" });
      }
      if (action === "results-history-page") return setView({ name: "recent" });
      if (action === "manage-profile" || action === "account-settings") return openModal("profile");
      if (action === "open-password") return openModal("password");
      if (action === "close-modal") return closeModal();
      if (action === "signout") return await signOut();
      if (action === "save-setup") return await saveSetupDraft();
      if (action === "resume-exam") return resumeActiveAttempt();
      if (action === "pause-exam") return await pauseAttempt();
      if (action === "resume-paused") return await resumePausedAttempt();
      if (action === "save-exit") return await saveAndExit();
      if (action === "open-submit") return openModal("submit");
      if (action === "open-paper-finish") return openModal("paper-finish");
      if (action === "confirm-paper-finish") return await freezePaperAttempt();
      if (action === "paper-save-exit") return await paperSaveAndExit();
      if (action === "retry-paper-sync") return await retryPaperSync();
      if (action === "rotate-paper-scan") return rotatePaperScan(Number(target.dataset.paperPage));
      if (action === "reset-paper-corners") return resetPaperCorners(Number(target.dataset.paperPage));
      if (action === "analyze-paper-sheets") return analyzePaperSheets();
      if (action === "paper-back-upload") return setPaperPhase("scanning");
      if (action === "confirm-paper-grade") return await confirmPaperGrade();
      if (action === "confirm-submit") return await submitCurrentAttempt(false);
      if (action === "review-unanswered") return jumpToFirst((answer) => !answer.selected_choice);
      if (action === "review-flagged") return jumpToFirst((answer) => answer.flagged);
      if (action === "previous-question") return navigateQuestion(-1);
      if (action === "next-question") return navigateQuestion(1);
      if (action === "skip-question") return skipQuestion();
      if (action === "clear-answer") return clearAnswer();
      if (action === "toggle-flag") return toggleFlag();
      if (action === "open-chart") return openModal("chart");
      if (action === "toggle-exam-nav") {
        app.examNavOpen = !app.examNavOpen;
        return renderExam();
      }
      if (action === "gx-check") return gxCheckAnswer();
      if (action === "gx-paper-setup") {
        app.draft = { ...(app.draft || {}), options: { ...DEFAULT_OPTIONS, ...(app.draft?.options || {}), paperMode: true, paperPhase: "answering" } };
        return setView({ name: "setup" });
      }
      if (action === "gx-open-section") {
        app.gxOpenSection = target.dataset.section || null;
        return renderExam();
      }
      if (action === "gx-series") {
        app.gxSeries = { ...(app.gxSeries || {}), [target.dataset.stimulus]: target.dataset.series };
        return render();
      }
      if (action === "review-answers") return setView({ name: "review", attemptId: app.view.attemptId, index: 0 });
      if (action === "back-results") return setView({ name: "results", attemptId: app.view.attemptId });
      if (action === "review-prev") return moveReview(-1);
      if (action === "review-next") return moveReview(1);
      if (action === "toggle-updates") return openModal(app.modal === "updates" ? null : "updates");
      if (action === "download-data") return await runBusy("download-data", downloadMyData);
      if (action === "delete-profile") return await deleteProfile();
      if (action === "confirm-delete-account") return await confirmDeleteProfile();
      if (action === "confirm-delete-attempt") return await confirmDeleteAttempt();
      if (action === "repeat-practice") return await repeatPractice();
      if (action === "change-practice") {
        app.practiceReviewTab = "practice";
        return setView({ name: "practice" });
      }
      if (action === "practice-weakest") return await practiceWeakestArea();
      if (action === "retake-same-version") return await retakeSameVersion();
      if (action === "toggle-nav-full") {
        const group = target.dataset.navGroup;
        if (app.expandedNavGroups.has(group)) app.expandedNavGroups.delete(group);
        else app.expandedNavGroups.add(group);
        return render();
      }

      if (target.dataset.choice) return chooseAnswer(target.dataset.choice);
      if (target.dataset.paperAnswer || target.dataset.paperFix) return setPaperDetectedAnswer(Number(target.dataset.paperAnswer || target.dataset.paperFix), target.dataset.paperChoice || null);
      if (target.dataset.goto !== undefined) return gotoQuestion(Number(target.dataset.goto));
      if (target.dataset.reviewFilter) return setReviewFilter(target.dataset.reviewFilter);
      if (target.dataset.reviewIndex !== undefined) return setView({ ...app.view, index: Number(target.dataset.reviewIndex) });
      if (target.dataset.practiceReviewTab) {
        app.practiceReviewTab = target.dataset.practiceReviewTab;
        return render();
      }
      if (target.dataset.practiceCategory) return await startPractice(target.dataset.practiceCategory, DEFAULT_PRACTICE_COUNT, "mixed");
      if (target.dataset.attemptOpen) return openAttempt(target.dataset.attemptOpen);
      if (target.dataset.attemptResults) return setView({ name: "results", attemptId: target.dataset.attemptResults });
      if (target.dataset.attemptReview) return setView({ name: "review", attemptId: target.dataset.attemptReview, index: 0 });
      if (target.dataset.attemptRetake) return setView({ name: "setup" });
      if (target.dataset.attemptDelete) return await deleteAttempt(target.dataset.attemptDelete);
      if (target.dataset.overflow) return openModal(app.modal === `overflow:${target.dataset.overflow}` ? null : `overflow:${target.dataset.overflow}`);
      if (target.dataset.recentTab) {
        app.recentTab = target.dataset.recentTab;
        return render();
      }
      if (target.dataset.reviewMistakes) {
        app.reviewFilter = "wrong";
        return setView({ name: "review", attemptId: target.dataset.reviewMistakes, index: 0 });
      }
      if (target.dataset.openReview) {
        app.reviewFilter = "flagged";
        const attempt = getAttempt(target.dataset.openReview);
        const flagged = filteredReviewAnswers(attempt, "flagged");
        const index = Math.max(0, flagged.findIndex((answer) => answer.question_id === target.dataset.reviewQuestion));
        return setView({ name: "review", attemptId: target.dataset.openReview, index });
      }
    } catch (error) {
      showToast(readableError(error));
    }
  }

  function handleChange(event) {
    const input = event.target;
    if (input.matches("[data-paper-file]")) return loadPaperScanFile(Number(input.dataset.paperFile), input.files?.[0]);
    if (input.matches("[data-paper-confirm-blanks]")) {
      app.paperBlankConfirmed = input.checked;
      return render();
    }
    if (input.closest("[data-form='setup']")) {
      const form = input.closest("[data-form='setup']");
      const paper = form.elements.answerMode?.value === "paper";
      if (paper) {
        if (form.elements.shuffleQuestions) form.elements.shuffleQuestions.checked = false;
        if (form.elements.shuffleAnswers) form.elements.shuffleAnswers.checked = false;
      }
      saveSetupDraft(false).then(() => {
        if (input.name === "answerMode") renderSetup();
      }).catch((error) => showToast(readableError(error)));
    }
    const practiceForm = input.closest("[data-form='custom-practice']");
    if (practiceForm) syncPracticeProfile(practiceForm);
  }

  function handleInput(event) {
    const custom = event.target.closest("[data-ch-custom]");
    if (custom) {
      const draft = chState().draft;
      draft.count = custom.value.trim() === "" ? NaN : Number(custom.value);
      chCountShown(draft);
      return;
    }
    const audioInput = event.target.closest("[data-audio-volume]");
    if (audioInput) {
      app.audio[audioInput.dataset.audioVolume] = Number(audioInput.value);
      saveAudioPreferences();
      return;
    }
    const input = event.target.closest("[data-delete-confirm]");
    if (!input) return;
    const button = input.closest("[role='alertdialog']")?.querySelector("[data-action='confirm-delete-account']");
    if (button) button.disabled = input.value.trim() !== "DELETE";
  }

  function handleDetailsToggle(event) {
    const details = event.target.closest?.("details.question-group[data-nav-section]");
    if (!details || !event.isTrusted) return;
    const section = details.dataset.navSection;
    if (details.open) app.openNavGroups.add(section);
    else app.openNavGroups.delete(section);
  }

  function syncPracticeProfile(form) {
    if (!form) return;
    const selectedCategory = form.querySelector("input[name='category']:checked")?.value || "Verbal Ability";
    const selectedCount = form.querySelector("input[name='count']:checked")?.value || "20";
    const selectedDifficulty = form.querySelector("input[name='difficulty']:checked")?.closest("label")?.textContent.trim() || "Mixed";
    const category = practiceCategoriesForDisplay().find((entry) => entry.section === selectedCategory) || practiceCategoriesForDisplay()[0];
    const section = form.querySelector("[data-practice-profile-section]");
    if (section) {
      section.textContent = category.label;
      section.setAttribute("style", gxToneStyle(category.section));
    }
    const count = form.querySelector("[data-practice-count]");
    const difficulty = form.querySelector("[data-practice-difficulty]");
    if (count) count.textContent = selectedCount;
    if (difficulty) difficulty.textContent = selectedDifficulty;
  }

  function handleKeydown(event) {
    if (event.key === "Tab") root.dataset.inputMode = "keyboard";
    if ((app.view.name === "challenge-play" || app.view.name === "solo") && !event.altKey && !event.ctrlKey && !event.metaKey && !(event.target instanceof HTMLInputElement)) {
      const position = "abcd".indexOf(event.key.toLowerCase()) >= 0 ? "abcd".indexOf(event.key.toLowerCase()) : "1234".indexOf(event.key);
      const tile = position >= 0 ? root.querySelectorAll("[data-ch-choice]")[position] : null;
      if (tile && !tile.disabled) {
        event.preventDefault();
        tile.click();
        return;
      }
    }
    const dialog = document.querySelector("[role='dialog'], [role='alertdialog']");
    if (!dialog && app.view.name === "exam" && !event.altKey && !event.ctrlKey && !event.metaKey && !event.shiftKey) {
      const editable = event.target.closest?.("input, textarea, select, button, summary, [contenteditable='true'], .audio-popover, .gx-pop");
      if (!editable) {
        const attempt = getAttempt(app.view.attemptId);
        const answer = currentAnswer(attempt);
        const paperMode = isPaperAttempt(attempt);
        const choiceIndex = { Digit1: 0, Numpad1: 0, KeyA: 0, Digit2: 1, Numpad2: 1, KeyB: 1, Digit3: 2, Numpad3: 2, KeyC: 2, Digit4: 3, Numpad4: 3, KeyD: 3 }[event.code];
        if (event.code === "KeyF" && attempt?.status === "in_progress") {
          event.preventDefault();
          toggleFlag();
          return;
        }
        if (!paperMode && choiceIndex !== undefined && answer?.choices?.[choiceIndex] && attempt?.status === "in_progress") {
          event.preventDefault();
          chooseAnswer(answer.choices[choiceIndex].id);
          return;
        }
        if (event.key === "Enter" && attempt?.mode === "practice" && answer?.selected_choice && !gxChecked(answer) && attempt?.status === "in_progress") {
          event.preventDefault();
          gxCheckAnswer();
          return;
        }
        if (event.key === "Enter" && (paperMode || answer?.selected_choice) && attempt?.status === "in_progress") {
          event.preventDefault();
          if (answer.position >= attempt.total_questions - 1) openModal(paperMode ? "paper-finish" : "submit");
          else navigateQuestion(1);
          return;
        }
      }
    }
    if (!dialog) return;
    if (event.key === "Escape") {
      const staticDialog = dialog.closest(".static-backdrop");
      if (!staticDialog && app.modal) {
        event.preventDefault();
        closeModal();
      }
      return;
    }
    if (event.key !== "Tab") return;
    const focusable = Array.from(dialog.querySelectorAll("button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), summary, [tabindex]:not([tabindex='-1'])"));
    if (!focusable.length) {
      event.preventDefault();
      dialog.focus();
      return;
    }
    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  }

  async function runBusy(action, task) {
    app.busyAction = action;
    render();
    try {
      return await task();
    } finally {
      app.busyAction = "";
      render();
    }
  }

  // Starting saves the attempt before the exam opens. The button changes in place: a full render would rebuild
  // the page and jump its scroll to the top just before the exam screen replaces it.
  async function runStart(task) {
    const view = app.view;
    app.busyAction = "start";
    root.querySelectorAll('[data-action="setup-submit"], [data-action="custom-practice-submit"]').forEach((button) => {
      button.disabled = true;
      button.textContent = "STARTING…";
    });
    try {
      return await task();
    } finally {
      app.busyAction = "";
      if (app.view === view) render();
    }
  }

  async function signIn(data) {
    if (app.fixtureMode) return setView({ name: "dashboard" });
    const captchaToken = await window.CSC_CAPTCHA();
    if (isGuest()) await auStartClaim();
    const { data: result, error } = await app.client.auth.signInWithPassword({
      email: data.email.trim().toLowerCase(),
      password: data.password,
      options: { captchaToken }
    });
    if (error) throw error;
    app.session = result.session;
    await enterApp();
  }

  function togglePasswordVisibility(button) {
    const field = button.closest(".gx-pass, .chx-pass, .field-with-icon");
    const input = field?.querySelector("input");
    if (!input) return;
    const visible = input.type === "password";
    input.type = visible ? "text" : "password";
    button.setAttribute("aria-label", visible ? "Hide password" : "Show password");
    button.classList.toggle("is-visible", visible);
  }

  async function signOut() {
    await flushDirty({ immediate: true });
    const next = isGuest() ? "create" : "signin";
    const { error } = await app.client.auth.signOut();
    if (error) throw error;
    app.session = null;
    app.profile = null;
    app.attempts = [];
    setView({ name: next });
  }

  async function sendPasswordReset(data) {
    const email = String(data.email || "").trim().toLowerCase();
    if (!/^\S+@\S+\.\S+$/.test(email)) throw new Error("Enter a valid email address.");
    app.resetEmail = email;
    if (app.fixtureMode) return setView({ name: "signin", step: "sent" });
    const { error } = await app.client.auth.resetPasswordForEmail(email, {
      redirectTo: `${location.origin}${location.pathname}`,
      captchaToken: await window.CSC_CAPTCHA()
    });
    if (error) throw error;
    setView({ name: "signin", step: "sent" });
  }

  async function changePassword(data) {
    const email = app.profile.email;
    const currentPassword = String(data.currentPassword || "");
    const newPassword = String(data.newPassword || "");
    if (newPassword.length < 8) throw new Error("Use at least 8 characters for the new password.");
    if (data.confirmNewPassword !== undefined && newPassword !== data.confirmNewPassword) {
      throw new Error("New passwords do not match.");
    }
    // A reset-link session already proves email ownership; the forgotten current password cannot be asked for.
    if (!app.passwordRecovery) {
      const signInResult = await app.client.auth.signInWithPassword({ email, password: currentPassword, options: { captchaToken: await window.CSC_CAPTCHA() } });
      if (signInResult.error) throw signInResult.error;
    }
    const { error } = await app.client.auth.updateUser({ password: newPassword });
    if (error) throw error;
    if (app.passwordRecovery) {
      app.passwordRecovery = false;
      closeModal(false);
    }
    showToast("Password changed.");
  }

  async function saveProfile(form) {
    const formData = Object.fromEntries(new FormData(form).entries());
    const updates = {
      user_id: app.session.user.id,
      name: formData.name.trim(),
      level: app.profile.level || "Professional",
      birth_date: app.profile.birth_date || null,
      notes: app.profile.notes || "",
      last_active_at: nowIso()
    };
    if (app.accountAvatarDraft !== null) updates.avatar_preset = app.accountAvatarDraft;
    const { data, error } = await app.client.from("profiles").update(updates).eq("user_id", app.session.user.id).select("*").single();
    if (error) throw error;
    const nickname = String(formData.nickname || "").trim() || firstName(updates.name);
    if (nickname.length > 24) throw new Error("Nickname must be 24 characters or fewer.");
    const metadata = { ...(app.session.user.user_metadata || {}), nickname, avatar_preset: app.accountAvatarDraft ?? Number(data.avatar_preset || 0), display_name: data.name };
    const authUpdate = await app.client.auth.updateUser({ data: metadata });
    if (authUpdate.error) throw authUpdate.error;
    app.session.user.user_metadata = metadata;
    app.profile = { ...data, nickname, avatar_preset: Number(metadata.avatar_preset || 0) };
    closeModal();
    showToast("Account settings saved.");
  }

  // Everything the database holds about this person, read again from the server, as one file.
  async function downloadMyData() {
    if (app.fixtureMode) return showToast("Fixture mode: there is no data to download.");
    await flushDirty({ immediate: true, throwOnError: true });
    const user = app.session.user;
    const rows = (table, order, owner = "user_id", columns = "*", size = 1000) => readAll(() => order.reduce((query, column) => query.order(column), app.client.from(table).select(columns).eq(owner, user.id)), size)
      .catch(() => { throw new Error("Your data couldn't be gathered. Check your connection and try again."); });
    const file = {
      about: "Your Syorpass data. Times are in UTC.",
      made_at: nowIso(),
      sign_in: { id: user.id, email: user.email, created_at: user.created_at, last_sign_in_at: user.last_sign_in_at, details: user.user_metadata, identities: user.identities },
      profile: await rows("profiles", ["user_id"]),
      setup_draft: await rows("setup_drafts", ["user_id"]),
      runs: await rows("attempts", ["started_at", "id"], "user_id", "*, attempt_answers(*)", 20),
      pauses: await rows("pause_events", ["paused_at", "id"]),
      challenges_hosted: await rows("challenges", ["created_at", "id"], "host_id"),
      challenges_played: await rows("challenge_players", ["joined_at", "challenge_id"]),
      challenge_answers: await rows("challenge_answers", ["challenge_id", "question_index"])
    };
    const link = document.createElement("a");
    link.href = URL.createObjectURL(new Blob([JSON.stringify(file, null, 2)], { type: "application/json" }));
    link.download = `syorpass-my-data-${file.made_at.slice(0, 10)}.json`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 60000);
    showToast("Your data was downloaded.");
  }

  async function deleteProfile() {
    app.modal = "delete-account";
    render();
  }

  async function confirmDeleteProfile() {
    const confirmation = document.querySelector("[data-delete-confirm]")?.value.trim();
    if (confirmation !== "DELETE" || app.busyAction) return;
    const userId = app.session.user.id;
    await runBusy("delete-account", async () => {
      const { error } = await app.client.rpc("delete_my_account", { p_confirmation: confirmation });
      if (error) throw new Error(error.code === "42501" ? error.message : "Your account was not deleted. Try again, or email syorpass@gmail.com.");
      app.modal = null;
      app.dirtyAttempts.clear();
      app.dirtyAnswers.clear();
      try {
        Object.keys(localStorage).filter((key) => key.startsWith(`${ATTEMPT_RECOVERY_KEY_PREFIX}:${userId}:`)).forEach((key) => localStorage.removeItem(key));
      } catch {
        // The account is already gone; clearing this device is best-effort.
      }
      // The server no longer knows this session, so only this device needs to forget it.
      await app.client.auth.signOut({ scope: "local" });
      app.session = null;
      app.authNotice = "Your account and its data were deleted.";
      setView({ name: "create" });
    });
  }

  async function retakeSameVersion() {
    const attempt = getAttempt(app.view.attemptId);
    if (!attempt) return;
    app.draft = { ...(app.draft || {}), options: { ...DEFAULT_OPTIONS, ...(app.draft?.options || {}), ...(attempt.options || {}), versionId: attempt.exam_version_id } };
    return setView({ name: "setup" });
  }

  async function repeatPractice() {
    const attempt = getAttempt(app.view.attemptId);
    if (!attempt) return;
    return startPractice(attempt.practice_category || "Verbal Ability", attempt.options?.count || attempt.total_questions || DEFAULT_PRACTICE_COUNT, attempt.options?.difficulty || "mixed");
  }

  async function practiceWeakestArea() {
    const attempt = getAttempt(app.view.attemptId);
    const weakest = performanceInsights(attempt).weakest?.section || "Verbal Ability";
    app.practiceCategoryDraft = weakest;
    app.practiceReviewTab = "practice";
    return setView({ name: "practice" });
  }

  function formOptions(form) {
    const values = Object.fromEntries(new FormData(form).entries());
    const paperMode = values.answerMode === "paper";
    return {
      versionId: values.versionId || examVersions[0]?.id,
      showTimer: true,
      enablePause: true,
      shuffleQuestions: paperMode ? false : Boolean(values.shuffleQuestions),
      shuffleAnswers: paperMode ? false : Boolean(values.shuffleAnswers),
      paperMode,
      paperPhase: "answering"
    };
  }

  function formDataFromButton(button) {
    const form = button.closest("form");
    return form ? Object.fromEntries(new FormData(form).entries()) : {};
  }

  async function saveSetupDraft(notify = true) {
    const form = document.querySelector("[data-form='setup']");
    const options = form ? formOptions(form) : { ...DEFAULT_OPTIONS };
    const payload = { user_id: app.session?.user?.id || "local-user", options, updated_at: nowIso() };
    if (app.fixtureMode || !app.client || !app.session?.user?.id) {
      app.draft = payload;
      if (notify) {
        showToast("Setup saved for later.");
        setView({ name: "dashboard" });
      }
      return;
    }
    const { data, error } = await app.client.from("setup_drafts").upsert(payload, { onConflict: "user_id" }).select("*").single();
    if (error) throw error;
    app.draft = data;
    if (notify) {
      showToast("Setup saved for later.");
      setView({ name: "dashboard" });
    }
  }

  async function startFullExam(options) {
    const version = examVersions.find((candidate) => candidate.id === options.versionId) || examVersions[0];
    if (!version) throw new Error("No exam version found.");
    const orderedQuestions = prepareFullExamQuestions(version.questions, options);
    const attempt = await createAttempt({
      mode: "full",
      title: version.title,
      examVersionId: version.id,
      totalTimeSeconds: TOTAL_TIME_SECONDS,
      questions: orderedQuestions,
      options
    });
    setView({ name: "exam", attemptId: attempt.id });
  }

  async function startPractice(category, count, difficulty) {
    const pool = buildPracticePool(category, difficulty, count);
    const selected = window.CSC_PICK.distinct(pool, count).map((question, index) => ({ question, displayNumber: index + 1, originalItemNumber: question.itemNumber }));
    const attempt = await createAttempt({
      mode: "practice",
      title: `${sectionLabel(category)} Practice`,
      examVersionId: `practice-${slug(category)}-${Date.now()}`,
      practiceCategory: category,
      totalTimeSeconds: null,
      questions: selected,
      options: { showTimer: false, enablePause: true, shuffleQuestions: false, shuffleAnswers: false, difficulty, count }
    });
    setView({ name: "exam", attemptId: attempt.id });
  }

  async function createAttempt({ mode, title, examVersionId, practiceCategory, totalTimeSeconds, questions, options }) {
    const attemptId = crypto.randomUUID();
    const now = nowIso();
    const questionOrder = questions.map((entry) => entry.question.id);
    const attemptRow = {
      id: attemptId,
      user_id: app.session.user.id,
      mode,
      title,
      practice_category: practiceCategory || null,
      exam_version_id: examVersionId,
      status: "in_progress",
      started_at: now,
      elapsed_seconds: 0,
      current_question_index: 0,
      total_questions: questions.length,
      total_time_seconds: totalTimeSeconds,
      options: {
        ...(options || {}),
        timerClock: totalTimeSeconds ? { version: 1, elapsedAtAnchor: 0, anchoredAt: now } : null,
        telemetry: { version: 1, eventCount: 0, actionCounts: {}, visibility: { hiddenSeconds: 0, interruptions: 0 }, events: [] }
      },
      question_order: questionOrder
    };
    const answerRows = questions.map((entry, position) => answerSnapshot(attemptId, entry.question, position, entry.displayNumber || position + 1, options.shuffleAnswers));
    answerRows[0].visit_count = 1;
    answerRows[0].first_seen_at = now;
    answerRows[0].last_seen_at = now;

    let attempt;
    if (app.fixtureMode) {
      attempt = normalizeAttempt({ ...attemptRow, attempt_answers: answerRows });
    } else {
      const { data, error } = await app.client.from("attempts").insert(attemptRow).select("*").single();
      if (error) throw error;
      const answersResult = await app.client.from("attempt_answers").insert(answerRows).select("*");
      if (answersResult.error) throw answersResult.error;
      attempt = normalizeAttempt({ ...data, attempt_answers: answersResult.data || [] });
    }
    app.attempts.unshift(attempt);
    return attempt;
  }

  function answerSnapshot(attemptId, question, position, displayNumber, shuffleAnswers) {
    const now = nowIso();
    const snapshot = shuffledChoices(question, shuffleAnswers, position + 1);
    return {
      attempt_id: attemptId,
      user_id: app.session.user.id,
      question_id: question.id,
      position,
      display_number: displayNumber,
      original_item_number: question.itemNumber || displayNumber,
      section: question.section,
      subtopic: question.subtopic,
      csc_skill: question.cscSkill || question.subtopic,
      prompt: question.prompt,
      choices: snapshot.choices,
      correct_choice: snapshot.correctChoice,
      original_correct_choice: question.correctChoice,
      explanation: question.explanation || "",
      stimulus: question.stimulus || null,
      difficulty: question.difficulty || "medium",
      selected_choice: null,
      skipped: false,
      flagged: false,
      time_spent_seconds: 0,
      visit_count: 0,
      answer_changes: 0,
      changed_wrong_to_correct: 0,
      changed_correct_to_wrong: 0,
      answer_history: [],
      created_at: now,
      updated_at: now
    };
  }

  function prepareFullExamQuestions(versionQuestions, options) {
    const withDisplay = [];
    for (const group of SECTION_GROUPS) {
      const sectionQuestions = versionQuestions.filter((question) => question.section === group.section);
      const ordered = options.shuffleQuestions ? shuffleBlocks(sectionQuestions, `${options.versionId}-${group.section}`) : sectionQuestions;
      ordered.forEach((question, offset) => withDisplay.push({ question, displayNumber: group.start + offset, originalItemNumber: question.itemNumber }));
    }
    return withDisplay;
  }

  function shuffleBlocks(questions, seedText) {
    const blocks = [];
    const byStimulus = new Map();
    for (const question of questions) {
      const key = question.stimulus?.id || question.id;
      if (!byStimulus.has(key)) {
        byStimulus.set(key, []);
        blocks.push(byStimulus.get(key));
      }
      byStimulus.get(key).push(question);
    }
    return seededShuffle(blocks, hashCode(seedText)).flat();
  }

  // Each practice set is drawn fresh from the whole section: questions this user has never answered come first,
  // in a new order every time, and already-answered ones are used only when the unseen ones run out.
  function buildPracticePool(category, difficulty, count) {
    const section = questionBank.filter((question) => question.section === category);
    let pool = difficulty && difficulty !== "mixed" ? section.filter((question) => question.difficulty === difficulty) : section;
    if (pool.length < count) pool = section;
    const answered = new Set(toArray(app.attempts).flatMap((attempt) => Object.values(attempt.answers || {}).filter((answer) => answer.selected_choice).map((answer) => answer.question_id)));
    const seed = hashCode(`${category}-${difficulty}-${app.session.user.id}-${Date.now()}-${Math.random()}`);
    return [
      ...seededShuffle(pool.filter((question) => !answered.has(question.id)), seed),
      ...seededShuffle(pool.filter((question) => answered.has(question.id)), seed + 1)
    ];
  }

  function shuffledChoices(question, shouldShuffle, seed) {
    const sourceChoices = toArray(question.choices).slice(0, 4);
    if (!shouldShuffle) {
      return { choices: sourceChoices, correctChoice: question.correctChoice };
    }
    const shuffledTexts = seededShuffle(sourceChoices, hashCode(`${question.id}-${seed}`));
    const letters = ["A", "B", "C", "D"];
    const choices = shuffledTexts.map((choice, index) => ({ id: letters[index], text: choice.text }));
    const correctText = sourceChoices.find((choice) => choice.id === question.correctChoice)?.text;
    return { choices, correctChoice: choices.find((choice) => choice.text === correctText)?.id || "A" };
  }

  function ensureTelemetry(attempt) {
    attempt.options = { ...(attempt.options || {}) };
    attempt.options.telemetry = {
      version: 1,
      eventCount: 0,
      actionCounts: {},
      visibility: { hiddenSeconds: 0, interruptions: 0 },
      events: [],
      ...(attempt.options.telemetry || {})
    };
    return attempt.options.telemetry;
  }

  function recordAttemptEvent(attempt, type, data = {}) {
    if (!attempt) return;
    const telemetry = ensureTelemetry(attempt);
    const event = { type, at: nowIso(), questionId: currentAnswer(attempt)?.question_id || null, ...data };
    telemetry.events = [...toArray(telemetry.events), event].slice(-200);
    telemetry.eventCount = Number(telemetry.eventCount || 0) + 1;
    telemetry.actionCounts[type] = Number(telemetry.actionCounts[type] || 0) + 1;
    touchAttempt(attempt);
  }

  function recordVisibilityEvent(nextState) {
    const attempt = app.view.name === "exam" ? getAttempt(app.view.attemptId) : null;
    if (!attempt || attempt.status !== "in_progress") return;
    const now = performance.now();
    if (nextState === "hidden") materializeQuestionClock(attempt, now, true);
    const telemetry = ensureTelemetry(attempt);
    if (nextState === "hidden") {
      telemetry.visibility.interruptions = Number(telemetry.visibility.interruptions || 0) + 1;
      telemetry.visibility.hiddenStartedAt = nowIso();
      recordAttemptEvent(attempt, "visibility-hidden");
    } else {
      const hiddenAt = telemetry.visibility.hiddenStartedAt ? Date.parse(telemetry.visibility.hiddenStartedAt) : 0;
      if (hiddenAt) telemetry.visibility.hiddenSeconds = Number(telemetry.visibility.hiddenSeconds || 0) + Math.max(0, (Date.now() - hiddenAt) / 1000);
      delete telemetry.visibility.hiddenStartedAt;
      recordAttemptEvent(attempt, "visibility-visible");
    }
    app.visibilityStartedAt = now;
    attempt._lastQuestionTickMs = now;
    touchAttempt(attempt);
  }

  function ensureAttemptClock(attempt, at = Date.now()) {
    if (!attempt) return null;
    attempt.options = { ...(attempt.options || {}) };
    const existing = attempt.options.timerClock;
    if (existing && Number.isFinite(Number(existing.elapsedAtAnchor))) return existing;
    const elapsed = Math.max(0, Number(attempt.elapsed_seconds) || 0);
    attempt.options.timerClock = {
      version: 1,
      elapsedAtAnchor: elapsed,
      anchoredAt: attempt.status === "in_progress" ? new Date(at).toISOString() : null
    };
    return attempt.options.timerClock;
  }

  function effectiveElapsed(attempt, at = Date.now()) {
    if (!attempt) return 0;
    const clock = ensureAttemptClock(attempt, at);
    const stored = Math.max(0, Number(attempt.elapsed_seconds) || 0);
    if (attempt.status !== "in_progress" || !clock?.anchoredAt) return stored;
    const anchoredAt = Date.parse(clock.anchoredAt);
    if (!Number.isFinite(anchoredAt)) return stored;
    const elapsed = Number(clock.elapsedAtAnchor || 0) + Math.max(0, (at - anchoredAt) / 1000);
    return Math.max(stored, elapsed);
  }

  function materializeAttemptClock(attempt, at = Date.now(), keepRunning = attempt?.status === "in_progress") {
    if (!attempt) return 0;
    const max = Number(attempt.total_time_seconds) || Number.POSITIVE_INFINITY;
    const elapsed = Math.min(max, effectiveElapsed(attempt, at));
    attempt.elapsed_seconds = elapsed;
    attempt.options = { ...(attempt.options || {}), timerClock: { version: 1, elapsedAtAnchor: elapsed, anchoredAt: keepRunning ? new Date(at).toISOString() : null } };
    return elapsed;
  }

  function tickAttempt(attemptId) {
    const attempt = getAttempt(attemptId);
    if (!attempt || attempt.status !== "in_progress") return;
    const wallNow = Date.now();
    materializeAttemptClock(attempt, wallNow, true);
    materializeQuestionClock(attempt);
    touchAttempt(attempt);
    if (attempt.total_time_seconds && effectiveElapsed(attempt, wallNow) >= attempt.total_time_seconds) {
      beginTimeout(attempt);
      return;
    }
    updateExamTimerDom(attempt);
  }

  function materializeQuestionClock(attempt, at = performance.now(), countVisible = document.visibilityState === "visible") {
    if (!attempt) return 0;
    const last = Number(attempt._lastQuestionTickMs);
    attempt._lastQuestionTickMs = at;
    if (attempt.status !== "in_progress" || !countVisible || !Number.isFinite(last)) return 0;
    const delta = Math.max(0, Math.min(2.5, (at - last) / 1000));
    const answer = currentAnswer(attempt);
    if (!answer || delta <= 0) return 0;
    answer.time_spent_seconds += delta;
    answer.last_seen_at = nowIso();
    touchAnswer(attempt, answer.question_id);
    return delta;
  }

  function updateExamTimerDom(attempt) {
    const timer = document.querySelector(".exam-time-value");
    const answered = document.querySelector(".exam-answered-value");
    if (timer && attempt.options?.showTimer !== false) {
      const remaining = Math.max(0, Math.floor(timeRemaining(attempt)));
      timer.textContent = formatDuration(remaining);
      const box = timer.closest(".gx-timer");
      if (box && attempt.total_time_seconds) {
        box.classList.toggle("is-low", remaining <= 600);
        box.classList.toggle("is-critical", remaining <= 120);
        if (remaining <= 600 && remaining % 60 === 0) {
          box.classList.remove("is-pulse");
          void box.offsetWidth;
          box.classList.add("is-pulse");
        }
        gxFxTimerTick(attempt, remaining);
      }
    }
    if (answered) answered.textContent = String(answeredCount(attempt));
  }

  function beginTimeout(attempt) {
    if (isPaperAttempt(attempt)) {
      freezePaperAttempt(true);
      return;
    }
    if (app.modal === "timeout") return;
    app.modal = "timeout";
    renderExam();
    setTimeout(() => submitAttempt(attempt, true), 900);
  }

  async function freezePaperAttempt(timedOut = false) {
    const attempt = getAttempt(app.view.attemptId);
    if (!attempt || !isPaperAttempt(attempt)) return;
    materializeQuestionClock(attempt);
    materializeAttemptClock(attempt, Date.now(), false);
    attempt.status = "paused";
    attempt.paused_at = nowIso();
    attempt.timed_out = Boolean(timedOut);
    attempt.options = {
      ...(attempt.options || {}),
      paperMode: true,
      paperPhase: "scanning",
      paperFrozenAt: nowIso(),
      paperTimedOut: Boolean(timedOut)
    };
    recordAttemptEvent(attempt, timedOut ? "paper-timeout-frozen" : "paper-finish-frozen");
    touchAttempt(attempt);
    app.modal = null;
    try {
      await flushDirty({ immediate: true, throwOnError: true });
      app.paperSyncError = "";
    } catch (error) {
      app.paperSyncError = readableError(error);
    }
    renderExam();
  }

  async function retryPaperSync() {
    const attempt = getAttempt(app.view.attemptId);
    if (!attempt) return;
    touchAttempt(attempt);
    try {
      await flushDirty({ immediate: true, throwOnError: true });
      app.paperSyncError = "";
      showToast("Frozen checkpoint saved online.");
    } catch (error) {
      app.paperSyncError = readableError(error);
      render();
    }
  }

  async function paperSaveAndExit() {
    const attempt = getAttempt(app.view.attemptId);
    if (attempt) {
      touchAttempt(attempt);
      await flushDirty({ immediate: true, throwOnError: true });
    }
    setView({ name: "dashboard" });
  }

  function setPaperPhase(phase) {
    const attempt = getAttempt(app.view.attemptId);
    if (!attempt || !isPaperAttempt(attempt)) return;
    attempt.options = { ...(attempt.options || {}), paperPhase: phase };
    touchAttempt(attempt);
    renderExam();
  }

  function printPaperSheets(form) {
    const toolkit = window.CSC_PAPER_MODE;
    if (!toolkit) throw new Error("Paper sheet tools are unavailable.");
    const formVersionId = form ? formOptions(form).versionId : null;
    const attempt = app.view.name === "exam" ? getAttempt(app.view.attemptId) : null;
    const versionId = formVersionId || attempt?.exam_version_id || app.draft?.options?.versionId;
    const version = examVersions.find((candidate) => candidate.id === versionId) || examVersions[0];
    const label = `Mock Exam ${String(version?.number || 1).padStart(2, "0")}`;
    document.querySelector(".paper-print-root")?.remove();
    const printRoot = document.createElement("section");
    printRoot.className = "paper-print-root";
    printRoot.setAttribute("aria-hidden", "true");
    for (let pageIndex = 0; pageIndex < 2; pageIndex += 1) {
      const canvas = document.createElement("canvas");
      canvas.className = "paper-print-page";
      toolkit.drawSheet(canvas, pageIndex, label);
      printRoot.appendChild(canvas);
    }
    document.body.appendChild(printRoot);
    const cleanup = () => {
      window.removeEventListener("afterprint", cleanup);
      printRoot.remove();
    };
    window.addEventListener("afterprint", cleanup, { once: true });
    requestAnimationFrame(() => requestAnimationFrame(() => window.print()));
  }

  async function loadPaperScanFile(pageIndex, file) {
    if (!file) return;
    if (!/^image\/(jpeg|png)$/.test(file.type)) {
      showToast("Choose a JPG or PNG image.");
      return;
    }
    if (file.size > 24 * 1024 * 1024) {
      showToast("That image is larger than 24 MB. Export a smaller JPG or PNG.");
      return;
    }
    try {
      const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
      let canvas = document.createElement("canvas");
      canvas.width = bitmap.width;
      canvas.height = bitmap.height;
      canvas.getContext("2d", { alpha: false }).drawImage(bitmap, 0, 0);
      bitmap.close?.();
      const orientationImage = canvas.getContext("2d", { willReadFrequently: true }).getImageData(0, 0, canvas.width, canvas.height);
      const orientation = window.CSC_PAPER_MODE.orientationTurns(orientationImage);
      const turns = orientation.confidence >= 0.2 ? orientation.turns : canvas.width > canvas.height ? 1 : 0;
      for (let turn = 0; turn < turns; turn += 1) canvas = rotateCanvasClockwise(canvas);
      const detectionCanvas = document.createElement("canvas");
      const scale = Math.min(1, 520 / Math.max(canvas.width, canvas.height));
      detectionCanvas.width = Math.max(1, Math.round(canvas.width * scale));
      detectionCanvas.height = Math.max(1, Math.round(canvas.height * scale));
      detectionCanvas.getContext("2d", { alpha: false }).drawImage(canvas, 0, 0, detectionCanvas.width, detectionCanvas.height);
      const detection = window.CSC_PAPER_MODE.detectMarkers(detectionCanvas.getContext("2d").getImageData(0, 0, detectionCanvas.width, detectionCanvas.height));
      const markers = detection.points.map((point) => ({ x: point.x / scale, y: point.y / scale }));
      app.paperScans[pageIndex] = { canvas, markers, alignmentConfidence: detection.confidence, orientationConfidence: orientation.confidence, manuallyAdjusted: false, fileName: file.name };
      app.paperDetections = [];
      app.paperBlankConfirmed = false;
      render();
    } catch (error) {
      showToast(`Could not read that image: ${readableError(error)}`);
    }
  }

  function rotateCanvasClockwise(source) {
    const canvas = document.createElement("canvas");
    canvas.width = source.height;
    canvas.height = source.width;
    const context = canvas.getContext("2d", { alpha: false });
    context.translate(canvas.width, 0);
    context.rotate(Math.PI / 2);
    context.drawImage(source, 0, 0);
    return canvas;
  }

  function rotatePaperScan(pageIndex) {
    const scan = app.paperScans[pageIndex];
    if (!scan) return;
    scan.canvas = rotateCanvasClockwise(scan.canvas);
    scan.markers = window.CSC_PAPER_MODE.defaultMarkers(scan.canvas.width, scan.canvas.height);
    scan.alignmentConfidence = 0;
    scan.manuallyAdjusted = false;
    app.paperDetections = [];
    render();
  }

  function resetPaperCorners(pageIndex) {
    const scan = app.paperScans[pageIndex];
    if (!scan) return;
    scan.markers = window.CSC_PAPER_MODE.defaultMarkers(scan.canvas.width, scan.canvas.height);
    scan.alignmentConfidence = 0;
    scan.manuallyAdjusted = false;
    drawPaperAlignmentCanvas(pageIndex);
  }

  function paperCanvasPoint(canvas, event) {
    const rect = canvas.getBoundingClientRect();
    const scan = app.paperScans[Number(canvas.dataset.paperCanvas)];
    return {
      x: ((event.clientX - rect.left) / Math.max(1, rect.width)) * scan.canvas.width,
      y: ((event.clientY - rect.top) / Math.max(1, rect.height)) * scan.canvas.height
    };
  }

  function renderPaperScanCanvases() {
    app.paperScans.forEach((scan, pageIndex) => {
      if (scan) drawPaperAlignmentCanvas(pageIndex);
    });
  }

  function drawPaperAlignmentCanvas(pageIndex) {
    const scan = app.paperScans[pageIndex];
    const canvas = root.querySelector(`canvas[data-paper-canvas='${pageIndex}']`);
    if (!scan || !canvas) return;
    canvas.width = scan.canvas.width;
    canvas.height = scan.canvas.height;
    const context = canvas.getContext("2d", { alpha: false });
    context.drawImage(scan.canvas, 0, 0);
    context.save();
    context.strokeStyle = "#00e6df";
    context.fillStyle = "rgba(0, 230, 223, 0.18)";
    context.lineWidth = Math.max(4, scan.canvas.width / 350);
    context.beginPath();
    scan.markers.forEach((marker, index) => index ? context.lineTo(marker.x, marker.y) : context.moveTo(marker.x, marker.y));
    context.closePath();
    context.fill();
    context.stroke();
    scan.markers.forEach((marker, index) => {
      const radius = Math.max(18, scan.canvas.width / 60);
      context.fillStyle = "#00e6df";
      context.beginPath();
      context.arc(marker.x, marker.y, radius, 0, Math.PI * 2);
      context.fill();
      context.fillStyle = "#001319";
      context.font = `800 ${Math.max(18, scan.canvas.width / 62)}px Arial`;
      context.textAlign = "center";
      context.textBaseline = "middle";
      context.fillText(String(index + 1), marker.x, marker.y);
    });
    context.restore();
  }

  function analyzePaperSheets() {
    if (!app.paperScans.every(Boolean)) return;
    try {
      app.paperDetections = app.paperScans.flatMap((scan, pageIndex) => {
        const context = scan.canvas.getContext("2d", { willReadFrequently: true });
        const imageData = context.getImageData(0, 0, scan.canvas.width, scan.canvas.height);
        return window.CSC_PAPER_MODE.analyze(imageData, scan.markers, pageIndex);
      }).sort((left, right) => left.number - right.number);
      app.paperBlankConfirmed = false;
      setPaperPhase("review");
    } catch (error) {
      showToast(`Recognition could not run: ${readableError(error)}`);
    }
  }

  function normalizedPaperDetections() {
    const byNumber = new Map(app.paperDetections.map((item) => [item.number, item]));
    return Array.from({ length: 170 }, (_, index) => byNumber.get(index + 1) || { number: index + 1, choice: null, state: "blank", confidence: 0, reviewed: false });
  }

  function paperDetectionSummary(detections) {
    return detections.reduce((summary, item) => {
      summary[item.state] = Number(summary[item.state] || 0) + 1;
      return summary;
    }, { confident: 0, blank: 0, multiple: 0, low: 0 });
  }

  function setPaperDetectedAnswer(number, choice) {
    const detections = normalizedPaperDetections();
    const item = detections[number - 1];
    if (!item) return;
    item.choice = choice || null;
    item.state = choice ? "confident" : "blank";
    item.confidence = 1;
    item.reviewed = true;
    app.paperDetections = detections;
    app.paperBlankConfirmed = false;
    render();
  }

  async function confirmPaperGrade() {
    const attempt = getAttempt(app.view.attemptId);
    if (!attempt || !isPaperAttempt(attempt)) return;
    const detections = normalizedPaperDetections();
    const unresolved = detections.filter((item) => (item.state === "multiple" || item.state === "low") && !item.reviewed);
    const blanks = detections.filter((item) => !item.choice);
    if (unresolved.length) throw new Error(`Review ${unresolved.length} uncertain mark${unresolved.length === 1 ? "" : "s"} before grading.`);
    if (blanks.length && !app.paperBlankConfirmed) throw new Error("Confirm the intentional blank answers before grading.");
    const byDisplay = new Map(Object.values(attempt.answers).map((answer) => [answer.display_number, answer]));
    const importedAt = nowIso();
    for (const detection of detections) {
      const answer = byDisplay.get(detection.number);
      if (!answer) continue;
      answer.selected_choice = detection.choice || null;
      answer.skipped = !detection.choice;
      answer.first_answered_at = detection.choice ? importedAt : null;
      answer.last_answered_at = detection.choice ? importedAt : null;
      answer.answer_changes = 0;
      answer.changed_wrong_to_correct = 0;
      answer.changed_correct_to_wrong = 0;
      answer.answer_history = [{ action: "paper-import", choice: detection.choice || null, at: importedAt }];
      touchAnswer(attempt, answer.question_id);
    }
    attempt.options = { ...(attempt.options || {}), paperPhase: "submitting", paperImportedAt: importedAt, paperBlankCount: blanks.length };
    recordAttemptEvent(attempt, "paper-answers-confirmed", { blanks: blanks.length });
    touchAttempt(attempt);
    await flushDirty({ immediate: true, throwOnError: true });
    attempt.options = { ...(attempt.options || {}), paperPhase: "submitted" };
    await submitAttempt(attempt, Boolean(attempt.options?.paperTimedOut));
    app.paperScans = [null, null];
    app.paperDetections = [];
    app.paperBlankConfirmed = false;
  }

  function seedPaperReviewFixture() {
    app.paperDetections = Array.from({ length: 170 }, (_, index) => {
      const number = index + 1;
      if (number % 41 === 0) return { number, choice: null, state: "multiple", confidence: 0, reviewed: false };
      if (number % 29 === 0) return { number, choice: "B", state: "low", confidence: 0.52, reviewed: false };
      if (number % 23 === 0) return { number, choice: null, state: "blank", confidence: 0.9, reviewed: false };
      return { number, choice: ["A", "B", "C", "D"][number % 4], state: "confident", confidence: 0.94, reviewed: false };
    });
  }

  function syncPaperSubmissionPoll(attempt) {
    if (app.fixtureMode || !app.client || !app.session?.user?.id || !isPaperAttempt(attempt) || !["scanning", "review"].includes(paperPhase(attempt))) return;
    clearInterval(app.paperPollId);
    app.paperPollId = setInterval(async () => {
      try {
        const { data, error } = await app.client.from("attempts").select("status,submitted_at,score,percent,options,updated_at").eq("id", attempt.id).eq("user_id", app.session.user.id).single();
        if (error) throw error;
        if (data.status === "submitted" || data.status === "timed_out") {
          await loadUserData();
          setView({ name: "results", attemptId: attempt.id });
        }
      } catch {
        // The frozen local attempt remains recoverable; the normal sync warning handles failures.
      }
    }, PAPER_POLL_INTERVAL_MS);
  }

  function chooseAnswer(choice) {
    const attempt = getAttempt(app.view.attemptId);
    const answer = currentAnswer(attempt);
    if (!attempt || !answer || attempt.status !== "in_progress") return;
    if (attempt.mode === "practice" && gxChecked(answer)) return;
    const previous = answer.selected_choice;
    if (previous && previous !== choice) {
      answer.answer_changes += 1;
      if (previous !== answer.correct_choice && choice === answer.correct_choice) answer.changed_wrong_to_correct += 1;
      if (previous === answer.correct_choice && choice !== answer.correct_choice) answer.changed_correct_to_wrong += 1;
    }
    answer.selected_choice = choice;
    answer.skipped = false;
    answer.last_answered_at = nowIso();
    answer.first_answered_at = answer.first_answered_at || answer.last_answered_at;
    answer.answer_history = [...toArray(answer.answer_history), { action: "select", choice, at: answer.last_answered_at }];
    recordAttemptEvent(attempt, "answer-selected", { choice, previousChoice: previous || null });
    touchAnswer(attempt, answer.question_id);
    touchAttempt(attempt);
    const lift = 2 ** (Math.min(gxFlowCount(attempt), 12) / 12);
    playSound([[620 * lift, 0.055, "triangle", 0.04], [820 * lift, 0.045, "triangle", 0.025]]);
    renderExam();
  }

  function clearAnswer() {
    const attempt = getAttempt(app.view.attemptId);
    const answer = currentAnswer(attempt);
    if (!answer || attempt.status !== "in_progress") return;
    if (attempt.mode === "practice" && gxChecked(answer)) return;
    answer.selected_choice = null;
    answer.last_answered_at = nowIso();
    answer.answer_history = [...toArray(answer.answer_history), { action: "clear", at: answer.last_answered_at }];
    recordAttemptEvent(attempt, "answer-cleared");
    touchAnswer(attempt, answer.question_id);
    renderExam();
  }

  function skipQuestion() {
    const attempt = getAttempt(app.view.attemptId);
    const answer = currentAnswer(attempt);
    if (!answer || attempt.status !== "in_progress") return;
    answer.skipped = true;
    recordAttemptEvent(attempt, "skip");
    touchAnswer(attempt, answer.question_id);
    if (answer.position < attempt.total_questions - 1) {
      gxFxAdvance("skip");
      gotoQuestion(answer.position + 1);
    } else renderExam();
  }

  function toggleFlag() {
    const attempt = getAttempt(app.view.attemptId);
    const answer = currentAnswer(attempt);
    if (!answer) return;
    answer.flagged = !answer.flagged;
    playSound("pop");
    recordAttemptEvent(attempt, answer.flagged ? "flag" : "unflag");
    touchAnswer(attempt, answer.question_id);
    renderExam();
  }

  function navigateQuestion(delta) {
    const attempt = getAttempt(app.view.attemptId);
    if (!attempt) return;
    const answer = currentAnswer(attempt);
    if (delta > 0 && answer && !answer.selected_choice && !isPaperAttempt(attempt)) {
      showToast("Choose an answer or use Skip.");
      return;
    }
    if (delta > 0 && attempt.current_question_index < attempt.total_questions - 1) gxFxAdvance("next");
    gotoQuestion(Math.min(Math.max(0, attempt.current_question_index + delta), attempt.total_questions - 1), delta > 0 ? "next" : "previous");
  }

  function gotoQuestion(index, source = "chip") {
    const attempt = getAttempt(app.view.attemptId);
    if (!attempt || index < 0 || index >= attempt.total_questions) return;
    materializeQuestionClock(attempt);
    recordAttemptEvent(attempt, "navigate", { source, from: attempt.current_question_index, to: index });
    attempt.current_question_index = index;
    app.examNavOpen = false;
    const answer = currentAnswer(attempt);
    if (answer) {
      answer.visit_count = (answer.visit_count || 0) + 1;
      answer.first_seen_at = answer.first_seen_at || nowIso();
      answer.last_seen_at = nowIso();
      touchAnswer(attempt, answer.question_id);
    }
    touchAttempt(attempt);
    renderExam();
  }

  async function pauseAttempt() {
    const attempt = getAttempt(app.view.attemptId);
    if (!attempt || attempt.options?.enablePause === false) return;
    materializeQuestionClock(attempt);
    materializeAttemptClock(attempt, Date.now(), false);
    attempt.status = "paused";
    attempt.paused_at = nowIso();
    touchAttempt(attempt);
    // Show the pause at once; the local recovery copy is already written, and the cloud save follows.
    renderExam();
    syncPauseEvent(attempt, () => app.client.from("pause_events").insert({ attempt_id: attempt.id, user_id: app.session.user.id, paused_at: attempt.paused_at }));
  }

  // Pause/resume bookkeeping runs after the screen updates, so the button responds immediately.
  async function syncPauseEvent(attempt, write) {
    try {
      if (!app.fixtureMode && app.client && app.session?.user?.id) {
        const { error } = await write();
        if (error) throw error;
      }
      await flushDirty({ immediate: true });
    } catch {
      showToast("Saved on this device. It will sync online when the connection returns.");
    }
  }

  async function resumePausedAttempt() {
    const attempt = getAttempt(app.view.attemptId);
    if (!attempt) return;
    attempt.status = "in_progress";
    attempt.paused_at = null;
    materializeAttemptClock(attempt, Date.now(), true);
    touchAttempt(attempt);
    renderExam();
    syncPauseEvent(attempt, () => app.client.from("pause_events").update({ resumed_at: nowIso() }).eq("attempt_id", attempt.id).is("resumed_at", null));
  }

  async function saveAndExit() {
    const attempt = getAttempt(app.view.attemptId);
    if (attempt && attempt.status === "in_progress") {
      materializeQuestionClock(attempt);
      materializeAttemptClock(attempt, Date.now(), false);
      attempt.status = "paused";
      attempt.paused_at = nowIso();
      recordAttemptEvent(attempt, "save-and-exit");
      touchAttempt(attempt);
    }
    await flushDirty({ immediate: true });
    closeModal(false);
    setView({ name: "dashboard" });
  }

  async function submitCurrentAttempt(timedOut) {
    const attempt = getAttempt(app.view.attemptId);
    if (!attempt) return;
    await submitAttempt(attempt, timedOut);
  }

  async function submitAttempt(attempt, timedOut) {
    materializeQuestionClock(attempt);
    materializeAttemptClock(attempt, Date.now(), false);
    attempt.status = timedOut ? "timed_out" : "submitted";
    attempt.timed_out = timedOut;
    attempt.submitted_at = nowIso();
    attempt.score = scoreAttempt(attempt);
    attempt.percent = resultPercent(attempt);
    touchAttempt(attempt);
    Object.values(attempt.answers).forEach((answer) => touchAnswer(attempt, answer.question_id));
    await flushDirty({ immediate: true });
    app.modal = null;
    setView({ name: "results", attemptId: attempt.id });
    if (!app.fixtureMode && soUnsaved(attempt)) showToast("Not saved online yet. Keep this page open; it will keep trying.");
  }

  function resumeActiveAttempt() {
    const open = app.attempts.filter((candidate) => (candidate.status === "in_progress" || candidate.status === "paused") && !soRun(candidate));
    const attempt = open.find((candidate) => candidate.mode === "full") || open[0];
    if (!attempt) return;
    setView({ name: "exam", attemptId: attempt.id });
  }

  function openAttempt(attemptId) {
    const attempt = getAttempt(attemptId);
    if (!attempt) return;
    if (attempt.status === "submitted" || attempt.status === "timed_out") setView({ name: soRun(attempt) ? "solo-end" : "results", attemptId });
    else setView({ name: soRun(attempt) ? "solo" : "exam", attemptId });
  }

  function jumpToFirst(predicate) {
    const attempt = getAttempt(app.view.attemptId);
    const answer = Object.values(attempt.answers).sort(byPosition).find(predicate);
    closeModal(false);
    if (answer) {
      attempt.current_question_index = answer.position;
      renderExam();
    } else {
      showToast("No matching questions.");
    }
  }

  function moveReview(delta) {
    const attempt = getAttempt(app.view.attemptId);
    const filtered = filteredReviewAnswers(attempt, app.reviewFilter);
    const nextIndex = Math.min(Math.max(0, (app.view.index || 0) + delta), filtered.length - 1);
    setView({ ...app.view, index: nextIndex });
  }

  function setReviewFilter(filter) {
    app.reviewFilter = filter;
    setView({ ...app.view, index: 0 });
  }

  async function deleteAttempt(attemptId) {
    app.dialogTarget = attemptId;
    app.modal = "delete-attempt";
    render();
  }

  async function confirmDeleteAttempt() {
    const attemptId = app.dialogTarget;
    if (!attemptId) return;
    const { error } = await app.client.from("attempts").delete().eq("id", attemptId).eq("user_id", app.session.user.id);
    if (error) throw error;
    app.attempts = app.attempts.filter((attempt) => attempt.id !== attemptId);
    closeModal(false);
    render();
  }

  function touchAttempt(attempt) {
    app.dirtyAttempts.add(attempt.id);
    scheduleFlush();
  }

  function touchAnswer(attempt, questionId) {
    app.dirtyAnswers.add(`${attempt.id}|${questionId}`);
    persistAttemptRecovery(attempt);
    scheduleFlush();
  }

  function scheduleFlush() {
    if (app.syncTimer) return;
    app.syncTimer = setTimeout(() => {
      app.syncTimer = null;
      flushDirty();
    }, SYNC_INTERVAL_MS);
  }

  async function flushDirty(options = {}) {
    if (!app.client) return;
    if (app.flushing) {
      await new Promise((resolve) => {
        const waitForFlush = () => app.flushing ? setTimeout(waitForFlush, 10) : resolve();
        waitForFlush();
      });
    }
    if (!app.dirtyAttempts.size && !app.dirtyAnswers.size) return;
    app.flushing = true;
    clearTimeout(app.syncTimer);
    app.syncTimer = null;
    let attemptsToSync = [];
    let answerKeys = [];
    let syncSucceeded = false;
    let settled = false;
    try {
      attemptsToSync = Array.from(app.dirtyAttempts).map(getAttempt).filter((attempt) => attempt && !attempt.lean);
      // A lean run has no question text or activity log: saving it would blank the saved ones.
      answerKeys = Array.from(app.dirtyAnswers).filter((key) => !getAttempt(key.split("|")[0])?.lean);
      const answersToSync = answerKeys.map((key) => {
        const [attemptId, questionId] = key.split("|");
        const attempt = getAttempt(attemptId);
        return attempt?.answers?.[questionId];
      }).filter(Boolean);
      // Copied now, before any waiting: a submit pressed during this save must not go out ahead of its own answers.
      const attemptPayloads = attemptsToSync.map((attempt) => [attempt.id, {
        status: attempt.status,
        elapsed_seconds: persistedSeconds(attempt.elapsed_seconds),
        current_question_index: attempt.current_question_index,
        score: attempt.score ?? null,
        percent: attempt.percent ?? null,
        options: attempt.options || {},
        timed_out: attempt.timed_out || false,
        submitted_at: attempt.submitted_at || null,
        paused_at: attempt.paused_at || null
      }]);

      app.dirtyAttempts.clear();
      app.dirtyAnswers.clear();

      // Answers first: the attempt's updated_at is what makes this device's recovery copy count as older, so it may
      // only move forward once the answers it covers are saved (a page closed in between used to lose them).
      if (answersToSync.length) {
        const { error } = await app.client.from("attempt_answers").upsert(answersToSync.map(dbAnswerPayload), { onConflict: "attempt_id,question_id" });
        if (error) throw error;
      }

      for (const [attemptId, payload] of attemptPayloads) {
        const { error } = await app.client.from("attempts").update({ ...payload, updated_at: nowIso() }).eq("id", attemptId).eq("user_id", app.session.user.id);
        if (error) throw error;
      }
      syncSucceeded = true;
    } catch (error) {
      attemptsToSync.forEach((attempt) => app.dirtyAttempts.add(attempt.id));
      answerKeys.forEach((key) => app.dirtyAnswers.add(key));
      settled = await settleRefusedSave(error, new Set([...app.dirtyAttempts, ...answerKeys.map((key) => key.split("|")[0])]));
      if (!settled) {
        if (!options.immediate) scheduleFlush();
        if (!options.immediate) showToast(`Sync issue: ${readableError(error)}`);
        if (options.throwOnError) throw error;
      }
    } finally {
      app.flushing = false;
      if (syncSucceeded) {
        const syncedAttemptIds = new Set([
          ...attemptsToSync.map((attempt) => attempt.id),
          ...answerKeys.map((key) => key.split("|")[0])
        ]);
        syncedAttemptIds.forEach((attemptId) => {
          const hasPendingAttempt = app.dirtyAttempts.has(attemptId);
          const hasPendingAnswer = Array.from(app.dirtyAnswers).some((key) => key.startsWith(`${attemptId}|`));
          if (!hasPendingAttempt && !hasPendingAnswer) clearAttemptRecovery(attemptId);
        });
      }
      if (app.dirtyAttempts.size || app.dirtyAnswers.size) scheduleFlush();
    }
    // Each round takes at least one attempt out of the queue, so this ends.
    if (settled) return flushDirty(options);
  }

  // The database refuses changes to an attempt that was submitted (PT409) or deleted (23503, 42501) in another tab or
  // device. Retrying can never work, so the saved version replaces this tab's copy and the person is told. This device's
  // recovery copy is left in place. Returns false when nothing was settled, so the caller retries as usual.
  async function settleRefusedSave(error, attemptIds) {
    if (!["PT409", "23503", "42501"].includes(error?.code)) return false;
    const userId = app.session?.user?.id;
    let saved;
    try {
      const rows = await readFullRuns([...attemptIds]);
      if (app.session?.user?.id !== userId) return false;
      saved = new Map(rows.map((row) => [row.id, row]));
    } catch {
      return false;
    }
    let notice = "";
    for (const id of attemptIds) {
      const row = saved.get(id);
      if (row && !["submitted", "timed_out"].includes(row.status)) continue;
      app.dirtyAttempts.delete(id);
      [...app.dirtyAnswers].filter((key) => key.startsWith(`${id}|`)).forEach((key) => app.dirtyAnswers.delete(key));
      app.attempts = row ? app.attempts.map((attempt) => (attempt.id === id ? normalizeAttempt(row) : attempt)) : app.attempts.filter((attempt) => attempt.id !== id);
      notice = row
        ? "This run was already submitted in another tab or device. Showing that saved result; later changes here were not added."
        : "This run was deleted in another tab or device, so changes here can't be saved.";
      if (app.view.attemptId !== id) continue;
      app.modal = null;
      if (row) openAttempt(id);
      else setView({ name: "dashboard" });
    }
    if (notice) showToast(notice);
    return Boolean(notice);
  }

  function dbAnswerPayload(answer) {
    return {
      attempt_id: answer.attempt_id,
      user_id: answer.user_id,
      question_id: answer.question_id,
      position: answer.position,
      display_number: answer.display_number,
      original_item_number: answer.original_item_number,
      section: answer.section,
      subtopic: answer.subtopic,
      csc_skill: answer.csc_skill,
      prompt: answer.prompt,
      choices: answer.choices,
      correct_choice: answer.correct_choice,
      original_correct_choice: answer.original_correct_choice,
      explanation: answer.explanation,
      stimulus: answer.stimulus,
      difficulty: answer.difficulty,
      selected_choice: answer.selected_choice,
      skipped: answer.skipped,
      flagged: answer.flagged,
      time_spent_seconds: persistedSeconds(answer.time_spent_seconds),
      visit_count: answer.visit_count,
      first_seen_at: answer.first_seen_at || null,
      last_seen_at: answer.last_seen_at || null,
      first_answered_at: answer.first_answered_at || null,
      last_answered_at: answer.last_answered_at || null,
      answer_changes: answer.answer_changes,
      changed_wrong_to_correct: answer.changed_wrong_to_correct,
      changed_correct_to_wrong: answer.changed_correct_to_wrong,
      answer_history: toArray(answer.answer_history).slice(-100), // the database limits the size of a row
      updated_at: nowIso()
    };
  }

  function getAttempt(attemptId) {
    return app.attempts.find((attempt) => attempt.id === attemptId);
  }

  function currentAnswer(attempt) {
    if (!attempt?.answers || attempt.lean) return null;
    return Object.values(attempt.answers).find((answer) => answer.position === attempt.current_question_index);
  }

  function linkedStimulusAnswers(attempt, answer) {
    const stimulusId = answer.stimulus?.id;
    const items = stimulusId
      ? Object.values(attempt.answers).filter((candidate) => candidate.stimulus?.id === stimulusId).sort(byPosition)
      : [answer];
    const presentation = stimulusPresentation(answer.stimulus);
    return {
      label: answer.stimulus?.label || (items.length > 1 ? `${presentation.noun[0].toUpperCase()}${presentation.noun.slice(1)} for Items ${items[0].display_number}-${items[items.length - 1].display_number}` : "Reference"),
      items
    };
  }

  function filteredReviewAnswers(attempt, filter) {
    if (!attempt?.answers) return [];
    const answers = Object.values(attempt.answers).sort(byPosition);
    if (filter === "wrong") return answers.filter((answer) => answer.selected_choice !== answer.correct_choice);
    if (filter === "correct") return answers.filter((answer) => answer.selected_choice === answer.correct_choice);
    if (filter === "flagged") return answers.filter((answer) => answer.flagged);
    return answers;
  }

  function reviewNavigatorWindow(items, currentIndex) {
    if (!items.length) return { items: [], label: "No items" };
    const pageSize = 40;
    const pageStart = Math.max(0, Math.min(items.length - pageSize, Math.floor(currentIndex / pageSize) * pageSize));
    const visible = items.slice(pageStart, pageStart + pageSize).map((item, offset) => ({ item, itemIndex: pageStart + offset }));
    const first = visible[0]?.item.display_number;
    const last = visible[visible.length - 1]?.item.display_number;
    return {
      items: visible,
      label: items.length > pageSize ? `Showing items ${first}-${last} of ${items.length}` : `${items.length} item${items.length === 1 ? "" : "s"}`
    };
  }

  function wrongAnswers(attempt) {
    return Object.values(attempt.answers).filter((answer) => answer.selected_choice !== answer.correct_choice);
  }

  function completedAttempts() {
    return app.attempts.filter((attempt) => attempt.status === "submitted" || attempt.status === "timed_out");
  }

  function scoreAttempt(attempt) {
    return Object.values(attempt.answers).reduce((sum, answer) => sum + (answer.selected_choice === answer.correct_choice ? 1 : 0), 0);
  }

  function resultPercent(attempt) {
    return attempt.total_questions ? (scoreAttempt(attempt) / attempt.total_questions) * 100 : 0;
  }

  function answeredCount(attempt) {
    return Object.values(attempt.answers).filter((answer) => answer.selected_choice).length;
  }

  function unansweredCount(attempt) {
    return attempt.total_questions - answeredCount(attempt);
  }

  function skippedCount(attempt) {
    return Object.values(attempt.answers).filter((answer) => answer.skipped && !answer.selected_choice).length;
  }

  function flaggedCount(attempt) {
    return Object.values(attempt.answers).filter((answer) => answer.flagged).length;
  }

  function visitedCount(attempt) {
    return Object.values(attempt.answers).filter((answer) => answer.visit_count > 0).length;
  }

  function wrongAnswerCount(attempts) {
    return attempts.reduce((sum, attempt) => sum + wrongAnswers(attempt).length, 0);
  }

  function timeRemaining(attempt) {
    if (!attempt.total_time_seconds) return 0;
    return Math.max(0, attempt.total_time_seconds - effectiveElapsed(attempt));
  }

  function sectionStats(attempt) {
    const stats = new Map();
    for (const answer of Object.values(attempt.answers)) {
      const row = stats.get(answer.section) || { section: answer.section, correct: 0, total: 0, time: 0 };
      row.total += 1;
      row.time += answer.time_spent_seconds || 0;
      if (answer.selected_choice === answer.correct_choice) row.correct += 1;
      stats.set(answer.section, row);
    }
    return Array.from(stats.values()).map((row) => ({
      ...row,
      percent: row.total ? (row.correct / row.total) * 100 : 0,
      averageTime: row.total ? row.time / row.total : 0
    }));
  }

  function performanceInsights(attempt) {
    const answers = Object.values(attempt.answers);
    const timed = answers.filter((answer) => answer.time_spent_seconds > 0);
    const sortedByTime = timed.slice().sort((a, b) => a.time_spent_seconds - b.time_spent_seconds);
    const stats = sectionStats(attempt);
    const byAccuracy = stats.slice().sort((a, b) => a.percent - b.percent);
    const bySpeed = stats.slice().sort((a, b) => a.averageTime - b.averageTime);
    const weakest = byAccuracy[0];
    return {
      averageTime: timed.length ? timed.reduce((sum, answer) => sum + answer.time_spent_seconds, 0) / timed.length : 0,
      fastest: sortedByTime[0],
      slowest: sortedByTime[sortedByTime.length - 1],
      fastestSection: bySpeed[0],
      slowestSection: bySpeed[bySpeed.length - 1],
      weakest,
      strongest: byAccuracy[byAccuracy.length - 1],
      changed: answers.reduce((sum, answer) => sum + (answer.answer_changes || 0), 0),
      wrongToCorrect: answers.reduce((sum, answer) => sum + (answer.changed_wrong_to_correct || 0), 0),
      correctToWrong: answers.reduce((sum, answer) => sum + (answer.changed_correct_to_wrong || 0), 0),
      recommendation: weakest ? `Practice ${sectionLabel(weakest.section)}` : "Take another full mock"
    };
  }

  function selectRunInsights(attempt) {
    const answers = Object.values(attempt.answers).sort(byPosition);
    const summary = performanceInsights(attempt);
    const stats = sectionStats(attempt);
    const topicStats = groupedAnswerStats(answers, (answer) => answer.subtopic || answer.csc_skill || "Other").filter((row) => row.total >= 3);
    const difficultyStats = groupedAnswerStats(answers, (answer) => statusLabel(answer.difficulty || "mixed")).filter((row) => row.total >= 3);
    const topicAscending = topicStats.slice().sort((left, right) => left.percent - right.percent || right.total - left.total || left.label.localeCompare(right.label));
    const topicDescending = topicAscending.slice().reverse();
    const isPractice = attempt.mode === "practice";
    const candidates = [];
    const add = (entry, condition = true) => {
      if (condition && entry?.value !== undefined && entry?.value !== null && String(entry.value).trim()) candidates.push(entry);
    };

    if (isPractice) {
      add({ icon: "target", title: "Focus Topic", value: topicAscending[0]?.label, detail: `${Math.round(topicAscending[0]?.percent || 0)}% across ${topicAscending[0]?.total || 0} items`, tone: "red" }, topicAscending.length > 1);
      add({ icon: "trophy", title: "Strong Topic", value: topicDescending[0]?.label, detail: `${Math.round(topicDescending[0]?.percent || 0)}% across ${topicDescending[0]?.total || 0} items`, tone: "green" }, topicDescending.length > 1);
      const difficulty = difficultyStats.slice().sort((left, right) => left.percent - right.percent || left.label.localeCompare(right.label))[0];
      add({ icon: "brain-circuit", title: "Difficulty Check", value: difficulty?.label, detail: `${Math.round(difficulty?.percent || 0)}% across ${difficulty?.total || 0} items`, tone: "purple" }, Boolean(difficulty));
    } else {
      add({ icon: "target", title: "Weakest Section", value: summary.weakest?.section, detail: `${Math.round(summary.weakest?.percent || 0)}% accuracy`, tone: "red" }, Boolean(summary.weakest));
      add({ icon: "trophy", title: "Strongest Section", value: summary.strongest?.section, detail: `${Math.round(summary.strongest?.percent || 0)}% accuracy`, tone: "green" }, Boolean(summary.strongest));
      add({ icon: "notebook-tabs", title: "Most Missed Topic", value: topicAscending[0]?.label, detail: `${topicAscending[0]?.total - topicAscending[0]?.correct} missed of ${topicAscending[0]?.total}`, tone: "purple" }, Boolean(topicAscending[0]));
    }

    add({ icon: "timer", title: "Fastest Question", value: formatDuration(summary.fastest?.time_spent_seconds), detail: `Item ${summary.fastest?.display_number}`, tone: "cyan" }, Boolean(summary.fastest));
    add({ icon: "timer", title: "Longest Question", value: formatDuration(summary.slowest?.time_spent_seconds), detail: `Item ${summary.slowest?.display_number}`, tone: "amber" }, Boolean(summary.slowest));
    add({ icon: "brain-circuit", title: "Answer Changes", value: String(summary.changed), detail: `${summary.wrongToCorrect} improved / ${summary.correctToWrong} lost`, tone: "purple" }, !isPaperAttempt(attempt));
    add({ icon: "notebook-tabs", title: "Review Load", value: `${skippedCount(attempt) + unansweredCount(attempt) + flaggedCount(attempt)}`, detail: `${skippedCount(attempt)} skipped / ${flaggedCount(attempt)} flagged`, tone: "blue" });
    add({ icon: "circle-check", title: "Longest Correct Streak", value: String(longestCorrectStreak(answers)), detail: "Consecutive correct answers", tone: "green" });
    add({ icon: "target", title: "Coverage", value: `${answeredCount(attempt)} / ${attempt.total_questions}`, detail: unansweredCount(attempt) ? `${unansweredCount(attempt)} unanswered` : "Every item answered", tone: "cyan" });
    if (attempt.total_time_seconds) {
      const unused = Math.max(0, attempt.total_time_seconds - Number(attempt.elapsed_seconds || 0));
      add({ icon: "timer", title: unused > 0 ? "Time Remaining" : "Time Used", value: formatDuration(unused > 0 ? unused : attempt.elapsed_seconds), detail: unused > 0 ? "Unused at submission" : "Full timer used", tone: "amber" });
    }
    add({ icon: "target", title: "Overall Accuracy", value: `${Math.round(resultPercent(attempt))}%`, detail: `${scoreAttempt(attempt)} of ${attempt.total_questions} correct`, tone: "cyan" });
    add({ icon: "history", title: "Questions Visited", value: String(visitedCount(attempt)), detail: `${Math.max(0, attempt.total_questions - visitedCount(attempt))} not revisited`, tone: "blue" });

    const selected = [];
    const seen = new Set();
    for (const candidate of candidates) {
      if (seen.has(candidate.title)) continue;
      seen.add(candidate.title);
      selected.push(candidate);
      if (selected.length === 6) break;
    }
    return selected;
  }

  function groupedAnswerStats(answers, labelFor) {
    const groups = new Map();
    for (const answer of answers) {
      const label = String(labelFor(answer) || "Other").trim() || "Other";
      const row = groups.get(label) || { label, total: 0, correct: 0 };
      row.total += 1;
      if (answer.selected_choice === answer.correct_choice) row.correct += 1;
      groups.set(label, row);
    }
    return [...groups.values()].map((row) => ({ ...row, percent: row.total ? (row.correct / row.total) * 100 : 0 }));
  }

  function longestCorrectStreak(answers) {
    let best = 0;
    let current = 0;
    for (const answer of answers) {
      if (answer.selected_choice === answer.correct_choice) {
        current += 1;
        best = Math.max(best, current);
      } else {
        current = 0;
      }
    }
    return best;
  }

  function categoryPerformance(attempts) {
    const output = {};
    for (const section of SECTION_GROUPS.map((group) => group.section)) {
      const related = attempts.flatMap((attempt) => Object.values(attempt.answers).filter((answer) => answer.section === section));
      if (!related.length) continue;
      const correct = related.filter((answer) => answer.selected_choice === answer.correct_choice).length;
      const lastAttempt = attempts.find((attempt) => Object.values(attempt.answers).some((answer) => answer.section === section));
      output[section] = {
        percent: (correct / related.length) * 100,
        answered: related.filter((answer) => answer.selected_choice).length,
        last: lastAttempt?.submitted_at || lastAttempt?.started_at
      };
    }
    return output;
  }

  function averagePercent(attempts) {
    if (!attempts.length) return null;
    return attempts.reduce((sum, attempt) => sum + resultPercent(attempt), 0) / attempts.length;
  }

  function activeDays(attempts) {
    return new Set(attempts.map((attempt) => new Date(attempt.started_at).toDateString())).size;
  }

  function filteredAttemptsByTab(attempts, tab) {
    if (tab === "full") return attempts.filter((attempt) => attempt.mode === "full");
    if (tab === "practice" || tab === "quick") return attempts.filter((attempt) => attempt.mode === "practice");
    if (tab === "review") return attempts.filter((attempt) => flaggedCount(attempt) || wrongAnswers(attempt).length);
    return attempts;
  }

  function statusText(answer) {
    if (answer.selected_choice) return "Answered";
    if (answer.skipped) return "Skipped";
    return "Unanswered";
  }

  function answerStatus(answer) {
    if (answer.selected_choice) return "answered";
    if (answer.skipped) return "skipped";
    return "blank";
  }

  function statusLabel(status) {
    return String(status || "").replaceAll("_", " ").replace(/\b\w/g, (letter) => letter.toUpperCase());
  }

  function examTitle(attempt) {
    if (attempt.mode === "practice") return attempt.title || `${sectionLabel(attempt.practice_category || "Verbal Ability")} Practice`;
    const version = examVersions.find((candidate) => candidate.id === attempt.exam_version_id);
    const fallbackNumber = String(attempt.title || "").match(/(?:version|mock)\s*(\d+)/i)?.[1];
    const number = version?.number || fallbackNumber;
    return number ? `Mock Exam ${String(number).padStart(2, "0")}` : "Mock Exam";
  }

  function sectionLabel(section) {
    return SECTION_GROUPS.find((group) => group.section === section)?.label || section;
  }

  function firstName(value) {
    return String(value || "Reviewer").trim().split(/\s+/)[0] || "Reviewer";
  }

  function toneForSection(section) {
    return SECTION_GROUPS.find((group) => group.section === section)?.tone || "";
  }

  function filterLabel(filter) {
    return { all: "All", wrong: "Wrong", correct: "Correct", flagged: "Flagged" }[filter] || filter;
  }

  function openModal(name) {
    app.audioMenuOpen = false;
    if (name === "profile") app.accountAvatarDraft = Number(app.profile?.avatar_preset || 0);
    if (name === "password") app.dialogError = "";
    app.modalReturn = name === "password" && !app.passwordRecovery ? "profile" : null;
    app.modal = name;
    render();
  }

  function closeModal(rerender = true) {
    if (app.modal === "password") app.passwordRecovery = false;
    if (app.modalReturn && app.modal === "password") {
      app.modal = app.modalReturn;
      app.modalReturn = null;
      app.dialogError = "";
      if (rerender) render();
      return;
    }
    app.modal = null;
    app.modalReturn = null;
    app.dialogError = "";
    app.accountAvatarDraft = null;
    if (rerender) render();
  }

  function showToast(message) {
    app.toast = message;
    render();
    dismissToastLater(message);
  }

  function dismissToastLater(message) {
    setTimeout(() => {
      if (app.toast === message) {
        app.toast = "";
        render();
      }
    }, 3600);
  }

  function nowIso() {
    return new Date().toISOString();
  }

  function persistedSeconds(value) {
    return Math.max(0, Math.floor(Number(value) || 0));
  }

  function formatDuration(seconds) {
    const safe = Math.max(0, Math.floor(Number(seconds) || 0));
    const hours = Math.floor(safe / 3600);
    const minutes = Math.floor((safe % 3600) / 60);
    const secs = safe % 60;
    if (hours) return `${hours}:${String(minutes).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
    return `${minutes}:${String(secs).padStart(2, "0")}`;
  }

  function formatDate(value) {
    if (!value) return "--";
    return new Intl.DateTimeFormat(undefined, { month: "short", day: "numeric", year: "numeric" }).format(new Date(value));
  }

  function initials(name) {
    return String(name || "Reviewer").split(/\s+/).filter(Boolean).slice(0, 2).map((part) => part[0]?.toUpperCase()).join("") || "R";
  }

  function byPosition(a, b) {
    return a.position - b.position;
  }

  function seededShuffle(items, seed) {
    const output = items.slice();
    let state = seed >>> 0;
    for (let index = output.length - 1; index > 0; index -= 1) {
      state = (state * 1664525 + 1013904223) >>> 0;
      const swap = state % (index + 1);
      [output[index], output[swap]] = [output[swap], output[index]];
    }
    return output;
  }

  function hashCode(value) {
    return String(value).split("").reduce((hash, char) => ((hash << 5) - hash + char.charCodeAt(0)) >>> 0, 2166136261);
  }

  function slug(value) {
    return String(value).toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
  }

  function escapeHtml(value) {
    return String(value ?? "")
      .replaceAll("&", "&amp;")
      .replaceAll("<", "&lt;")
      .replaceAll(">", "&gt;")
      .replaceAll('"', "&quot;")
      .replaceAll("'", "&#039;");
  }

  function escapeAttr(value) {
    return escapeHtml(value);
  }

  function readableError(error) {
    return error?.message || String(error || "Something went wrong.");
  }

  function localIcon(name, className = "") {
    return `<span class="local-icon ${escapeAttr(className)}" style="--local-icon:url('assets/icons/${escapeAttr(name)}.svg')" aria-hidden="true"></span>`;
  }

  function icon(name) {
    const paths = {
      spark: "M12 2l1.8 6.2L20 10l-6.2 1.8L12 18l-1.8-6.2L4 10l6.2-1.8L12 2z",
      arrow: "M5 12h14m-6-6l6 6-6 6",
      plus: "M12 5v14M5 12h14",
      shield: "M12 3l7 3v5c0 5-3.2 8.2-7 10-3.8-1.8-7-5-7-10V6l7-3z",
      switch: "M7 7h10l-3-3m3 13H7l3 3",
      edit: "M4 20h4L18 10l-4-4L4 16v4z",
      play: "M8 5v14l11-7-11-7z",
      review: "M5 4h14v16H5zM8 8h8M8 12h8M8 16h5",
      home: "M3 11l9-8 9 8v9h-6v-6H9v6H3v-9z",
      back: "M19 12H5m6-6l-6 6 6 6",
      save: "M5 3h12l2 2v16H5zM8 3v6h8V3M8 21v-7h8v7",
      pause: "M7 5h4v14H7zM13 5h4v14h-4z",
      submit: "M4 12l6 6L20 6",
      clear: "M6 6l12 12M18 6L6 18",
      flag: "M6 21V4h11l-2 5 2 5H6",
      skip: "M5 5l8 7-8 7V5zm9 0h3v14h-3V5z",
      x: "M6 6l12 12M18 6L6 18",
      key: "M14 10a4 4 0 1 0-3.5 4l-1.5 1.5H7v2H5v2H3v-3.5L8.5 10.5A4 4 0 0 0 14 10z",
      lock: "M7 11V8a5 5 0 0 1 10 0v3M6 11h12v10H6z",
      eye: "M2 12s3.5-6 10-6 10 6 10 6-3.5 6-10 6-10-6-10-6zm10 3a3 3 0 1 0 0-6 3 3 0 0 0 0 6z",
      bookmark: "M7 4h10v17l-5-3-5 3V4z",
      chev: "M9 6l6 6-6 6",
      logout: "M10 17l5-5-5-5M15 12H3M21 4v16h-8",
      bell: "M18 16H6l2-3V9a4 4 0 0 1 8 0v4l2 3zM10 19h4",
      volume: "M4 10h4l5-4v12l-5-4H4v-4zM16 9a4 4 0 0 1 0 6M18.5 6.5a8 8 0 0 1 0 11",
      "volume-off": "M4 10h4l5-4v12l-5-4H4v-4zM17 9l5 5M22 9l-5 5",
      shuffle: "M3 7h3c4 0 5 10 9 10h6M17 13l4 4-4 4M3 17h3c1.7 0 2.9-1.8 4-4M14 7c.4 0 .7 0 1 0h6M17 3l4 4-4 4",
      music: "M9 18V5l10-2v13M9 9l10-2M6 21a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM16 19a3 3 0 1 0 0-6 3 3 0 0 0 0 6z",
      grid: "M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h6v6h-6z",
      clock: "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zm0 5v5l4 2",
      stats: "M5 19V9M12 19V5M19 19v-7",
      check: "M5 12l4 4L19 6",
      delete: "M4 7h16M9 7V4h6v3M7 7l1 14h8l1-14M10 11v6M14 11v6",
      filter: "M4 5h16l-6 7v6l-4 2v-8L4 5z",
      info: "M12 8h.01M11 12h1v5h1",
      warning: "M12 3l10 18H2L12 3zm0 6v5m0 3h.01",
      more: "M5 12h.01M12 12h.01M19 12h.01",
      open: "M14 4h6v6M20 4l-9 9M5 5h6M5 5v14h14v-6",
      camera: "M4 7h3l2-3h6l2 3h3v13H4V7zm8 3a4 4 0 1 0 0 8 4 4 0 0 0 0-8z",
      refresh: "M20 12a8 8 0 1 1-2.3-5.7M20 4v6h-6",
      building: "M4 21V5h10v16M14 9h6v12M7 8h2M7 12h2M7 16h2M16 12h2M16 16h2",
      user: "M20 21a8 8 0 0 0-16 0M12 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8z",
      mail: "M4 6h16v12H4zM4 7l8 6 8-6",
      trophy: "M8 4h8v3a4 4 0 0 1-8 0V4zM6 5H4v2a4 4 0 0 0 4 4M18 5h2v2a4 4 0 0 1-4 4M12 11v5M9 21h6M8 16h8",
      verbal: "M4 5h16v10H8l-4 4z",
      numerical: "M5 19h14M7 15v4M12 9v10M17 4v15",
      analytical: "M12 3l8 5-8 5-8-5 8-5zm-8 10l8 5 8-5",
      general: "M12 3l7 4v6c0 4-3 7-7 8-4-1-7-4-7-8V7l7-4z"
    };
    return `<svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="${paths[name] || paths.spark}" /></svg>`;
  }

  boot();
})();
