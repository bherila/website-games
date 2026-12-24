import currency from 'currency.js'
import { type ReactElement, useId, useState } from 'react'

import { msg, t } from '@/i18n/translate'

import type { DayLedger, LedgerLine, Loan } from '../gameTypes'
import { TUNING } from '../gameTypes'

interface FinancialsPanelProps {
  ledgerHistory: DayLedger[]
  ledgerToday: DayLedger
  loans: Loan[]
}

const LINE_LABELS: Record<LedgerLine, string> = {
  'rent.office': msg('Office rent'),
  'rent.residential': msg('Residential rent'),
  'sales.commerce': msg('Commerce sales'),
  'sales.amenity': msg('Amenity sales'),
  'sales.medical': msg('Medical'),
  'hotel.nights': msg('Hotel nights'),
  'events.income': msg('Events'),
  'maint.transit': msg('Transit upkeep'),
  'maint.commerce': msg('Commerce upkeep'),
  'maint.hotel': msg('Hotel upkeep'),
  'maint.services': msg('Services upkeep'),
  'maint.structure': msg('Structure upkeep'),
  construction: msg('Construction'),
  'demolition.refund': msg('Demolition refunds'),
  repairs: msg('Repairs'),
  'loan.principal': msg('Loan principal'),
  'loan.repayment': msg('Loan repayment'),
  'bonus.star': msg('Star bonus'),
  'bonus.vip': msg('VIP bonus'),
  'incident.cost': msg('Incidents'),
}

const INCOME_LINES: LedgerLine[] = [
  'rent.office',
  'rent.residential',
  'sales.commerce',
  'sales.amenity',
  'sales.medical',
  'hotel.nights',
  'events.income',
  'bonus.star',
  'bonus.vip',
  'demolition.refund',
  'loan.principal',
]

const EXPENSE_LINES: LedgerLine[] = [
  'maint.transit',
  'maint.commerce',
  'maint.hotel',
  'maint.services',
  'maint.structure',
  'construction',
  'repairs',
  'loan.repayment',
  'incident.cost',
]

const DAYS_SHOWN = 7
/** Full retained span (matches TUNING.economy.ledgerHistoryDays); table 30d toggle. */
const DAYS_SHOWN_FULL = TUNING.economy.ledgerHistoryDays

type TableSpan = typeof DAYS_SHOWN | typeof DAYS_SHOWN_FULL

function money(value: number): string {
  return currency(value, { precision: 0 }).format()
}

function ledgerNet(day: DayLedger): number {
  return Object.values(day.lines).reduce((sum, v) => sum + (v ?? 0), 0)
}

/**
 * Inline SVG net-per-day strip over the full available ledger history (oldest →
 * newest, today rightmost). Zero-centred bars: gains rise emerald, losses drop
 * red. No external chart dependency.
 */
function TrendStrip({ days }: { days: DayLedger[] }): ReactElement {
  const nets = days.map((day) => ({ day: day.day, net: ledgerNet(day) }))
  const descriptionId = useId()
  const maxAbs = Math.max(0, ...nets.map((point) => Math.abs(point.net)))
  const viewW = 300
  const viewH = 44
  const mid = viewH / 2
  const barW = viewW / Math.max(1, nets.length)
  return (
    <div className="mb-3 border-b border-white/15 pb-2">
      <div className="flex items-baseline justify-between pb-1">
        <span className="text-[10px] font-bold tracking-widest text-white/50">{t('NET / DAY · :days D', { days: nets.length })}</span>
        <span className="text-[10px] tabular-nums text-white/60">{t('peak ±:amount', { amount: money(maxAbs) })}</span>
      </div>
      <svg
        viewBox={`0 0 ${viewW} ${viewH}`}
        preserveAspectRatio="none"
        className="h-11 w-full"
        role="img"
        aria-label={t('Net income per day over the last :count days', { count: nets.length })}
        aria-describedby={descriptionId}
        data-testid="financials-trend"
      >
        <desc id={descriptionId}>{nets.map(({ day, net }) => t('Day :day :amount', { day, amount: money(net) })).join(', ')}</desc>
        <line x1={0} y1={mid} x2={viewW} y2={mid} stroke="currentColor" strokeWidth={0.4} className="text-white/25" />
        {nets.map((point, i) => {
          const magnitude = (Math.abs(point.net) / Math.max(1, maxAbs)) * (mid - 1)
          const height = point.net === 0 ? 0 : Math.max(0.6, magnitude)
          const x = i * barW + barW * 0.15
          const y = point.net >= 0 ? mid - height : mid
          return (
            <rect
              key={point.day}
              data-testid="trend-bar"
              data-net={point.net}
              x={x}
              y={y}
              width={barW * 0.7}
              height={height}
              className={point.net === 0 ? 'fill-none' : point.net > 0 ? 'fill-emerald-400' : 'fill-red-400'}
            />
          )
        })}
      </svg>
    </div>
  )
}

/** Ledger table + trend strip: settled-day history, income vs expenses, loans. */
export function FinancialsPanel({ ledgerHistory, ledgerToday, loans }: FinancialsPanelProps): ReactElement {
  const [tableSpan, setTableSpan] = useState<TableSpan>(DAYS_SHOWN)

  // History is newest-first; render oldest → newest with today rightmost.
  const trendDays: DayLedger[] = [...ledgerHistory].reverse().concat([ledgerToday])
  const days: DayLedger[] = [...ledgerHistory.slice(0, tableSpan - 1)].reverse().concat([ledgerToday])

  const activeLines = (lines: LedgerLine[]): LedgerLine[] =>
    lines.filter((line) => days.some((day) => (day.lines[line] ?? 0) !== 0))

  const incomeRows = activeLines(INCOME_LINES)
  const expenseRows = activeLines(EXPENSE_LINES)
  const netOf = ledgerNet

  const section = (title: string, rows: LedgerLine[], tone: string): ReactElement | null =>
    rows.length === 0 ? null : (
      <>
        <tr>
          <td colSpan={days.length + 1} className={`pt-2 pb-0.5 text-[10px] font-bold tracking-widest ${tone}`}>
            {title}
          </td>
        </tr>
        {rows.map((line) => (
          <tr key={line} data-testid={`row-${line}`}>
            <td className="pr-2 text-white/70">{t(LINE_LABELS[line])}</td>
            {days.map((day) => (
              <td key={day.day} className="px-1 text-right tabular-nums">
                {(day.lines[line] ?? 0) === 0 ? '·' : money(day.lines[line] ?? 0)}
              </td>
            ))}
          </tr>
        ))}
      </>
    )

  const spanButton = (span: TableSpan, label: string): ReactElement => (
    <button
      type="button"
      onClick={() => setTableSpan(span)}
      aria-pressed={tableSpan === span}
      data-testid={`table-span-${span}`}
      className={`rounded px-2 py-0.5 text-[11px] font-semibold ${
        tableSpan === span ? 'bg-white/20 text-white' : 'bg-white/5 text-white/60 hover:bg-white/10'
      }`}
    >
      {label}
    </button>
  )

  return (
    <div className="max-h-[70vh] overflow-auto rounded-xl bg-slate-950/85 p-3 text-[12px] shadow-lg backdrop-blur-sm">
      <TrendStrip days={trendDays} />

      <div className="flex items-center justify-between pb-1">
        <span className="text-[10px] font-bold tracking-widest text-white/50">{t('DAILY LEDGER')}</span>
        <div className="flex gap-1" role="group" aria-label={t('Ledger table span')}>
          {spanButton(DAYS_SHOWN, t(':days d', { days: DAYS_SHOWN }))}
          {spanButton(DAYS_SHOWN_FULL, t(':days d', { days: DAYS_SHOWN_FULL }))}
        </div>
      </div>

      <table className="w-full">
        <thead>
          <tr className="text-white/50">
            <th className="pr-2 text-left font-normal">{t('Line')}</th>
            {days.map((day, i) => (
              <th key={day.day} className="px-1 text-right font-normal tabular-nums">
                {i === days.length - 1 ? t('Today') : t('D:day', { day: day.day })}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {section(t('INCOME'), incomeRows, 'text-emerald-300/80')}
          {section(t('EXPENSES'), expenseRows, 'text-red-300/80')}
          <tr className="border-t border-white/20 font-bold" data-testid="totals-row">
            <td className="pr-2 pt-1">{t('Net')}</td>
            {days.map((day) => {
              const net = netOf(day)
              return (
                <td key={day.day} className={`px-1 pt-1 text-right tabular-nums ${net >= 0 ? 'text-emerald-300' : 'text-red-300'}`}>
                  {money(net)}
                </td>
              )
            })}
          </tr>
        </tbody>
      </table>

      {loans.length > 0 && (
        <div className="mt-3 border-t border-white/20 pt-2">
          <div className="pb-1 text-[10px] font-bold tracking-widest text-white/50">{t('ACTIVE LOANS')}</div>
          {loans.map((loan) => (
            <div key={loan.id} className="flex justify-between tabular-nums" data-testid={`loan-${loan.id}`}>
              <span className="text-white/70">{t('Loan #:id', { id: String(loan.id) })}</span>
              <span>
                {t(':amount outstanding · :payment/day', {
                  amount: money(loan.outstanding),
                  payment: money(Math.round(loan.outstanding * TUNING.economy.loanDailyRepayRate)),
                })}
              </span>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
