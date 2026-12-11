import { Link } from 'react-router-dom'

const steps = [
  { key: 'rooms', label: '01 Rooms' },
  { key: 'confirm', label: '02 Confirm' },
  { key: 'constraints', label: '03 Constraints' },
  { key: 'results', label: '04 Estimate' },
]

export default function StepHeader({ activeStep, projectName, location }) {
  const activeIndex = steps.findIndex((step) => step.key === activeStep)

  return (
    <div className="step-header">
      <div className="step-title-row">
        <Link className="back-link" to="/">
          <span className="material-symbols-outlined ms-icon" aria-hidden="true">arrow_back</span>
          <span>All plans</span>
        </Link>
        {location && <span className="location-label">{location}</span>}
      </div>

      {projectName && <h1 className="page-title">{projectName}</h1>}

      <ol className="step-list">
        {steps.map((step, index) => (
          <li
            key={step.key}
            className={`step-item ${index === activeIndex ? 'is-active' : ''} ${index < activeIndex ? 'is-done' : ''}`}
          >
            {step.label}
          </li>
        ))}
      </ol>
    </div>
  )
}
