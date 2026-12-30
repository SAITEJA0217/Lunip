import React, { useState } from 'react';
import {
  Play,
  Plus,
  Trash2,
  Power,
  CheckCircle2,
  XCircle,
  Edit3,
} from 'lucide-react';
import type { WorkflowDefinition, WorkflowStep, IntentName } from '@avesya/shared';
import type { WorkflowRunReport } from '@/services/tauri';

interface AutomationsProps {
  workflows: WorkflowDefinition[];
  onRunWorkflow: (id: string, confirmed?: boolean) => Promise<WorkflowRunReport | null>;
  onToggleWorkflow: (id: string, enabled: boolean) => Promise<void>;
  onSaveWorkflow: (wf: WorkflowDefinition) => Promise<void>;
  onDeleteWorkflow: (id: string) => Promise<void>;
}

const STEP_INTENT_OPTIONS: { intent: IntentName; label: string; defaultEntityKey?: string; defaultEntityVal?: string }[] = [
  { intent: 'OPEN_APPLICATION', label: 'Open Application', defaultEntityKey: 'application', defaultEntityVal: 'chrome' },
  { intent: 'OPEN_FOLDER', label: 'Open Folder', defaultEntityKey: 'folder', defaultEntityVal: 'Documents' },
  { intent: 'OPEN_WEBSITE', label: 'Open Website', defaultEntityKey: 'url', defaultEntityVal: 'https://github.com' },
  { intent: 'VOLUME_SET', label: 'Set Volume (%)', defaultEntityKey: 'level', defaultEntityVal: '50' },
  { intent: 'MUTE', label: 'Mute Audio' },
  { intent: 'UNMUTE', label: 'Unmute Audio' },
  { intent: 'TAKE_SCREENSHOT', label: 'Take Screenshot' },
  { intent: 'LOCK_COMPUTER', label: 'Lock Computer' },
];

export const Automations: React.FC<AutomationsProps> = ({
  workflows,
  onRunWorkflow,
  onToggleWorkflow,
  onSaveWorkflow,
  onDeleteWorkflow,
}) => {
  const [editing, setEditing] = useState<WorkflowDefinition | null>(null);
  const [runReport, setRunReport] = useState<WorkflowRunReport | null>(null);
  const [runningId, setRunningId] = useState<string | null>(null);

  const startNewWorkflow = () => {
    const now = new Date().toISOString();
    setEditing({
      id: '',
      name: 'New Custom Workflow',
      description: 'Sequential desktop automation workflow',
      category: 'productivity',
      enabled: true,
      isStarter: false,
      steps: [
        {
          id: '',
          orderIndex: 0,
          title: 'Open Notepad',
          intent: 'OPEN_APPLICATION',
          entities: { application: 'notepad' },
          timeoutMs: 15000,
          continueOnError: false,
          requiresConfirmation: false,
        },
      ],
      createdAt: now,
      updatedAt: now,
      lastRunStatus: 'idle',
    });
  };

  const handleRun = async (id: string) => {
    setRunningId(id);
    const report = await onRunWorkflow(id, false);
    setRunReport(report);
    setRunningId(null);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing || !editing.name.trim()) return;
    await onSaveWorkflow(editing);
    setEditing(null);
  };

  const addStep = () => {
    if (!editing) return;
    const step: WorkflowStep = {
      id: '',
      orderIndex: editing.steps.length,
      title: 'Take Screenshot',
      intent: 'TAKE_SCREENSHOT',
      entities: {},
      timeoutMs: 15000,
      continueOnError: false,
      requiresConfirmation: false,
    };
    setEditing({ ...editing, steps: [...editing.steps, step] });
  };

  return (
    <div className="space-y-6">
      <header className="flex items-center justify-between">
        <div>
          <h1 className="font-display text-2xl font-bold text-[#F8FAFC]">
            Automations &amp; Workflows
          </h1>
          <p className="mt-1 text-sm text-[#8A96A8]">
            Create, configure, and run sequential multi-step desktop workflows.
          </p>
        </div>
        <button
          onClick={startNewWorkflow}
          className="flex items-center gap-2 rounded-lg bg-[#2563EB] px-4 py-2 text-sm font-semibold text-[#F8FAFC] hover:opacity-90"
        >
          <Plus className="h-4 w-4" />
          <span>New Workflow</span>
        </button>
      </header>

      {runReport && (
        <div
          className={`rounded-xl border p-4 ${
            runReport.status === 'success'
              ? 'border-[#2563EB]/40 bg-[#2563EB]/10'
              : 'border-rose-500/40 bg-rose-500/10'
          }`}
        >
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 text-sm font-semibold text-[#F8FAFC]">
              {runReport.status === 'success' ? (
                <CheckCircle2 className="h-4 w-4 text-[#2563EB]" />
              ) : (
                <XCircle className="h-4 w-4 text-rose-400" />
              )}
              <span>
                {runReport.workflowName}: {runReport.completedSteps}/{runReport.totalSteps} steps
              </span>
            </div>
            <button
              onClick={() => setRunReport(null)}
              className="text-xs text-[#8A96A8] hover:text-[#F8FAFC]"
            >
              Dismiss
            </button>
          </div>
          <div className="mt-2 space-y-1 text-xs text-[#8A96A8]">
            {runReport.stepLogs.map((line, i) => (
              <div key={i}>{line}</div>
            ))}
            {runReport.error && (
              <div className="font-medium text-rose-400">Error: {runReport.error}</div>
            )}
          </div>
        </div>
      )}

      {editing && (
        <form
          onSubmit={handleSave}
          className="space-y-4 rounded-xl border border-[#2563EB]/50 bg-[#0E1422] p-5"
        >
          <div className="flex items-center justify-between">
            <h2 className="font-display text-lg font-semibold text-[#F8FAFC]">
              {editing.id ? 'Edit Workflow' : 'Create Workflow'}
            </h2>
            <button
              type="button"
              onClick={() => setEditing(null)}
              className="text-xs text-[#8A96A8] hover:text-[#F8FAFC]"
            >
              Cancel
            </button>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs text-[#8A96A8]">Workflow Name</label>
              <input
                type="text"
                value={editing.name}
                onChange={(e) => setEditing({ ...editing, name: e.target.value })}
                className="w-full rounded-lg border border-[#1E293B] bg-[#07090F] px-3 py-2 text-sm text-[#F8FAFC] focus:border-[#2563EB] focus:outline-none"
                required
              />
            </div>
            <div>
              <label className="mb-1 block text-xs text-[#8A96A8]">Category</label>
              <input
                type="text"
                value={editing.category}
                onChange={(e) => setEditing({ ...editing, category: e.target.value })}
                className="w-full rounded-lg border border-[#1E293B] bg-[#07090F] px-3 py-2 text-sm text-[#F8FAFC] focus:border-[#2563EB] focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs text-[#8A96A8]">Description</label>
            <input
              type="text"
              value={editing.description}
              onChange={(e) => setEditing({ ...editing, description: e.target.value })}
              className="w-full rounded-lg border border-[#1E293B] bg-[#07090F] px-3 py-2 text-sm text-[#F8FAFC] focus:border-[#2563EB] focus:outline-none"
            />
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wider text-[#8A96A8]">
                Steps ({editing.steps.length})
              </span>
              <button
                type="button"
                onClick={addStep}
                className="text-xs font-medium text-[#2563EB] hover:underline"
              >
                + Add Step
              </button>
            </div>

            {editing.steps.map((step, idx) => {
              const opt = STEP_INTENT_OPTIONS.find((o) => o.intent === step.intent);
              const entityKey = opt?.defaultEntityKey;
              return (
                <div
                  key={idx}
                  className="grid grid-cols-1 gap-2 rounded-lg border border-[#1E293B] bg-[#07090F] p-3 sm:grid-cols-4"
                >
                  <input
                    type="text"
                    value={step.title}
                    onChange={(e) => {
                      const next = [...editing.steps];
                      next[idx] = { ...step, title: e.target.value };
                      setEditing({ ...editing, steps: next });
                    }}
                    placeholder="Step title"
                    className="rounded border border-[#1E293B] bg-[#0E1422] px-2.5 py-1.5 text-xs text-[#F8FAFC]"
                  />
                  <select
                    value={step.intent}
                    onChange={(e) => {
                      const chosen = STEP_INTENT_OPTIONS.find(
                        (o) => o.intent === e.target.value
                      );
                      const next = [...editing.steps];
                      next[idx] = {
                        ...step,
                        intent: e.target.value as IntentName,
                        entities: chosen?.defaultEntityKey
                          ? { [chosen.defaultEntityKey]: chosen.defaultEntityVal || '' }
                          : {},
                      };
                      setEditing({ ...editing, steps: next });
                    }}
                    className="rounded border border-[#1E293B] bg-[#0E1422] px-2.5 py-1.5 text-xs text-[#F8FAFC]"
                  >
                    {STEP_INTENT_OPTIONS.map((o) => (
                      <option key={o.intent} value={o.intent}>
                        {o.label}
                      </option>
                    ))}
                  </select>
                  {entityKey ? (
                    <input
                      type="text"
                      value={step.entities[entityKey] || ''}
                      onChange={(e) => {
                        const next = [...editing.steps];
                        next[idx] = {
                          ...step,
                          entities: { [entityKey]: e.target.value },
                        };
                        setEditing({ ...editing, steps: next });
                      }}
                      placeholder={entityKey}
                      className="rounded border border-[#1E293B] bg-[#0E1422] px-2.5 py-1.5 text-xs text-[#F8FAFC]"
                    />
                  ) : (
                    <div className="flex items-center text-xs text-[#8A96A8]">
                      No parameters
                    </div>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      const next = editing.steps.filter((_, i) => i !== idx);
                      setEditing({ ...editing, steps: next });
                    }}
                    className="justify-self-end text-xs text-rose-400 hover:underline"
                  >
                    Remove
                  </button>
                </div>
              );
            })}
          </div>

          <div className="flex justify-end">
            <button
              type="submit"
              className="rounded-lg bg-[#2563EB] px-4 py-2 text-sm font-semibold text-[#F8FAFC] hover:opacity-90"
            >
              Save Workflow
            </button>
          </div>
        </form>
      )}

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        {workflows.map((wf) => (
          <div
            key={wf.id}
            className="flex flex-col justify-between rounded-xl border border-[#1E293B] bg-[#0E1422] p-4"
          >
            <div>
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="flex items-center gap-2">
                    <h3 className="font-display text-base font-semibold text-[#F8FAFC]">
                      {wf.name}
                    </h3>
                    {wf.isStarter && (
                      <span className="rounded bg-[#131B2E] px-1.5 py-0.5 text-[10px] font-medium text-[#2563EB]">
                        Starter
                      </span>
                    )}
                  </div>
                  <p className="mt-1 text-xs text-[#8A96A8]">{wf.description}</p>
                </div>
                <button
                  onClick={() => onToggleWorkflow(wf.id, !wf.enabled)}
                  title={wf.enabled ? 'Disable workflow' : 'Enable workflow'}
                  className={`rounded-lg p-1.5 ${
                    wf.enabled
                      ? 'bg-[#2563EB]/15 text-[#2563EB]'
                      : 'bg-[#07090F] text-[#8A96A8]'
                  }`}
                >
                  <Power className="h-4 w-4" />
                </button>
              </div>

              <div className="mt-3 space-y-1">
                {wf.steps.map((s, i) => (
                  <div
                    key={s.id || i}
                    className="flex items-center justify-between rounded bg-[#07090F] px-2.5 py-1.5 text-xs"
                  >
                    <span className="text-[#F8FAFC]">
                      {i + 1}. {s.title}
                    </span>
                    <span className="text-[11px] text-[#8A96A8]">{s.intent}</span>
                  </div>
                ))}
              </div>
            </div>

            <div className="mt-4 flex items-center justify-between border-t border-[#1E293B] pt-3">
              <span className="text-[11px] text-[#8A96A8]">
                Status: {wf.lastRunStatus || 'idle'}
              </span>
              <div className="flex items-center gap-2">
                <button
                  onClick={() => setEditing(wf)}
                  className="rounded-lg border border-[#1E293B] p-1.5 text-[#8A96A8] hover:text-[#F8FAFC]"
                  title="Edit"
                >
                  <Edit3 className="h-3.5 w-3.5" />
                </button>
                {!wf.isStarter && (
                  <button
                    onClick={() => onDeleteWorkflow(wf.id)}
                    className="rounded-lg border border-[#1E293B] p-1.5 text-[#8A96A8] hover:text-rose-400"
                    title="Delete"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                )}
                <button
                  disabled={!wf.enabled || runningId === wf.id}
                  onClick={() => handleRun(wf.id)}
                  className="flex items-center gap-1.5 rounded-lg bg-[#2563EB] px-3 py-1.5 text-xs font-semibold text-[#F8FAFC] hover:opacity-90 disabled:opacity-40"
                >
                  <Play className="h-3.5 w-3.5" />
                  <span>{runningId === wf.id ? 'Running...' : 'Run'}</span>
                </button>
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};
