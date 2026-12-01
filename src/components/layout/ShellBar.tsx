import { COMPANY } from '../../data/masterData';
import { activeHints } from '../../engine/coach';
import { useSim } from '../../hooks/useSimulation';
import { Icon } from '../icons';
import { Toggle } from '../ui';

export function ShellBar({ onReset, onReport, onBriefing, onHints, onMessages }: { onReset: () => void; onReport: () => void; onBriefing: () => void; onHints: () => void; onMessages: () => void }) {
  const { state, dispatch } = useSim();
  const nHints = activeHints(state).length;
  const open = state.finished ? [] : (state.inbox ?? []).filter((m) => m.status === 'open');
  const urgent = open.some((m) => (m.deadline ?? state.day) - state.day <= 1);
  const initials = state.student.name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]!.toUpperCase())
    .join('');
  return (
    <div className="bg-shell text-white">
      <div className="mx-auto flex max-w-[1500px] flex-wrap items-center justify-between gap-x-4 gap-y-2 px-3 py-2 sm:px-5">
        <div className="flex items-center gap-3">
          <svg width="34" height="34" viewBox="0 0 64 64" aria-hidden="true">
            <rect width="64" height="64" rx="14" fill="#0a6ed1" />
            <path d="M14 46V18h7l11 15 11-15h7v28h-7V30l-11 14-11-14v16z" fill="#fff" />
          </svg>
          <div className="leading-tight">
            <div className="text-[15px] font-semibold">Brass to Balance Sheet</div>
            <div className="text-[11px] text-white/70">
              {COMPANY.name} · Company code {COMPANY.companyCode} · {COMPANY.fiscalYear} · Kochi & Pune
              {state.marketMode === 'HISTORY' && <span className="ml-2 rounded bg-warn px-1.5 py-px text-[10px] font-semibold uppercase tracking-wide text-white">Real market FY 2025-26</span>}
            </div>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="rounded-md bg-white/10 px-2.5 py-1.5 [&_span]:text-white">
            <Toggle checked={state.tutorial.enabled} onChange={(v) => dispatch({ type: 'TUTORIAL', enabled: v })} label={<span className="text-xs font-medium">Guided mode</span>} />
          </div>
          <button onClick={onMessages} data-guide="messages" aria-label={`Messages${open.length ? ` (${open.length} waiting)` : ''}`} title="Messages from customers and suppliers" className="relative inline-flex h-9 items-center gap-1.5 rounded-md px-2.5 text-sm hover:bg-white/10">
            <Icon name="mail" /> <span className="hidden sm:inline">Messages</span>
            {open.length > 0 && <span className={`tabular grid h-4 min-w-4 place-items-center rounded-full px-1 text-[10px] font-bold text-white ${urgent ? 'bg-bad' : 'bg-warn'}`}>{open.length}</span>}
          </button>
          <button onClick={onHints} aria-label={`Hints${nHints ? ` (${nHints})` : ''}`} title="Questions from your team when something needs attention" className="relative inline-flex h-9 items-center gap-1.5 rounded-md px-2.5 text-sm hover:bg-white/10">
            <Icon name="lightbulb" /> <span className="hidden sm:inline">Hints</span>
            {nHints > 0 && <span className="tabular grid h-4 min-w-4 place-items-center rounded-full bg-warn px-1 text-[10px] font-bold text-white">{nHints}</span>}
          </button>
          <button onClick={onBriefing} aria-label="Briefing" title="Story, team, how it works, glossary" className="inline-flex h-9 items-center gap-1.5 rounded-md px-2.5 text-sm hover:bg-white/10">
            <Icon name="book" /> <span className="hidden sm:inline">Briefing</span>
          </button>
          <button onClick={onReport} aria-label="Session report" className="inline-flex h-9 items-center gap-1.5 rounded-md px-2.5 text-sm hover:bg-white/10">
            <Icon name="download" /> <span className="hidden sm:inline">Session report</span>
          </button>
          <button onClick={onReset} aria-label="Reset" className="inline-flex h-9 items-center gap-1.5 rounded-md px-2.5 text-sm hover:bg-white/10">
            <Icon name="reset" /> <span className="hidden sm:inline">Reset</span>
          </button>
          <button onClick={onReport} title="Student details" className="grid h-9 w-9 place-items-center rounded-full bg-white/15 text-xs font-semibold hover:bg-white/25">
            {initials || <Icon name="user" size={16} />}
          </button>
        </div>
      </div>
    </div>
  );
}
