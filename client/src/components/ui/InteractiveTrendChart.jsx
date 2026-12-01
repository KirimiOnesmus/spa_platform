import { useId, useMemo, useState } from 'react'
import { ArrowDownRight, ArrowUpRight, ChartNoAxesCombined } from 'lucide-react'
import {
  Area,
  AreaChart,
  CartesianGrid,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import './InteractiveTrendChart.css'

function defaultFormat(value) {
  return Number(value || 0).toLocaleString('en-KE', { maximumFractionDigits: 1 })
}

function ChartTooltip({ active, payload, label, valueFormatter }) {
  if (!active || !payload?.length) return null
  return (
    <div className="interactive-chart-tooltip">
      <span>{label}</span>
      <strong>{valueFormatter(payload[0].value)}</strong>
    </div>
  )
}

export default function InteractiveTrendChart({
  title,
  description,
  data = [],
  valueFormatter = defaultFormat,
  axisFormatter = defaultFormat,
  emptyLabel = 'No data is available for this period.',
  className = '',
}) {
  const [activeIndex, setActiveIndex] = useState(null)
  const gradientId = `trend-area-${useId().replaceAll(':', '')}`
  const points = useMemo(() => data.map((point) => ({
    label: String(point.label ?? ''),
    value: Number(point.value || 0),
  })), [data])

  const selectedIndex = points.length
    ? Math.min(activeIndex ?? points.length - 1, points.length - 1)
    : 0
  const selected = points[selectedIndex]
  const previous = selectedIndex > 0 ? points[selectedIndex - 1] : null
  const hasActivity = points.some((point) => point.value > 0)
  const difference = previous ? selected.value - previous.value : null
  const differencePct = previous?.value ? (difference / previous.value) * 100 : null
  const peak = points.length ? points.reduce((best, point) => point.value > best.value ? point : best, points[0]) : null

  function syncActivePoint(state) {
    const index = state?.activeTooltipIndex
    if (Number.isInteger(index) && index >= 0 && index < points.length) {
      setActiveIndex((current) => current === index ? current : index)
    }
  }

  if (!points.length) {
    return <section className={`interactive-chart ${className}`} aria-label={title}>
      <div className="interactive-chart-heading"><div><h2>{title}</h2><p>{description}</p></div></div>
      <div className="interactive-chart-empty">{emptyLabel}</div>
    </section>
  }

  return (
    <section className={`interactive-chart ${className}`} aria-label={title}>
      <div className="interactive-chart-heading">
        <div className="interactive-chart-title-group">
          <span className="interactive-chart-kicker"><ChartNoAxesCombined aria-hidden="true" /> PERFORMANCE</span>
          <h2>{title}</h2>
          <p>{description}</p>
        </div>
        <div className="interactive-chart-selected" aria-live="polite">
          <span>SELECTED PERIOD · {selected.label}</span>
          <strong>{valueFormatter(selected.value)}</strong>
          {differencePct != null ? (
            <small className={difference >= 0 ? 'is-positive' : 'is-negative'}>
              {difference >= 0 ? <ArrowUpRight aria-hidden="true" /> : <ArrowDownRight aria-hidden="true" />}
              {Math.abs(differencePct).toFixed(1)}% from previous
            </small>
          ) : <small className="is-neutral">{previous ? 'No activity in previous period' : 'First period shown'}</small>}
        </div>
      </div>
      <div className="interactive-chart-plot">
        {!hasActivity ? (
          <div className="interactive-chart-no-activity">
            <span><ChartNoAxesCombined aria-hidden="true" /></span>
            <strong>No activity in this range yet</strong>
            <p>Once records are completed, this chart will show the trend across each period.</p>
          </div>
        ) : <ResponsiveContainer width="100%" height={264}>
          <AreaChart
            data={points}
            margin={{ top: 12, right: 12, bottom: 4, left: 3 }}
            onMouseMove={syncActivePoint}
            onClick={syncActivePoint}
            accessibilityLayer
          >
            <defs>
              <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="var(--trend-accent)" stopOpacity={0.22} />
                <stop offset="100%" stopColor="var(--trend-accent)" stopOpacity={0.015} />
              </linearGradient>
            </defs>
            <CartesianGrid vertical={false} stroke="var(--admin-border, #cfc4b8)" strokeDasharray="2 6" opacity={0.72} />
            <XAxis
              dataKey="label"
              axisLine={false}
              tickLine={false}
              minTickGap={24}
              tick={{ fill: 'var(--admin-muted, #6e655f)', fontSize: 10, fontFamily: 'Plus Jakarta Sans, sans-serif' }}
            />
            <YAxis
              axisLine={false}
              tickLine={false}
              width={54}
              tickFormatter={axisFormatter}
              tick={{ fill: 'var(--admin-muted, #6e655f)', fontSize: 10, fontFamily: 'Plus Jakarta Sans, sans-serif' }}
            />
            <Tooltip
              cursor={{ stroke: 'var(--trend-accent)', strokeOpacity: 0.28, strokeDasharray: '3 5' }}
              content={<ChartTooltip valueFormatter={valueFormatter} />}
            />
            <ReferenceLine x={selected.label} stroke="var(--trend-accent)" strokeOpacity={0.35} strokeDasharray="3 5" />
            <Area
              type="monotone"
              dataKey="value"
              stroke="var(--trend-accent)"
              strokeWidth={2.5}
              fill={`url(#${gradientId})`}
              activeDot={{ r: 6, strokeWidth: 3, fill: 'var(--admin-surface, #fff)', stroke: 'var(--trend-accent)' }}
              isAnimationActive
              animationDuration={700}
            />
          </AreaChart>
        </ResponsiveContainer>}
      </div>
      <div className="interactive-chart-footer">
        <label className="interactive-chart-explorer">
          <span>Explore periods</span>
          <input
            type="range"
            min="0"
            max={Math.max(0, points.length - 1)}
            step="1"
            value={selectedIndex}
            onChange={(event) => setActiveIndex(Number(event.target.value))}
            aria-label="Select chart period"
            aria-valuetext={selected.label}
          />
        </label>
        <span className="interactive-chart-peak">Peak: <strong>{peak.label}</strong> <b>{valueFormatter(peak.value)}</b></span>
      </div>
    </section>
  )
}
