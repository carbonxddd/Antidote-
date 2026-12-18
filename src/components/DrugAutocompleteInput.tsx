import React, { useEffect, useRef, useState } from 'react';
import { Plus, Search } from 'lucide-react';
import type { LocalDrugSuggestion } from '../clinical/drugDatabase';

const POPULAR_SUGGESTIONS: LocalDrugSuggestion[] = [
  {
    displayName: 'Ibuprofen',
    canonicalName: 'ibuprofen',
    matchedAlias: 'Advil',
    drugClass: 'NSAID (Pain / Anti-inflammatory)',
    standardDoseMg: 400,
    source: 'offline_library',
  },
  {
    displayName: 'Warfarin',
    canonicalName: 'warfarin',
    matchedAlias: 'Coumadin',
    drugClass: 'Vitamin K Antagonist (Blood Thinner)',
    standardDoseMg: 5,
    source: 'offline_library',
  },
  {
    displayName: 'Metformin',
    canonicalName: 'metformin',
    matchedAlias: 'Glucophage',
    drugClass: 'Biguanide (Diabetes)',
    standardDoseMg: 500,
    source: 'offline_library',
  },
  {
    displayName: 'Lisinopril',
    canonicalName: 'lisinopril',
    matchedAlias: 'Prinivil',
    drugClass: 'ACE Inhibitor (Blood Pressure)',
    standardDoseMg: 10,
    source: 'offline_library',
  },
  {
    displayName: 'Amoxicillin',
    canonicalName: 'amoxicillin',
    matchedAlias: 'Amoxil',
    drugClass: 'Penicillin Antibiotic',
    standardDoseMg: 500,
    source: 'offline_library',
  },
  {
    displayName: 'Levothyroxine',
    canonicalName: 'levothyroxine',
    matchedAlias: 'Synthroid',
    drugClass: 'Thyroid Hormone',
    standardDoseMg: 0.05,
    source: 'offline_library',
  },
  {
    displayName: 'Semaglutide',
    canonicalName: 'semaglutide',
    matchedAlias: 'Ozempic',
    drugClass: 'GLP-1 Receptor Agonist',
    standardDoseMg: 0.5,
    source: 'offline_library',
  },
  {
    displayName: 'Atorvastatin',
    canonicalName: 'atorvastatin',
    matchedAlias: 'Lipitor',
    drugClass: 'Statin (Cholesterol)',
    standardDoseMg: 20,
    source: 'offline_library',
  },
];

function getPopularSuggestions(excludeSet: Set<string>): LocalDrugSuggestion[] {
  return POPULAR_SUGGESTIONS.filter(
    (item) => !excludeSet.has(item.displayName.toLowerCase())
  ).slice(0, 6);
}

interface DrugAutocompleteInputProps {
  id: string;
  value: string;
  onChange: (value: string) => void;
  onSelectSuggestion?: (suggestion: LocalDrugSuggestion) => void;
  onAddCustom?: (rawName: string) => void;
  excludeNames?: string[];
  clearOnSelect?: boolean;
  actionLabel?: string;
  placeholder?: string;
  inputClassName?: string;
  showSearchIcon?: boolean;
}

export function DrugAutocompleteInput({
  id,
  value,
  onChange,
  onSelectSuggestion,
  onAddCustom,
  excludeNames = [],
  clearOnSelect = false,
  actionLabel,
  placeholder = 'Type any medicine name…',
  inputClassName = '',
  showSearchIcon = false,
}: DrugAutocompleteInputProps) {
  const [suggestions, setSuggestions] = useState<LocalDrugSuggestion[]>([]);
  const [isOpen, setIsOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);
  const containerRef = useRef<HTMLDivElement | null>(null);

  const excludeKey = excludeNames.map((n) => n.toLowerCase()).join('|');

  useEffect(() => {
    const trimmed = value.trim();
    const excludeSet = new Set(excludeKey ? excludeKey.split('|') : []);

    if (trimmed.length === 0) {
      setSuggestions(getPopularSuggestions(excludeSet));
      setActiveIndex(-1);
      return;
    }

    let cancelled = false;
    const controller = new AbortController();

    // 1. Offline drug database search (lazy-loaded once and cached by browser)
    void import('../clinical/drugDatabase').then(({ searchLocalDrugs }) => {
      if (cancelled) return;
      const localHits = searchLocalDrugs(trimmed, 8).filter(
        (item) => !excludeSet.has(item.displayName.toLowerCase())
      );
      setSuggestions(localHits);
      setActiveIndex(-1);
    });

    // 2. Debounced live keyless NIH RxTerms enrichment when online and query >= 2 chars
    if (trimmed.length < 2 || (typeof navigator !== 'undefined' && navigator.onLine === false)) {
      return () => {
        cancelled = true;
      };
    }

    const timer = setTimeout(async () => {
      try {
        const { fetchPublicDrugSuggestions } = await import('../clinical/browserPublicFda');
        if (cancelled) return;
        const merged = await fetchPublicDrugSuggestions(trimmed, 8, controller.signal);
        if (!cancelled && merged.length > 0) {
          const filtered = merged.filter(
            (item) => !excludeSet.has(item.displayName.toLowerCase())
          );
          if (filtered.length > 0) {
            setSuggestions(filtered.slice(0, 8));
          }
        }
      } catch {
        // Offline or aborted — localHits already rendered
      }
    }, 180);

    return () => {
      cancelled = true;
      clearTimeout(timer);
      controller.abort();
    };
  }, [value, excludeKey]);

  useEffect(() => {
    const handleOutsideClick = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutsideClick);
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, []);

  const choose = (item: LocalDrugSuggestion) => {
    if (clearOnSelect) {
      onChange('');
    } else {
      onChange(item.displayName);
    }
    onSelectSuggestion?.(item);
    setIsOpen(false);
    setActiveIndex(-1);
  };

  const chooseCustom = (raw: string) => {
    const cleaned = raw.trim();
    if (!cleaned) return;
    if (onAddCustom) {
      onAddCustom(cleaned);
      if (clearOnSelect) onChange('');
    } else {
      onChange(cleaned);
    }
    setIsOpen(false);
    setActiveIndex(-1);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowDown' && suggestions.length > 0) {
      e.preventDefault();
      setIsOpen(true);
      setActiveIndex((prev) => (prev + 1) % suggestions.length);
    } else if (e.key === 'ArrowUp' && suggestions.length > 0) {
      e.preventDefault();
      setActiveIndex((prev) => (prev <= 0 ? suggestions.length - 1 : prev - 1));
    } else if (e.key === 'Enter' && isOpen && activeIndex >= 0 && suggestions[activeIndex]) {
      e.preventDefault();
      choose(suggestions[activeIndex]);
    } else if (e.key === 'Escape') {
      setIsOpen(false);
      setActiveIndex(-1);
    }
  };

  const trimmed = value.trim();
  const exactMatchExists = suggestions.some(
    (s) => s.displayName.toLowerCase() === trimmed.toLowerCase()
  );
  const showCustomRow = Boolean(onAddCustom && trimmed.length >= 2 && !exactMatchExists);
  const showDropdown = isOpen && (suggestions.length > 0 || showCustomRow);

  return (
    <div ref={containerRef} className="relative w-full">
      {showSearchIcon && (
        <Search className="w-4 h-4 text-[#695D54] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
      )}
      <input
        id={id}
        type="text"
        autoComplete="off"
        role="combobox"
        aria-autocomplete="list"
        aria-expanded={showDropdown}
        aria-controls={`${id}-listbox`}
        value={value}
        onFocus={() => setIsOpen(true)}
        onClick={() => setIsOpen(true)}
        onChange={(e) => {
          onChange(e.target.value);
          setIsOpen(true);
        }}
        onKeyDown={handleKeyDown}
        placeholder={placeholder}
        className={inputClassName}
      />

      {showDropdown && (
        <ul
          id={`${id}-listbox`}
          role="listbox"
          aria-label="Medicine suggestions"
          className="absolute left-0 right-0 top-full mt-1.5 z-50 max-h-80 overflow-y-auto rounded-2xl bg-white border border-[#D6D0C2] shadow-xl py-1.5 divide-y divide-[#F0EDE6]"
        >
          {trimmed.length === 0 && (
            <li
              role="presentation"
              className="px-3.5 py-1.5 text-[11px] font-medium text-[#695D54] bg-[#FAF8F4]"
            >
              Popular medicines — or start typing any brand or generic name
            </li>
          )}

          {suggestions.map((item, idx) => {
            const isHighlighted = idx === activeIndex;
            return (
              <li key={`${item.canonicalName}-${item.displayName}`} role="option" aria-selected={isHighlighted}>
                <button
                  type="button"
                  onMouseDown={(e) => {
                    e.preventDefault();
                    choose(item);
                  }}
                  onClick={(e) => {
                    // Fallback for keyboard / assistive clicks where mousedown may not fire
                    if (e.detail === 0) choose(item);
                  }}
                  className={`w-full text-left px-3.5 py-2.5 flex items-center justify-between gap-3 transition-colors cursor-pointer ${
                    isHighlighted ? 'bg-[#FDF1F4]' : 'hover:bg-[#FAF7F2]'
                  }`}
                >
                  <div className="flex items-start gap-2.5 min-w-0">
                    <Search className="w-3.5 h-3.5 text-[#A12C52] shrink-0 mt-0.5" />
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-[#2E2521] truncate">
                        {(() => {
                          const q = trimmed;
                          const matchIdx = q
                            ? item.displayName.toLowerCase().indexOf(q.toLowerCase())
                            : -1;
                          if (matchIdx === -1) {
                            return (
                              <span className="font-semibold text-[#1E1916]">
                                {item.displayName}
                              </span>
                            );
                          }
                          return (
                            <>
                              {item.displayName.slice(0, matchIdx)}
                              <strong className="font-bold text-[#1E1916]">
                                {item.displayName.slice(matchIdx, matchIdx + q.length)}
                              </strong>
                              {item.displayName.slice(matchIdx + q.length)}
                            </>
                          );
                        })()}
                        {item.matchedAlias &&
                          item.matchedAlias.toLowerCase() !== item.displayName.toLowerCase() && (
                            <span className="ml-1.5 font-normal text-xs text-[#695D54]">
                              ({item.matchedAlias})
                            </span>
                          )}
                      </p>
                      <p className="text-[11px] text-[#695D54] truncate mt-0.5">
                        {item.drugClass}
                        {item.standardDoseMg > 0 ? ` · ${item.standardDoseMg} mg` : ''}
                      </p>
                    </div>
                  </div>
                  <span className="shrink-0 text-xs font-semibold text-[#A12C52]">
                    {actionLabel || `${item.standardDoseMg} mg`}
                  </span>
                </button>
              </li>
            );
          })}

          {showCustomRow && (
            <li role="option" aria-selected={false}>
              <button
                type="button"
                onMouseDown={(e) => {
                  e.preventDefault();
                  chooseCustom(trimmed);
                }}
                onClick={(e) => {
                  if (e.detail === 0) chooseCustom(trimmed);
                }}
                className="w-full text-left px-3.5 py-2.5 flex items-center gap-2.5 text-xs font-medium text-[#695D54] hover:bg-[#FAF7F2] transition-colors cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5 text-[#A12C52] shrink-0" />
                <span>
                  Add <strong className="text-[#1E1916]">“{trimmed}”</strong>
                </span>
              </button>
            </li>
          )}
        </ul>
      )}
    </div>
  );
}
