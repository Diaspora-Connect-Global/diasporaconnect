'use client';

import { useId, useMemo, useState, type FormEvent } from 'react';
import { useTranslations } from 'next-intl';
import { useSuggestTaxonomySkill } from '@/services/gql/taxonomy';
import {
  SUGGESTION_MAX,
  SUGGESTION_MIN,
  SUGGEST_ERROR_MESSAGE_KEY,
  isValidSuggestion,
  type SuggestOutcome,
} from '@/lib/taxonomySuggest';

export { SUGGESTION_MAX, SUGGESTION_MIN };

/**
 * "Other: suggest a skill". The person types a short note about a skill that is
 * missing from a sector; DCG reviews notes and may add them. The note is
 * trimmed and limited to 2..80 characters here as a convenience: the server is
 * the authority. Success is shown only when the server answered `true` with no errors; each
 * refusal code has its own translated message. Nothing here says who suggested what.
 */
export interface SectorChoice {
  /** Areas to choose from (labels already in the person's language, sorted). */
  areas: ReadonlyArray<{ code: string; label: string }>;
  /** Sectors of one area. */
  sectorsOf: (areaCode: string) => ReadonlyArray<{ code: string; label: string }>;
  /** Sector already chosen elsewhere: preselected (its area too). */
  initialAreaCode?: string;
  initialSectorCode?: string;
}

const SELECT_CLASS =
  'h-12 w-full min-w-0 truncate rounded-lg border border-border-subtle bg-surface-default px-3 text-base text-text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-brand md:h-10 md:text-sm disabled:opacity-60';

interface SuggestSkillFormProps {
  /** Fixed sector (the browse path). When absent, pass `sectorChoice` and the form asks for the sector itself. */
  sectorCode?: string;
  sectorName?: string;
  sectorChoice?: SectorChoice;
  /** Text to start with (what was typed in the search). */
  initialText?: string;
  onDone: () => void;
}

export function SuggestSkillForm({ sectorCode, sectorName, sectorChoice, initialText, onDone }: SuggestSkillFormProps) {
  const t = useTranslations('taxonomyPicker');
  const id = useId();
  const { suggest, loading } = useSuggestTaxonomySkill();
  const [text, setText] = useState((initialText ?? '').slice(0, SUGGESTION_MAX));
  const [areaPick, setAreaPick] = useState(sectorChoice?.initialAreaCode ?? '');
  const [sectorPick, setSectorPick] = useState(sectorChoice?.initialSectorCode ?? '');
  const [state, setState] = useState<'idle' | SuggestOutcome>('idle');

  const choosing = !sectorCode && !!sectorChoice;
  const sectorsHere = useMemo(() => (choosing && areaPick ? sectorChoice.sectorsOf(areaPick) : []), [choosing, sectorChoice, areaPick]);
  const effectiveSector = sectorCode || sectorPick;
  const trimmed = text.trim();
  const valid = isValidSuggestion(text);
  const canSend = valid && !!effectiveSector;

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (loading) return;
    if (!valid) {
      setState('invalid');
      return;
    }
    if (!effectiveSector) return;
    setState(await suggest(effectiveSector, trimmed));
  };

  if (state === 'sent') {
    return (
      <div className="rounded-lg bg-surface-subtle p-3" role="status">
        <p className="text-sm text-text-primary">{t('suggestThanks')}</p>
        <button type="button" onClick={onDone} className="mt-2 min-h-9 text-sm font-medium text-text-brand hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-brand">
          {t('suggestClose')}
        </button>
      </div>
    );
  }

  const error = state === 'idle' ? '' : t(SUGGEST_ERROR_MESSAGE_KEY[state]);

  return (
    <form onSubmit={submit} className="space-y-2 rounded-lg border border-border-subtle p-3">
      <label htmlFor={`${id}-text`} className="block break-words text-sm font-medium text-text-primary">
        {sectorCode && sectorName ? t('suggestLabel', { sector: sectorName }) : t('suggestLabelNeutral')}
      </label>
      {/* 16px on phones: iOS Safari zooms the page into smaller fields. */}
      <input
        id={`${id}-text`}
        type="text"
        value={text}
        onChange={(e) => {
          setText(e.target.value);
          if (state !== 'idle') setState('idle');
        }}
        maxLength={SUGGESTION_MAX}
        placeholder={t('suggestPlaceholder')}
        autoComplete="off"
        autoFocus={!!initialText}
        aria-describedby={error ? `${id}-hint ${id}-error` : `${id}-hint`}
        aria-invalid={!!error}
        className="h-12 w-full min-w-0 rounded-lg border border-border-subtle bg-surface-default px-3 text-base text-text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-brand md:h-10 md:text-sm"
      />
      <p id={`${id}-hint`} className="text-sm text-text-secondary">
        {t('suggestHint', { min: SUGGESTION_MIN, max: SUGGESTION_MAX })} {t('suggestCount', { count: trimmed.length, max: SUGGESTION_MAX })}
      </p>
      {choosing && sectorChoice && (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div className="min-w-0">
            <label htmlFor={`${id}-area`} className="mb-1 block text-xs font-medium text-text-secondary">
              {t('area')}
            </label>
            <select
              id={`${id}-area`}
              value={areaPick}
              onChange={(e) => {
                setAreaPick(e.target.value);
                setSectorPick('');
                if (state !== 'idle') setState('idle');
              }}
              className={SELECT_CLASS}
            >
              <option value="">{t('chooseArea')}</option>
              {sectorChoice.areas.map((o) => (
                <option key={o.code} value={o.code}>
                  {o.label}
                </option>
              ))}
            </select>
          </div>
          <div className="min-w-0">
            <label htmlFor={`${id}-sector`} className="mb-1 block text-xs font-medium text-text-secondary">
              {t('sector')}
            </label>
            <select
              id={`${id}-sector`}
              value={sectorPick}
              disabled={!areaPick}
              onChange={(e) => {
                setSectorPick(e.target.value);
                if (state !== 'idle') setState('idle');
              }}
              className={SELECT_CLASS}
            >
              <option value="">{areaPick ? t('chooseSector') : t('chooseAreaFirst')}</option>
              {sectorsHere.map((o) => (
                <option key={o.code} value={o.code}>
                  {o.label}
                </option>
              ))}
            </select>
          </div>
        </div>
      )}
      {error && (
        <p id={`${id}-error`} role="alert" className="text-sm font-medium text-text-danger">
          {error}
        </p>
      )}
      <div className="flex flex-wrap justify-end gap-2">
        <button type="button" onClick={onDone} disabled={loading} className="min-h-10 rounded-full border border-border-subtle px-4 text-sm font-semibold text-text-primary hover:bg-surface-subtle focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-brand disabled:opacity-60">
          {t('suggestCancel')}
        </button>
        <button type="submit" disabled={!canSend || loading} className="min-h-10 rounded-full bg-surface-brand px-4 text-sm font-semibold text-white hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-brand focus-visible:ring-offset-2 disabled:opacity-50">
          {loading ? t('suggestSending') : t('suggestSend')}
        </button>
      </div>
    </form>
  );
}
