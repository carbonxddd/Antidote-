import React, { useEffect, useRef, useState } from 'react';
import { Plus, Search } from 'lucide-react';
import {
  fetchPublicConditionSuggestions,
  fetchPublicDrugSuggestions,
} from '../clinical/browserPublicFda';
import {
  searchAllergiesOffline,
  searchConditionsOffline,
  type SmartSuggestionItem,
} from '../clinical/profileSuggestions';

interface SmartAutocompleteInputProps {
  id: string;
  mode: 'condition' | 'allergy';
  value: string;
  onChange: (value: string) => void;
  onSelectItem: (label: string) => void;
  excludeLabels?: string[];
  patientSex?: 'female' | 'male' | 'other';
  placeholder?: string;
  inputClassName?: string;
}

function renderHighlightedText(text: string, query: string): React.ReactNode {
  const clean = query.trim();
  if (!clean) return text;
  const idx = text.toLowerCase().indexOf(clean.toLowerCase());
  if (idx === -1) return text;
  const before = text.slice(0, idx);
  const match = text.slice(idx, idx + clean.length);
  const after = text.slice(idx + clean.length);
  return (
    <>
      {before}
      <strong className="font-bold text-[#1E1916]">{match}</strong>
      {after}
    </>
  );
}

export function SmartAutocompleteInput({
  id,
  mode,
  value,
  onChange,
  onSelectItem,
  excludeLabels = [],
  patientSex,
  placeholder = 'Start typing to see smart suggestions…',
  inputClassName = '',
}: SmartAutocompleteInputProps) {
  const [suggestions, setSuggestions] = useState<SmartSuggestionItem[]>([]);
  const [isOpen, setIsOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);
  const containerRef = useRef<HTMLDivElement | null>(null);

  const excludeKey = excludeLabels.map((l) => l.toLowerCase()).join('|');

  useEffect(() => {
    const trimmed = value.trim();
    if (trimmed.length < 1) {
      setSuggestions([]);
      setActiveIndex(-1);
      return;
    }

    const excluded = new Set(excludeKey ? excludeKey.split('|') : []);
    const filterExcluded = (items: SmartSuggestionItem[]) =>
      items.filter((item) => {
        const lower = item.label.toLowerCase();
        if (excluded.has(lower)) return false;
        if (
          mode === 'condition' &&
          patientSex === 'male' &&
          /(pregnan|gestational|pcos|polycystic ovary|endometriosis|menopause|menstrual)/.test(lower)
        ) {
          return false;
        }
        return true;
      });

    // 1. Instant 0ms offline Google-style suggestions
    const localHits = filterExcluded(
      mode === 'condition'
        ? searchConditionsOffline(trimmed, 8, patientSex)
        : searchAllergiesOffline(trimmed, 8)
    );
    setSuggestions(localHits);
    setActiveIndex(-1);

    // 2. Live keyless NIH enrichment when online and query >= 2 chars
    if (trimmed.length < 2 || (typeof navigator !== 'undefined' && navigator.onLine === false)) {
      return;
    }

    const controller = new AbortController();
    const timer = setTimeout(async () => {
      try {
        if (mode === 'condition') {
          const items = await fetchPublicConditionSuggestions(
            trimmed,
            8,
            patientSex,
            controller.signal
          );
          if (items.length > 0) {
            setSuggestions(filterExcluded(items).slice(0, 8));
          }
        } else {
          const drugs = await fetchPublicDrugSuggestions(trimmed, 8, controller.signal);
          if (drugs.length > 0) {
            const seen = new Set(localHits.map((h) => h.label.toLowerCase()));
            const merged: SmartSuggestionItem[] = [...localHits];
            for (const drug of drugs) {
              const key = drug.displayName.toLowerCase();
              if (seen.has(key) || excluded.has(key)) continue;
              seen.add(key);
              merged.push({
                label: drug.displayName,
                category: `Medication · ${drug.drugClass}`,
                matchedSynonym: drug.matchedAlias,
                source: drug.source === 'offline_library' ? 'offline_drug' : 'nih_rxterms',
              });
              if (merged.length >= 8) break;
            }
            setSuggestions(merged);
          }
        }
      } catch {
        // Offline or aborted — localHits are already displayed instantly
      }
    }, 180);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [value, mode, excludeKey, patientSex]);

  useEffect(() => {
    const handleOutsideClick = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutsideClick);
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, []);

  const choose = (label: string) => {
    onSelectItem(label);
    onChange('');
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
    } else if (e.key === 'Enter') {
      if (isOpen && activeIndex >= 0 && suggestions[activeIndex]) {
        e.preventDefault();
        choose(suggestions[activeIndex].label);
      } else if (value.trim()) {
        e.preventDefault();
        choose(value.trim());
      }
    } else if (e.key === 'Escape') {
      setIsOpen(false);
      setActiveIndex(-1);
    }
  };

  const trimmed = value.trim();
  const exactMatchExists = suggestions.some((s) => s.label.toLowerCase() === trimmed.toLowerCase());
  const showDropdown = isOpen && (suggestions.length > 0 || trimmed.length >= 2);

  return (
    <div ref={containerRef} className="relative w-full">
      <Search className="w-4 h-4 text-[#8C7A72] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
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
        onChange={(e) => {
          onChange(e.target.value);
          setIsOpen(true);
        }}
        onKeyDown={handleKeyDown}
        placeholder={placeholder}
        className={
          inputClassName ||
          'w-full h-11 pl-10 pr-4 text-sm bg-white border border-[#DED7CB] rounded-xl text-[#1E1916] placeholder:text-[#92857C] focus:outline-none focus:border-[#A83256] focus:ring-2 focus:ring-[#A83256]/15 transition-all'
        }
      />

      {showDropdown && (
        <ul
          id={`${id}-listbox`}
          role="listbox"
          aria-label={mode === 'condition' ? 'Health condition suggestions' : 'Medicine allergy suggestions'}
          className="absolute left-0 right-0 top-full mt-1.5 z-50 max-h-72 overflow-y-auto rounded-2xl bg-white border border-[#DED7CB] shadow-xl py-1.5 divide-y divide-[#F3EFE8]"
        >
          {suggestions.map((item, idx) => {
            const isHighlighted = idx === activeIndex;
            return (
              <li key={`${item.label}-${idx}`} role="option" aria-selected={isHighlighted}>
                <button
                  type="button"
                  onMouseDown={(e) => {
                    e.preventDefault();
                    choose(item.label);
                  }}
                  className={`w-full text-left px-3.5 py-2.5 flex items-center justify-between gap-3 transition-colors cursor-pointer ${
                    isHighlighted ? 'bg-[#FDF2F5]' : 'hover:bg-[#FAF7F2]'
                  }`}
                >
                  <div className="flex items-start gap-2.5 min-w-0">
                    <Search className="w-3.5 h-3.5 text-[#A83256] shrink-0 mt-0.5" />
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-[#2E2521] truncate">
                        {renderHighlightedText(item.label, trimmed)}
                      </p>
                      <p className="text-[11px] text-[#7D6E66] truncate mt-0.5">
                        {item.category}
                        {item.matchedSynonym &&
                        item.matchedSynonym.toLowerCase() !== item.label.toLowerCase()
                          ? ` · matches "${item.matchedSynonym}"`
                          : ''}
                      </p>
                    </div>
                  </div>
                  <span className="shrink-0 text-[11px] font-medium text-[#A83256]">Select</span>
                </button>
              </li>
            );
          })}

          {trimmed.length >= 2 && !exactMatchExists && (
            <li role="option" aria-selected={false}>
              <button
                type="button"
                onMouseDown={(e) => {
                  e.preventDefault();
                  choose(trimmed);
                }}
                className="w-full text-left px-3.5 py-2.5 flex items-center gap-2.5 text-xs font-medium text-[#695D54] hover:bg-[#FAF7F2] transition-colors cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5 text-[#A83256] shrink-0" />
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
