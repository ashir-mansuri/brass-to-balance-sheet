import { useEffect, useState } from 'react';
import { BriefingModal } from './components/Briefing';
import { TrainingModal } from './components/Training';
import { Home } from './components/Home';
import { ClosingModal } from './components/ClosingModal';
import { DebriefModal } from './components/DebriefModal';
import { DocFlowProvider } from './components/DocFlow';
import { FooterBar } from './components/layout/FooterBar';
import { MODULES, PageHeader, SpaceNav } from './components/layout/ModuleNav';
import { NewsModal } from './components/layout/NewsTicker';
import { actOn, Notifications } from './components/layout/Notifications';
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
import { yearTotals } from './engine/report';
import { inrShort, pct } from './lib/format';
import { requestNav } from './hooks/guideNav';

const IDS = MODULES.map((m) => m.id);

/** Shown on every page once the year is closed: the final result and where to find the report */
function YearClosedBanner({ onResults, onDebrief }: { onResults: () => void; onDebrief: () => void }) {
  const { state } = useSim();
  const y = yearTotals(state);

  if (!y) return null;

  return (
    <section className="mb-4 flex flex-wrap items-center gap-x-5 gap-y-3 rounded-lg border border-good/40 bg-good-soft px-4 py-3" aria-label="Year closed">
      <div className="min-w-0 flex-1">
        <div className="text-[14px] font-semibold text-good">FY 2027-28 closed · final score {y.score} / 100 · grade {y.grade}</div>
        <div className="mt-0.5 text-[13px] text-ink-2">
          Revenue {inrShort(y.revenue)} · operating profit {inrShort(y.ebit)} ({pct(y.margin)}) · cash {inrShort(y.openingCash)} → {inrShort(y.closingCash)}. The play controls are locked; the cards below show the whole year where a quarter would have restarted at zero.
        </div>
      </div>
      <div className="flex flex-wrap gap-2">
        <button onClick={onDebrief} className="h-9 rounded-lg border border-line-strong bg-surface px-4 text-[14px] font-semibold text-brand-ink transition hover:bg-subtle">
          Final results
        </button>
        <button onClick={onResults} className="h-9 rounded-lg bg-brand px-4 text-[14px] font-semibold text-white transition hover:bg-brand-dark">
          Download your report
        </button>
      </div>
    </section>
  );
}

function hashModule(): ModuleId | null {
  try {
    const h = window.location.hash.replace('#', '');

    return IDS.find((m) => m === h) ?? null;
  } catch {
    return null;
  }
}

function Shell() {
  const ctrl = useSim();
  const { state, dispatch } = ctrl;
  const [module, setModule] = useState<ModuleId>(() => hashModule() ?? 'overview');
  // the game always opens on the start screen (Continue returns to the saved year); it can be reopened from the profile menu
  const [showHome, setShowHome] = useState(true);
  const [showStudent, setShowStudent] = useState(false);
  const [viewDebrief, setViewDebrief] = useState<number | null>(null);
  const [showClosing, setShowClosing] = useState(true);
  const [showBriefing, setShowBriefing] = useState(false);
  // pre-game training: 'gate' before a new year starts, 'review' when reopened from Help
  const [training, setTraining] = useState<'gate' | 'review' | null>(null);
  const [showHints, setShowHints] = useState(false);
  const [showMessages, setShowMessages] = useState(false);
  const [showNews, setShowNews] = useState(false);
  const closingQ = state.closing?.quarter ?? null;
  // keyboard: Space plays / pauses, → one day, Shift+→ seven days (ignored while typing or in a dialog)
  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      if (showHome) return;
      const el = e.target instanceof HTMLElement ? e.target : null;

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
        onContinue={(m) => {
          setShowHome(false);
          go(m ?? module);
        }}
        onStarted={(newYear) => {
          setShowHome(false);
          setViewDebrief(null);
          // a new year opens the training first; the briefing follows once it is done
          setTraining(newYear ? 'gate' : null);
          setShowBriefing(false);
          go('overview');
        }}
      />
    );

  return (
    <div className="min-h-[calc(100dvh/var(--zoom,1))]">
      <ShellBar
        onMyHome={() => go('overview')}
        onStartScreen={openHome}
        onReset={openHome}
        onReport={() => (module === 'log' ? setShowStudent(true) : go('log'))}
        onStudent={() => setShowStudent(true)}
        onBriefing={() => setShowBriefing(true)}
        onTraining={() => setTraining('review')}
        onHints={() => setShowHints(true)}
        onMessages={() => setShowMessages(true)}
        onNews={() => setShowNews(true)}
        onOpenApp={(a) => {
          go(a.module);
          requestNav({ module: a.module, tab: a.tab, target: a.target });
        }}
        onActNote={(n) => actOn(n, go)}
      />
      <SpaceNav value={module} onChange={go} />
      <PageHeader module={module} onMyHome={() => go('overview')} />
      <div>
        <main className="mx-auto max-w-[1440px] px-2 pb-28 pt-3 sm:px-4 sm:pt-4">
          <GuidePanel onGo={go} />
          {state.finished && <YearClosedBanner onResults={() => go('log')} onDebrief={() => setViewDebrief(state.quarters.length)} />}
          {module === 'overview' && <Overview onGo={go} />}
          {module === 'fico' && <FinanceWorkspace />}
          {module === 'mm' && <MaterialsWorkspace />}
          {module === 'pp' && <ProductionWorkspace />}
          {module === 'sd' && <SalesWorkspace />}
          {module === 'fx' && <TreasuryWorkspace />}
          {module === 'log' && <DecisionLog onOpenDebrief={setViewDebrief} />}
          <footer className="pb-2 pt-6 text-[12px] text-muted">
            Educational simulation with fictional companies and data. The processes are modelled on SAP-style transactions. The game is not affiliated with or endorsed by SAP SE. Created by Ashir Mansuri.
          </footer>
        </main>
      </div>
      <FooterBar onOpenDebrief={() => setViewDebrief(state.pendingDebrief)} onOpenClosing={() => setShowClosing(true)} />
      <Notifications onGo={go} />
      {showNews && <NewsModal onClose={() => setShowNews(false)} />}
      {showHints && <HintsModal onClose={() => setShowHints(false)} onGo={go} />}
      {showMessages && !showBriefing && !training && !(state.closing && showClosing) && debriefQ === null && <MessagesModal onClose={() => setShowMessages(false)} onGo={go} />}
      {showBriefing && <BriefingModal first={!state.briefed} onClose={() => setShowBriefing(false)} onGo={go} />}
      {training && (
        <TrainingModal
          gate={training === 'gate'}
          onDone={() => {
            if (training === 'gate') setShowBriefing(true);
            setTraining(null);
          }}
          onExit={() => {
            setTraining(null);
            openHome();
          }}
        />
      )}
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
