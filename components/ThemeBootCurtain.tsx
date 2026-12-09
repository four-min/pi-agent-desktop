"use client";

import { useCallback, useEffect, useRef, useState } from "react";

export const BOOT_ONCE_KEY = "dsh-theme-boot-played";
export const BOOT_DISABLED_KEY = "dsh-theme-boot-disabled";
export const BOOT_DURATION_MS = 1700;
export const BOOT_FADE_OUT_MS = 260;

export interface BootStorageContext {
  localStorage?: Pick<Storage, "getItem"> | null;
  sessionStorage?: Pick<Storage, "getItem"> | null;
  /** navigator.webdriver: 自动化浏览器 (Playwright / WebDriver) 中为 true. */
  webdriver?: boolean;
}

export function shouldPlayThemeBoot(ctx: BootStorageContext): boolean {
  // 自动化浏览器不播放幕布: 幕布在捕获阶段把 Enter 当作跳过键, 会吞掉 e2e 在页面加载后立即按下的 Enter.
  if (ctx.webdriver === true) return false;
  try {
    if (ctx.localStorage?.getItem(BOOT_DISABLED_KEY) === "1") {
      return false;
    }
  } catch {
    // Storage access blocked in private mode; continue checking sessionStorage.
  }
  try {
    if (ctx.sessionStorage?.getItem(BOOT_ONCE_KEY) === "1") {
      return false;
    }
  } catch {
    // Private mode fallback: allow playing once for current mount.
  }
  return true;
}

export function markThemeBootPlayed(
  sessionStorage?: Pick<Storage, "setItem"> | null,
): void {
  try {
    sessionStorage?.setItem(BOOT_ONCE_KEY, "1");
  } catch {
    // Ignore storage quota / security errors.
  }
}

export function isBootSkipKey(key: string): boolean {
  return key === "Enter" || key === "Escape";
}

export interface BootKeyTarget {
  addEventListener(type: "keydown", listener: (event: KeyboardEvent) => void, capture: boolean): void;
  removeEventListener(type: "keydown", listener: (event: KeyboardEvent) => void, capture: boolean): void;
}

/** 仅在启动幕布仍处于活跃期时于捕获阶段拦截 Enter / Escape 跳过按键, 避免幕布结束后持续吞掉键盘事件. */
export function attachBootSkipKeyListener(
  target: BootKeyTarget,
  onSkip: () => void,
  isActive: () => boolean = () => true,
): () => void {
  const handleKeyDown = (event: KeyboardEvent) => {
    if (!isActive() || !isBootSkipKey(event.key)) return;
    event.preventDefault();
    event.stopPropagation();
    onSkip();
  };

  target.addEventListener("keydown", handleKeyDown, true);
  return () => {
    target.removeEventListener("keydown", handleKeyDown, true);
  };
}

export function ThemeBootCurtain() {
  const [visible, setVisible] = useState(false);
  const [ready, setReady] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const [reducedMotion, setReducedMotion] = useState(false);
  const finishedRef = useRef(false);
  const mainTimerRef = useRef<number | null>(null);
  const removeTimerRef = useRef<number | null>(null);
  const hasCheckedRef = useRef(false);

  const clearMainTimer = useCallback(() => {
    if (mainTimerRef.current !== null) {
      window.clearTimeout(mainTimerRef.current);
      mainTimerRef.current = null;
    }
  }, []);

  const clearTimers = useCallback(() => {
    clearMainTimer();
    if (removeTimerRef.current !== null) {
      window.clearTimeout(removeTimerRef.current);
      removeTimerRef.current = null;
    }
  }, [clearMainTimer]);

  const finish = useCallback((immediateSkip: boolean = false) => {
    if (finishedRef.current) return;
    finishedRef.current = true;
    clearTimers();
    setLeaving(true);
    const fadeDelay = immediateSkip ? 0 : BOOT_FADE_OUT_MS;
    if (fadeDelay <= 0) {
      setVisible(false);
    } else {
      removeTimerRef.current = window.setTimeout(() => {
        setVisible(false);
      }, fadeDelay);
    }
  }, [clearTimers]);

  useEffect(() => {
    if (hasCheckedRef.current) return;
    hasCheckedRef.current = true;

    if (!shouldPlayThemeBoot({
      localStorage: window.localStorage,
      sessionStorage: window.sessionStorage,
      webdriver: window.navigator?.webdriver === true,
    })) {
      return;
    }

    markThemeBootPlayed(window.sessionStorage);
    const isReduced =
      window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches === true;
    setReducedMotion(isReduced);
    setVisible(true);
  }, []);

  useEffect(() => {
    if (!visible || leaving) return;

    let rafId: number | null = null;
    if (reducedMotion) {
      setReady(true);
    } else {
      rafId = window.requestAnimationFrame(() => {
        setReady(true);
      });
    }

    mainTimerRef.current = window.setTimeout(() => {
      finish(false);
    }, BOOT_DURATION_MS);

    const detachKeyListener = attachBootSkipKeyListener(
      window,
      () => finish(true),
      () => !finishedRef.current,
    );

    return () => {
      if (rafId !== null) window.cancelAnimationFrame(rafId);
      // 仅清理主定时器, 保留 finish(false) 为 260ms 退场过渡设置的 removeTimerRef.
      clearMainTimer();
      detachKeyListener();
    };
  }, [visible, leaving, reducedMotion, finish, clearMainTimer]);

  useEffect(() => () => clearTimers(), [clearTimers]);

  if (!visible) return null;

  return (
    <div
      id="dsh-boot-overlay"
      className="dsh-boot-overlay"
      role="status"
      aria-label="PI"
      data-ready={ready ? "1" : "0"}
      data-leaving={leaving ? "1" : undefined}
      data-reduced-motion={reducedMotion ? "1" : "0"}
      onClick={() => finish(true)}
    >
      <svg className="dsh-boot-mark" viewBox="0 0 64 64" aria-hidden="true">
        <rect className="dsh-boot-mark-bg" x="4" y="4" width="56" height="56" rx="14" />
        <g className="dsh-boot-mark-spokes">
          <rect x="29.5" y="14" width="5" height="36" rx="2.5" />
          <rect x="29.5" y="14" width="5" height="36" rx="2.5" transform="rotate(60 32 32)" />
          <rect x="29.5" y="14" width="5" height="36" rx="2.5" transform="rotate(120 32 32)" />
        </g>
        <circle className="dsh-boot-mark-core" cx="32" cy="32" r="6" />
      </svg>
      <div className="dsh-boot-title">PI</div>
      <div className="dsh-boot-line" role="progressbar" aria-label="PI" />
    </div>
  );
}
