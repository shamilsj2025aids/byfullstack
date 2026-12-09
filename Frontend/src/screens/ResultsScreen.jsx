import {
  AlertTriangle,
  Download,
  ExternalLink,
  PenSquare,
  RefreshCw,
  Send,
} from 'lucide-react'
import { useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import AnimatedNumber from '../components/AnimatedNumber'
import StepHeader from '../components/StepHeader'
import {
  getExportCsvUrl,
  getPlanBoq,
  retrySheetSync,
  sendChatMessage,
} from '../lib/api'
import { formatInr, formatMaterialName, formatRoomType } from '../lib/format'

export default function ResultsScreen() {
  const { id } = useParams()
  const navigate = useNavigate()
  const [boq, setBoq] = useState(null)
  const [loading, setLoading] = useState(true)
  const [syncingSheet, setSyncingSheet] = useState(false)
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

  async function handleRetrySheet() {
    setError('')
    setSyncingSheet(true)
    try {
      const updated = await retrySheetSync(id)
      setBoq(updated)
    } catch (requestError) {
      setError(requestError.message || 'Unable to sync Google Sheet.')
    } finally {
      setSyncingSheet(false)
    }
  }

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
        <p className="error-banner" role="alert">{error || 'BOQ not found.'}</p>
      </main>
    )
  }

  const hasProvisionalRates = (boq.notes || []).some((note) => /provisional|placeholder/i.test(note))

  return (
    <main className="page-shell">
      <StepHeader activeStep="results" projectName={boq.projectName} location={boq.location} />

      {hasProvisionalRates && (
        <div className="provisional-banner" role="status">
          <AlertTriangle size={18} />
          <span>
            Provisional rates banner: this estimate uses PLACEHOLDER rate figures and not official PWD Schedule of Rates. Verify rates before tender or procurement.
          </span>
        </div>
      )}

      {error && <p className="error-banner" role="alert">{error}</p>}

      <section className="summary-strip">
        <div className="summary-total-card">
          <span className="eyebrow">GRAND TOTAL (INR)</span>
          <div className="grand-total-value mono-value">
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
            style={{ animationDelay: '60ms' }}
            href={getExportCsvUrl(id)}
          >
            <Download size={16} />
            <span>Download CSV</span>
          </a>

          {boq.sheetStatus === 'synced' && boq.sheetUrl && (
            <a
              className="secondary-button reveal-item"
              style={{ animationDelay: '130ms' }}
              href={boq.sheetUrl}
              target="_blank"
              rel="noreferrer"
            >
              <ExternalLink size={16} />
              <span>Open in Google Sheets</span>
            </a>
          )}

          {boq.sheetStatus === 'failed' && (
            <button
              className="secondary-button reveal-item"
              style={{ animationDelay: '130ms' }}
              type="button"
              disabled={syncingSheet}
              onClick={handleRetrySheet}
            >
              <RefreshCw size={16} />
              <span>{syncingSheet ? 'Retrying sync...' : 'Retry Google Sheet sync'}</span>
            </button>
          )}

          <button
            className="ghost-button reveal-item"
            style={{ animationDelay: '200ms' }}
            type="button"
            onClick={() => navigate(`/plans/${id}/confirm`)}
          >
            <PenSquare size={15} />
            <span>Edit rooms</span>
          </button>
        </div>
      </section>

      {boq.sheetStatus === 'failed' && boq.sheetError && (
        <p className="warning-inline">Google Sheet sync issue: {boq.sheetError}</p>
      )}

      <section className="results-layout">
        <div className="boq-column">
          {(boq.rooms || []).map((room) => (
            <article key={room.roomId} className="boq-room-card">
              <div className="boq-room-head">
                <div>
                  <h2>{room.roomName}</h2>
                  <p className="muted-copy">
                    {formatRoomType(room.roomType)} · {room.lengthFt} x {room.widthFt} ft ({room.areaSqft} sqft) · Ceiling {room.ceilingHeightFt} ft
                  </p>
                </div>
                <div className="room-subtotal mono-value">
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
                        <td className="mono-value">{line.quantity}</td>
                        <td>{line.unit}</td>
                        <td className="mono-value">{formatInr(line.ratePerUnit)}</td>
                        <td className="mono-value">{formatInr(line.totalCost)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </article>
          ))}

          <section className="notes-card">
            <h3>Estimate notes and assumptions</h3>
            <ul>
              {(boq.notes || []).map((note, index) => (
                <li key={index}>{note}</li>
              ))}
            </ul>
          </section>
        </div>

        <aside className="chat-panel">
          <h3>Adjust estimate</h3>
          <p className="muted-copy">
            Ask to change the budget cap (for example "set budget to 8 lakh") or switch material grades ("use economy tiles"). Room edits will return you to the confirm step.
          </p>

          <div className="chat-messages">
            {chatLog.length === 0 ? (
              <p className="chat-placeholder">No messages yet.</p>
            ) : (
              chatLog.map((entry, index) => (
                <div key={index} className={`chat-bubble chat-${entry.sender}`}>
                  {entry.text}
                </div>
              ))
            )}
          </div>

          <form className="chat-form" onSubmit={handleChatSubmit}>
            <input
              placeholder="e.g. Set budget to 10 lakh and use economy paint"
              value={chatInput}
              maxLength={500}
              onChange={(event) => setChatInput(event.target.value)}
            />
            <button className="primary-button small-button" type="submit" disabled={sendingChat}>
              <Send size={15} />
              <span>{sendingChat ? '...' : 'Send'}</span>
            </button>
          </form>
        </aside>
      </section>
    </main>
  )
}
