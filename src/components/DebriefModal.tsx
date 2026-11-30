import { FINAL_MEMO, MD, MEMO_OPENING, QUARTER_MEMOS } from '../data/story';
import { gradeOf } from '../engine/debrief';
import { overallScore } from '../engine/report';
import { useSim } from '../hooks/useSimulation';
import { inrShort, num, pct, signedShort } from '../lib/format';
import { Avatar } from './Briefing';
import { BarRow, SERIES } from './charts';
import { Icon } from './icons';
import { ReportButtons } from './modules/DecisionLog';
import { Badge, Button, cx, Modal, Stat, Table, td, tdR, th, thR } from './ui';

function ScoreRing({ score, grade }: { score: number; grade: string }) {
  const r = 46;
  const c = 2 * Math.PI * r;
  const color = score >= 65 ? '#107e3e' : score >= 50 ? '#e9730c' : '#bb0000';
  return (
    <svg width="120" height="120" viewBox="0 0 120 120" role="img" aria-label={`Score ${score} of 100, grade ${grade}`}>
      <circle cx="60" cy="60" r={r} fill="none" stroke="#e4e6e9" strokeWidth="10" />
      <circle cx="60" cy="60" r={r} fill="none" stroke={color} strokeWidth="10" strokeLinecap="round" strokeDasharray={`${(score / 100) * c} ${c}`} transform="rotate(-90 60 60)" />
      <text x="60" y="58" textAnchor="middle" fontSize="30" fontWeight="600" fill="#32363a">
        {score}
      </text>
      <text x="60" y="80" textAnchor="middle" fontSize="13" fill="#6a6d70">
        grade {grade}
      </text>
    </svg>
  );
}

export function DebriefModal({ quarter, onClose }: { quarter: number; onClose: () => void }) {
  const { state } = useSim();
  const q = state.quarters.find((x) => x.quarter === quarter);
  if (!q) return null;
  const prev = state.quarters.find((x) => x.quarter === quarter - 1);
  const final = state.finished && quarter === state.quarters.length;
  const overall = overallScore(state);
  const delta = (a: number, b?: number, fmt = inrShort) => (b === undefined ? undefined : `${a >= b ? '▲' : '▼'} ${fmt(Math.abs(a - b))} vs Q${quarter - 1}`);
  const dec = Object.entries(q.decisionsByModule);
  return (
    <Modal
      open
      wide
      onClose={onClose}
      title={final ? `FY 2027-28 complete – Q4 debrief & final results` : `Quarter ${quarter} debrief – post-mortem (days ${q.fromDay}–${q.toDay})`}
      footer={
        <>
          <div className="mr-auto">
            <ReportButtons />
          </div>
          <Button variant="primary" onClick={onClose}>
            {final ? 'Close' : state.pendingDebrief === quarter ? `Continue to Q${quarter + 1}` : 'Close'} <Icon name="arrowRight" size={16} />
          </Button>
        </>
      }
    >
      <div className="grid gap-4 lg:grid-cols-[auto_minmax(0,1fr)]">
        <div className="flex flex-col items-center gap-2 rounded-lg border border-line p-4">
          <ScoreRing score={q.score} grade={q.grade} />
          <div className="w-64">
            <BarRow label="Profitability /35" value={q.scoreParts.profit} max={35} display={`${q.scoreParts.profit}`} color={SERIES[0]} />
            <BarRow label="Service (OTIF) /30" value={q.scoreParts.service} max={30} display={`${q.scoreParts.service}`} color={SERIES[0]} />
            <BarRow label="Liquidity /20" value={q.scoreParts.liquidity} max={20} display={`${q.scoreParts.liquidity}`} color={SERIES[0]} />
            <BarRow label="Working capital /15" value={q.scoreParts.efficiency} max={15} display={`${q.scoreParts.efficiency}`} color={SERIES[0]} />
          </div>
          {final && overall !== null && (
            <div className="mt-1 rounded-md bg-brand-soft px-3 py-2 text-center text-sm">
              Final score <b>{overall}</b> · grade <b>{gradeOf(overall)}</b>
            </div>
          )}
        </div>
        <div className="grid grid-cols-2 gap-3 md:grid-cols-3">
          <Stat label="Net revenue" value={inrShort(q.revenue)} sub={delta(q.revenue, prev?.revenue)} />
          <Stat label="Operating profit (EBIT)" value={inrShort(q.ebit)} tone={q.ebit < 0 ? 'bad' : 'good'} sub={`margin ${pct(q.opMargin)}`} />
          <Stat label="Profit after tax" value={inrShort(q.pat)} tone={q.pat < 0 ? 'bad' : undefined} sub={delta(q.pat, prev?.pat)} />
          <Stat label="Closing cash" value={inrShort(q.closingCash)} tone={q.closingCash < 0 ? 'bad' : undefined} sub={`change ${signedShort(q.closingCash - q.openingCash)}`} />
          <Stat label="OTIF / fill rate" value={`${pct(q.otif, 0)} / ${pct(q.fillRate, 0)}`} tone={q.otif < 0.85 ? 'bad' : q.otif < 0.95 ? 'warn' : 'good'} sub={`${num(q.stats.ordersClosed)} orders closed · ${num(q.stats.lostUnits)} units lost`} />
          <Stat label="Cash conversion cycle" value={`${num(q.ccc)} days`} sub={`DIO ${num(q.dio)} + DSO ${num(q.dso)} − DPO ${num(q.dpo)}`} />
        </div>
      </div>

      <h3 className="mb-2 mt-5 text-sm font-semibold">Why the numbers moved</h3>
      <div className="grid gap-3 md:grid-cols-2">
        {q.insights.map((i, k) => (
          <div key={k} className={cx('rounded-lg border-l-4 bg-white p-3 shadow-sm', i.tone === 'positive' ? 'border-good' : i.tone === 'negative' ? 'border-bad' : 'border-brand')}>
            <div className="flex items-start gap-2">
              <Icon name={i.tone === 'positive' ? 'check' : i.tone === 'negative' ? 'alert' : 'info'} size={16} className={cx('mt-0.5 shrink-0', i.tone === 'positive' ? 'text-good' : i.tone === 'negative' ? 'text-bad' : 'text-brand')} />
              <div>
                <div className="text-[13px] font-semibold">{i.title}</div>
                <p className="mt-0.5 whitespace-pre-line text-xs text-muted">{i.text}</p>
              </div>
            </div>
          </div>
        ))}
      </div>

      <MdMemo quarter={quarter} grade={q.grade} final={final} overallGrade={gradeOf(overall ?? q.score)} />

      <div className="mt-5 grid gap-4 md:grid-cols-2">
        <div className="rounded-lg border border-brand/30 bg-brand-soft/50 p-4">
          <h3 className="mb-2 flex items-center gap-2 text-sm font-semibold text-brand-dark">
            <Icon name="lightbulb" size={16} /> {final ? 'If you played again' : `Next quarter, try`}
          </h3>
          <ul className="list-disc space-y-1 pl-5 text-[13px]">
            {q.recommendations.map((r) => (
              <li key={r}>{r}</li>
            ))}
          </ul>
        </div>
        <div className="rounded-lg border border-line p-4">
          <h3 className="mb-2 text-sm font-semibold">Your decisions this quarter</h3>
          {dec.length === 0 ? (
            <p className="text-[13px] text-muted">No decisions recorded – the company ran on autopilot.</p>
          ) : (
            <div className="flex flex-wrap gap-2">
              {dec.map(([m, n]) => (
                <Badge key={m} tone="info">
                  {m.toUpperCase()}: {n}
                </Badge>
              ))}
            </div>
          )}
          <p className="mt-2 text-xs text-muted">
            Interest paid {inrShort(q.stats.odInterest + q.stats.msmeInterest)} · holding {inrShort(q.stats.holdingCost)} · idle labour {inrShort(q.stats.idleCost)} · LD {inrShort(q.stats.ldPaid)} · expediting {inrShort(q.stats.expediteCost)}
          </p>
        </div>
      </div>

      {final && (
        <>
          <h3 className="mb-2 mt-5 text-sm font-semibold">Full-year summary</h3>
          <Table>
            <thead>
              <tr>
                <th className={th}>Quarter</th>
                <th className={thR}>Revenue</th>
                <th className={thR}>EBIT</th>
                <th className={thR}>PAT</th>
                <th className={thR}>OTIF</th>
                <th className={thR}>Cash</th>
                <th className={thR}>Score</th>
              </tr>
            </thead>
            <tbody>
              {state.quarters.map((x) => (
                <tr key={x.quarter}>
                  <td className={td}>Q{x.quarter}</td>
                  <td className={tdR}>{inrShort(x.revenue)}</td>
                  <td className={tdR}>{inrShort(x.ebit)}</td>
                  <td className={tdR}>{inrShort(x.pat)}</td>
                  <td className={tdR}>{pct(x.otif, 0)}</td>
                  <td className={tdR}>{inrShort(x.closingCash)}</td>
                  <td className={tdR}>
                    {x.score} · {x.grade}
                  </td>
                </tr>
              ))}
            </tbody>
          </Table>
        </>
      )}
    </Modal>
  );
}

/** The managing director's memo after the board review */
function MdMemo({ quarter, grade, final, overallGrade }: { quarter: number; grade: string; final: boolean; overallGrade: string }) {
  const memo = QUARTER_MEMOS[quarter];
  return (
    <article className="mt-5 rounded-lg border border-line bg-[#fbfaf6] p-4">
      <div className="mb-2 flex items-center gap-3">
        <Avatar p={MD} size={38} />
        <div>
          <div className="text-[13px] font-semibold">Memo from {MD.name}, {MD.role}</div>
          <div className="text-[12px] text-muted">{final ? 'After the year-end board meeting' : `After the Q${quarter} board review · ${memo?.title ?? ''}`}</div>
        </div>
      </div>
      <p className="text-[14px] leading-relaxed text-[#2c2f33]">{final ? FINAL_MEMO(overallGrade) : MEMO_OPENING(grade, quarter)}</p>
      {!final && memo && (
        <ul className="mt-2 list-disc space-y-1 pl-5 text-[13px] text-[#2c2f33]">
          {memo.ahead.map((a) => (
            <li key={a}>{a}</li>
          ))}
        </ul>
      )}
    </article>
  );
}
