// Bot check (Cloudflare Turnstile). Does nothing until supabase-config.js has a turnstileSiteKey. The widget stays
// invisible unless Cloudflare needs a tap. Resolves the one-time token that Supabase asks for.
(function () {
  let loading = null;

  function load() {
    loading ||= new Promise((resolve, reject) => {
      const script = document.createElement("script");
      script.src = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
      script.onload = resolve;
      script.onerror = () => {
        loading = null;
        script.remove();
        reject(new Error("The bot check couldn't load. Check your connection or ad blocker and try again."));
      };
      document.head.append(script);
    });
    return loading;
  }

  window.CSC_CAPTCHA = async () => {
    const sitekey = window.CSC_SUPABASE_CONFIG?.turnstileSiteKey;
    if (!sitekey) return undefined;
    await load();
    const box = document.createElement("div");
    box.style.cssText = "position:fixed;left:50%;bottom:16px;transform:translateX(-50%);z-index:100";
    document.body.append(box);
    let widget;
    try {
      return await new Promise((resolve, reject) => {
        const fail = () => reject(new Error("The bot check didn't pass. Try again."));
        widget = window.turnstile.render(box, { sitekey, appearance: "interaction-only", callback: resolve, "error-callback": fail, "timeout-callback": fail, "unsupported-callback": fail });
      });
    } finally {
      if (widget) window.turnstile.remove(widget);
      box.remove();
    }
  };
})();
