import { useEffect, useRef, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { calculatePlanBoq } from '../lib/api'

export default function CalculatingScreen() {
  const { id } = useParams()
  const navigate = useNavigate()
  const [error, setError] = useState('')
  const startedRef = useRef(false)

  useEffect(() => {
    if (startedRef.current) return
    startedRef.current = true

    calculatePlanBoq(id)
      .then(() => {
        navigate(`/plans/${id}/results`, { replace: true })
      })
      .catch((requestError) => {
        setError(requestError.message || 'Unable to calculate BOQ.')
      })
  }, [id, navigate])

  return (
    <main className="calculating-page">
      <section className="calculating-card">
        <svg className="blueprint-svg" viewBox="0 0 280 180" fill="none" aria-hidden="true">
          <rect className="bp-line bp-delay-1" x="20" y="20" width="240" height="140" strokeWidth="2" />
          <line className="bp-line bp-delay-2" x1="130" y1="20" x2="130" y2="160" strokeWidth="2" />
          <line className="bp-line bp-delay-3" x1="130" y1="95" x2="260" y2="95" strokeWidth="2" />
          <line className="bp-line bp-delay-4" x1="20" y1="105" x2="130" y2="105" strokeWidth="1.5" />
          <path className="bp-line bp-delay-5" d="M 130 62 A 24 24 0 0 1 154 86" strokeWidth="1.5" />
          <line className="bp-line bp-delay-5" x1="56" y1="20" x2="96" y2="20" strokeWidth="4" />
          <line className="bp-line bp-delay-5" x1="182" y1="160" x2="224" y2="160" strokeWidth="4" />
        </svg>

        <h1>Calculating Bill of Quantities</h1>
        <p className="muted-copy">
          Running deterministic quantity formulas, pricing materials from the rate table, and syncing the Google Sheet.
        </p>

        {error && (
          <div className="calculating-error">
            <p className="error-banner" role="alert">{error}</p>
            <button className="secondary-button" type="button" onClick={() => navigate(`/plans/${id}/constraints`)}>
              Back to constraints
            </button>
          </div>
        )}
      </section>
    </main>
  )
}
