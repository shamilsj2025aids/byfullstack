import { CheckCircle2, Plus, Trash2 } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import StepHeader from '../components/StepHeader'
import { confirmPlanRooms, getPlan } from '../lib/api'
import { roomTypeOptions } from '../lib/format'

export default function ConfirmScreen() {
  const { id } = useParams()
  const navigate = useNavigate()
  const [plan, setPlan] = useState(null)
  const [rooms, setRooms] = useState([])
  const [loading, setLoading] = useState(true)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    let active = true
    getPlan(id)
      .then((data) => {
        if (!active) return
        setPlan(data)
        setRooms((data.rooms || []).map((room) => ({
          ...room,
          lengthFt: String(room.lengthFt),
          widthFt: String(room.widthFt),
          ceilingHeightFt: String(room.ceilingHeightFt),
          wallThicknessFt: String(room.wallThicknessFt),
          doorCount: String(room.doorCount),
          windowCount: String(room.windowCount),
          exceptionText: room.exceptionText || '',
        })))
      })
      .catch((requestError) => {
        if (active) setError(requestError.message || 'Unable to load rooms.')
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [id])

  function updateRoom(index, field, value) {
    setRooms((current) => current.map((room, idx) => {
      if (idx !== index) return room
      const next = { ...room, [field]: value }
      if (field === 'ceilingHeightFt') next.ceilingHeightIsDefault = false
      if (field === 'wallThicknessFt') next.wallThicknessIsDefault = false
      return next
    }))
  }

  function addRoom() {
    setRooms((current) => [
      ...current,
      {
        roomId: `new-${Date.now()}-${current.length}`,
        roomName: '',
        roomNameRaw: '',
        roomType: 'other',
        lengthFt: '',
        widthFt: '',
        ceilingHeightFt: '10',
        wallThicknessFt: '0.75',
        ceilingHeightIsDefault: true,
        wallThicknessIsDefault: true,
        floorType: 'vitrified_tile',
        doorCount: '1',
        windowCount: '1',
        source: 'manual',
        exceptionText: '',
      },
    ])
  }

  function removeRoom(index) {
    setRooms((current) => (current.length > 1 ? current.filter((_, idx) => idx !== index) : current))
  }

  async function handleConfirm(event) {
    event.preventDefault()
    setError('')
    setSubmitting(true)
    try {
      const payload = rooms.map((room) => ({
        roomId: room.roomId,
        roomName: room.roomName,
        roomNameRaw: room.roomNameRaw || room.roomName,
        roomType: room.roomType,
        lengthFt: Number(room.lengthFt),
        widthFt: Number(room.widthFt),
        ceilingHeightFt: Number(room.ceilingHeightFt),
        wallThicknessFt: Number(room.wallThicknessFt),
        ceilingHeightIsDefault: Boolean(room.ceilingHeightIsDefault),
        wallThicknessIsDefault: Boolean(room.wallThicknessIsDefault),
        floorType: room.floorType,
        doorCount: Number(room.doorCount),
        windowCount: Number(room.windowCount),
        source: room.source,
        exceptionText: room.exceptionText,
      }))
      await confirmPlanRooms(id, payload)
      navigate(`/plans/${id}/constraints`)
    } catch (requestError) {
      setError(requestError.message || 'Unable to confirm rooms.')
    } finally {
      setSubmitting(false)
    }
  }

  if (loading) {
    return <main className="page-shell"><p className="muted-copy">Loading rooms...</p></main>
  }

  return (
    <main className="page-shell">
      <StepHeader activeStep="confirm" projectName={plan?.projectName} location={plan?.location} />

      <div className="info-banner">
        Review every room before calculation. Any ceiling height or wall thickness marked as default came from standard assumptions and should be verified against your drawings.
      </div>

      {error && <p className="error-banner" role="alert">{error}</p>}

      <form className="stack-list" onSubmit={handleConfirm}>
        {rooms.map((room, index) => (
          <section key={room.roomId || index} className="room-card slide-in-card">
            <div className="room-card-head">
              <div className="room-head-meta">
                <h3>{room.roomName || `Room ${index + 1}`}</h3>
                <span className="source-pill">{room.source === 'vision' ? 'Detected from plan' : 'Manual'}</span>
              </div>
              {rooms.length > 1 && (
                <button
                  className="danger-ghost-button small-button"
                  type="button"
                  onClick={() => removeRoom(index)}
                >
                  <Trash2 size={14} />
                  <span>Remove</span>
                </button>
              )}
            </div>

            <div className="room-grid">
              <label className="field">
                <span>Room name</span>
                <input
                  required
                  value={room.roomName}
                  onChange={(event) => updateRoom(index, 'roomName', event.target.value)}
                />
              </label>
              <label className="field">
                <span>Room type</span>
                <select
                  value={room.roomType}
                  onChange={(event) => updateRoom(index, 'roomType', event.target.value)}
                >
                  {roomTypeOptions.map((option) => (
                    <option key={option.value} value={option.value}>{option.label}</option>
                  ))}
                </select>
              </label>
              <label className="field">
                <span>Length (ft)</span>
                <input
                  type="number"
                  step="0.01"
                  min="0.1"
                  required
                  value={room.lengthFt}
                  onChange={(event) => updateRoom(index, 'lengthFt', event.target.value)}
                />
              </label>
              <label className="field">
                <span>Width (ft)</span>
                <input
                  type="number"
                  step="0.01"
                  min="0.1"
                  required
                  value={room.widthFt}
                  onChange={(event) => updateRoom(index, 'widthFt', event.target.value)}
                />
              </label>
              <label className="field">
                <span className="label-with-tag">
                  Ceiling height (ft)
                  {room.ceilingHeightIsDefault && <em className="default-tag">default, please verify</em>}
                </span>
                <input
                  type="number"
                  step="0.1"
                  min="1"
                  required
                  value={room.ceilingHeightFt}
                  onChange={(event) => updateRoom(index, 'ceilingHeightFt', event.target.value)}
                />
              </label>
              <label className="field">
                <span className="label-with-tag">
                  Wall thickness (ft)
                  {room.wallThicknessIsDefault && <em className="default-tag">default, please verify</em>}
                </span>
                <input
                  type="number"
                  step="0.05"
                  min="0.1"
                  required
                  value={room.wallThicknessFt}
                  onChange={(event) => updateRoom(index, 'wallThicknessFt', event.target.value)}
                />
              </label>
              <label className="field">
                <span>Floor type</span>
                <input
                  value={room.floorType}
                  onChange={(event) => updateRoom(index, 'floorType', event.target.value)}
                />
              </label>
              <label className="field">
                <span>Doors</span>
                <input
                  type="number"
                  min="0"
                  step="1"
                  required
                  value={room.doorCount}
                  onChange={(event) => updateRoom(index, 'doorCount', event.target.value)}
                />
              </label>
              <label className="field">
                <span>Windows</span>
                <input
                  type="number"
                  min="0"
                  step="1"
                  required
                  value={room.windowCount}
                  onChange={(event) => updateRoom(index, 'windowCount', event.target.value)}
                />
              </label>
            </div>

            <label className="field">
              <span>Exception note (optional)</span>
              <input
                placeholder="e.g. no plaster here, or extra 20% tiles for cutting"
                maxLength={300}
                value={room.exceptionText}
                onChange={(event) => updateRoom(index, 'exceptionText', event.target.value)}
              />
            </label>
          </section>
        ))}

        <div className="form-footer spread">
          <button className="secondary-button" type="button" onClick={addRoom}>
            <Plus size={16} />
            <span>Add room</span>
          </button>
          <button className="primary-button" type="submit" disabled={submitting}>
            <CheckCircle2 size={16} />
            <span>{submitting ? 'Confirming...' : 'Confirm rooms'}</span>
          </button>
        </div>
      </form>
    </main>
  )
}
