import { useEffect, useState } from 'react';
import { BriefingModal } from './components/Briefing';
import { Home } from './components/Home';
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
import { Modal } from './components/ui';
import type { ModuleId } from './engine/types';
import { SimProvider, useSim, useSimulationController } from './hooks/useSimulation';

const IDS = MODULES.map((m) => m.id);
/** A brand-new game (or a #home link) opens on the home page */
function wantsHome(s: { briefed?: boolean; day: number; decisions: unknown[] }): boolean {
  try {
    if (window.location.hash === '#home') return true;
  } catch {
    /* sandboxed */
  }
  return !s.briefed && s.day === 0 && s.decisions.length === 0;
}
function hashModule(): ModuleId | null {
  try {
    const h = window.location.hash.replace('#', '') as ModuleId;
    return IDS.includes(h) ? h : null;
  } catch {
    return null;
  }
}

function Shell() {
  const ctrl = useSim();
  const { state, dispatch } = ctrl;
  const [module, setModule] = useState<ModuleId>(() => hashModule() ?? 'overview');
  // the home page shows before a new game, at #home, and from the logo
  const [showHome, setShowHome] = useState(() => wantsHome(state));
  const [showStudent, setShowStudent] = useState(false);
  const [viewDebrief, setViewDebrief] = useState<number | null>(null);
  const [showClosing, setShowClosing] = useState(true);
  const [showBriefing, setShowBriefing] = useState(() => !state.briefed && state.day === 0 && !wantsHome(state));
  const [showHints, setShowHints] = useState(false);
  const [showMessages, setShowMessages] = useState(false);
  const [showNews, setShowNews] = useState(false);
  const closingQ = state.closing?.quarter ?? null;
  // keyboard: Space plays / pauses, → one day, Shift+→ seven days (ignored while typing or in a dialog)
  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      if (showHome) return;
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
      if (m) {
        setModule(m);
        setShowHome(false);
      }
      if (window.location.hash === '#home') setShowHome(true);
    };
    window.addEventListener('hashchange', h);
    return () => window.removeEventListener('hashchange', h);
  }, []);

  const openHome = () => {
    ctrl.setRunning(false);
    setShowHome(true);
    try {
      window.history.replaceState(null, '', '#home');
    } catch {
      /* sandboxed */
    }
    window.scrollTo({ top: 0 });
  };

  const debriefQ = state.pendingDebrief ?? viewDebrief;
  const closeDebrief = () => {
    if (state.pendingDebrief !== null) dispatch({ type: 'DISMISS_DEBRIEF' });
    setViewDebrief(null);
  };

  if (showHome)
    return (
      <Home
        onContinue={() => {
          setShowHome(false);
          go(module);
        }}
        onStarted={() => {
          setShowHome(false);
          setViewDebrief(null);
          setShowBriefing(true);
          go('overview');
        }}
      />
    );

  return (
    <div className="min-h-[calc(100dvh/var(--zoom,1))] lg:flex">
      <Sidebar value={module} onChange={go} onStudent={() => setShowStudent(true)} onHome={openHome} />
      <div className="min-w-0 flex-1">
        <ShellBar
          module={module}
          label={MODULES.find((m) => m.id === module)?.label ?? ''}
          icon={MODULES.find((m) => m.id === module)?.icon ?? 'home'}
          onReset={openHome}
          onHome={openHome}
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
