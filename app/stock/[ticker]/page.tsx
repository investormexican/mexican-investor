'use client'

import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { supabase } from '@/lib/supabase'
import { useParams } from 'next/navigation'
import Link from 'next/link'
import Navbar from '@/components/Navbar'

const C = {
  bg: '#EEE7D7',
  bgCard: '#E5DCC8',
  border: '#C9BFA8',
  text: '#244143',
  textDim: '#5a7a6e',
  green: '#1a5c3a',
  greenBg: 'rgba(26,92,58,0.10)',
  red: '#8b2020',
  redBg: 'rgba(139,32,32,0.10)',
  amber: '#92620a',
  amberBg: 'rgba(146,98,10,0.10)',
  neutral: '#6b7280',
  accent: '#244143',
  sans: "var(--font-dm-sans), 'Helvetica Neue', sans-serif",
}

type PricePoint = { date: string; close: number }
type Article = {
  id: string
  title: string
  url: string
  published_at: string | null
}
type RatingEvent = {
  id: string
  rating: string
  event_type: string
  entry_price: number | null
  created_at: string
  article_id: string | null
  article: Article | Article[] | null
}
type Company = {
  id: string
  ticker: string
  name: string
  country: string | null
  sector: string | null
  marketcap: string | null
  rating: string | null
  entry_price: number | null
  rating_date: string | null
  event_type: string | null
  article_title: string | null
  article_url: string | null
  article_date: string | null
}

function useIsMobile(bp = 640) {
  const [v, setV] = useState(false)
  useLayoutEffect(() => {
    const fn = () => setV(window.innerWidth < bp)
    fn()
    window.addEventListener('resize', fn)
    return () => window.removeEventListener('resize', fn)
  }, [bp])
  return v
}

function ratingStyle(rating: string) {
  if (rating === 'Strong Buy' || rating === 'Buy') return { color: C.green, bg: C.greenBg }
  if (rating === 'Sell' || rating === 'Strong Sell') return { color: C.red, bg: C.redBg }
  if (rating === 'Hold') return { color: C.amber, bg: C.amberBg }
  return { color: C.neutral, bg: 'transparent' }
}

function RatingBadge({ rating }: { rating: string }) {
  const s = ratingStyle(rating)
  return (
    <span style={{
      color: s.color, background: s.bg, padding: '5px 14px',
      borderRadius: 20, fontSize: 13, fontWeight: 700, whiteSpace: 'nowrap',
    }}>
      {rating}
    </span>
  )
}

function MetricCard({ label, value }: { label: string; value: string | number }) {
  return (
    <div style={{ background: C.bgCard, border: `1px solid ${C.border}`, borderRadius: 10, padding: '16px 20px' }}>
      <p style={{ fontSize: 11, fontWeight: 700, letterSpacing: 3, textTransform: 'uppercase', color: C.textDim, margin: 0 }}>
        {label}
      </p>
      <p style={{ fontSize: 20, fontWeight: 700, color: C.text, margin: '6px 0 0' }}>
        {value}
      </p>
    </div>
  )
}

function SectionLabel({ children }: { children: React.ReactNode }) {
  return (
    <p style={{ fontSize: 11, fontWeight: 700, letterSpacing: 4, textTransform: 'uppercase', color: C.textDim, margin: '0 0 12px' }}>
      {children}
    </p>
  )
}

function formatDate(date: string | null | undefined) {
  if (!date) return 'Date unavailable'
  const parsed = new Date(`${date.slice(0, 10)}T12:00:00`)
  return Number.isNaN(parsed.getTime())
    ? 'Date unavailable'
    : parsed.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })
}

function eventDate(event: RatingEvent) {
  const article = Array.isArray(event.article) ? event.article[0] : event.article
  return article?.published_at || event.created_at
}

function PriceChart({
  data,
  entryPrice,
  events,
}: {
  data: PricePoint[]
  entryPrice: number | null
  events: RatingEvent[]
}) {
  const containerRef = useRef<HTMLDivElement>(null)
  const [width, setWidth] = useState(600)
  const [tooltip, setTooltip] = useState<{ x: number; y: number; point: PricePoint } | null>(null)
  const [animated, setAnimated] = useState(false)

  useEffect(() => {
    const el = containerRef.current
    if (!el) return
    const ro = new ResizeObserver(entries => setWidth(entries[0].contentRect.width))
    ro.observe(el)
    setWidth(el.clientWidth)
    return () => ro.disconnect()
  }, [])

  useEffect(() => {
    const t = setTimeout(() => setAnimated(true), 100)
    return () => clearTimeout(t)
  }, [])

  if (!data || data.length < 2) {
    return (
      <div style={{ height: 200, display: 'flex', alignItems: 'center', justifyContent: 'center', color: C.textDim, fontSize: 14 }}>
        No price data available.
      </div>
    )
  }

  const H = 240
  const PAD = { top: 24, right: 16, bottom: 36, left: 56 }
  const chartW = Math.max(100, width - PAD.left - PAD.right)
  const chartH = H - PAD.top - PAD.bottom
  const prices = entryPrice && entryPrice > 0 ? [...data.map(d => d.close), entryPrice] : data.map(d => d.close)
  const minP = Math.min(...prices) * 0.97
  const maxP = Math.max(...prices) * 1.03
  const priceRange = maxP - minP || 1
  const xOf = (i: number) => (i / (data.length - 1)) * chartW
  const yOf = (p: number) => chartH - ((p - minP) / priceRange) * chartH
  const linePath = data.map((d, i) => `${i === 0 ? 'M' : 'L'} ${xOf(i).toFixed(1)} ${yOf(d.close).toFixed(1)}`).join(' ')
  const areaPath = `${linePath} L ${xOf(data.length - 1).toFixed(1)} ${chartH} L 0 ${chartH} Z`
  const lastPrice = data[data.length - 1].close
  const isPositive = entryPrice == null || lastPrice >= entryPrice
  const lineColor = isPositive ? C.green : C.red
  const entryY = entryPrice != null && entryPrice > 0 ? yOf(entryPrice) : null
  const yLabels = Array.from({ length: 4 }, (_, i) => minP + (priceRange * i) / 3)
  const xLabelCount = width < 400 ? 3 : 5
  const xLabels = Array.from({ length: xLabelCount }, (_, i) => {
    const idx = Math.round((i / (xLabelCount - 1)) * (data.length - 1))
    return { idx, label: new Date(data[idx].date).toLocaleDateString('en-US', { month: 'short', year: '2-digit' }) }
  })

  const eventMarkers = events.map(event => {
    const ts = new Date(eventDate(event)).getTime()
    let best = 0
    data.forEach((point, i) => {
      if (Math.abs(new Date(point.date).getTime() - ts) < Math.abs(new Date(data[best].date).getTime() - ts)) best = i
    })
    return { event, index: best, x: xOf(best), y: yOf(data[best].close) }
  })

  function handleMouseMove(e: React.MouseEvent<SVGSVGElement>) {
    const rect = e.currentTarget.getBoundingClientRect()
    const mx = e.clientX - rect.left - PAD.left
    const ratio = Math.max(0, Math.min(1, mx / chartW))
    const idx = Math.round(ratio * (data.length - 1))
    const point = data[idx]
    setTooltip({ x: xOf(idx) + PAD.left, y: yOf(point.close) + PAD.top, point })
  }

  return (
    <div ref={containerRef} style={{ position: 'relative', width: '100%', userSelect: 'none' }}>
      <svg
        width={width}
        height={H}
        onMouseMove={handleMouseMove}
        onMouseLeave={() => setTooltip(null)}
        style={{ display: 'block', cursor: 'crosshair' }}
      >
        <defs>
          <linearGradient id="areaGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={lineColor} stopOpacity="0.18" />
            <stop offset="100%" stopColor={lineColor} stopOpacity="0" />
          </linearGradient>
          <clipPath id="lineClip">
            <rect x="0" y="0" width={animated ? chartW : 0} height={chartH + 10}
              style={{ transition: 'width 1.2s cubic-bezier(0.4,0,0.2,1)' }} />
          </clipPath>
        </defs>
        <g transform={`translate(${PAD.left}, ${PAD.top})`}>
          {yLabels.map((val, i) => (
            <line key={i} x1={0} y1={yOf(val)} x2={chartW} y2={yOf(val)}
              stroke={C.border} strokeWidth={1} strokeDasharray="4 4" />
          ))}
          <path d={areaPath} fill="url(#areaGrad)" clipPath="url(#lineClip)" />
          <path d={linePath} fill="none" stroke={lineColor} strokeWidth={2}
            strokeLinejoin="round" strokeLinecap="round" clipPath="url(#lineClip)" />

          {entryY != null && (
            <>
              <line x1={0} y1={entryY} x2={chartW} y2={entryY}
                stroke={C.textDim} strokeWidth={1.5} strokeDasharray="6 3" opacity={0.7} />
              <text x={4} y={entryY - 5} fontSize={10} fill={C.textDim}
                fontFamily={C.sans} fontWeight={700}>
                Entry {entryPrice?.toFixed(2)}
              </text>
            </>
          )}

          {eventMarkers.map(({ event, x, y }) => {
            const s = ratingStyle(event.rating)
            return (
              <g key={event.id}>
                <line x1={x} y1={0} x2={x} y2={chartH}
                  stroke={s.color} strokeWidth={1} strokeDasharray="3 4" opacity={0.45} />
                <circle cx={x} cy={y} r={6} fill={s.color} stroke={C.bgCard} strokeWidth={2} />
              </g>
            )
          })}

          <circle cx={xOf(data.length - 1)} cy={yOf(lastPrice)} r={5}
            fill={lineColor} stroke={C.bgCard} strokeWidth={2} />

          {yLabels.map((val, i) => (
            <text key={i} x={-8} y={yOf(val) + 4} fontSize={10} fill={C.textDim}
              fontFamily={C.sans} textAnchor="end">{val.toFixed(2)}</text>
          ))}
          {xLabels.map(({ idx, label }) => (
            <text key={idx} x={xOf(idx)} y={chartH + 20} fontSize={10} fill={C.textDim}
              fontFamily={C.sans} textAnchor="middle">{label}</text>
          ))}
          {tooltip && (
            <>
              <line x1={tooltip.x - PAD.left} y1={0} x2={tooltip.x - PAD.left} y2={chartH}
                stroke={C.textDim} strokeWidth={1} strokeDasharray="3 3" />
              <circle cx={tooltip.x - PAD.left} cy={tooltip.y - PAD.top} r={4}
                fill={lineColor} stroke={C.bgCard} strokeWidth={2} />
            </>
          )}
        </g>
      </svg>

      {tooltip && (() => {
        const tooltipW = 140
        const leftRaw = tooltip.x + 12
        const left = leftRaw + tooltipW > width ? tooltip.x - tooltipW - 12 : leftRaw
        const rend = entryPrice && entryPrice > 0 ? ((tooltip.point.close - entryPrice) / entryPrice) * 100 : null
        return (
          <div style={{
            position: 'absolute', left, top: Math.max(0, tooltip.y - 40),
            background: C.accent, color: C.bg, borderRadius: 8, padding: '8px 12px',
            fontSize: 12, fontFamily: C.sans, fontWeight: 600, pointerEvents: 'none',
            whiteSpace: 'nowrap', boxShadow: '0 4px 12px rgba(0,0,0,0.15)', zIndex: 10,
          }}>
            <div style={{ color: '#a0b8b4', fontSize: 10, marginBottom: 4 }}>
              {formatDate(tooltip.point.date)}
            </div>
            <div style={{ fontSize: 15, fontWeight: 700 }}>{tooltip.point.close.toFixed(2)}</div>
            {rend != null && (
              <div style={{ color: rend >= 0 ? '#6fcfa0' : '#f4a0a0', fontSize: 11, marginTop: 2 }}>
                {rend > 0 ? '+' : ''}{rend.toFixed(2)}% vs entry
              </div>
            )}
          </div>
        )
      })()}

      <div style={{ display: 'flex', gap: 18, marginTop: 8, paddingTop: 12,
        borderTop: `1px solid ${C.border}`, flexWrap: 'wrap' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          <div style={{ width: 12, height: 12, borderRadius: '50%', background: lineColor }} />
          <span style={{ fontSize: 12, color: C.textDim }}>Price</span>
        </div>
        {entryPrice != null && entryPrice > 0 && (
          <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            <div style={{ width: 16, height: 2, background: C.textDim, borderRadius: 1 }} />
            <span style={{ fontSize: 12, color: C.textDim }}>Coverage Price</span>
          </div>
        )}
        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          <div style={{ width: 10, height: 10, borderRadius: '50%', background: C.green }} />
          <span style={{ fontSize: 12, color: C.textDim }}>Rating decision</span>
        </div>
      </div>
    </div>
  )
}

export default function Empresa() {
  const params = useParams()
  const ticker = Array.isArray(params.ticker) ? params.ticker[0] : params.ticker
  const [data, setData] = useState<Company | null>(null)
  const [history, setHistory] = useState<RatingEvent[]>([])
  const [articles, setArticles] = useState<Article[]>([])
  const [precioActual, setPrecioActual] = useState<number | null>(null)
  const [rendimiento, setRendimiento] = useState<number | null>(null)
  const [historico, setHistorico] = useState<PricePoint[]>([])
  const [loading, setLoading] = useState(true)
  const [loadingChart, setLoadingChart] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [hoveredArticle, setHoveredArticle] = useState<string | null>(null)
  const isMobile = useIsMobile()

  const orderedHistory = useMemo(
    () => [...history].sort((a, b) => new Date(eventDate(a)).getTime() - new Date(eventDate(b)).getTime()),
    [history]
  )
  const initialEvent = orderedHistory.find(e => e.event_type === 'Initial Rating')
  const entryPrice = initialEvent?.entry_price != null
    ? Number(initialEvent.entry_price)
    : data?.entry_price != null ? Number(data.entry_price) : null
  const initialDate = initialEvent ? eventDate(initialEvent) : data?.rating_date || null

  useEffect(() => {
    if (!ticker) return
    let cancelled = false

    async function fetchData() {
      setLoading(true)
      setError(null)
      setLoadingChart(true)

      const { data: company, error: companyError } = await supabase
        .from('current_ratings')
        .select('*')
        .eq('ticker', ticker)
        .maybeSingle()

      if (companyError) {
        if (!cancelled) setError(companyError.message)
        if (!cancelled) setLoading(false)
        if (!cancelled) setLoadingChart(false)
        return
      }
      if (!company) {
        if (!cancelled) {
          setData(null)
          setError('No coverage found for this ticker.')
          setLoading(false)
          setLoadingChart(false)
        }
        return
      }

      if (cancelled) return
      setData(company as Company)

      const [historyResult, articlesResult, priceResult] = await Promise.all([
        supabase
          .from('rating_history')
          .select('id, rating, event_type, entry_price, created_at, article_id, article:articles(id, title, url, published_at)')
          .eq('rating_id', company.id),
        supabase
          .from('articles')
          .select('id, title, url, published_at')
          .eq('rating_id', company.id)
          .order('published_at', { ascending: false }),
        fetch('/api/precio?ticker=' + encodeURIComponent(company.ticker)).then(r => r.ok ? r.json() : null).catch(() => null),
      ])

      if (cancelled) return
      if (historyResult.error) console.error('Error loading rating history:', historyResult.error)
      const historyRows = (historyResult.data || []) as RatingEvent[]
      setHistory(historyRows)
      setArticles((articlesResult.data || []) as Article[])

      const current = Number(priceResult?.precio)
      if (Number.isFinite(current) && current > 0) {
        setPrecioActual(current)
        const first = [...historyRows]
          .filter(e => e.event_type === 'Initial Rating' && e.entry_price != null)
          .sort((a, b) => new Date(eventDate(a)).getTime() - new Date(eventDate(b)).getTime())[0]
        const entry = first?.entry_price != null ? Number(first.entry_price) : Number(company.entry_price)
        if (entry > 0) setRendimiento(((current - entry) / entry) * 100)
      }

      const firstEvent = [...historyRows]
        .filter(e => e.event_type === 'Initial Rating')
        .sort((a, b) => new Date(eventDate(a)).getTime() - new Date(eventDate(b)).getTime())[0]
      const startDate = firstEvent ? eventDate(firstEvent).slice(0, 10) : company.rating_date

      if (startDate) {
        try {
          const historicalResponse = await fetch(
            `/api/historico?ticker=${encodeURIComponent(company.ticker)}&desde=${encodeURIComponent(startDate)}`
          )
          if (historicalResponse.ok) {
            const historicalJson = await historicalResponse.json()
            if (!cancelled) setHistorico(historicalJson.data ?? [])
          }
        } catch {
          if (!cancelled) setHistorico([])
        }
      } else {
        setHistorico([])
      }

      if (!cancelled) {
        setLoadingChart(false)
        setLoading(false)
      }
    }

    fetchData().catch(err => {
      if (!cancelled) {
        setError(err instanceof Error ? err.message : 'Unable to load company coverage.')
        setLoading(false)
        setLoadingChart(false)
      }
    })

    return () => { cancelled = true }
  }, [ticker])

  if (loading) {
    return (
      <div style={{ background: C.bg, minHeight: '100vh', fontFamily: C.sans }}>
        <Navbar />
        <div style={{ padding: 48, color: C.textDim, fontSize: 15 }}>Loading...</div>
      </div>
    )
  }

  if (!data) {
    return (
      <div style={{ background: C.bg, minHeight: '100vh', fontFamily: C.sans }}>
        <Navbar />
        <main style={{ maxWidth: 1100, margin: '0 auto', padding: '48px' }}>
          <Link href="/ratings" style={{ color: C.textDim, textDecoration: 'none', fontSize: 13 }}>← Back to Ratings</Link>
          <p style={{ color: C.red, marginTop: 24 }}>{error || 'Company not found.'}</p>
        </main>
      </div>
    )
  }

  const rendPositive = rendimiento != null && rendimiento >= 0
  const rendColor = rendimiento == null ? C.neutral : rendPositive ? C.green : C.red
  const rendBg = rendimiento == null ? 'transparent' : rendPositive ? C.greenBg : C.redBg

  return (
    <div style={{ background: C.bg, minHeight: '100vh', fontFamily: C.sans }}>
      <Navbar />
      <main style={{
        maxWidth: 1100, margin: '0 auto',
        padding: isMobile ? '32px 20px 60px' : '52px 48px 80px',
      }}>
        <Link href="/ratings" style={{
          display: 'inline-flex', alignItems: 'center', gap: 6, marginBottom: 32,
          color: C.textDim, textDecoration: 'none', fontSize: 13, fontWeight: 600,
          letterSpacing: 1, textTransform: 'uppercase',
        }}>
          ← Back to Ratings
        </Link>

        <p style={{ fontSize: 11, fontWeight: 700, letterSpacing: 4, textTransform: 'uppercase',
          color: C.textDim, margin: '0 0 8px' }}>
          {[data.country, data.sector, data.marketcap].filter(Boolean).join(' · ')}
        </p>
        <h1 style={{ fontFamily: C.sans, fontSize: isMobile ? 28 : 40, fontWeight: 700,
          color: C.text, lineHeight: 1.1, margin: '0 0 16px' }}>
          {data.name}
          <span style={{ color: C.textDim, fontWeight: 400, marginLeft: 12 }}>{data.ticker}</span>
        </h1>

        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', marginBottom: 40 }}>
          {data.rating && <RatingBadge rating={data.rating} />}
          {rendimiento != null && (
            <span style={{ color: rendColor, background: rendBg, padding: '5px 14px',
              borderRadius: 20, fontSize: 13, fontWeight: 700, whiteSpace: 'nowrap' }}>
              Performance: {rendPositive ? '+' : ''}{rendimiento.toFixed(2)}%
            </span>
          )}
          {data.rating_date && (
            <span style={{ color: C.textDim, padding: '5px 4px', fontSize: 13 }}>
              Last rating update: {formatDate(data.rating_date)}
            </span>
          )}
        </div>

        <div style={{ width: 48, height: 2, background: C.border, marginBottom: 40 }} />

        <div style={{ display: 'grid', gridTemplateColumns: isMobile ? '1fr 1fr' : 'repeat(2, 200px)',
          gap: 12, marginBottom: 48 }}>
          <MetricCard label="Coverage Price" value={entryPrice != null ? entryPrice.toFixed(2) : '—'} />
          <MetricCard label="Current Price" value={precioActual != null ? precioActual.toFixed(2) : '—'} />
        </div>

        <section style={{ marginBottom: 48 }}>
          <SectionLabel>Price & Rating History</SectionLabel>
          <div style={{ background: C.bgCard, border: `1px solid ${C.border}`, borderRadius: 12,
            padding: isMobile ? '20px 12px 16px' : '24px 24px 20px' }}>
            {loadingChart ? (
              <div style={{ height: 200, display: 'flex', alignItems: 'center', justifyContent: 'center',
                color: C.textDim, fontSize: 14 }}>Loading chart...</div>
            ) : (
              <PriceChart data={historico} entryPrice={entryPrice} events={orderedHistory} />
            )}
          </div>
        </section>

        <section style={{ marginBottom: 48 }}>
          <SectionLabel>Rating History</SectionLabel>
          {orderedHistory.length > 0 ? (
            <div style={{ position: 'relative', display: 'flex', flexDirection: 'column', gap: 0 }}>
              {[...orderedHistory].reverse().map((event, index) => {
                const article = Array.isArray(event.article) ? event.article[0] : event.article
                const date = eventDate(event)
                return (
                  <div key={event.id} style={{ display: 'grid',
                    gridTemplateColumns: isMobile ? '22px 1fr' : '28px 1fr',
                    gap: 14, paddingBottom: index === orderedHistory.length - 1 ? 0 : 22 }}>
                    <div style={{ position: 'relative', display: 'flex', justifyContent: 'center' }}>
                      <div style={{ width: 11, height: 11, borderRadius: '50%', marginTop: 5,
                        background: ratingStyle(event.rating).color, border: `2px solid ${C.bg}` ,
                        boxShadow: `0 0 0 1px ${C.border}`, zIndex: 1 }} />
                      {index !== orderedHistory.length - 1 && (
                        <div style={{ position: 'absolute', top: 18, bottom: -22, width: 1, background: C.border }} />
                      )}
                    </div>
                    <div style={{ background: C.bgCard, border: `1px solid ${C.border}`,
                      borderRadius: 10, padding: '14px 18px' }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center',
                        gap: 10, flexWrap: 'wrap', marginBottom: 8 }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 9, flexWrap: 'wrap' }}>
                          <RatingBadge rating={event.rating} />
                          <span style={{ color: C.textDim, fontSize: 12, fontWeight: 700 }}>{event.event_type}</span>
                        </div>
                        <span style={{ color: C.textDim, fontSize: 12 }}>{formatDate(date)}</span>
                      </div>
                      {event.entry_price != null && (
                        <p style={{ color: C.text, fontSize: 13, margin: '0 0 7px' }}>
                          Entry price: <strong>{Number(event.entry_price).toFixed(2)}</strong>
                        </p>
                      )}
                      {article?.title && article.url ? (
                        <a href={article.url} target="_blank" rel="noopener noreferrer"
                          style={{ color: C.text, fontSize: 13, fontWeight: 600, textDecoration: 'underline',
                            textUnderlineOffset: 3 }}>
                          {article.title} ↗
                        </a>
                      ) : (
                        <span style={{ color: C.textDim, fontSize: 12 }}>No article linked to this decision.</span>
                      )}
                    </div>
                  </div>
                )
              })}
            </div>
          ) : (
            <p style={{ color: C.textDim, fontSize: 14 }}>No rating history available.</p>
          )}
        </section>

        <section>
          <SectionLabel>Related Articles</SectionLabel>
          {articles.length > 0 ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              {articles.map(article => (
                <a key={article.id} href={article.url} target="_blank" rel="noopener noreferrer"
                  onMouseEnter={() => setHoveredArticle(article.id)}
                  onMouseLeave={() => setHoveredArticle(null)}
                  style={{
                    display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12,
                    background: hoveredArticle === article.id ? '#DDD5C0' : C.bgCard,
                    border: `1px solid ${C.border}`, borderRadius: 10, padding: '14px 20px',
                    color: C.text, textDecoration: 'none', fontSize: 14, fontWeight: 600,
                    transition: 'background 0.15s',
                  }}>
                  <span>
                    {article.title}
                    {article.published_at && (
                      <span style={{ display: 'block', color: C.textDim, fontSize: 11, fontWeight: 400, marginTop: 4 }}>
                        {formatDate(article.published_at)}
                      </span>
                    )}
                  </span>
                  <span style={{ color: C.textDim, fontSize: 12, whiteSpace: 'nowrap' }}>Read article ↗</span>
                </a>
              ))}
            </div>
          ) : (
            <p style={{ color: C.textDim, fontSize: 14 }}>No articles available.</p>
          )}
        </section>
      </main>
    </div>
  )
}
