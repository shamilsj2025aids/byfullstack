import { AlertTriangle, Calculator } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import StepHeader from '../components/StepHeader'
import { getPlan, savePlanConstraints } from '../lib/api'
import { formatInr, gradeOptions, materialOptions } from '../lib/format'

const sliderMax = 5000000

export default function ConstraintsScreen() {
  const { id } = useParams()
  const navigate = useNavigate()
  const [plan, setPlan] = useState(null)
  const [budgetCap, setBudgetCap] = useState('')
  const [grades, setGrades] = useState(() => Object.fromEntries(
    materialOptions.map((item) => [item.value, 'standard']),
  ))
  const [warnings, setWarnings] = useState([])
  const [minimumCost, setMinimumCost] = useState(null)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [savedOnce, setSavedOnce] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    let active = true
    getPlan(id)
      .then((data) => {
        if (!active) return
        setPlan(data)
        if (data.budgetCap !== null && data.budgetCap !== undefined) {
          setBudgetCap(String(data.budgetCap))
        }
        const nextGrades = Object.fromEntries(
          materialOptions.map((item) => [item.value, 'standard']),
        )
        for (const item of data.materialOverrides || []) {
          nextGrades[item.materialName] = item.grade
        }
        setGrades(nextGrades)
        if (data.status === 'constraints_set' || data.status === 'calculated' || data.status === 'exported') {
          setSavedOnce(true)
        }
      })
      .catch((requestError) => {
        if (active) setError(requestError.message || 'Unable to load plan.')
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [id])

  async function saveConstraints(proceedToCalculate) {
    setError('')
    setSaving(true)
    try {
      const materialOverrides = Object.entries(grades)
        .filter(([, grade]) => grade !== 'standard')
        .map(([materialName, grade]) => ({ materialName, grade }))
      const payload = {
        budgetCap: budgetCap === '' ? null : Number(budgetCap),
        materialOverrides,
      }
      const result = await savePlanConstraints(id, payload)
      setWarnings(result.warnings || [])
      setMinimumCost(result.minimumCost)
      setSavedOnce(true)

      if (proceedToCalculate) {
        navigate(`/plans/${id}/calculating`)
      }
    } catch (requestError) {
      setError(requestError.message || 'Unable to save constraints.')
    } finally {
      setSaving(false)
    }
  }

  const sliderNumeric = Math.min(sliderMax, Math.max(0, Number(budgetCap) || 0))
  const sliderPercent = Math.round((sliderNumeric / sliderMax) * 100)

  if (loading) {
    return <main className="page-shell"><p className="muted-copy">Loading constraints...</p></main>
  }

  return (
    <main className="page-shell">
      <StepHeader activeStep="constraints" projectName={plan?.projectName} location={plan?.location} />

      {error && <p className="error-banner" role="alert">{error}</p>}

      {warnings.length > 0 && (
        <section className="warning-panel" role="status">
          <div className="warning-head">
            <AlertTriangle size={18} />
            <strong>Backend validation warnings</strong>
          </div>
          <ul>
            {warnings.map((warning, index) => (
              <li key={index}>{warning}</li>
            ))}
          </ul>
        </section>
      )}

      <section className="panel-card">
        <h2>Budget cap and material grades</h2>
        <p className="muted-copy">
          Leave the budget cap blank if you want an unconstrained estimate, or set an INR cap to check against the cheapest available rates.
        </p>

        <div className="budget-block">
          <label className="field">
            <span>Budget cap (INR, optional)</span>
            <input
              type="number"
              min="0"
              step="10000"
              placeholder="e.g. 1200000"
              value={budgetCap}
              onChange={(event) => setBudgetCap(event.target.value)}
            />
          </label>
          <input
            className="budget-slider"
            type="range"
            min="0"
            max={sliderMax}
            step="25000"
            value={sliderNumeric}
            style={{ '--slider-fill': `${sliderPercent}%` }}
            onChange={(event) => setBudgetCap(event.target.value === '0' ? '' : event.target.value)}
          />
          <div className="slider-scale">
            <span>No cap</span>
            <span>{budgetCap ? formatInr(budgetCap) : 'Unconstrained'}</span>
            <span>INR 50L</span>
          </div>
          {minimumCost !== null && (
            <p className="muted-copy">
              Minimum possible cost across confirmed rooms (cheapest grades): <strong className="mono-value">{formatInr(minimumCost)}</strong>
            </p>
          )}
        </div>

        <div className="grade-grid">
          {materialOptions.map((material) => (
            <label key={material.value} className="grade-row">
              <span>{material.label}</span>
              <select
                value={grades[material.value] || 'standard'}
                onChange={(event) => setGrades((current) => ({ ...current, [material.value]: event.target.value }))}
              >
                {gradeOptions.map((grade) => (
                  <option key={grade.value} value={grade.value}>{grade.label}</option>
                ))}
              </select>
            </label>
          ))}
        </div>

        <div className="form-footer spread">
          <button
            className="secondary-button"
            type="button"
            disabled={saving}
            onClick={() => saveConstraints(false)}
          >
            {saving ? 'Checking...' : 'Check constraints'}
          </button>
          <button
            className="primary-button"
            type="button"
            disabled={saving}
            onClick={() => saveConstraints(true)}
          >
            <Calculator size={16} />
            <span>{saving ? 'Preparing...' : savedOnce ? 'Calculate BOQ' : 'Save and calculate BOQ'}</span>
          </button>
        </div>
      </section>
    </main>
  )
}
