import { useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import AnimatedNumber from '../components/AnimatedNumber'
import StepHeader from '../components/StepHeader'
import {
  getExportCsvUrl,
  getExportExcelUrl,
  getExportPdfUrl,
  getPlanBoq,
  sendChatMessage,
} from '../lib/api'
import { formatInr, formatMaterialName, formatRoomType } from '../lib/format'

export default function ResultsScreen() {
  const { id } = useParams()
  const navigate = useNavigate()
  const [boq, setBoq] = useState(null)
  const [loading, setLoading] = useState(true)
  const [chatInput, setChatInput] = useState('')
  const [chatLog, setChatLog] = useState([])
  const [sendingChat, setSendingChat] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    let active = true
    getPlanBoq(id)
      .then((data) => {
        if (active) setBoq(data)
      })
      .catch((requestError) => {
        if (active) setError(requestError.message || 'Unable to load BOQ results.')
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [id])

  async function handleChatSubmit(event) {
    event.preventDefault()
    const message = chatInput.trim()
    if (!message) return
    setError('')
    setSendingChat(true)
    setChatLog((current) => [...current, { sender: 'user', text: message }])
    setChatInput('')

    try {
      const result = await sendChatMessage(id, message)
      setChatLog((current) => [...current, { sender: 'assistant', text: result.reply }])
      if (result.boq) setBoq(result.boq)
      if (result.newCalculationRequired) {
        navigate(`/plans/${id}/confirm`)
      }
    } catch (requestError) {
      setError(requestError.message || 'Unable to process chat request.')
    } finally {
      setSendingChat(false)
    }
  }

  if (loading) {
    return <main className="page-shell"><p className="muted-copy">Loading BOQ...</p></main>
  }

  if (!boq) {
    return (
      <main className="page-shell">
        <p className="error-line" role="alert">{error || 'BOQ not found.'}</p>
      </main>
    )
  }

  const hasProvisionalRates = (boq.notes || []).some((note) => /provisional|placeholder/i.test(note))

  return (
    <main className="page-shell">
      <StepHeader activeStep="results" projectName={boq.projectName} location={boq.location} />

      {hasProvisionalRates && (
        <p className="warning-block" role="status">
          Provisional rates notice: verify unit rates against signed PWD Schedule of Rates before tender or procurement.
        </p>
      )}

      {error && <p className="error-line" role="alert">{error}</p>}

      <section className="summary-band">
        <div>
          <span className="eyebrow">Grand total (INR)</span>
          <div className="grand-total-value">
            <AnimatedNumber value={boq.totalCost} formatter={formatInr} />
          </div>
          <p className="muted-copy">
            {boq.budgetCap !== null && boq.budgetCap !== undefined
              ? `Budget cap: ${formatInr(boq.budgetCap)}`
              : 'No budget cap set'}
          </p>
        </div>

        <div className="export-actions">
          <a
            className="primary-button reveal-item"
            style={{ animationDelay: '50ms' }}
            href={getExportPdfUrl(id)}
          >
            <span className="material-symbols-outlined ms-icon" aria-hidden="true">download</span>
            <span>PDF</span>
          </a>
          <a
            className="secondary-button reveal-item"
            style={{ animationDelay: '110ms' }}
            href={getExportExcelUrl(id)}
          >
            <span className="material-symbols-outlined ms-icon" aria-hidden="true">download</span>
            <span>Excel</span>
          </a>
          <a
            className="secondary-button reveal-item"
            style={{ animationDelay: '170ms' }}
            href={getExportCsvUrl(id)}
          >
            <span className="material-symbols-outlined ms-icon" aria-hidden="true">download</span>
            <span>CSV</span>
          </a>
          <button
            className="text-button accent-text reveal-item"
            style={{ animationDelay: '230ms' }}
            type="button"
            onClick={() => navigate(`/plans/${id}/confirm`)}
          >
            Edit rooms
          </button>
        </div>
      </section>

      <section className="results-layout">
        <div className="boq-column">
          {(boq.rooms || []).map((room) => (
            <article key={room.roomId} className="boq-room-section">
              <div className="boq-room-head">
                <div>
                  <h2>{room.roomName}</h2>
                  <p className="muted-copy">
                    {formatRoomType(room.roomType)} · {room.lengthFt} x {room.widthFt} ft ({room.areaSqft} sqft) · Ceiling {room.ceilingHeightFt} ft
                  </p>
                </div>
                <div className="room-subtotal">
                  <AnimatedNumber value={room.roomTotalCost} formatter={formatInr} />
                </div>
              </div>

              {room.exceptionNote && (
                <p className="exception-note">{room.exceptionNote}</p>
              )}

              <div className="table-wrap">
                <table className="boq-table">
                  <thead>
                    <tr>
                      <th>Material</th>
                      <th>Grade</th>
                      <th>Qty</th>
                      <th>Unit</th>
                      <th>Rate</th>
                      <th>Cost</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(room.materials || []).map((line) => (
                      <tr key={line.materialName}>
                        <td>{formatMaterialName(line.materialName)}</td>
                        <td className="capitalize">{line.grade}</td>
                        <td className="amount-text">{line.quantity}</td>
                        <td>{line.unit}</td>
                        <td className="amount-text">{formatInr(line.ratePerUnit)}</td>
                        <td className="amount-text">{formatInr(line.totalCost)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </article>
          ))}

          <section className="notes-section">
            <h3>Estimate notes and assumptions</h3>
            <ul>
              {(boq.notes || []).map((note, index) => (
                <li key={index}>{note}</li>
              ))}
            </ul>
          </section>
        </div>

        <aside className="chat-rail">
          <h3>Adjust estimate</h3>
          <p className="muted-copy">
            Ask to change the budget cap (for example &quot;set budget to 8 lakh&quot;) or switch material grades (&quot;use economy tiles&quot;). Room edits return you to the confirm step.
          </p>

          <div className="chat-messages">
            {chatLog.length === 0 ? (
              <p className="chat-placeholder">No messages yet.</p>
            ) : (
              chatLog.map((entry, index) => (
                <div key={index} className={`chat-line chat-${entry.sender}`}>
                  <span className="chat-role">{entry.sender === 'user' ? 'You' : 'Estimator'}</span>
                  <p>{entry.text}</p>
                </div>
              ))
            )}
          </div>

          <form className="chat-form" onSubmit={handleChatSubmit}>
            <input
              placeholder="Set budget to 10 lakh..."
              value={chatInput}
              maxLength={500}
              onChange={(event) => setChatInput(event.target.value)}
            />
            <button className="primary-button" type="submit" disabled={sendingChat}>
              {sendingChat ? '...' : 'Send'}
            </button>
          </form>
        </aside>
      </section>
    </main>
  )
}
