import { ArrowLeft } from 'lucide-react'
import { Link } from 'react-router-dom'

const steps = [
  { key: 'rooms', label: '1. Rooms' },
  { key: 'confirm', label: '2. Confirm' },
  { key: 'constraints', label: '3. Constraints' },
  { key: 'results', label: '4. BOQ Results' },
]

export default function StepHeader({ activeStep, projectName, location }) {
  const activeIndex = steps.findIndex((step) => step.key === activeStep)

  return (
    <div className="step-header">
      <div className="step-title-row">
        <Link className="back-link" to="/">
          <ArrowLeft size={15} />
          <span>All plans</span>
        </Link>
        {projectName && (
          <div className="step-project-meta">
            <h1>{projectName}</h1>
            {location && <span className="location-pill">{location}</span>}
          </div>
        )}
      </div>
      <ol className="step-list">
        {steps.map((step, index) => (
          <li
            key={step.key}
            className={`step-pill ${index === activeIndex ? 'is-active' : ''} ${index < activeIndex ? 'is-done' : ''}`}
          >
            {step.label}
          </li>
        ))}
      </ol>
    </div>
  )
}
