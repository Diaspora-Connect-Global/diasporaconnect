'use client';

import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { useTranslations } from 'next-intl';
import { Check, Plus, Search } from 'lucide-react';
import { entryKey, searchEntries, type SearchEntry } from '@/lib/taxonomyTree';
import { SERVER_SEARCH_DEBOUNCE_MS, SERVER_SEARCH_MIN_CHARS } from '@/lib/taxonomySkillSearch';
import { isValidSuggestion } from '@/lib/taxonomySuggest';
import { cn } from '@/lib/utils';

const DEBOUNCE_MS = 150;
const MAX_RESULTS = 50;

interface TaxonomyComboboxProps {
  /** Built once by the caller (buildSearchEntries); this component only filters it. */
  entries: readonly SearchEntry[];
  label: string;
  placeholder: string;
  /** Second line of a result, e.g. "Education · Tutoring & coaching". */
  describe?: (entry: SearchEntry) => string;
  /** Muted text right after the label on the first line, e.g. the sector of a skill: "Teacher — Education". */
  suffix?: (entry: SearchEntry) => string;
  /**
   * Search on the server. Used from 2 characters, 250 ms after the last keystroke; `signal` is aborted
   * when the person keeps typing. While it is pending nothing is listed; if it rejects, the list falls
   * back to the local match over `entries`. Must be a stable function (memoised by the caller).
   */
  serverSearch?: (query: string, signal: AbortSignal) => Promise<SearchEntry[]>;
  /** Codes already chosen: shown with a check and the word "Selected". */
  selectedCodes?: ReadonlySet<string>;
  onSelect: (entry: SearchEntry) => void;
  /**
   * When given and nothing matches a valid (2..80 characters) query, the popup offers
   * "Suggest “…”" as one more option. Without it the component behaves as before.
   */
  onSuggest?: (query: string) => void;
  /** Hide the visible label (a label is still present for screen readers). */
  hideLabel?: boolean;
  /** Match small filter fields (the People filters): small grey label and a 40px field on every screen. */
  compact?: boolean;
  disabled?: boolean;
  className?: string;
}

/**
 * Search-as-you-type picker over a prepared list (WAI-ARIA combobox with a
 * listbox popup). The list is filtered from a debounced query, so typing never
 * re-filters ~600 entries per keystroke, and only the (at most 50) matches are
 * rendered. Arrow keys move, Enter picks, Escape clears the text first.
 */
export function TaxonomyCombobox({ entries, label, placeholder, describe, suffix, serverSearch, selectedCodes, onSelect, onSuggest, hideLabel, compact, disabled, className }: TaxonomyComboboxProps) {
  const t = useTranslations('taxonomyPicker');
  const uid = useId();
  const inputId = `${uid}-input`;
  const listId = `${uid}-list`;
  const optionId = (i: number) => `${uid}-opt-${i}`;
  const inputRef = useRef<HTMLInputElement>(null);

  const [text, setText] = useState('');
  const [query, setQuery] = useState('');
  const [active, setActive] = useState(0);
  const [dismissed, setDismissed] = useState(false);

  useEffect(() => {
    const id = window.setTimeout(() => setQuery(text.trim()), DEBOUNCE_MS);
    return () => window.clearTimeout(id);
  }, [text]);

  // Server search: the reply is only used while it answers the CURRENT text (a stale reply is ignored).
  const [remote, setRemote] = useState<{ q: string; entries: SearchEntry[] | null } | null>(null);
  const trimmed = text.trim();
  useEffect(() => {
    if (!serverSearch || trimmed.length < SERVER_SEARCH_MIN_CHARS) return;
    const ctrl = new AbortController();
    const id = window.setTimeout(() => {
      serverSearch(trimmed, ctrl.signal).then(
        (found) => {
          if (!ctrl.signal.aborted) setRemote({ q: trimmed, entries: found.slice(0, MAX_RESULTS) });
        },
        () => {
          if (!ctrl.signal.aborted) setRemote({ q: trimmed, entries: null }); // failed: fall back to the local match
        },
      );
    }, SERVER_SEARCH_DEBOUNCE_MS);
    return () => {
      window.clearTimeout(id);
      ctrl.abort();
    };
  }, [serverSearch, trimmed]);

  const serverMode = !!serverSearch && trimmed.length >= SERVER_SEARCH_MIN_CHARS;
  const reply = serverMode && remote && remote.q === trimmed ? remote : null;
  const pending = serverMode && !reply;
  const localResults = useMemo(() => searchEntries(entries, query, MAX_RESULTS), [entries, query]);
  const results = pending ? [] : reply?.entries ?? localResults;
  const shownQuery = serverMode ? trimmed : query;
  const open = !dismissed && shownQuery.length > 0;
  const canSuggest = !!onSuggest && open && !pending && results.length === 0 && isValidSuggestion(shownQuery);
  const activeIndex = Math.min(active, Math.max(0, results.length - 1));

  const pick = (entry: SearchEntry) => {
    onSelect(entry);
    setText('');
    setQuery('');
    setActive(0);
    inputRef.current?.focus();
  };

  const suggest = (typed: string) => {
    onSuggest?.(typed);
    setText('');
    setQuery('');
    setActive(0);
  };

  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowDown' && results.length > 0) {
      e.preventDefault();
      setDismissed(false);
      setActive((activeIndex + 1) % results.length);
    } else if (e.key === 'ArrowUp' && results.length > 0) {
      e.preventDefault();
      setActive((activeIndex - 1 + results.length) % results.length);
    } else if (e.key === 'Enter') {
      // Never submit a surrounding form or confirm a dialog while the list is in use.
      if (open) e.preventDefault();
      if (pending) return; // the server has not answered yet: nothing to pick or suggest
      const current = text.trim();
      if (onSuggest && !serverMode && current && current !== query) {
        // Enter came within the debounce: the list still shows an older, shorter query.
        // Act on what is typed now, so a half-typed word is never the one suggested.
        e.preventDefault();
        if (searchEntries(entries, current, 1).length === 0 && isValidSuggestion(current)) suggest(current);
        else setQuery(current);
        return;
      }
      if (open && results[activeIndex]) pick(results[activeIndex]);
      else if (canSuggest) suggest(shownQuery);
    } else if (e.key === 'Escape' && text) {
      // First Escape only clears the search; a second one reaches the dialog.
      e.preventDefault();
      e.stopPropagation();
      setText('');
      setQuery('');
    }
  };

  return (
    <div className={cn('min-w-0', className)}>
      <label
        htmlFor={inputId}
        className={hideLabel ? 'sr-only' : compact ? 'mb-1 block text-xs font-medium text-text-secondary' : 'mb-1 block text-sm font-medium text-text-primary'}
      >
        {label}
      </label>
      <div className="relative">
        <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-text-secondary" aria-hidden />
        {/* 16px on phones: iOS Safari zooms the page into smaller fields. */}
        <input
          ref={inputRef}
          id={inputId}
          type="text"
          role="combobox"
          aria-expanded={open}
          aria-controls={listId}
          aria-autocomplete="list"
          aria-activedescendant={open && results.length > 0 ? optionId(activeIndex) : canSuggest ? optionId(0) : undefined}
          autoComplete="off"
          autoCapitalize="none"
          spellCheck={false}
          maxLength={80}
          disabled={disabled}
          value={text}
          placeholder={placeholder}
          onChange={(e) => {
            setText(e.target.value);
            setDismissed(false);
            setActive(0);
          }}
          onKeyDown={onKeyDown}
          className={cn(
            'w-full min-w-0 rounded-lg border border-border-subtle bg-surface-default pl-9 pr-3 text-base text-text-primary placeholder:text-text-secondary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-brand disabled:opacity-60 md:text-sm',
            compact ? 'h-10' : 'h-12 md:h-10',
          )}
        />
      </div>

      {/* Announces the result count to screen readers without moving focus. */}
      <p role="status" aria-live="polite" className="sr-only">
        {!open ? '' : pending ? t('searching') : canSuggest ? t('noResultsCanSuggest', { query: shownQuery }) : t('results', { count: results.length })}
      </p>

      {open && (
        <ul
          id={listId}
          role="listbox"
          aria-label={label}
          className="mt-1 max-h-56 overflow-y-auto overscroll-contain rounded-lg border border-border-subtle bg-surface-default py-1 shadow-sm"
        >
          {pending ? (
            <li role="presentation" className="px-3 py-3 text-sm text-text-secondary">
              {t('searching')}
            </li>
          ) : results.length === 0 ? (
            <>
              <li role="presentation" className="px-3 py-3 text-sm text-text-secondary break-words">
                {t('noMatches', { query: shownQuery })}
              </li>
              {canSuggest && (
                <li
                  id={optionId(0)}
                  role="option"
                  aria-selected={false}
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => suggest(shownQuery)}
                  className="flex min-h-11 cursor-pointer items-center gap-2 bg-surface-brand-light/40 px-3 py-2 outline outline-2 -outline-offset-2 outline-border-brand"
                >
                  <Plus className="size-4 shrink-0 text-text-brand" aria-hidden />
                  <span className="min-w-0 flex-1 break-words text-sm font-medium text-text-brand">{t('suggestAction', { query: shownQuery })}</span>
                </li>
              )}
            </>
          ) : (
            results.map((entry, i) => {
              const chosen = selectedCodes?.has(entry.code) ?? false;
              const second = describe?.(entry);
              const after = suffix?.(entry);
              return (
                <li
                  key={entryKey(entry)}
                  id={optionId(i)}
                  role="option"
                  aria-selected={chosen}
                  // Keep focus in the input: a click on an option must not blur it first.
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => pick(entry)}
                  onMouseMove={() => setActive(i)}
                  className={cn(
                    'flex min-h-11 cursor-pointer items-start gap-2 px-3 py-2',
                    i === activeIndex && 'bg-surface-brand-light/40 outline outline-2 -outline-offset-2 outline-border-brand',
                  )}
                >
                  <span className="min-w-0 flex-1">
                    <span className="block break-words text-sm font-medium text-text-primary">
                      {entry.label}
                      {after && <span className="font-normal text-text-secondary"> — {after}</span>}
                    </span>
                    {entry.matchedName && (
                      <span className="block break-words text-xs italic text-text-secondary">{t('matchedAs', { name: entry.matchedName })}</span>
                    )}
                    {second && <span className="block break-words text-xs text-text-secondary">{second}</span>}
                  </span>
                  {chosen && (
                    <span className="inline-flex shrink-0 items-center gap-1 text-xs font-medium text-text-brand">
                      <Check className="size-4" aria-hidden />
                      {t('selected')}
                    </span>
                  )}
                </li>
              );
            })
          )}
        </ul>
      )}
    </div>
  );
}
