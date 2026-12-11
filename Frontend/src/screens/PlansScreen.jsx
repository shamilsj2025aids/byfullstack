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
      <section className="hero-band">
        <span className="eyebrow">Bill of Quantities</span>
        <h1 className="page-title">Project Estimates</h1>
        <p className="muted-copy">
          Start a new estimate by uploading a floor plan or entering room dimensions directly.
        </p>

        <div className="create-row">
          <label className="field grow-field">
            <span>Project name</span>
            <input
              placeholder="e.g. Anna Nagar 2BHK Residence"
              value={projectName}
              maxLength={120}
              onChange={(event) => setProjectName(event.target.value)}
            />
          </label>
          <label className="field location-field">
            <span>Location</span>
            <input
              value={location}
              maxLength={80}
              onChange={(event) => setLocation(event.target.value)}
            />
          </label>
        </div>

        <div className="action-row">
          <button
            className="primary-button"
            type="button"
            disabled={Boolean(creatingMode)}
            onClick={() => handleCreate('upload')}
          >
            {creatingMode === 'upload' ? 'Creating...' : 'Upload floor plan'}
          </button>
          <button
            className="secondary-button"
            type="button"
            disabled={Boolean(creatingMode)}
            onClick={() => handleCreate('manual')}
          >
            {creatingMode === 'manual' ? 'Creating...' : 'Manual room entry'}
          </button>
        </div>
      </section>

      {error && <p className="error-line" role="alert">{error}</p>}

      <section className="section-block">
        <div className="section-head">
          <h2>Saved plans</h2>
          <span className="muted-copy">{plans.length} total</span>
        </div>

        {loading ? (
          <p className="muted-copy">Loading plans...</p>
        ) : plans.length === 0 ? (
          <p className="muted-copy empty-copy">
            No plans yet. Enter a project name above to begin your first estimate.
          </p>
        ) : (
          <div className="plans-list">
            {plans.map((plan, index) => (
              <article
                key={plan._id}
                className="plan-row"
                style={{ animationDelay: `${index * 60}ms` }}
              >
                <div className="plan-row-main">
                  <h3>{plan.projectName}</h3>
                  <p className="plan-row-meta">
                    <span>{plan.location}</span>
                    <span>{plan.rooms?.length || 0} room(s)</span>
                    <span className={`status-text status-${plan.status}`}>{formatStatus(plan.status)}</span>
                  </p>
                </div>

                <div className="plan-row-right">
                  <span className="amount-text">
                    {plan.totalCost > 0 ? formatInr(plan.totalCost) : 'Not calculated'}
                  </span>
                  <div className="row-links">
                    <button
                      className="text-button accent-text"
                      type="button"
                      onClick={() => navigate(routeForJobStatus(plan))}
                    >
                      Open
                    </button>
                    <button
                      className="text-button danger-text"
                      type="button"
                      onClick={() => handleDelete(plan._id)}
                    >
                      Delete
                    </button>
                  </div>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>
    </main>
  )
}
