import React from 'react';
import { Shield, AlertTriangle, Ban, Check } from 'lucide-react';
import type { PermissionRule } from '@avesya/shared';

interface PermissionsProps {
  permissions: PermissionRule[];
  onUpdatePolicy: (
    intent: string,
    policy: 'allow' | 'confirm' | 'restrict'
  ) => Promise<void>;
}

export const Permissions: React.FC<PermissionsProps> = ({
  permissions,
  onUpdatePolicy,
}) => {
  return (
    <div className="space-y-6">
      <header>
        <h1 className="font-display text-2xl font-bold text-[#F8FAFC]">
          Permissions &amp; Safety
        </h1>
        <p className="mt-1 text-sm text-[#8A96A8]">
          Control which actions run automatically, require confirmation, or are restricted.
        </p>
      </header>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div className="rounded-xl border border-[#1E293B] bg-[#0E1422] p-4">
          <div className="flex items-center gap-2 text-xs font-semibold text-[#2563EB]">
            <Check className="h-4 w-4" /> Allowed
          </div>
          <div className="mt-1 text-2xl font-bold text-[#F8FAFC]">
            {permissions.filter((p) => p.policy === 'allow').length}
          </div>
        </div>
        <div className="rounded-xl border border-[#1E293B] bg-[#0E1422] p-4">
          <div className="flex items-center gap-2 text-xs font-semibold text-amber-400">
            <AlertTriangle className="h-4 w-4" /> Confirmation Required
          </div>
          <div className="mt-1 text-2xl font-bold text-[#F8FAFC]">
            {permissions.filter((p) => p.policy === 'confirm').length}
          </div>
        </div>
        <div className="rounded-xl border border-[#1E293B] bg-[#0E1422] p-4">
          <div className="flex items-center gap-2 text-xs font-semibold text-rose-400">
            <Ban className="h-4 w-4" /> Restricted
          </div>
          <div className="mt-1 text-2xl font-bold text-[#F8FAFC]">
            {permissions.filter((p) => p.policy === 'restrict').length}
          </div>
        </div>
      </div>

      <div className="overflow-hidden rounded-xl border border-[#1E293B] bg-[#0E1422]">
        <div className="divide-y divide-[#1E293B]">
          {permissions.map((rule) => (
            <div
              key={rule.id}
              className="flex flex-wrap items-center justify-between gap-4 p-4"
            >
              <div>
                <div className="flex items-center gap-2">
                  <Shield className="h-4 w-4 text-[#2563EB]" />
                  <span className="font-mono text-xs font-semibold text-[#F8FAFC]">
                    {rule.intent}
                  </span>
                  <span
                    className={`rounded px-2 py-0.5 text-[10px] uppercase ${
                      rule.riskLevel === 'sensitive'
                        ? 'bg-rose-500/15 text-rose-400'
                        : rule.riskLevel === 'moderate'
                        ? 'bg-amber-500/15 text-amber-400'
                        : 'bg-[#2563EB]/15 text-[#2563EB]'
                    }`}
                  >
                    {rule.riskLevel}
                  </span>
                </div>
                <p className="mt-1 text-xs text-[#8A96A8]">{rule.description}</p>
              </div>

              <div className="flex items-center gap-1 rounded-lg border border-[#1E293B] bg-[#07090F] p-1">
                {(['allow', 'confirm', 'restrict'] as const).map((pol) => (
                  <button
                    key={pol}
                    onClick={() => onUpdatePolicy(rule.intent, pol)}
                    className={`rounded px-2.5 py-1 text-xs font-medium capitalize transition-colors ${
                      rule.policy === pol
                        ? pol === 'allow'
                          ? 'bg-[#2563EB] text-[#F8FAFC]'
                          : pol === 'confirm'
                          ? 'bg-amber-400 text-[#07090F]'
                          : 'bg-rose-500 text-white'
                        : 'text-[#8A96A8] hover:text-[#F8FAFC]'
                    }`}
                  >
                    {pol}
                  </button>
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
