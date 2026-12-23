// Student briefing: the story, the company, the team, how the game
// works, how results are scored, a first-week checklist and a glossary.
// Opens on a new game and from Help › Briefing.
import { useMemo, useState, type ReactNode } from 'react';
import { HUBS, MATERIALS, PRODUCT_IDS, PRODUCTS, REGION_IDS, REGIONS, VENDORS } from '../data/masterData';
import { BOARD_TARGETS, FIRST_WEEK, GLOSSARY, MD, TEAM, TIMELINE, WELCOME_LETTER, type GlossaryTerm, type Person } from '../data/story';
import { createInitialState } from '../engine/initialState';
import type { ModuleId } from '../engine/types';
import { useSim } from '../hooks/useSimulation';
import { inrShort, money, num } from '../lib/format';
import { Icon } from './icons';
import { MODULES } from './layout/ModuleNav';
import { Badge, Button, cx, Input, Modal, TCode } from './ui';
import { keysOf } from '../lib/ids';

const SECTIONS = [
  { id: 'welcome', label: 'Welcome' },
  { id: 'company', label: 'The company' },
  { id: 'team', label: 'Your team' },
  { id: 'how', label: 'How the game works' },
  { id: 'judged', label: 'How you are scored' },
  { id: 'start', label: 'Your first week' },
  { id: 'glossary', label: 'Glossary' },
] as const;

type SectionId = (typeof SECTIONS)[number]['id'];

export function BriefingModal({ onClose, onGo, first }: { onClose: () => void; onGo: (m: ModuleId) => void; first: boolean }) {
  const { dispatch } = useSim();
  const [sec, setSec] = useState<SectionId>('welcome');
  const idx = SECTIONS.findIndex((s) => s.id === sec);

  const finish = (guided: boolean) => {
    dispatch({ type: 'BRIEFED' });
    dispatch({ type: 'TUTORIAL', enabled: guided });
    onClose();
  };

  const close = () => {
    dispatch({ type: 'BRIEFED' });
    onClose();
  };

  const go = (m: ModuleId) => {
    close();
    onGo(m);
  };

  const flowEnd = SECTIONS.findIndex((s) => s.id === 'start');

  return (
    <Modal
      open
      wide
      onClose={close}
      title={
        <span className="flex items-center gap-2">
          <Icon name="book" /> {first ? 'Welcome to Malabar Precision & Exports' : 'Briefing'}
        </span>
      }
      footer={
        <>
          <div className="mr-auto flex items-center gap-1.5" aria-hidden="true">
            {SECTIONS.slice(0, flowEnd + 1).map((s, i) => (
              <span key={s.id} className={cx('h-1.5 rounded-full transition-colors', i === idx ? 'w-5 bg-brand' : i < idx ? 'w-1.5 bg-muted' : 'w-1.5 bg-line')} />
            ))}
          </div>
          {idx > 0 && (
            <Button variant="ghost" onClick={() => setSec(SECTIONS[idx - 1].id)}>
              Back
            </Button>
          )}
          {sec === 'start' ? (
            <>
              <Button variant="secondary" onClick={() => finish(false)}>
                Start without the guide
              </Button>
              <Button variant="primary" onClick={() => finish(true)}>
                Start in guided mode <Icon name="arrowRight" size={16} />
              </Button>
            </>
          ) : sec === 'glossary' ? (
            <Button variant="primary" onClick={close}>
              Go to My Home
            </Button>
          ) : (
            <>
              {first && (
                <Button variant="ghost" onClick={close}>
                  Skip
                </Button>
              )}
              <Button variant="primary" onClick={() => setSec(SECTIONS[idx + 1].id)}>
                Next: {SECTIONS[idx + 1].label} <Icon name="arrowRight" size={16} />
              </Button>
            </>
          )}
        </>
      }
    >
      <div className="grid gap-5 md:grid-cols-[11rem_minmax(0,1fr)]">
        <nav aria-label="Briefing sections" className="scroll-x -mx-1 flex gap-1 md:mx-0 md:flex-col">
          {SECTIONS.map((s, i) => (
            <button
              key={s.id}
              onClick={() => setSec(s.id)}
              aria-current={sec === s.id ? 'step' : undefined}
              className={cx(
                'shrink-0 whitespace-nowrap rounded-md px-3 py-2 text-left text-[13px]',
                sec === s.id ? 'bg-brand-soft font-semibold text-brand' : 'text-muted hover:bg-canvas hover:text-ink',
                s.id === 'glossary' && 'md:mt-2 md:border-t md:border-line md:pt-3',
              )}
            >
              {s.id !== 'glossary' && <span className="tabular mr-1.5 text-[12px] opacity-70">{i + 1}</span>}
              {s.label}
            </button>
          ))}
        </nav>
        <div className="min-w-0">
          {sec === 'welcome' && <Welcome />}
          {sec === 'company' && <Company />}
          {sec === 'team' && <Team onGo={go} />}
          {sec === 'how' && <How />}
          {sec === 'judged' && <Judged />}
          {sec === 'start' && <FirstWeek onGo={go} />}
          {sec === 'glossary' && <Glossary />}
        </div>
      </div>
    </Modal>
  );
}

function H({ children, sub }: { children: ReactNode; sub?: string }) {
  return (
    <div className="mb-3">
      <h3 className="text-lg font-semibold leading-snug">{children}</h3>
      {sub && <p className="mt-0.5 text-[13px] text-muted">{sub}</p>}
    </div>
  );
}

export function Avatar({ p, size = 44 }: { p: Person; size?: number }) {
  return (
    <span aria-hidden="true" className="grid shrink-0 place-items-center rounded-full font-semibold text-white" style={{ width: size, height: size, background: p.color, fontSize: size * 0.36 }}>
      {p.initials}
    </span>
  );
}

// 1. Welcome
function Welcome() {
  return (
    <div className="grid gap-5 lg:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)]">
      <article className="rounded-lg border border-line bg-subtle p-5">
        <div className="mb-3 flex items-center gap-3">
          <Avatar p={MD} />
          <div>
            <div className="text-[13px] font-semibold">A letter from {MD.name}</div>
            <div className="text-[12px] text-muted">{MD.role} · Kochi, 31 March 2027</div>
          </div>
        </div>
        <div className="space-y-3 text-[14px] leading-relaxed text-ink">
          {WELCOME_LETTER.map((p, i) => (
            <p key={i}>{p}</p>
          ))}
          <p className="pt-1 font-medium">{MD.name}</p>
        </div>
      </article>
      <div>
        <div className="mb-2 text-[12px] font-semibold text-muted">The company so far</div>
        <ol className="relative space-y-3 border-l-2 border-line pl-4">
          {TIMELINE.map((t) => (
            <li key={t.year} className="relative">
              <span className="absolute -left-[23px] top-1.5 h-2.5 w-2.5 rounded-full border-2 border-surface bg-brand" />
              <div className="text-[12px] font-semibold text-brand">{t.year}</div>
              <div className="text-[13px] leading-snug text-ink">{t.text}</div>
            </li>
          ))}
        </ol>
      </div>
    </div>
  );
}

// 2. The company
function Company() {
  const { state } = useSim();
  const open = useMemo(() => createInitialState(state.seed), [state.seed]);
  const b = open.balances;
  const regionIds = REGION_IDS;
  const demand = PRODUCT_IDS.map((p) => regionIds.reduce((a, r) => a + REGIONS[r].baseDemand[p], 0));

  return (
    <div className="space-y-5">
      <H sub="These figures come from the game’s own data.">Malabar Precision & Exports Ltd. on one page</H>

      <section>
        <Label>Products</Label>
        <div className="grid gap-3 sm:grid-cols-2">
          {PRODUCT_IDS.map((pid, i) => {
            const p = PRODUCTS[pid];

            return (
              <div key={pid} className="rounded-lg border border-line p-3">
                <div className="flex items-baseline justify-between gap-2">
                  <div className="font-semibold">{p.name}</div>
                  <span className="text-[12px] text-muted">HSN {p.hsn}</span>
                </div>
                <div className="mt-1 text-[12px] text-muted">{pid === 'VALVE' ? 'Brass process valve for chemical, food and water plants. Built mainly in Kochi.' : 'Electronic controller for power-grid equipment. Built mainly in Pune.'}</div>
                <div className="mt-2 flex flex-wrap items-center gap-1.5 text-[12px]">
                  <span className="text-muted">Bill of materials:</span>
                  {p.bom.map((x) => (
                    <Badge key={x.material} tone="info">
                      {x.qty} × {MATERIALS[x.material].name}
                    </Badge>
                  ))}
                  <Badge tone="neutral">{p.hours} labour hour{p.hours === 1 ? '' : 's'}</Badge>
                </div>
                <div className="mt-2 text-[12px] text-muted">
                  List price: {regionIds.map((r) => `${REGIONS[r].short} ${money(REGIONS[r].listPrice[pid], REGIONS[r].currency)}`).join(' · ')} · demand ≈ {num(demand[i])} a day
                </div>
              </div>
            );
          })}
        </div>
      </section>

      <section>
        <Label>Customers</Label>
        <div className="overflow-x-auto rounded-lg border border-line">
          <table className="w-full text-[13px]">
            <thead className="bg-subtle text-[12px] text-muted">
              <tr>
                <th className="px-3 py-2 text-left font-semibold">Market</th>
                <th className="px-3 py-2 text-left font-semibold">Customer</th>
                <th className="px-3 py-2 text-left font-semibold">Currency</th>
                <th className="px-3 py-2 text-left font-semibold">Usual terms</th>
                <th className="px-3 py-2 text-left font-semibold">Supplied from</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {regionIds.map((r) => {
                const g = REGIONS[r];

                return (
                  <tr key={r}>
                    <td className="px-3 py-2 font-medium">{g.name}</td>
                    <td className="px-3 py-2">
                      {g.customer}
                      <div className="text-[12px] text-muted">{g.city}</div>
                    </td>
                    <td className="px-3 py-2">{g.currency}</td>
                    <td className="px-3 py-2">{g.terms.find((t) => t.id === g.defaultTerm)?.label ?? g.defaultTerm}</td>
                    <td className="px-3 py-2">{HUBS[g.primaryHub].name.replace(' Plant & Hub', '')}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      <section className="grid gap-3 sm:grid-cols-2">
        {(['KOCHI', 'PUNE'] as const).map((h) => {
          const x = HUBS[h];

          return (
            <div key={h} className="rounded-lg border border-line p-3">
              <div className="font-semibold">{x.name}</div>
              <div className="text-[12px] text-muted">
                {x.city} · port: {x.port}
              </div>
              <div className="mt-2 text-[13px]">
                {x.workers} workers · {x.capacityHours} labour hours per working day (Mon–Sat) · storage for {num(x.storageUnits)} units
              </div>
            </div>
          );
        })}
      </section>

      <section>
        <Label>Suppliers</Label>
        <div className="overflow-x-auto rounded-lg border border-line">
          <table className="w-full text-[13px]">
            <thead className="bg-subtle text-[12px] text-muted">
              <tr>
                <th className="px-3 py-2 text-left font-semibold">Supplier</th>
                <th className="px-3 py-2 text-left font-semibold">Supplies</th>
                <th className="px-3 py-2 text-left font-semibold">Lead time</th>
                <th className="px-3 py-2 text-left font-semibold">Terms</th>
                <th className="px-3 py-2 text-left font-semibold">Watch out</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {Object.values(VENDORS).map((v) => (
                <tr key={v.id}>
                  <td className="px-3 py-2">
                    <div className="font-medium">{v.name}</div>
                    <div className="text-[12px] text-muted">
                      {v.city}, {v.country} · {v.currency}
                    </div>
                  </td>
                  <td className="px-3 py-2 text-[12px]">{keysOf(v.prices).map((m) => MATERIALS[m].name).join(', ')}</td>
                  <td className="tabular px-3 py-2">
                    {v.leadMin}–{v.leadMax} d
                  </td>
                  <td className="px-3 py-2 text-[12px]">{v.termsLabel}</td>
                  <td className="px-3 py-2 text-[12px] text-muted">
                    {!v.gstValid ? 'GSTIN suspended, so no GST credit' : !v.vetted ? 'Not vetted. More defects, no credit memos' : v.advancePct > 0 ? `${Math.round(v.advancePct * 100)} % advance payment` : v.msme ? 'MSME, pay within 45 days' : 'FX risk, customs duty'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section>
        <Label>Where you start (31 March 2027)</Label>
        <div className="grid gap-2 sm:grid-cols-4">
          <Fact label="Cash in bank" value={inrShort(b.CASH)} />
          <Fact label="Customers owe us" value={inrShort(b.AR)} />
          <Fact label="We owe suppliers" value={inrShort(-b.AP)} />
          <Fact label="Cash credit (sanctioned)" value={inrShort(open.market.odLimit)} sub={`usable today ${inrShort(open.market.drawingPower)}`} />
        </div>
        <p className="mt-2 text-[12px] text-muted">You have parts for about two weeks of production but finished goods for only a few days. The first customer orders come in on day 1.</p>
      </section>
    </div>
  );
}

function Label({ children }: { children: ReactNode }) {
  return <div className="mb-2 text-[12px] font-semibold text-muted">{children}</div>;
}

function Fact({ label, value, sub }: { label: string; value: string; sub?: string }) {
  return (
    <div className="rounded-md border border-line bg-subtle px-3 py-2">
      <div className="text-[12px] text-muted">{label}</div>
      <div className="tabular text-base font-semibold">{value}</div>
      {sub && <div className="text-[12px] text-muted">{sub}</div>}
    </div>
  );
}

// 3. Team
function Team({ onGo }: { onGo: (m: ModuleId) => void }) {
  return (
    <div>
      <H sub="Each of them looks after one area of the game.">The people you will work with</H>
      <div className="grid gap-3 sm:grid-cols-2">
        {[MD, ...TEAM].map((p) => {
          const mod = MODULES.find((m) => m.id === p.module);

          return (
            <div key={p.id} className="flex gap-3 rounded-lg border border-line p-3">
              <Avatar p={p} />
              <div className="min-w-0">
                <div className="font-semibold leading-tight">{p.name}</div>
                <div className="text-[12px] text-muted">{p.role}</div>
                <p className="mt-2 text-[13px] leading-snug text-ink">“{p.says}”</p>
                <p className="mt-2 text-[12px] text-muted">
                  <b className="font-semibold text-ink">Watches:</b> {p.watch}
                </p>
                {mod && (
                  <button onClick={() => onGo(mod.id)} className="mt-2 inline-flex items-center gap-1 text-[12px] font-semibold text-brand hover:underline">
                    Open {mod.label} ({mod.code}) <Icon name="arrowRight" size={13} />
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

// 4. How it works
const DAY = [
  ['Market prices', 'Exchange rates and container freight change. Metal prices change on the 1st of the month.'],
  ['Deliveries in', 'Goods arrive, are inspected and go into stock. The invoice follows.'],
  ['Production', 'Production orders use parts and labour hours to make finished goods.'],
  ['New orders', 'Sales orders come in and are checked against the customer’s credit limit.'],
  ['Deliveries out', 'Orders that are due are shipped and invoiced if there is stock.'],
  ['Payments', 'On bank days customers pay and the payment run pays suppliers. The bank charges interest.'],
  ['Events', 'A strike, a port delay or a jump in demand may change your plan.'],
];

const FLOWS: { title: string; steps: [string, string, string][] }[] = [
  {
    title: 'Buying (procure to pay)',
    steps: [
      ['ME21N', 'Purchase order', 'No money moves yet, except advances'],
      ['MIGO', 'Goods receipt', 'Stock ↑, GR/IR liability ↑'],
      ['MIRO', 'Supplier invoice', 'Checked against PO and receipt, payable ↑'],
      ['F110', 'Payment', 'Cash ↓ on the due date'],
    ],
  },
  {
    title: 'Making (plan to produce)',
    steps: [
      ['MD04', 'Requirements', 'What to build, from forecast and stock'],
      ['CO01', 'Production order', 'Parts and labour hours reserved'],
      ['', 'Production', 'Parts + labour → finished goods'],
      ['ME21N UB', 'Stock transfer', 'Move goods between Kochi and Pune'],
    ],
  },
  {
    title: 'Selling (order to cash)',
    steps: [
      ['VA01', 'Sales order', 'Credit check against the limit'],
      ['VL02N', 'Delivery & goods issue', 'Stock ↓, cost of goods sold ↑'],
      ['VF01', 'Billing', 'Revenue and receivable ↑ (GST if domestic)'],
      ['F-28', 'Customer payment', 'Cash ↑ in ₹, € or $'],
    ],
  },
];

function How() {
  return (
    <div className="space-y-5">
      <H sub="The game runs one day at a time.">How the game works</H>
      <section>
        <Label>What happens each day</Label>
        <ol className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {DAY.map(([t, d], i) => (
            <li key={t} className="flex gap-2.5 rounded-md border border-line px-3 py-2">
              <span className="tabular grid h-6 w-6 shrink-0 place-items-center rounded-full bg-brand-soft text-[12px] font-semibold text-brand">{i + 1}</span>
              <span>
                <span className="block text-[13px] font-semibold">{t}</span>
                <span className="block text-[12px] text-muted">{d}</span>
              </span>
            </li>
          ))}
        </ol>
        <p className="mt-2 text-[12px] text-muted">
          Move the clock with the bar at the bottom of the screen: <b>Step +1d</b>, <b>Play</b>, or the speed menu (1× to 8×, or skip 7 days). On the keyboard, Space plays or pauses and → moves one day. The clock stops by itself for big events and at the end of each quarter. You can’t undo a decision. Each one is logged with the date and your cash on that day.
        </p>
        <p className="mt-2 rounded-md border border-brand/25 bg-brand-soft/50 px-3 py-2 text-[12px] text-brand-ink">
          <b>Messages.</b> Customers and suppliers write to you, for example when a supplier raises its price, a customer pays less than the invoice or a shipment will be late. The clock stops and Messages opens. A colleague adds a note with the figures. Every reply costs you something. If you don’t answer by the deadline, a default reply is used. Suppliers you pay on time deliver more reliably and are easier to negotiate with.
        </p>
      </section>
      <section className="space-y-3">
        <Label>The three main processes</Label>
        {FLOWS.map((f) => (
          <div key={f.title}>
            <div className="mb-1 text-[13px] font-semibold">{f.title}</div>
            <ol className="flex flex-col gap-1.5 sm:flex-row sm:items-stretch">
              {f.steps.map(([code, step, effect], i) => (
                <li key={step} className="flex items-stretch gap-1.5 sm:flex-1">
                  <div className="flex-1 rounded-md border border-line bg-subtle px-2.5 py-2">
                    <div className="flex items-center gap-1.5 text-[13px] font-semibold">
                      {step}
                      {code && <TCode>{code}</TCode>}
                    </div>
                    <div className="mt-0.5 text-[12px] leading-snug text-muted">{effect}</div>
                  </div>
                  {i < f.steps.length - 1 && <span className="hidden self-center text-muted sm:block">→</span>}
                </li>
              ))}
            </ol>
          </div>
        ))}
        <p className="text-[12px] text-muted">Goods and money movements are posted as double-entry journal entries. Click any purchase order or sales order number to see its document flow and the entry behind each step.</p>
      </section>
      <section>
        <Label>What you do on each screen</Label>
        <div className="grid gap-2 sm:grid-cols-2">
          {[
            ['overview', 'To-dos, cash and demand charts, app tiles, market prices and news.'],
            ['fico', 'P&L, balance sheet, cash flow, bank limit, payment run, GST and journal.'],
            ['mm', 'Stock and reorder points, supplier comparison, purchase orders and supplier invoices.'],
            ['pp', 'Material requirements, production orders, overtime, stock transfers and shipments.'],
            ['sd', 'Prices, payment terms, credit limits, delivery rules, open orders and customer requests.'],
            ['log', 'Your decisions, and the report you hand in.'],
          ].map(([id, text]) => {
            const m = MODULES.find((x) => x.id === id)!;

            return (
              <div key={id} className="flex gap-2.5 rounded-md border border-line px-3 py-2">
                <Icon name={m.icon} className="mt-0.5 shrink-0 text-brand" />
                <div>
                  <div className="text-[13px] font-semibold">
                    {m.code} · {m.label}
                  </div>
                  <div className="text-[12px] text-muted">{text}</div>
                </div>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}

// 5. Judged
function Judged() {
  return (
    <div className="space-y-5">
      <H sub="The board gives you a score out of 100 at the end of each quarter.">How you are scored</H>
      <div className="grid gap-3 sm:grid-cols-2">
        {BOARD_TARGETS.map((t) => (
          <div key={t.title} className="rounded-lg border border-line p-3">
            <div className="flex items-baseline justify-between">
              <span className="font-semibold">{t.title}</span>
              <span className="tabular text-lg font-light text-brand">{t.weight}</span>
            </div>
            <div className="mt-1 h-1.5 rounded-full bg-canvas">
              <div className="h-1.5 rounded-full bg-brand" style={{ width: `${(t.weight / 35) * 100}%` }} />
            </div>
            <p className="mt-2 text-[13px] text-muted">{t.text}</p>
          </div>
        ))}
      </div>
      <section>
        <Label>The four quarters</Label>
        <ol className="grid gap-2 sm:grid-cols-4">
          {[
            ['Q1', '1 Apr – 30 Jun'],
            ['Q2', '1 Jul – 30 Sep'],
            ['Q3', '1 Oct – 31 Dec'],
            ['Q4', '1 Jan – 31 Mar'],
          ].map(([q, d]) => (
            <li key={q} className="rounded-md border border-line px-3 py-2 text-center">
              <div className="font-semibold">{q}</div>
              <div className="text-[12px] text-muted">{d}</div>
            </li>
          ))}
        </ol>
        <p className="mt-2 text-[13px] text-muted">
          On the last day of each quarter the clock stops and you close the books in four steps: clear GR/IR, revalue foreign currency, provide for tax and check the trial balance. After that you get the board’s debrief with your score and the reasons for it, and a memo from {MD.name} about the next quarter.
        </p>
        <p className="mt-2 text-[13px] text-muted">
          An A needs 80, a B 65, a C 50 and a D 35. At the end, download your session report from the Decision Log and hand it in. Check that your name and roll number are filled in there.
        </p>
      </section>
    </div>
  );
}

// 6. First week
function FirstWeek({ onGo }: { onGo: (m: ModuleId) => void }) {
  return (
    <div>
      <H sub="Do these in order. Guided mode takes you through the whole first quarter step by step.">Your first week</H>
      <ol className="space-y-2">
        {FIRST_WEEK.map((f, i) => {
          const m = MODULES.find((x) => x.id === f.module)!;

          return (
            <li key={i} className="flex items-start gap-3 rounded-md border border-line px-3 py-2.5">
              <span className="tabular grid h-6 w-6 shrink-0 place-items-center rounded-full bg-brand text-[12px] font-semibold text-white">{i + 1}</span>
              <span className="flex-1 text-[13px] leading-snug">{f.text}</span>
              <button onClick={() => onGo(f.module)} className="shrink-0 text-[12px] font-semibold text-brand hover:underline">
                {m.code}
              </button>
            </li>
          );
        })}
      </ol>
      <div className="mt-4 rounded-lg border border-brand/25 bg-brand-soft px-4 py-3 text-[13px] text-brand-ink">
        You can open this briefing again from <b>Help (?) › Briefing</b>. The terms used in the game are explained in the glossary.
      </div>
    </div>
  );
}

// 7. Glossary
const AREAS: GlossaryTerm['area'][] = ['General', 'Finance', 'Purchasing', 'Production', 'Sales', 'India tax & trade'];

function Glossary() {
  const [q, setQ] = useState('');
  const [area, setArea] = useState<GlossaryTerm['area'] | 'All'>('All');
  const ql = q.trim().toLowerCase();
  const list = GLOSSARY.filter((g) => (area === 'All' || g.area === area) && (!ql || g.term.toLowerCase().includes(ql) || g.meaning.toLowerCase().includes(ql)));

  return (
    <div>
      <H sub={`${GLOSSARY.length} terms used in the game.`}>Glossary</H>
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <Input className="h-9 w-full sm:w-64" placeholder="Search, e.g. GR/IR or drawing power" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search the glossary" />
        <div className="flex flex-wrap gap-1">
          {(['All', ...AREAS] as const).map((a) => (
            <button key={a} onClick={() => setArea(a)} className={cx('rounded-full border px-2.5 py-1 text-[12px]', area === a ? 'border-brand bg-brand text-white' : 'border-line text-muted hover:border-brand/40')}>
              {a}
            </button>
          ))}
        </div>
      </div>
      {list.length ? (
        <dl className="divide-y divide-line rounded-lg border border-line">
          {list.map((g) => (
            <div key={g.term} className="grid gap-1 px-3 py-2.5 sm:grid-cols-[14rem_minmax(0,1fr)] sm:gap-4">
              <dt className="text-[13px] font-semibold">
                {g.term}
                <div className="text-[12px] font-normal text-muted">{g.area}</div>
              </dt>
              <dd className="text-[13px] leading-snug text-ink">{g.meaning}</dd>
            </div>
          ))}
        </dl>
      ) : (
        <p className="text-[13px] text-muted">No term matches “{q}”.</p>
      )}
    </div>
  );
}
