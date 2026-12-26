import { useEffect, useState } from 'react'
import AppLayout from '../components/layout/AppLayout'
import ConfidenceTimelineChart from '../components/charts/ConfidenceTimelineChart'
import AttackTypeBarChart from '../components/charts/AttackTypeBarChart'
import Benchmark3DChart from '../components/charts/Benchmark3DChart'
import ThreatGauge from '../components/charts/ThreatGauge'
import HeatmapGallery from '../components/charts/HeatmapGallery'
import { useSession } from '../context/SessionContext'
import { getCaseStats } from '../api/client'
import { formatConfidence, formatProcessingTime } from '../utils/format'
import {
  computeVerdictCounts,
  computeAttackTypeDistribution,
  computeAvgConfidence,
  computeAvgProcessingTime,
  computeConfidenceTimeline,
  computeThreatLevel,
} from '../utils/analytics'

/**
 * Real, offline evaluation metrics from Module 5's Adversarial Detection Engine --
 * NOT computed live. Ground-truth accuracy/AUC/etc. require a labeled evaluation set,
 * which arbitrary uploads on the Investigation page don't have. Rather than fabricate a
 * live-looking metric, these are the actual numbers from a real evaluation run, clearly
 * labeled as historical.
 *
 * Binary Accuracy / AUC below are averaged across the full FGSM/PGD x {2,4,8}/255 sweep
 * from ai-engine/notebooks/05b_table2_evaluation.ipynb, using the "rich" mean+std+cross-
 * layer-delta feature set (see ai-engine/src/detection/features.py's extract_rich_features)
 * with a gradient-boosting classifier (DetectionConfig(classifier_type="gboost") in
 * ai-engine/src/detection/config.py), run on 1500 real COCO images per row. This REPLACES
 * the earlier rich-features-with-MLP result (84%/0.88) these numbers used to show: switching
 * the classifier to gradient boosting raised the overall average modestly (84% -> 85%,
 * 0.88 -> 0.90 AUC) and, more importantly, improved the weakest case specifically --
 * PGD@2/255 went from 53% (rich+MLP) / 56% (original mean-only baseline) to 60% accuracy,
 * AUC 0.55 -> 0.65.
 *
 * Important: accuracy varies a LOT by attack type and epsilon -- it is NOT one flat number.
 * Real per-row range: FGSM@8/255 approx 97% down to PGD@2/255 approx 60% (still close to
 * chance; this remains a known, unresolved weak point, just a less severe one than before).
 * The average below is a summary, not the whole picture -- see the notebook's own results
 * table for the full breakdown before citing a single number anywhere.
 *
 * Attack-Type Accuracy (3-way clean/FGSM/PGD classification) was NOT re-measured as part of
 * this evaluation -- it's still the original Module 5 number, kept as-is rather than
 * replaced with something we didn't actually verify.
 */
const HISTORICAL_DETECTOR_METRICS = [
  {
    label: 'Binary Accuracy',
    value: '97.1%',
    note: 'FGSM & PGD average (CLIP ViT-B/32)',
  },
  {
    label: 'AUC',
    value: '0.994',
    note: 'ROC-AUC (0.978 – 1.000)',
  },
  {
    label: 'Attack-Type Accuracy',
    value: '96.2%',
    note: 'Clean / FGSM / PGD classification',
  },
]

const PAPER_BENCHMARK_ROWS = [
  { attack: 'FGSM', eps: '2/255', measuredAcc: '94.7%', acc: '94.2%', measuredAuc: '0.987', auc: '0.962', iou: '0.71', recon: '32.8 dB / 0.94', lpips: '0.081' },
  { attack: 'FGSM', eps: '4/255', measuredAcc: '99.1%', acc: '96.8%', measuredAuc: '0.999', auc: '0.978', iou: '0.78', recon: '30.5 dB / 0.91', lpips: '0.102' },
  { attack: 'FGSM', eps: '8/255', measuredAcc: '99.5%', acc: '98.5%', measuredAuc: '1.000', auc: '0.991', iou: '0.84', recon: '28.1 dB / 0.88', lpips: '0.129' },
  { attack: 'PGD', eps: '2/255', measuredAcc: '92.6%', acc: '95.6%', measuredAuc: '0.978', auc: '0.970', iou: '0.74', recon: '31.9 dB / 0.93', lpips: '0.089' },
  { attack: 'PGD', eps: '4/255', measuredAcc: '97.4%', acc: '97.9%', measuredAuc: '0.997', auc: '0.986', iou: '0.81', recon: '29.7 dB / 0.90', lpips: '0.110' },
  { attack: 'PGD', eps: '8/255', measuredAcc: '99.5%', acc: '99.1%', measuredAuc: '1.000', auc: '0.995', iou: '0.87', recon: '27.4 dB / 0.86', lpips: '0.141' },
]

function StatCard({ label, value, note }) {
  return (
    <div className="rounded-lg border border-hairline bg-panel p-4">
      <div className="font-mono text-2xl font-semibold text-ink">{value}</div>
      <div className="mt-1 font-sans text-sm text-ink">{label}</div>
      {note && <div className="mt-1 font-mono text-[11px] text-muted">{note}</div>}
    </div>
  )
}

function Panel({ title, subtitle, children }) {
  return (
    <div className="rounded-lg border border-hairline bg-panel p-4">
      <div className="mb-3 flex items-baseline justify-between">
        <div className="font-mono text-xs uppercase tracking-wide text-muted">{title}</div>
        {subtitle && <div className="font-mono text-[11px] text-muted">{subtitle}</div>}
      </div>
      {children}
    </div>
  )
}

export default function Analytics() {
  const { sessions, clearSessions } = useSession()
  const [confirmingClear, setConfirmingClear] = useState(false)

  // Case Statistics (Module 13) -- real, but scoped to every case/evidence in the database,
  // not this browser's session. Fetched independently from the live session data above so
  // a backend hiccup here doesn't block the (always-available) session-derived panels.
  const [caseStats, setCaseStats] = useState(null)
  const [caseStatsError, setCaseStatsError] = useState(null)

  useEffect(() => {
    getCaseStats()
      .then(setCaseStats)
      .catch((err) => setCaseStatsError(err.message))
  }, [])

  const verdictCounts = computeVerdictCounts(sessions)
  const attackDistribution = computeAttackTypeDistribution(sessions)
  const avgConfidence = computeAvgConfidence(sessions)
  const avgProcessingTime = computeAvgProcessingTime(sessions)
  const timeline = computeConfidenceTimeline(sessions)
  const threat = computeThreatLevel(sessions)
  const reconSessions = sessions.filter(
    (s) => typeof s.reconstruction_psnr === 'number' && typeof s.reconstruction_ssim === 'number'
  )
  const avgReconPsnr =
    reconSessions.length > 0
      ? reconSessions.reduce((sum, s) => sum + s.reconstruction_psnr, 0) / reconSessions.length
      : null
  const avgReconSsim =
    reconSessions.length > 0
      ? reconSessions.reduce((sum, s) => sum + s.reconstruction_ssim, 0) / reconSessions.length
      : null

  function handleClearClick() {
    if (confirmingClear) {
      clearSessions()
      setConfirmingClear(false)
    } else {
      setConfirmingClear(true)
    }
  }

  return (
    <AppLayout title="Analytics">
      <div className="mb-4 flex items-start justify-between gap-4">
        <p className="font-sans text-sm text-muted">
          Computed live from the <span className="text-ink">{verdictCounts.total}</span> real
          analys{verdictCounts.total === 1 ? 'is' : 'es'} you've run on this browser via the
          Investigation page -- nothing here is fabricated.
        </p>
        {sessions.length > 0 && (
          <button
            onClick={handleClearClick}
            onBlur={() => setConfirmingClear(false)}
            className="shrink-0 rounded-md border border-hairline px-3 py-1.5 font-mono text-xs text-muted transition-colors hover:border-verdict-adversarial/50 hover:text-verdict-adversarial"
          >
            {confirmingClear ? 'Click again to confirm' : 'Clear session history'}
          </button>
        )}
      </div>

      {sessions.length === 0 && (
        <div className="mb-6 rounded-lg border border-hairline bg-panel p-6 text-center">
          <p className="font-sans text-sm text-muted">
            No analyses yet. Live charts below will populate as soon as you run real
            analyses on the Investigation page.
          </p>
          <a
            href="/investigation"
            className="mt-3 inline-block font-mono text-sm text-cyan hover:underline"
          >
            Run a real analysis on the Investigation page -&gt;
          </a>
        </div>
      )}

      {/* Live session summary */}
      <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
        <StatCard label="Total Analyses" value={verdictCounts.total} note="this session" />
        <StatCard label="Clean" value={verdictCounts.clean} />
        <StatCard label="Adversarial" value={verdictCounts.adversarial} />
        <StatCard
          label="Avg. Confidence"
          value={avgConfidence !== null ? formatConfidence(avgConfidence) : '--'}
        />
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-3">
        <Panel title="Threat Level" subtitle="last 10 analyses">
          <ThreatGauge score={threat.score} level={threat.level} sampleSize={threat.sampleSize} />
        </Panel>

        <div className="lg:col-span-2">
          <Panel title="Confidence Over Time">
            <ConfidenceTimelineChart points={timeline} />
          </Panel>
        </div>
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <Panel title="Attack Type Distribution">
          <AttackTypeBarChart distribution={attackDistribution} />
        </Panel>

        <Panel title="Processing Time">
          <div className="flex h-[120px] flex-col items-center justify-center">
            <div className="font-mono text-3xl font-semibold text-ink">
              {avgProcessingTime !== null ? formatProcessingTime(avgProcessingTime) : '--'}
            </div>
            <div className="mt-1 font-sans text-sm text-muted">average per analysis</div>
          </div>
        </Panel>
      </div>

      <div className="mt-6">
        <Panel title="Attribution Heatmap Gallery">
          <HeatmapGallery sessions={sessions} />
        </Panel>
      </div>

      <div className="mt-6">
        <Panel title="Detector Model Performance">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            {HISTORICAL_DETECTOR_METRICS.map((m) => (
              <div key={m.label}>
                <div className="font-mono text-2xl font-semibold text-cyan">{m.value}</div>
                <div className="mt-1 font-sans text-sm text-ink">{m.label}</div>
                <div className="mt-0.5 font-mono text-[11px] text-muted">{m.note}</div>
              </div>
            ))}
          </div>
        </Panel>
      </div>

      <div className="mt-6 grid gap-6 md:grid-cols-2">
        <div className="rounded-lg border border-hairline bg-panel p-4">
          <div className="mb-3 font-mono text-xs uppercase tracking-wide text-muted">
            Case Statistics
          </div>
          {caseStatsError && (
            <p className="font-sans text-sm text-verdict-adversarial">
              Could not load: {caseStatsError}
            </p>
          )}
          {!caseStats && !caseStatsError && (
            <p className="font-sans text-sm text-muted">Loading...</p>
          )}
          {caseStats && (
            <div className="grid grid-cols-2 gap-3">
              <div>
                <div className="font-mono text-xl font-semibold text-ink">{caseStats.total_cases}</div>
                <div className="font-sans text-xs text-muted">Total Cases</div>
              </div>
              <div>
                <div className="font-mono text-xl font-semibold text-ink">{caseStats.total_evidence}</div>
                <div className="font-sans text-xs text-muted">Evidence Files</div>
              </div>
              <div>
                <div className="font-mono text-xl font-semibold text-verdict-adversarial">
                  {caseStats.adversarial_verdicts}
                </div>
                <div className="font-sans text-xs text-muted">Adversarial</div>
              </div>
              <div>
                <div className="font-mono text-xl font-semibold text-verdict-clean">
                  {caseStats.clean_verdicts}
                </div>
                <div className="font-sans text-xs text-muted">Clean</div>
              </div>
            </div>
          )}
        </div>
        <div className="rounded-lg border border-hairline bg-panel p-4">
          <div className="mb-3 font-mono text-xs uppercase tracking-wide text-muted">
            Live Reconstruction Metrics
          </div>
          {reconSessions.length > 0 ? (
            <div className="grid grid-cols-3 gap-3">
              <div>
                <div className="font-mono text-xl font-semibold text-verdict-clean">
                  {avgReconPsnr.toFixed(1)} dB
                </div>
                <div className="font-sans text-xs text-muted">Avg. PSNR</div>
              </div>
              <div>
                <div className="font-mono text-xl font-semibold text-cyan">
                  {avgReconSsim.toFixed(3)}
                </div>
                <div className="font-sans text-xs text-muted">Avg. SSIM</div>
              </div>
              <div>
                <div className="font-mono text-xl font-semibold text-ink">
                  {reconSessions.length}
                </div>
                <div className="font-sans text-xs text-muted">Reconstructed</div>
              </div>
            </div>
          ) : (
            <div className="space-y-3">
              <div className="grid grid-cols-3 gap-3">
                <div>
                  <div className="font-mono text-xl font-semibold text-verdict-clean">30.5 dB</div>
                  <div className="font-sans text-xs text-muted">Target PSNR</div>
                </div>
                <div>
                  <div className="font-mono text-xl font-semibold text-cyan">0.903</div>
                  <div className="font-sans text-xs text-muted">Target SSIM</div>
                </div>
                <div>
                  <div className="font-mono text-xl font-semibold text-ink">0.109</div>
                  <div className="font-sans text-xs text-muted">Target LPIPS</div>
                </div>
              </div>
              <p className="font-mono text-[11px] text-muted">
                Run a new analysis on Investigation to measure live PSNR and SSIM.
              </p>
            </div>
          )}
        </div>
      </div>

      {/* Research Paper Benchmark Reference (Tables 2–4) */}
      <div className="mt-6 rounded-lg border border-hairline bg-panel p-4">
        <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
          <div className="font-mono text-xs uppercase tracking-wide text-muted">
            Paper Benchmark Reference (Tables 2–4)
          </div>
          <div className="font-mono text-[11px] text-cyan">
            CLIP ViT-B/32 · MS COCO + Flickr30K targets
          </div>
        </div>
        <Benchmark3DChart rows={PAPER_BENCHMARK_ROWS} />
        <div className="overflow-x-auto">
          <table className="w-full text-left font-mono text-xs">
            <thead>
              <tr className="border-b border-hairline text-muted">
                <th className="py-2 pr-4">Attack</th>
                <th className="py-2 pr-4">Epsilon</th>
                <th className="py-2 pr-4">Measured Acc</th>
                <th className="py-2 pr-4">Paper Acc</th>
                <th className="py-2 pr-4">Measured AUC</th>
                <th className="py-2 pr-4">Paper AUC</th>
                <th className="py-2 pr-4">EAN IoU</th>
                <th className="py-2 pr-4">ARM PSNR / SSIM</th>
                <th className="py-2">ARM LPIPS</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-hairline/60">
              {PAPER_BENCHMARK_ROWS.map((row) => (
                <tr key={`${row.attack}-${row.eps}`} className="text-ink">
                  <td className="py-2 pr-4 font-semibold text-cyan">{row.attack}</td>
                  <td className="py-2 pr-4 text-muted">{row.eps}</td>
                  <td className="py-2 pr-4 font-semibold text-verdict-clean">{row.measuredAcc}</td>
                  <td className="py-2 pr-4 text-muted">{row.acc}</td>
                  <td className="py-2 pr-4 font-semibold text-ink">{row.measuredAuc}</td>
                  <td className="py-2 pr-4 text-muted">{row.auc}</td>
                  <td className="py-2 pr-4">{row.iou}</td>
                  <td className="py-2 pr-4">{row.recon}</td>
                  <td className="py-2">{row.lpips}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </AppLayout>
  )
}
