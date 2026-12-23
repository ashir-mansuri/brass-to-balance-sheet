import { useState } from 'react';
import { TOTAL_DAYS } from '../../data/masterData';
import { dateLabel } from '../../engine/calc';
import { gradeOf } from '../../engine/debrief';
import { buildReport, fingerprint, overallScore, reportToCSV } from '../../engine/report';
import type { ModuleId } from '../../engine/types';
import { useSim } from '../../hooks/useSimulation';
import { copyText, downloadText } from '../../lib/download';
import { inr, inrShort, pct } from '../../lib/format';
import { Icon } from '../icons';
import { ModuleHint } from '../layout/TutorialPanel';
import { Badge, Button, Card, cx, Empty, Field, Input, Select, Table, td, tdR, th, thR } from '../ui';
import { oneOf } from '../../lib/ids';

const MODS = ['fico', 'mm', 'pp', 'sd'] satisfies ModuleId[];

const MOD_LABEL: Record<ModuleId, string> = { overview: 'My Home', fico: 'Finance', mm: 'Materials', pp: 'Production', sd: 'Sales', fx: 'Treasury & FX', log: 'Decision log' };

export function StudentForm() {
  const { state, dispatch } = useSim();
  const [f, setF] = useState(state.student);
  const save = () => dispatch({ type: 'SET_STUDENT', student: f });

  return (
    <div className="grid gap-3 sm:grid-cols-3">
      <Field label="Student name">
        <Input value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} onBlur={save} placeholder="e.g. Priya Nair" />
      </Field>
      <Field label="Roll / enrolment no.">
        <Input value={f.roll} onChange={(e) => setF({ ...f, roll: e.target.value })} onBlur={save} placeholder="e.g. 24MCOM017" />
      </Field>
      <Field label="Batch / section / team">
        <Input value={f.batch} onChange={(e) => setF({ ...f, batch: e.target.value })} onBlur={save} placeholder="e.g. Sem II – Team B" />
      </Field>
    </div>
  );
}

export function ReportButtons() {
  const { state } = useSim();
  const [msg, setMsg] = useState('');
  const base = `Brass-to-Balance-Sheet-${(state.student.roll || state.student.name || 'session').replace(/[^\w-]+/g, '_')}-day${state.day}`;

  const flash = (t: string) => {
    setMsg(t);
    window.setTimeout(() => setMsg(''), 3500);
  };

  return (
    <div>
      <div className="flex flex-wrap gap-2">
        <Button variant="primary" onClick={async () => flash((await downloadText(`${base}.csv`, reportToCSV(state), 'text/csv;charset=utf-8')) ? 'CSV saved' : 'Download not completed. Try again or use Copy JSON.')}>
          <Icon name="download" size={16} /> Download CSV
        </Button>
        <Button onClick={async () => flash((await downloadText(`${base}.json`, JSON.stringify(buildReport(state), null, 2), 'application/json')) ? 'JSON saved' : 'Download not completed. Try again or use Copy JSON.')}>
          <Icon name="download" size={16} /> Download JSON
        </Button>
        <Button variant="ghost" onClick={async () => flash((await copyText(JSON.stringify(buildReport(state), null, 2))) ? 'Report JSON copied to clipboard' : 'Clipboard not available')}>
          <Icon name="copy" size={16} /> Copy JSON
        </Button>
      </div>
      {msg && <div className="mt-2 text-xs font-medium text-good">{msg}</div>}
    </div>
  );
}

export function DecisionLog({ onOpenDebrief }: { onOpenDebrief: (q: number) => void }) {
  const { state } = useSim();
  const [mod, setMod] = useState<ModuleId | 'ALL'>('ALL');
  const score = overallScore(state);
  const list = [...state.decisions].reverse().filter((d) => mod === 'ALL' || d.module === mod);

  return (
    <div className="space-y-4">
      <ModuleHint module="log" />
      <div className="grid gap-4 xl:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
        <Card guide="log-student" title="Student details" subtitle="Printed on your report, so your lecturer knows it is yours">
          <StudentForm />
        </Card>
        <Card guide="log-report" title="Session report" subtitle={`Seed ${state.seed} · day ${state.day}/${TOTAL_DAYS} · fingerprint ${fingerprint(state)}`}>
          <div className="mb-3 flex items-baseline gap-3">
            <span className="tabular text-3xl font-light">{score ?? '—'}</span>
            <span className="text-sm text-muted">{score === null ? 'Overall score appears after Q1' : `overall score · grade ${gradeOf(score)} · average of ${state.quarters.length} quarter${state.quarters.length > 1 ? 's' : ''}`}</span>
          </div>
          <ReportButtons />
          <p className="mt-2 text-[12px] text-muted">The CSV file opens in Excel or Google Sheets. It has your quarter results, P&L, balance sheet, all decisions and the debrief notes. The JSON file has the same data for other programs.</p>
        </Card>
      </div>
      {state.quarters.length > 0 && (
        <Card title="Quarter debriefs" bodyClass="p-0">
          <Table className="rounded-none border-0">
            <thead>
              <tr>
                <th className={th}>Quarter</th>
                <th className={thR}>Revenue</th>
                <th className={thR}>EBIT</th>
                <th className={thR}>Margin</th>
                <th className={thR}>OTIF</th>
                <th className={thR}>Closing cash</th>
                <th className={thR}>Score</th>
                <th className={th} />
              </tr>
            </thead>
            <tbody>
              {state.quarters.map((q) => (
                <tr key={q.quarter}>
                  <td className={td}>Q{q.quarter}</td>
                  <td className={tdR}>{inrShort(q.revenue)}</td>
                  <td className={cx(tdR, q.ebit < 0 && 'text-bad')}>{inrShort(q.ebit)}</td>
                  <td className={tdR}>{pct(q.opMargin)}</td>
                  <td className={tdR}>{pct(q.otif, 0)}</td>
                  <td className={cx(tdR, q.closingCash < 0 && 'text-bad')}>{inrShort(q.closingCash)}</td>
                  <td className={tdR}>
                    <Badge tone={q.score >= 65 ? 'good' : q.score >= 50 ? 'warn' : 'bad'}>
                      {q.score} · {q.grade}
                    </Badge>
                  </td>
                  <td className={cx(td, 'text-right')}>
                    <Button size="sm" variant="ghost" onClick={() => onOpenDebrief(q.quarter)}>
                      Open debrief
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </Table>
        </Card>
      )}
      <Card
        title="Decision log"
        subtitle={`${state.decisions.length} decisions. Repeated changes to one setting on the same day count once.`}
        actions={
          <Select className="h-9" value={mod} onChange={(e) => setMod(oneOf(['ALL', ...MODS], e.target.value, 'ALL'))}>
            <option value="ALL">All modules</option>
            {MODS.map((m) => (
              <option key={m} value={m}>
                {MOD_LABEL[m]}
              </option>
            ))}
          </Select>
        }
        bodyClass="p-0"
      >
        {list.length === 0 ? (
          <div className="p-4">
            <Empty>No decisions logged yet.</Empty>
          </div>
        ) : (
          <Table className="max-h-[560px] overflow-y-auto rounded-none border-0">
            <thead className="sticky top-0">
              <tr>
                <th className={th}>Day</th>
                <th className={th}>Module</th>
                <th className={th}>Action</th>
                <th className={th}>Detail</th>
                <th className={thR}>Cash at decision</th>
              </tr>
            </thead>
            <tbody>
              {list.map((d) => (
                <tr key={d.id}>
                  <td className={cx(td, 'tabular whitespace-nowrap')}>
                    Q{d.quarter} · D{d.day}
                    <div className="text-[12px] text-muted">{dateLabel(d.day)}</div>
                  </td>
                  <td className={td}>
                    <Badge tone="info">{MOD_LABEL[d.module]}</Badge>
                  </td>
                  <td className={cx(td, 'font-medium')}>{d.action}</td>
                  <td className={cx(td, 'text-muted')}>{d.detail}</td>
                  <td className={cx(tdR, d.cash < 0 && 'text-bad')}>{inr(d.cash)}</td>
                </tr>
              ))}
            </tbody>
          </Table>
        )}
      </Card>
    </div>
  );
}
