import { FileUp, FolderOpen, PenSquare, Trash2 } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { createPlan, deletePlan, listPlans } from '../lib/api'
import { formatInr, formatStatus, routeForJobStatus } from '../lib/format'

export default function PlansScreen() {
  const navigate = useNavigate()
  const [plans, setPlans] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [projectName, setProjectName] = useState('')
  const [location, setLocation] = useState('Tamil Nadu')
  const [creatingMode, setCreatingMode] = useState('')

  useEffect(() => {
    let active = true
    listPlans()
      .then((data) => {
        if (active) setPlans(data)
      })
      .catch((requestError) => {
        if (active) setError(requestError.message || 'Unable to load plans.')
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [])

  async function handleCreate(mode) {
    const trimmed = projectName.trim()
    if (trimmed.length < 2) {
      setError('Enter a project name of at least 2 characters.')
      return
    }
    setError('')
    setCreatingMode(mode)
    try {
      const plan = await createPlan({ projectName: trimmed, location: location.trim() || 'Tamil Nadu' })
      navigate(`/plans/${plan._id}/rooms?mode=${mode}`)
    } catch (requestError) {
      setError(requestError.message || 'Unable to create plan.')
    } finally {
      setCreatingMode('')
    }
  }

  async function handleDelete(planId) {
    setError('')
    try {
      await deletePlan(planId)
      setPlans((current) => current.filter((plan) => plan._id !== planId))
    } catch (requestError) {
      setError(requestError.message || 'Unable to delete plan.')
    }
  }

  return (
    <main className="page-shell">
      <section className="hero-panel">
        <div>
          <span className="eyebrow">NEW ESTIMATE</span>
          <h1>Bill of Quantities Workspace</h1>
          <p className="muted-copy">
            Start a new plan by uploading a floor plan image or PDF, or enter rooms manually.
          </p>
        </div>

        <div className="create-plan-box">
          <div className="create-plan-inputs">
            <label className="field">
              <span>Project name</span>
              <input
                placeholder="e.g. Anna Nagar 2BHK Residence"
                value={projectName}
                maxLength={120}
                onChange={(event) => setProjectName(event.target.value)}
              />
            </label>
            <label className="field">
              <span>Location</span>
              <input
                value={location}
                maxLength={80}
                onChange={(event) => setLocation(event.target.value)}
              />
            </label>
          </div>

          <div className="create-plan-actions">
            <button
              className="primary-button"
              type="button"
              disabled={Boolean(creatingMode)}
              onClick={() => handleCreate('upload')}
            >
              <FileUp size={16} />
              <span>{creatingMode === 'upload' ? 'Creating...' : 'Upload plan'}</span>
            </button>
            <button
              className="secondary-button"
              type="button"
              disabled={Boolean(creatingMode)}
              onClick={() => handleCreate('manual')}
            >
              <PenSquare size={16} />
              <span>{creatingMode === 'manual' ? 'Creating...' : 'Manual entry'}</span>
            </button>
          </div>
        </div>
      </section>

      {error && <p className="error-banner" role="alert">{error}</p>}

      <section className="section-block">
        <div className="section-head">
          <h2>Saved plans</h2>
          <span className="muted-copy">{plans.length} plan(s)</span>
        </div>

        {loading ? (
          <p className="muted-copy">Loading plans...</p>
        ) : plans.length === 0 ? (
          <div className="empty-card">
            <p>No plans yet. Enter a project name above to create your first BOQ estimate.</p>
          </div>
        ) : (
          <div className="plans-grid">
            {plans.map((plan, index) => (
              <article
                key={plan._id}
                className="plan-card"
                style={{ animationDelay: `${index * 65}ms` }}
              >
                <div className="plan-card-top">
                  <span className={`status-badge status-${plan.status}`}>{formatStatus(plan.status)}</span>
                  <span className="location-pill">{plan.location}</span>
                </div>
                <h3>{plan.projectName}</h3>
                <div className="plan-card-meta">
                  <span>{plan.rooms?.length || 0} room(s)</span>
                  <span className="mono-value">
                    {plan.totalCost > 0 ? formatInr(plan.totalCost) : 'Not calculated'}
                  </span>
                </div>
                <div className="plan-card-actions">
                  <button
                    className="primary-button small-button"
                    type="button"
                    onClick={() => navigate(routeForJobStatus(plan))}
                  >
                    <FolderOpen size={15} />
                    <span>Open</span>
                  </button>
                  <button
                    className="danger-ghost-button small-button"
                    type="button"
                    onClick={() => handleDelete(plan._id)}
                  >
                    <Trash2 size={15} />
                    <span>Delete</span>
                  </button>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>
    </main>
  )
}
