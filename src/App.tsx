import { useEffect, useState } from 'react';
import { BriefingModal } from './components/Briefing';
import { ClosingModal } from './components/ClosingModal';
import { DebriefModal } from './components/DebriefModal';
import { DocFlowProvider } from './components/DocFlow';
import { ControlPill } from './components/layout/ControlPill';
import { MobileNav, MODULES, Sidebar } from './components/layout/ModuleNav';
import { NewsModal } from './components/layout/NewsTicker';
import { Notifications } from './components/layout/Notifications';
import { ShellBar } from './components/layout/ShellBar';
import { GuidePanel, HintsModal } from './components/layout/GuidePanel';
import { MessagesModal } from './components/Messages';
import { DecisionLog, StudentForm } from './components/modules/DecisionLog';
import { FinanceWorkspace } from './components/modules/FinanceWorkspace';
import { MaterialsWorkspace } from './components/modules/MaterialsWorkspace';
import { Overview } from './components/modules/Overview';
import { ProductionWorkspace } from './components/modules/ProductionWorkspace';
import { SalesWorkspace } from './components/modules/SalesWorkspace';
import { TreasuryWorkspace } from './components/modules/TreasuryWorkspace';
import { Button, cx, Field, Input, Modal } from './components/ui';
import type { MarketMode, ModuleId } from './engine/types';
import { SimProvider, useSim, useSimulationController } from './hooks/useSimulation';

const IDS = MODULES.map((m) => m.id);
function hashModule(): ModuleId | null {
  try {
    const h = window.location.hash.replace('#', '') as ModuleId;
    return IDS.includes(h) ? h : null;
  } catch {
    return null;
  }
}

function ResetModal({ onClose }: { onClose: () => void }) {
  const { state, dispatch } = useSim();
  const [seed, setSeed] = useState(String(state.seed));
  const [mode, setMode] = useState<MarketMode>(state.marketMode ?? 'SIM');
  const reset = (s: number) => {
    dispatch({ type: 'RESET', seed: s, marketMode: mode });
    onClose();
  };
  return (
    <Modal
      open
      onClose={onClose}
      title="Reset simulation"
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button variant="danger" onClick={() => reset(Math.floor(Math.random() * 90000) + 10000)}>
            New random market
          </Button>
          <Button variant="primary" onClick={() => reset(parseInt(seed, 10) || 2027)}>
            Restart with seed {parseInt(seed, 10) || 2027}
          </Button>
        </>
      }
    >
      <p className="text-sm text-muted">Resetting wipes the current year (day {state.day}, {state.decisions.length} decisions). Download your report first if you need it.</p>
      <p className="mt-3 text-sm text-muted">
        Disruption events are the same for everyone. The <b>seed</b> controls market noise (demand, FX moves, vendor delays). Faculty can give a class one seed so results are comparable – or share a link ending in <code className="rounded bg-canvas px-1">?seed=1234</code>.
      </p>
      <fieldset className="mt-3 space-y-2">
        <legend className="mb-1 text-xs font-semibold uppercase tracking-wide text-muted">Market</legend>
        {(
          [
            ['SIM', 'Simulated market', 'Exchange rates, container freight and metal prices move randomly from the seed, with the same volatility as real markets.'],
            ['HISTORY', 'Replay the real market of FY 2025-26', 'The rupee, container freight, copper/aluminium/zinc and the RBI repo decisions follow what actually happened from April 2025 to March 2026, applied to today’s price levels.'],
          ] as const
        ).map(([id, label, note]) => (
          <label key={id} className={cx('flex cursor-pointer gap-3 rounded-md border px-3 py-2.5', mode === id ? 'border-brand bg-brand-soft/60' : 'border-line hover:border-brand/40')}>
            <input type="radio" name="market-mode" className="mt-1 h-4 w-4 accent-[#0e7c86]" checked={mode === id} onChange={() => setMode(id)} />
            <span>
              <span className="block text-sm font-semibold">{label}</span>
              <span className="block text-xs text-muted">{note}</span>
            </span>
          </label>
        ))}
      </fieldset>
      <Field label="Scenario seed (demand, vendor delays and – in the simulated market – prices)" className="mt-3">
        <Input type="number" value={seed} onChange={(e) => setSeed(e.target.value)} />
      </Field>
      <p className="mt-2 text-xs text-muted">
        Link for a class: <code className="rounded bg-canvas px-1">?seed={parseInt(seed, 10) || 2027}{mode === 'HISTORY' ? '&market=real' : ''}</code>
      </p>
    </Modal>
  );
}

function Shell() {
  const ctrl = useSim();
  const { state, dispatch } = ctrl;
  const [module, setModule] = useState<ModuleId>(() => hashModule() ?? 'overview');
  const [showReset, setShowReset] = useState(false);
  const [showStudent, setShowStudent] = useState(false);
  const [viewDebrief, setViewDebrief] = useState<number | null>(null);
  const [showClosing, setShowClosing] = useState(true);
  const [showBriefing, setShowBriefing] = useState(() => !state.briefed && state.day === 0);
  const [showHints, setShowHints] = useState(false);
  const [showMessages, setShowMessages] = useState(false);
  const [showNews, setShowNews] = useState(false);
  const closingQ = state.closing?.quarter ?? null;
  // keyboard: Space plays / pauses, → one day, Shift+→ seven days (ignored while typing or in a dialog)
  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement | null;
      if (el && (/^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName) || el.isContentEditable)) return;
      if (document.querySelector('[role="dialog"]') || e.metaKey || e.ctrlKey || e.altKey) return;
      const blocked = state.finished || state.pendingDebrief !== null || !!state.closing;
      if (e.code === 'Space' && !(el && el.tagName === 'BUTTON')) {
        e.preventDefault();
        if (!blocked) ctrl.setRunning(!ctrl.running);
      } else if (e.key === 'ArrowRight' && !ctrl.running && !blocked) {
        e.preventDefault();
        dispatch(e.shiftKey ? { type: 'TICK', days: 7 } : { type: 'TICK' });
      }
    };
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
  });
  // a new message that needs a reply opens the Messages window (the clock has already paused)
  const latestOpen = [...state.inbox].reverse().find((m) => m.status === 'open')?.id ?? null;
  const [seenMsg, setSeenMsg] = useState<string | null>(latestOpen);
  useEffect(() => {
    if (latestOpen && latestOpen !== seenMsg) {
      setSeenMsg(latestOpen);
      if (latestOpen > (seenMsg ?? '')) setShowMessages(true);
    }
  }, [latestOpen]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (closingQ !== null) setShowClosing(true);
  }, [closingQ]);

  const go = (m: ModuleId) => {
    setModule(m);
    try {
      window.history.replaceState(null, '', `#${m}`);
    } catch {
      /* sandboxed */
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };
  useEffect(() => {
    dispatch({ type: 'VISIT', key: module });
  }, [module, dispatch]);
  useEffect(() => {
    const h = () => {
      const m = hashModule();
      if (m) setModule(m);
    };
    window.addEventListener('hashchange', h);
    return () => window.removeEventListener('hashchange', h);
  }, []);

  const debriefQ = state.pendingDebrief ?? viewDebrief;
  const closeDebrief = () => {
    if (state.pendingDebrief !== null) dispatch({ type: 'DISMISS_DEBRIEF' });
    setViewDebrief(null);
  };

  return (
    <div className="min-h-[calc(100dvh/var(--zoom,1))] lg:flex">
      <Sidebar value={module} onChange={go} onStudent={() => setShowStudent(true)} />
      <div className="min-w-0 flex-1">
        <ShellBar
          module={module}
          label={MODULES.find((m) => m.id === module)?.label ?? ''}
          icon={MODULES.find((m) => m.id === module)?.icon ?? 'home'}
          onReset={() => setShowReset(true)}
          onReport={() => (module === 'log' ? setShowStudent(true) : go('log'))}
          onBriefing={() => setShowBriefing(true)}
          onHints={() => setShowHints(true)}
          onMessages={() => setShowMessages(true)}
          onNews={() => setShowNews(true)}
        />
        <MobileNav value={module} onChange={go} />
        <main className="mx-auto max-w-[1440px] px-3 pb-32 pt-4 sm:px-6 sm:pt-5">
          <GuidePanel onGo={go} />
          {state.finished && <p className="mb-3 rounded-2xl bg-good-soft px-4 py-2.5 text-sm font-medium text-good">Fiscal year closed – download your report from the Decision Log.</p>}
          {module === 'overview' && <Overview onGo={go} />}
          {module === 'fico' && <FinanceWorkspace />}
          {module === 'mm' && <MaterialsWorkspace />}
          {module === 'pp' && <ProductionWorkspace />}
          {module === 'sd' && <SalesWorkspace />}
          {module === 'fx' && <TreasuryWorkspace />}
          {module === 'log' && <DecisionLog onOpenDebrief={setViewDebrief} />}
          <footer className="pb-2 pt-6 text-[12px] text-muted">
            Educational simulation with fictional companies and data. ERP processes modelled on SAP-style transactions; not affiliated with or endorsed by SAP SE. Created by Ashir Mansuri.
          </footer>
        </main>
      </div>
      <ControlPill onOpenDebrief={() => setViewDebrief(state.pendingDebrief)} onOpenClosing={() => setShowClosing(true)} />
      <Notifications onGo={go} />
      {showNews && <NewsModal onClose={() => setShowNews(false)} />}
      {showHints && <HintsModal onClose={() => setShowHints(false)} onGo={go} />}
      {showMessages && !showBriefing && !(state.closing && showClosing) && debriefQ === null && <MessagesModal onClose={() => setShowMessages(false)} onGo={go} />}
      {showBriefing && <BriefingModal first={!state.briefed} onClose={() => setShowBriefing(false)} onGo={go} />}
      {state.closing && showClosing && <ClosingModal onClose={() => setShowClosing(false)} />}
      {debriefQ !== null && <DebriefModal quarter={debriefQ} onClose={closeDebrief} />}
      {showReset && <ResetModal onClose={() => setShowReset(false)} />}
      {showStudent && (
        <Modal open onClose={() => setShowStudent(false)} title="Student details">
          <StudentForm />
          <p className="mt-3 text-xs text-muted">Saved automatically when you leave a field.</p>
        </Modal>
      )}
    </div>
  );
}

export default function App() {
  const ctrl = useSimulationController();
  return (
    <SimProvider value={ctrl}>
      <DocFlowProvider>
        <Shell />
      </DocFlowProvider>
    </SimProvider>
  );
}
