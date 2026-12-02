// src/components/contentUtils/LanguageToggle.jsx
import React, { useEffect, useId, useLayoutEffect, useRef, useState, useCallback } from "react";
import { createPortal } from "react-dom";
import "../TopBar/TopBar.css"; // language-select + toggle-switch styles
import {
  onGoogleComboReady,
  setLanguage,
  reapplyPreferredLanguage,
} from "../../utils/translate";

const LANG_OPTIONS = [
  { value: "en", label: "English" },
  { value: "es", label: "Español" },
  { value: "zh-CN", label: "中文" },
  { value: "ru", label: "Русский" },
  { value: "it", label: "Italiano" },
  { value: "ht", label: "Kreyòl ayisyen" },
  { value: "bn", label: "বাংলা" },
  { value: "yi", label: "ײִדיש" },
  { value: "ko", label: "한국어" },
  { value: "ar", label: "العربية" },
  { value: "fr", label: "Français" },
  { value: "pl", label: "Polski" },
  { value: "ur", label: "اردو" },
  { value: "pt", label: "Português" },
];

const GlobeIcon = () => (
  <span className="language-toggle-icon" aria-hidden="true">
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className="w-3.5 h-3.5" aria-hidden="true">
      <circle cx="12" cy="12" r="9" />
      <path d="M3 12h18M12 3a14 14 0 010 18M12 3a14 14 0 000 18" />
    </svg>
  </span>
);

const MENU_GAP = 6;       // px between trigger and menu
const MENU_MARGIN = 12;   // px kept clear of the viewport edge
const MENU_MAX_H = 320;

/**
 * LanguageMenu — custom listbox used where the native <select> popup can't
 * be styled (desktop sidebar). Follows the WAI-ARIA "select-only combobox"
 * pattern: focus stays on the trigger button and aria-activedescendant
 * tracks the highlighted option.
 *
 * The list is portaled to <body> and positioned with fixed coordinates so
 * it is never clipped by a scrolling/sticky sidebar or offset by the page
 * transition transform; it flips above the trigger when there isn't room
 * below (the Language control sits near the bottom of the sidebar).
 */
function LanguageMenu({ value, onSelect, busy, className, wrapperClassName, showIcon }) {
  const uid = useId();
  const listId = `${uid}-list`;
  const optId = (i) => `${uid}-opt-${i}`;

  const btnRef = useRef(null);
  const listRef = useRef(null);
  const typeahead = useRef({ text: "", timer: null });

  const selectedIndex = Math.max(0, LANG_OPTIONS.findIndex((o) => o.value === value));
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(selectedIndex);
  const [pos, setPos] = useState(null);

  const place = useCallback(() => {
    const btn = btnRef.current;
    if (!btn) return;
    const r = btn.getBoundingClientRect();
    const below = window.innerHeight - r.bottom - MENU_GAP - MENU_MARGIN;
    const above = r.top - MENU_GAP - MENU_MARGIN;
    const wanted = Math.min(MENU_MAX_H, LANG_OPTIONS.length * 36 + 10);
    const up = below < Math.min(wanted, 220) && above > below;
    setPos({
      left: r.left,
      minWidth: r.width,
      maxHeight: Math.max(120, Math.min(MENU_MAX_H, up ? above : below)),
      ...(up
        ? { bottom: window.innerHeight - r.top + MENU_GAP }
        : { top: r.bottom + MENU_GAP }),
    });
  }, []);

  const openMenu = () => {
    setActiveIndex(selectedIndex);
    place();
    setOpen(true);
  };
  const closeMenu = () => setOpen(false);

  const choose = (i) => {
    onSelect(LANG_OPTIONS[i].value);
    closeMenu();
  };

  // Keep the menu attached to the trigger; close on outside press.
  useEffect(() => {
    if (!open) return undefined;
    const onDown = (e) => {
      if (btnRef.current?.contains(e.target) || listRef.current?.contains(e.target)) return;
      setOpen(false);
    };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("touchstart", onDown, { passive: true });
    window.addEventListener("resize", place);
    window.addEventListener("scroll", place, true);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("touchstart", onDown);
      window.removeEventListener("resize", place);
      window.removeEventListener("scroll", place, true);
    };
  }, [open, place]);

  // Keep the highlighted option scrolled into view.
  useLayoutEffect(() => {
    if (!open) return;
    document.getElementById(optId(activeIndex))?.scrollIntoView({ block: "nearest" });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, activeIndex]);

  const onKeyDown = (e) => {
    const last = LANG_OPTIONS.length - 1;

    if (!open) {
      if (e.key === "ArrowDown" || e.key === "ArrowUp") {
        e.preventDefault();
        openMenu();
      }
      return; // Enter / Space fall through to the button's native click
    }

    switch (e.key) {
      case "ArrowDown": e.preventDefault(); setActiveIndex((i) => Math.min(last, i + 1)); return;
      case "ArrowUp":   e.preventDefault(); setActiveIndex((i) => Math.max(0, i - 1)); return;
      case "Home":      e.preventDefault(); setActiveIndex(0); return;
      case "End":       e.preventDefault(); setActiveIndex(last); return;
      case "Enter":
      case " ":         e.preventDefault(); choose(activeIndex); return;
      case "Escape":    e.preventDefault(); closeMenu(); return;
      case "Tab":       closeMenu(); return;
      default:
    }

    // Type-ahead: jump to the first language starting with the typed letters.
    if (e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) {
      const t = typeahead.current;
      clearTimeout(t.timer);
      t.text += e.key.toLocaleLowerCase();
      t.timer = setTimeout(() => { t.text = ""; }, 600);
      const hit = LANG_OPTIONS.findIndex((o) => o.label.toLocaleLowerCase().startsWith(t.text));
      if (hit >= 0) setActiveIndex(hit);
    }
  };

  const current = LANG_OPTIONS[selectedIndex];

  return (
    <div className={wrapperClassName}>
      {showIcon && <GlobeIcon />}
      <button
        ref={btnRef}
        type="button"
        role="combobox"
        className={`${className} notranslate`}
        translate="no"
        aria-label={`Select language: ${current.label}`}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={listId}
        aria-activedescendant={open ? optId(activeIndex) : undefined}
        aria-busy={busy ? true : undefined}
        onClick={() => (open ? closeMenu() : openMenu())}
        onKeyDown={onKeyDown}
      >
        <span lang={current.value} dir="auto">{current.label}</span>
      </button>
      {/* Caret is a real element (not a background image) so it can rotate
          when the menu opens — see .lang-caret in TopBar.css. */}
      <svg className="lang-caret" viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth={1.6} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M3 4.5l3 3 3-3" />
      </svg>

      {open && pos && createPortal(
        <ul
          ref={listRef}
          id={listId}
          role="listbox"
          aria-label="Select language"
          className="lang-menu notranslate"
          translate="no"
          style={{ position: "fixed", ...pos }}
        >
          {LANG_OPTIONS.map((opt, i) => {
            const selected = i === selectedIndex;
            return (
              <li
                key={opt.value}
                id={optId(i)}
                role="option"
                aria-selected={selected}
                data-active={i === activeIndex ? "true" : undefined}
                className="lang-menu-option"
                // Keep focus on the trigger so keyboard handling keeps working.
                onMouseDown={(e) => e.preventDefault()}
                onMouseEnter={() => setActiveIndex(i)}
                onClick={() => choose(i)}
              >
                <span lang={opt.value} dir="auto">{opt.label}</span>
                {selected && (
                  <svg className="lang-menu-check" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <path d="M3.5 8.5l3 3 6-7" />
                  </svg>
                )}
              </li>
            );
          })}
        </ul>,
        document.body
      )}
    </div>
  );
}

/**
 * Props:
 * - className:      applied to the <select> (so your .language-select styles hit the control)
 * - wrapperClassName: optional class for the outer <label> if you want layout styling there
 * - menu:           render the custom styled listbox (LanguageMenu) instead of the
 *                   native <select>. Used by the desktop sidebar; the mobile NavBar
 *                   keeps the native control so phones get their OS picker.
 */
export default function LanguageToggle({ className = "", wrapperClassName = "", showIcon = true, menu = false }) {
  const [ready, setReady] = useState(false);
  // Start at "en" on both server and client, then read the stored
  // preference after mount — reading localStorage in the initializer made
  // the first client render differ from the prerendered HTML.
  const [value, setValue] = useState("en");

  useEffect(() => {
    try {
      const stored = localStorage.getItem("preferredLang");
      if (stored && LANG_OPTIONS.some((o) => o.value === stored)) setValue(stored);
    } catch {
      // localStorage may be unavailable (e.g. private browsing) — ignore
    }
  }, []);

  useEffect(() => {
    onGoogleComboReady(() => {
      setReady(true);
      // Reapply a stored preference once the Google widget is present
      reapplyPreferredLanguage();
    });
  }, []);

  const applyLanguage = (lang) => {
    setValue(lang);

    // If the widget isn't ready yet, cache the preference and it will reapply later.
    if (!setLanguage(lang)) {
      try {
        localStorage.setItem("preferredLang", lang);
      } catch {
        // localStorage may be unavailable (e.g. private browsing) — ignore
      }
    }
  };

  const handleChange = (e) => applyLanguage(e.target.value);
  const busy = !ready && value !== "en";

  if (menu) {
    return (
      <LanguageMenu
        value={value}
        onSelect={applyLanguage}
        busy={busy}
        className={className}
        wrapperClassName={wrapperClassName}
        showIcon={showIcon}
      />
    );
  }

  return (
    <label
      className={wrapperClassName}
      // With a wrapperClassName the caller owns layout/visibility (inline
      // display would override responsive classes like sm:hidden).
      style={wrapperClassName ? undefined : { display: "inline-flex", alignItems: "center", width: "100%" }}
    >
      <span className="sr-only">Select language</span>
      {showIcon && <GlobeIcon />}
      <select
        className={className}
        aria-label="Select language"
        value={value}
        onChange={handleChange}
        // Never disabled: if the Google widget is slow or blocked (ad
        // blockers, network), a disabled <select> drops out of the tab order
        // and strands users on a non-English preference. handleChange caches
        // the choice and it's reapplied once the widget is ready.
        aria-busy={busy ? true : undefined}
      >
        {LANG_OPTIONS.map((opt) => (
          <option key={opt.value} value={opt.value}>
            {opt.label}
          </option>
        ))}
      </select>
    </label>
  );
}
