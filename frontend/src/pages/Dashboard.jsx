import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import AppLayout from '../components/layout/AppLayout'
import CaseStatusBadge from '../components/CaseStatusBadge'
import { checkHealth, getCaseStats, listCases } from '../api/client'
import { formatConfidence } from '../utils/format'

const PIPELINE_STAGES = [
  {
    step: '01',
    title: 'Entropy Detection',
    detail: 'CLIP attention-entropy profiling flags FGSM & PGD perturbations.',
  },
  {
    step: '02',
    title: 'Gradient Attribution',
    detail: 'Layer-wise saliency maps localize manipulated image regions.',
  },
  {
    step: '03',
    title: 'Diffusion Reconstruction',
    detail: 'Guided inpainting restores clean semantic structure on flagged regions.',
  },
  {
    step: '04',
    title: 'Forensic Reporting',
    detail: 'Auditable PDF/DOCX evidence bundles with chain-of-custody hashes.',
  },
]

export default function Dashboard() {
  const [health, setHealth] = useState(null)
  const [healthError, setHealthError] = useState(null)
  const [caseStats, setCaseStats] = useState(null)
  const [caseStatsError, setCaseStatsError] = useState(null)
  const [recentCases, setRecentCases] = useState([])
  const [casesLoading, setCasesLoading] = useState(true)

  useEffect(() => {
    let cancelled = false
    checkHealth()
      .then((res) => {
        if (!cancelled) setHealth(res)
      })
      .catch((err) => {
        if (!cancelled) setHealthError(err.message)
      })
    getCaseStats()
      .then((res) => {
        if (!cancelled) setCaseStats(res)
      })
      .catch((err) => {
        if (!cancelled) setCaseStatsError(err.message)
      })
    listCases()
      .then((res) => {
        if (!cancelled) setRecentCases(Array.isArray(res) ? res.slice(0, 5) : [])
      })
      .catch(() => {
        if (!cancelled) setRecentCases([])
      })
      .finally(() => {
        if (!cancelled) setCasesLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [])

  const totalEvidence = caseStats?.total_evidence ?? 0
  const advCount = caseStats?.adversarial_verdicts ?? 0
  const cleanCount = caseStats?.clean_verdicts ?? 0
  const advPct = totalEvidence > 0 ? Math.round((advCount / totalEvidence) * 100) : 0
  const cleanPct = totalEvidence > 0 ? 100 - advPct : 0
  const avgConfidencePct =
    caseStats?.avg_confidence !== null && caseStats?.avg_confidence !== undefined
      ? Math.round(caseStats.avg_confidence * 100)
      : 0

  const stats = caseStats
    ? [
        {
          label: 'Total Cases',
          value: caseStats.total_cases,
          note: `${caseStats.open_cases} open · ${caseStats.in_progress_cases} active`,
          accent: 'border-t-cyan',
          valueColor: 'text-ink',
        },
        {
          label: 'Attacks Detected',
          value: caseStats.adversarial_verdicts,
          note: totalEvidence > 0 ? `${advPct}% of ${totalEvidence} evidence items` : 'live',
          accent: 'border-t-verdict-adversarial',
          valueColor: 'text-verdict-adversarial',
        },
        {
          label: 'Clean Images',
          value: caseStats.clean_verdicts,
          note: totalEvidence > 0 ? `${cleanPct}% verified clean` : 'live',
          accent: 'border-t-verdict-clean',
          valueColor: 'text-verdict-clean',
        },
        {
          label: 'Avg. Confidence',
          value:
            caseStats.avg_confidence !== null ? formatConfidence(caseStats.avg_confidence) : '—',
          note: 'across all evidence',
          accent: 'border-t-verdict-warning',
          valueColor: 'text-cyan',
          progress: caseStats.avg_confidence !== null ? avgConfidencePct : null,
        },
      ]
    : [
        {
          label: 'Total Cases',
          value: '—',
          note: caseStatsError || 'Loading…',
          accent: 'border-t-cyan',
          valueColor: 'text-ink',
        },
        {
          label: 'Attacks Detected',
          value: '—',
          note: caseStatsError || 'Loading…',
          accent: 'border-t-verdict-adversarial',
          valueColor: 'text-ink',
        },
        {
          label: 'Clean Images',
          value: '—',
          note: caseStatsError || 'Loading…',
          accent: 'border-t-verdict-clean',
          valueColor: 'text-ink',
        },
        {
          label: 'Avg. Confidence',
          value: '—',
          note: caseStatsError || 'Loading…',
          accent: 'border-t-verdict-warning',
          valueColor: 'text-ink',
        },
      ]

  const caseBreakdown = caseStats
    ? [
        { label: 'Open', count: caseStats.open_cases, color: 'bg-cyan' },
        { label: 'In Progress', count: caseStats.in_progress_cases, color: 'bg-verdict-warning' },
        { label: 'Closed', count: caseStats.closed_cases, color: 'bg-verdict-clean' },
        { label: 'Archived', count: caseStats.archived_cases, color: 'bg-muted' },
      ]
    : []

  return (
    <AppLayout title="Dashboard">
      {/* Hero Forensic Banner */}
      <section className="relative mb-6 overflow-hidden rounded-xl border border-hairline bg-gradient-to-br from-panel via-panel to-cyan/5 p-6 shadow-lg">
        <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-center">
          <div>
            <div className="flex flex-wrap items-center gap-2.5">
              <span className="rounded-full border border-cyan/30 bg-cyan/10 px-2.5 py-0.5 font-mono text-[11px] uppercase tracking-wider text-cyan">
                Command Center
              </span>
              {health && (
                <span className="inline-flex items-center gap-1.5 rounded-full border border-verdict-clean/30 bg-verdict-clean/10 px-2.5 py-0.5 font-mono text-[11px] text-verdict-clean">
                  <span className="h-1.5 w-1.5 rounded-full bg-verdict-clean" aria-hidden="true" />
                  AI engine reachable — {health.status}
                </span>
              )}
              {healthError && (
                <span className="inline-flex items-center gap-1.5 rounded-full border border-verdict-adversarial/30 bg-verdict-adversarial/10 px-2.5 py-0.5 font-mono text-[11px] text-verdict-adversarial">
                  AI engine unreachable — {healthError}
                </span>
              )}
              {!health && !healthError && (
                <span className="font-mono text-[11px] text-muted">Checking engine…</span>
              )}
            </div>
            <h2 className="mt-3 font-sans text-xl font-semibold tracking-tight text-ink">
              Vision-Language Adversarial Forensics
            </h2>
            <p className="mt-1 max-w-2xl font-sans text-sm text-muted">
              Passively detect FGSM/PGD image-text manipulations, localize tampered regions via
              CLIP attention attribution, and generate court-ready forensic evidence reports.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <Link
              to="/investigation"
              className="inline-flex items-center gap-2 rounded-lg bg-cyan px-4 py-2.5 font-mono text-xs font-semibold text-void shadow-[0_0_20px_rgba(61,214,196,0.25)] transition-all hover:bg-cyan/90"
            >
              New Investigation →
            </Link>
            <Link
              to="/cases"
              className="inline-flex items-center gap-2 rounded-lg border border-hairline bg-void/70 px-4 py-2.5 font-mono text-xs font-medium text-ink transition-colors hover:border-cyan/40 hover:text-cyan"
            >
              Browse Cases
            </Link>
          </div>
        </div>
      </section>

      {/* KPI Stat Cards */}
      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {stats.map((stat) => (
          <div
            key={stat.label}
            className={`rounded-xl border border-hairline border-t-2 ${stat.accent} bg-panel p-5 transition-colors hover:border-hairline/80`}
          >
            <div className="font-mono text-[11px] uppercase tracking-wider text-muted">
              {stat.label}
            </div>
            <div className={`mt-2 font-mono text-3xl font-bold tracking-tight ${stat.valueColor}`}>
              {stat.value}
            </div>
            {stat.progress !== undefined && stat.progress !== null && (
              <div className="mt-2.5 h-1.5 w-full overflow-hidden rounded-full bg-void">
                <div
                  className="h-full rounded-full bg-cyan transition-all"
                  style={{ width: `${stat.progress}%` }}
                />
              </div>
            )}
            <div className="mt-2 font-mono text-[11px] text-muted">{stat.note}</div>
          </div>
        ))}
      </section>

      {/* Operational Grid: Evidence Distribution + Recent Cases */}
      <section className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-5">
        {/* Left: Threat & Case Overview */}
        <div className="rounded-xl border border-hairline bg-panel p-5 lg:col-span-2">
          <div className="flex items-center justify-between">
            <h3 className="font-mono text-xs uppercase tracking-wider text-muted">
              Evidence & Case Breakdown
            </h3>
            <Link to="/analytics" className="font-mono text-xs text-cyan hover:underline">
              Analytics →
            </Link>
          </div>

          <div className="mt-4">
            <div className="flex items-center justify-between font-sans text-xs text-muted">
              <span>Verdict Ratio ({totalEvidence} total)</span>
              <span className="font-mono text-ink">
                {totalEvidence > 0 ? `${cleanPct}% clean / ${advPct}% adv` : 'No evidence yet'}
              </span>
            </div>
            <div className="mt-2 flex h-2.5 w-full overflow-hidden rounded-full bg-void">
              {totalEvidence > 0 ? (
                <>
                  <div
                    className="h-full bg-verdict-clean transition-all"
                    style={{ width: `${cleanPct}%` }}
                    title={`Clean: ${cleanCount}`}
                  />
                  <div
                    className="h-full bg-verdict-adversarial transition-all"
                    style={{ width: `${advPct}%` }}
                    title={`Adversarial: ${advCount}`}
                  />
                </>
              ) : (
                <div className="h-full w-full bg-hairline/40" />
              )}
            </div>
          </div>

          <div className="mt-6 space-y-3">
            <div className="font-mono text-[11px] uppercase tracking-wider text-muted">
              Case Lifecycle
            </div>
            {caseStats ? (
              caseBreakdown.map((item) => {
                const pct =
                  caseStats.total_cases > 0
                    ? Math.round((item.count / caseStats.total_cases) * 100)
                    : 0
                return (
                  <div key={item.label} className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-sans text-ink">{item.label}</span>
                      <span className="font-mono text-muted">
                        {item.count} ({pct}%)
                      </span>
                    </div>
                    <div className="h-1.5 w-full overflow-hidden rounded-full bg-void">
                      <div
                        className={`h-full rounded-full ${item.color} transition-all`}
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                )
              })
            ) : (
              <p className="font-mono text-xs text-muted">
                {caseStatsError || 'Loading case distribution…'}
              </p>
            )}
          </div>
        </div>

        {/* Right: Recent Cases */}
        <div className="rounded-xl border border-hairline bg-panel p-5 lg:col-span-3">
          <div className="flex items-center justify-between">
            <h3 className="font-mono text-xs uppercase tracking-wider text-muted">
              Recent Investigations
            </h3>
            <Link to="/cases" className="font-mono text-xs text-cyan hover:underline">
              View all cases →
            </Link>
          </div>

          {casesLoading ? (
            <div className="mt-6 font-mono text-xs text-muted">Loading recent cases…</div>
          ) : recentCases.length === 0 ? (
            <div className="mt-4 rounded-lg border border-dashed border-hairline bg-void/40 p-6 text-center">
              <p className="font-sans text-sm text-muted">
                No forensic cases recorded yet. Start by analyzing an image on the Investigation
                page.
              </p>
              <Link
                to="/investigation"
                className="mt-3 inline-block font-mono text-xs text-cyan hover:underline"
              >
                Launch first investigation →
              </Link>
            </div>
          ) : (
            <div className="mt-4 divide-y divide-hairline">
              {recentCases.map((c) => (
                <Link
                  key={c.id}
                  to={`/cases/${c.id}`}
                  className="flex items-center justify-between gap-4 py-3 transition-colors hover:bg-void/40 -mx-2 px-2 rounded-lg"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-xs text-cyan">{c.case_number}</span>
                      <CaseStatusBadge status={c.status} />
                    </div>
                    <div className="mt-1 truncate font-sans text-sm font-medium text-ink">
                      {c.title}
                    </div>
                  </div>
                  <div className="shrink-0 text-right">
                    <div className="font-mono text-xs text-ink">
                      {c.evidence_count ?? 0} evidence
                    </div>
                    <div className="mt-0.5 font-mono text-[10px] text-muted">
                      {c.updated_at ? new Date(c.updated_at).toLocaleDateString() : ''}
                    </div>
                  </div>
                </Link>
              ))}
            </div>
          )}
        </div>
      </section>

      {/* 4-Stage Forensic Pipeline Overview */}
      <section className="mt-6 rounded-xl border border-hairline bg-panel p-5">
        <div className="mb-4 flex items-center justify-between">
          <h3 className="font-mono text-xs uppercase tracking-wider text-muted">
            TRACER Forensic Pipeline
          </h3>
          <span className="font-mono text-[11px] text-muted">CLIP ViT-B/32 Dual-Encoder</span>
        </div>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {PIPELINE_STAGES.map((stage) => (
            <div
              key={stage.step}
              className="rounded-lg border border-hairline bg-void/50 p-4 transition-colors hover:border-cyan/30"
            >
              <div className="font-mono text-xs font-semibold text-cyan">STAGE {stage.step}</div>
              <div className="mt-1 font-sans text-sm font-medium text-ink">{stage.title}</div>
              <p className="mt-1 font-sans text-xs leading-relaxed text-muted">{stage.detail}</p>
            </div>
          ))}
        </div>
      </section>
    </AppLayout>
  )
}
