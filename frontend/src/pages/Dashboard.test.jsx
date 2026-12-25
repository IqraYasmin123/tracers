import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import Dashboard from './Dashboard'
import { AuthProvider } from '../context/AuthContext'
import * as apiClient from '../api/client'

vi.spyOn(apiClient, 'getStoredToken').mockReturnValue('test-token')
vi.spyOn(apiClient, 'getCurrentUser').mockResolvedValue({
  id: 'user-1',
  username: 'alice',
  email: 'alice@example.com',
  role: 'investigator',
})

function renderDashboard() {
  return render(
    <MemoryRouter initialEntries={['/dashboard']}>
      <AuthProvider>
        <Dashboard />
      </AuthProvider>
    </MemoryRouter>
  )
}

describe('Dashboard page', () => {
  beforeEach(() => {
    vi.spyOn(apiClient, 'checkHealth').mockResolvedValue({ status: 'ok' })
    vi.spyOn(apiClient, 'getCaseStats').mockResolvedValue({
      total_cases: 4,
      open_cases: 2,
      in_progress_cases: 1,
      closed_cases: 1,
      archived_cases: 0,
      total_evidence: 10,
      clean_verdicts: 7,
      adversarial_verdicts: 3,
      avg_confidence: 0.91,
    })
    vi.spyOn(apiClient, 'listCases').mockResolvedValue([
      {
        id: 'c-1',
        case_number: 'CASE-0001',
        title: 'Suspicious Product Listing',
        status: 'open',
        evidence_count: 2,
        updated_at: '2026-06-01T12:00:00Z',
      },
    ])
  })

  it('renders live engine status, real KPI stats, and recent cases', async () => {
    renderDashboard()
    expect(await screen.findByText(/AI engine reachable — ok/i)).toBeInTheDocument()
    expect(await screen.findByText('4')).toBeInTheDocument()
    expect(await screen.findByText('91.0%')).toBeInTheDocument()
    expect(await screen.findByText('Suspicious Product Listing')).toBeInTheDocument()
    expect(screen.getByText('CASE-0001')).toBeInTheDocument()
  })

  it('renders empty state when no cases exist', async () => {
    vi.spyOn(apiClient, 'listCases').mockResolvedValueOnce([])
    renderDashboard()
    expect(await screen.findByText(/No forensic cases recorded yet/i)).toBeInTheDocument()
  })
})
