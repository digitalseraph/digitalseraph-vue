// Plain TS, no Vue/Nuxt imports: nuxt.config.ts imports this.
export const THEME_NAME_STORAGE_KEY = "ds-theme-name";
export const THEME_PENDING_CLASS = "theme-pending";
export const THEME_FAILSAFE_MS = 1500;

/**
 * Inline script that runs before first paint. It must stay a constant string with
 * no interpolation: public/_headers pins its SHA-256 for the CSP, so any edit here
 * needs the hash updated (tests/unit/platformConfig.test.ts checks).
 *
 * 1. Light/dark: stored "ds-theme", else the OS preference, sets data-theme="light".
 * 2. Theme name: a stored valid id that differs from the site default hides #__nuxt
 *    (via html.theme-pending) until the theme loads, with a failsafe removal.
 *
 * The CSP is Report-Only on purpose: Nuxt's inline importmap and window.__NUXT__ config
 * scripts are reported until a nonce or strict-dynamic approach replaces hashes. Don't
 * enforce it before then.
 *
 * The id list is literal; headScript.test.ts asserts it matches THEME_IDS.
 */
export const HEAD_SCRIPT =
  '(function(){try{var s=null;try{s=localStorage.getItem("ds-theme")}catch(e){}if(s==="light"||(s!=="dark"&&matchMedia("(prefers-color-scheme: light)").matches)){document.documentElement.setAttribute("data-theme","light")}}catch(e){}try{var h=document.documentElement,t=localStorage.getItem("ds-theme-name");if(["default","living-type","departures-board","live-system","x-ray","bug-hunt","query","portrait","profile","one-screen","reading"].indexOf(t)>-1&&t!==h.dataset.siteTheme){h.classList.add("theme-pending");setTimeout(function(){h.classList.remove("theme-pending")},1500)}}catch(e){}})();';
