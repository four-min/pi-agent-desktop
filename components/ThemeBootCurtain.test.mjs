import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { createJiti } from "jiti";

const jiti = createJiti(import.meta.url, {
  jsx: { runtime: "automatic" },
  tsconfigPaths: true,
});

const {
  BOOT_DISABLED_KEY,
  BOOT_DURATION_MS,
  BOOT_ONCE_KEY,
  attachBootSkipKeyListener,
  isBootSkipKey,
  markThemeBootPlayed,
  shouldPlayThemeBoot,
} = await jiti.import("./ThemeBootCurtain.tsx");

test("自动化浏览器 (navigator.webdriver) 不播放启动幕布, 以免吞掉 e2e 发送用的 Enter", () => {
  const empty = { getItem: () => null };
  assert.equal(shouldPlayThemeBoot({ localStorage: empty, sessionStorage: empty, webdriver: true }), false);
  assert.equal(shouldPlayThemeBoot({ localStorage: empty, sessionStorage: empty, webdriver: false }), true);
  assert.equal(shouldPlayThemeBoot({ localStorage: empty, sessionStorage: empty }), true);
});

test("boot curtain constants and storage gates respect once-per-window and dsh-theme-boot-disabled", () => {
  assert.equal(BOOT_ONCE_KEY, "dsh-theme-boot-played");
  assert.equal(BOOT_DISABLED_KEY, "dsh-theme-boot-disabled");
  assert.equal(BOOT_DURATION_MS, 1700);

  const localStore = new Map();
  const sessionStore = new Map();
  const ctx = {
    localStorage: { getItem: (k) => localStore.get(k) ?? null },
    sessionStorage: {
      getItem: (k) => sessionStore.get(k) ?? null,
      setItem: (k, v) => sessionStore.set(k, v),
    },
  };

  assert.equal(shouldPlayThemeBoot(ctx), true);
  markThemeBootPlayed(ctx.sessionStorage);
  assert.equal(sessionStore.get("dsh-theme-boot-played"), "1");
  assert.equal(shouldPlayThemeBoot(ctx), false, "must only play once per window");

  sessionStore.clear();
  localStore.set("dsh-theme-boot-disabled", "1");
  assert.equal(
    shouldPlayThemeBoot(ctx),
    false,
    "localStorage.setItem('dsh-theme-boot-disabled', '1') must disable boot curtain",
  );
});

test("boot curtain supports skipping via Enter and Escape and renders terracotta logo, PI wordmark, and orange progress line", () => {
  assert.equal(isBootSkipKey("Enter"), true);
  assert.equal(isBootSkipKey("Escape"), true);
  assert.equal(isBootSkipKey("a"), false);

  const source = readFileSync(
    new URL("./ThemeBootCurtain.tsx", import.meta.url),
    "utf8",
  );
  assert.match(source, /id="dsh-boot-overlay"/);
  assert.match(source, /className="dsh-boot-mark"/);
  assert.match(source, /<div className="dsh-boot-title">PI<\/div>/);
  assert.match(source, /className="dsh-boot-line"/);

  const css = readFileSync(
    new URL("../app/native-theme.css", import.meta.url),
    "utf8",
  );
  assert.match(css, /#dsh-boot-overlay[\s\S]*?background:\s*#f5f3ee;/);
  assert.match(css, /#dsh-boot-overlay \.dsh-boot-mark-spokes\s*\{\s*fill:\s*#da7756;/);
  assert.match(css, /#dsh-boot-overlay \.dsh-boot-line[\s\S]*?background:\s*#da7756;/);
  assert.match(css, /@media \(prefers-reduced-motion: reduce\)[\s\S]*?#dsh-boot-overlay \.dsh-boot-line/);
});

test("启动幕布结束或卸载监听后, 不再在捕获阶段拦截 Enter, Ctrl+Enter 与 Escape", () => {
  const captureListeners = [];
  const fakeWindow = {
    addEventListener(type, listener, capture) {
      if (type === "keydown" && capture) captureListeners.push(listener);
    },
    removeEventListener(type, listener, capture) {
      if (type !== "keydown" || !capture) return;
      const idx = captureListeners.indexOf(listener);
      if (idx >= 0) captureListeners.splice(idx, 1);
    },
  };

  const dispatch = (init) => {
    const event = {
      key: "Enter",
      ctrlKey: false,
      metaKey: false,
      defaultPrevented: false,
      propagationStopped: false,
      preventDefault() { this.defaultPrevented = true; },
      stopPropagation() { this.propagationStopped = true; },
      ...init,
    };
    for (const listener of [...captureListeners]) listener(event);
    return event;
  };

  let active = true;
  let skipCount = 0;
  const detach = attachBootSkipKeyListener(fakeWindow, () => {
    skipCount += 1;
    active = false;
  }, () => active);

  assert.equal(captureListeners.length, 1);

  const plainChar = dispatch({ key: "a" });
  assert.equal(plainChar.defaultPrevented, false);
  assert.equal(plainChar.propagationStopped, false);
  assert.equal(skipCount, 0);

  const firstEnter = dispatch({ key: "Enter" });
  assert.equal(firstEnter.defaultPrevented, true);
  assert.equal(firstEnter.propagationStopped, true);
  assert.equal(skipCount, 1);
  assert.equal(active, false);

  // 即使在 React 尚未提交清理的瞬间, isActive 变为 false 后也不得再拦截任何按键.
  const enterAfterFinish = dispatch({ key: "Enter" });
  assert.equal(enterAfterFinish.defaultPrevented, false);
  assert.equal(enterAfterFinish.propagationStopped, false);

  const ctrlEnterAfterFinish = dispatch({ key: "Enter", ctrlKey: true });
  assert.equal(ctrlEnterAfterFinish.defaultPrevented, false);
  assert.equal(ctrlEnterAfterFinish.propagationStopped, false);

  const escapeAfterFinish = dispatch({ key: "Escape" });
  assert.equal(escapeAfterFinish.defaultPrevented, false);
  assert.equal(escapeAfterFinish.propagationStopped, false);
  assert.equal(skipCount, 1);

  // 再次激活并验证 Escape 跳过以及解绑后完全移除监听.
  active = true;
  const escapeWhileActive = dispatch({ key: "Escape" });
  assert.equal(escapeWhileActive.defaultPrevented, true);
  assert.equal(escapeWhileActive.propagationStopped, true);
  assert.equal(skipCount, 2);

  detach();
  assert.equal(captureListeners.length, 0);

  active = true;
  const enterAfterDetach = dispatch({ key: "Enter" });
  assert.equal(enterAfterDetach.defaultPrevented, false);
  assert.equal(enterAfterDetach.propagationStopped, false);
  assert.equal(skipCount, 2);
});

test("ThemeBootCurtain 源码将跳过按键监听限定在活跃幕布周期内, 且 cleanup 不清除退场定时器", () => {
  const source = readFileSync(
    new URL("./ThemeBootCurtain.tsx", import.meta.url),
    "utf8",
  ).replace(/\r\n/g, "\n");

  assert.match(
    source,
    /if \(!visible \|\| leaving\) return;[\s\S]*?attachBootSkipKeyListener\(\s*window,\s*\(\) => finish\(true\),\s*\(\) => !finishedRef\.current,\s*\);[\s\S]*?clearMainTimer\(\);\s*detachKeyListener\(\);/,
  );
});
