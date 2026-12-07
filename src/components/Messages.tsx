// Messages from customers and suppliers: read, think, reply.
// Each message offers 2–3 replies with the trade-off described in words.
// If there is no reply by the deadline, the default outcome applies.
import { useEffect, useMemo, useState } from 'react';
import { CONTACTS } from '../data/story';
import { dateLabel, longDate } from '../engine/calc';
import type { InboxMessage, MessageKind, ModuleId } from '../engine/types';
import { requestNav } from '../hooks/guideNav';
import { useSim } from '../hooks/useSimulation';
import { Avatar } from './Briefing';
import { Icon } from './icons';
import { person } from './layout/GuidePanel';
import { Badge, Button, cx, Empty, Modal } from './ui';

const PARTY_COLOR = { customer: '#7a4eab', supplier: '#9c7221', internal: '#0e7c86' } as const;

const initials = (name: string) =>
  name
    .replace(/^R\. /, '')
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]!.toUpperCase())
    .join('');

/** Where to look before replying */
const RELATED: Partial<Record<MessageKind, { module: ModuleId; tab?: string; target?: string; label: string }>> = {
  supplierPrice: { module: 'mm', tab: 'vendors', target: 'mm-vendors', label: 'Compare suppliers (Materials › Vendor comparison)' },
  supplierDelay: { module: 'mm', tab: 'stock', target: 'mm-stock', label: 'Check stock cover (Materials › Stock)' },
  msmeReminder: { module: 'fico', tab: 'aging', target: 'fi-ap', label: 'See what we owe (Finance › AR / AP aging)' },
  competitor: { module: 'sd', tab: 'pricing', target: 'sd-pricing', label: 'See prices and demand (Sales › Pricing)' },
  customerTerms: { module: 'sd', tab: 'terms', target: 'sd-terms', label: 'See payment terms (Sales › Terms)' },
  earlyPay: { module: 'fico', tab: 'aging', target: 'fi-ar', label: 'See what they owe (Finance › AR / AP aging)' },
  deduction: { module: 'fico', tab: 'aging', target: 'fi-ar', label: 'See open receivables (Finance › AR / AP aging)' },
  payExtension: { module: 'fico', tab: 'cash', target: 'fi-credit', label: 'Check cash and the bank limit (Finance › Cash flow)' },
  orderCut: { module: 'sd', tab: 'orders', target: 'sd-orders', label: 'See open orders (Sales › Open orders)' },
  info: { module: 'sd', tab: 'pricing', target: 'sd-pricing', label: 'Open Sales › Pricing' },
};

function statusBadge(m: InboxMessage, day: number) {
  if (m.status === 'open') {
    const left = (m.deadline ?? day) - day;

    return <Badge tone={left <= 1 ? 'bad' : 'warn'}>{left <= 0 ? 'Reply today' : `Reply by ${dateLabel(m.deadline!)}`}</Badge>;
  }

  if (m.status === 'answered') return <Badge tone="good">Answered</Badge>;

  if (m.status === 'expired') return <Badge tone="neutral">No reply</Badge>;

  return <Badge tone="info">For information</Badge>;
}

function Sender({ m, size = 36 }: { m: InboxMessage; size?: number }) {
  return (
    <span aria-hidden="true" className="grid shrink-0 place-items-center rounded-full font-semibold text-white" style={{ width: size, height: size, background: PARTY_COLOR[m.from.party], fontSize: size * 0.36 }}>
      {initials(m.from.person)}
    </span>
  );
}

export function MessagesModal({ onClose, onGo }: { onClose: () => void; onGo: (m: ModuleId) => void }) {
  const { state, dispatch } = useSim();

  const list = useMemo(() => {
    const open = state.inbox.filter((m) => m.status === 'open').sort((a, b) => (a.deadline ?? 0) - (b.deadline ?? 0));
    const rest = state.inbox.filter((m) => m.status !== 'open').sort((a, b) => b.day - a.day || b.id.localeCompare(a.id));

    return [...open, ...rest];
  }, [state.inbox]);

  const [sel, setSel] = useState<string | null>(() => list[0]?.id ?? null);
  const [mobileDetail, setMobileDetail] = useState(false);
  const msg = list.find((m) => m.id === sel) ?? list[0] ?? null;
  useEffect(() => {
    if (msg && !msg.read) dispatch({ type: 'READ_MESSAGE', id: msg.id });
  }, [msg?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  const nOpen = list.filter((m) => m.status === 'open').length;

  return (
    <Modal open onClose={onClose} wide title={<span className="flex items-center gap-2"><Icon name="mail" /> Messages from customers & suppliers {nOpen > 0 && <Badge tone="warn">{nOpen} waiting for you</Badge>}</span>}>
      {list.length === 0 ? (
        <Empty>
          No messages yet. Customers and suppliers write when something changes – a price rise, a competitor's offer, a late shipment or a request about payment. The game pauses when a message arrives.
        </Empty>
      ) : (
        <div className="grid gap-4 md:grid-cols-[minmax(0,17rem)_minmax(0,1fr)]">
          <ul className={cx('max-h-[calc(62dvh/var(--zoom,1))] space-y-1 overflow-y-auto pr-1', mobileDetail && 'hidden md:block')} aria-label="Message list">
            {list.map((m) => (
              <li key={m.id}>
                <button
                  onClick={() => {
                    setSel(m.id);
                    setMobileDetail(true);
                  }}
                  className={cx('flex w-full gap-2.5 rounded-md border px-2.5 py-2 text-left', m.id === msg?.id ? 'border-brand bg-brand-soft/60' : 'border-transparent hover:bg-canvas')}
                >
                  <Sender m={m} size={30} />
                  <span className="min-w-0 flex-1">
                    <span className="flex items-baseline justify-between gap-2">
                      <span className={cx('truncate text-[13px]', !m.read ? 'font-bold' : 'font-medium')}>{m.from.org}</span>
                      <span className="shrink-0 text-[12px] text-muted">{dateLabel(m.day)}</span>
                    </span>
                    <span className={cx('block truncate text-[12px]', !m.read ? 'text-ink' : 'text-muted')}>{m.subject}</span>
                    <span className="mt-1 block">{statusBadge(m, state.day)}</span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
          {msg && (
            <article className={cx('min-w-0', !mobileDetail && 'hidden md:block')} aria-label="Message">
              <button onClick={() => setMobileDetail(false)} className="mb-2 inline-flex items-center gap-1 text-xs font-medium text-brand md:hidden">
                ← All messages
              </button>
              <MessageView m={msg} onGo={(nav) => { onGo(nav.module); requestNav(nav); onClose(); }} />
            </article>
          )}
        </div>
      )}
    </Modal>
  );
}

function MessageView({ m, onGo }: { m: InboxMessage; onGo: (nav: { module: ModuleId; tab?: string; target?: string }) => void }) {
  const { state, dispatch } = useSim();
  const contact = m.from.partnerId ? CONTACTS[m.from.partnerId] : null;
  const colleague = m.note ? person(m.note.who) : null;
  const related = RELATED[m.kind];
  const def = m.choices.find((c) => c.id === m.defaultChoice);
  const answer = m.choices.find((c) => c.id === m.answer);
  const busy = !!state.closing || state.finished;

  return (
    <div>
      <div className="flex items-start gap-3">
        <Sender m={m} size={40} />
        <div className="min-w-0 flex-1">
          <div className="text-[13px] font-semibold">{m.from.person}</div>
          <div className="text-[12px] text-muted">{contact ? contact.title : m.from.org}</div>
        </div>
        <div className="shrink-0 text-right text-[12px] text-muted">
          {longDate(m.day)}
          <div className="mt-1">{statusBadge(m, state.day)}</div>
        </div>
      </div>
      <h3 className="mt-3 text-[15px] font-semibold">{m.subject}</h3>
      <div className="mt-2 space-y-2 rounded-lg border border-line bg-subtle px-4 py-3 text-[14px] leading-relaxed text-ink">
        {m.body.map((p, i) => (
          <p key={i} className={cx(i === m.body.length - 1 && p.startsWith('–') && 'text-[13px] italic text-muted')}>
            {p}
          </p>
        ))}
      </div>

      {m.note && colleague && (
        <div className="mt-3 flex gap-3 rounded-lg border border-brand/25 bg-brand-soft/50 px-3 py-2.5">
          <Avatar p={colleague} size={32} />
          <div className="min-w-0 text-[13px]">
            <div className="font-semibold">
              {colleague.name} <span className="font-normal text-muted">· {colleague.role}</span>
            </div>
            <p className="mt-0.5 text-ink">{m.note.text}</p>
          </div>
        </div>
      )}

      {m.status === 'open' && (
        <section className="mt-4" aria-label="Your reply">
          <div className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted">Your reply</div>
          <div className="space-y-2">
            {m.choices.map((c) => (
              <button
                key={c.id}
                disabled={busy}
                onClick={() => dispatch({ type: 'REPLY_MESSAGE', id: m.id, choice: c.id })}
                className="block w-full rounded-lg border border-brand/40 bg-surface px-3.5 py-2.5 text-left transition hover:border-brand hover:bg-brand-soft/60 disabled:cursor-not-allowed disabled:opacity-50"
              >
                <span className="block text-[14px] font-semibold text-brand-ink">{c.label}</span>
                <span className="mt-0.5 block text-[12px] text-muted">{c.note}</span>
              </button>
            ))}
          </div>
          <p className="mt-2 text-[12px] text-muted">
            {state.closing ? 'Finish the quarter-end close before replying. ' : state.finished ? 'The fiscal year is closed – replies are no longer possible. ' : ''}
            If you do not reply by {dateLabel(m.deadline ?? state.day)}, {def ? <>this happens: <b>{def.label.toLowerCase()}</b>.</> : <>they will draw their own conclusions.</>} Not replying also costs a little goodwill.
          </p>
        </section>
      )}

      {(m.status === 'answered' || m.status === 'expired') && (
        <div className={cx('mt-4 rounded-lg border px-4 py-3 text-[13px]', m.outcomeTone === 'positive' ? 'border-good/40 bg-good-soft' : m.outcomeTone === 'negative' ? 'border-bad/30 bg-bad-soft' : 'border-line bg-canvas')}>
          <div className="text-xs font-semibold uppercase tracking-wide text-muted">
            {m.status === 'answered' ? `You replied on ${dateLabel(m.answeredDay ?? m.day)}` : `No reply – default applied on ${dateLabel(m.answeredDay ?? m.day)}`}
          </div>
          {answer && m.status === 'answered' && <div className="mt-1 font-semibold">{answer.label}</div>}
          <p className="mt-1">{m.outcome}</p>
        </div>
      )}

      {related && (
        <Button size="sm" variant="ghost" className="mt-3" onClick={() => onGo(related)}>
          <Icon name="arrowRight" size={14} /> {related.label}
        </Button>
      )}
    </div>
  );
}
