import React, { useState } from 'react';
import { Play } from 'lucide-react';
import type { CommandCatalogItem, IntentCategory } from '@avesya/shared';

interface CommandsProps {
  catalog: CommandCatalogItem[];
  onRunCommand: (text: string) => void;
}

const CATEGORIES: { id: IntentCategory | 'all'; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'applications', label: 'Applications' },
  { id: 'files', label: 'Files' },
  { id: 'browser', label: 'Browser' },
  { id: 'system', label: 'System' },
  { id: 'voice', label: 'Voice' },
  { id: 'productivity', label: 'Productivity' },
  { id: 'workflows', label: 'Workflows' },
];

export const Commands: React.FC<CommandsProps> = ({ catalog, onRunCommand }) => {
  const [selectedCategory, setSelectedCategory] = useState<IntentCategory | 'all'>('all');

  const items =
    selectedCategory === 'all'
      ? catalog
      : catalog.filter((c) => c.category === selectedCategory);

  return (
    <div className="space-y-6">
      <header>
        <h1 className="font-display text-2xl font-bold text-[#F8FAFC]">
          Command Library
        </h1>
        <p className="mt-1 text-sm text-[#8A96A8]">
          Supported rule-based commands in English, Telugu, and Tenglish.
        </p>
      </header>

      <div className="flex flex-wrap gap-2">
        {CATEGORIES.map((cat) => (
          <button
            key={cat.id}
            onClick={() => setSelectedCategory(cat.id)}
            className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
              selectedCategory === cat.id
                ? 'bg-[#2563EB] text-[#F8FAFC]'
                : 'border border-[#1E293B] bg-[#0E1422] text-[#8A96A8] hover:text-[#F8FAFC]'
            }`}
          >
            {cat.label}
          </button>
        ))}
      </div>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        {items.map((item) => (
          <div
            key={item.intent}
            className="flex flex-col justify-between rounded-xl border border-[#1E293B] bg-[#0E1422] p-4"
          >
            <div>
              <div className="flex items-center justify-between">
                <h3 className="font-display text-base font-semibold text-[#F8FAFC]">
                  {item.title}
                </h3>
                <span className="rounded bg-[#07090F] px-2 py-0.5 text-[10px] uppercase tracking-wider text-[#2563EB]">
                  {item.category}
                </span>
              </div>
              <p className="mt-1 text-xs text-[#8A96A8]">{item.description}</p>

              <div className="mt-3 space-y-2 text-xs">
                <div>
                  <div className="text-[11px] font-semibold text-[#8A96A8]">English</div>
                  <div className="mt-1 flex flex-wrap gap-1.5">
                    {item.englishExamples.map((ex) => (
                      <button
                        key={ex}
                        onClick={() => onRunCommand(ex)}
                        className="inline-flex items-center gap-1 rounded border border-[#1E293B] bg-[#07090F] px-2 py-1 text-[#F8FAFC] hover:border-[#2563EB]"
                        title="Click to run command"
                      >
                        <Play className="h-2.5 w-2.5 text-[#2563EB]" />
                        <span>{ex}</span>
                      </button>
                    ))}
                  </div>
                </div>
                {item.teluguExamples.length > 0 && (
                  <div>
                    <div className="text-[11px] font-semibold text-[#8A96A8]">
                      Telugu / Tenglish
                    </div>
                    <div className="mt-1 flex flex-wrap gap-1.5">
                      {item.teluguExamples.map((ex) => (
                        <button
                          key={ex}
                          onClick={() => onRunCommand(ex)}
                          className="inline-flex items-center gap-1 rounded border border-[#1E293B] bg-[#07090F] px-2 py-1 text-[#F8FAFC] hover:border-[#2563EB]"
                          title="Click to run command"
                        >
                          <Play className="h-2.5 w-2.5 text-[#2563EB]" />
                          <span>{ex}</span>
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};
