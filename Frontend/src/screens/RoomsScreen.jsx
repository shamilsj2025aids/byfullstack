import { FileUp, Plus, Trash2 } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useNavigate, useParams, useSearchParams } from 'react-router-dom'
import StepHeader from '../components/StepHeader'
import { getPlan, saveManualRooms, uploadPlanFile } from '../lib/api'

function createBlankRoom(index) {
  return {
    localKey: `${Date.now()}-${index}`,
    roomName: '',
    lengthFt: '',
    widthFt: '',
    ceilingHeightFt: '10',
    wallThicknessFt: '0.75',
    floorType: 'vitrified_tile',
    doorCount: '1',
    windowCount: '1',
    exceptionText: '',
  }
}

export default function RoomsScreen() {
  const { id } = useParams()
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const initialMode = searchParams.get('mode') === 'manual' ? 'manual' : 'upload'

  const [plan, setPlan] = useState(null)
  const [mode, setMode] = useState(initialMode)
  const [selectedFile, setSelectedFile] = useState(null)
  const [rooms, setRooms] = useState([createBlankRoom(0)])
  const [loading, setLoading] = useState(true)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    let active = true
    getPlan(id)
      .then((data) => {
        if (!active) return
        setPlan(data)
        if (data.rooms && data.rooms.length > 0) {
          setRooms(data.rooms.map((room, index) => ({
            localKey: room.roomId || String(index),
            roomName: room.roomName,
            lengthFt: String(room.lengthFt),
            widthFt: String(room.widthFt),
            ceilingHeightFt: String(room.ceilingHeightFt),
            wallThicknessFt: String(room.wallThicknessFt),
            floorType: room.floorType || 'vitrified_tile',
            doorCount: String(room.doorCount),
            windowCount: String(room.windowCount),
            exceptionText: room.exceptionText || '',
          })))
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

  function updateRoom(index, field, value) {
    setRooms((current) => current.map((room, idx) => (
      idx === index ? { ...room, [field]: value } : room
    )))
  }

  function addRoom() {
    setRooms((current) => [...current, createBlankRoom(current.length)])
  }

  function removeRoom(index) {
    setRooms((current) => (current.length > 1 ? current.filter((_, idx) => idx !== index) : current))
  }

  async function handleUploadSubmit(event) {
    event.preventDefault()
    if (!selectedFile) {
      setError('Select a PNG, JPEG, WEBP, or PDF floor plan first.')
      return
    }
    setError('')
    setSubmitting(true)
    try {
      await uploadPlanFile(id, selectedFile)
      navigate(`/plans/${id}/confirm`)
    } catch (requestError) {
      setError(requestError.message || 'Unable to detect rooms from this floor plan.')
    } finally {
      setSubmitting(false)
    }
  }

  async function handleManualSubmit(event) {
    event.preventDefault()
    setError('')
    setSubmitting(true)
    try {
      const payload = rooms.map((room) => ({
        roomName: room.roomName,
        lengthFt: Number(room.lengthFt),
        widthFt: Number(room.widthFt),
        ceilingHeightFt: room.ceilingHeightFt === '' ? undefined : Number(room.ceilingHeightFt),
        wallThicknessFt: room.wallThicknessFt === '' ? undefined : Number(room.wallThicknessFt),
        floorType: room.floorType,
        doorCount: room.doorCount === '' ? 0 : Number(room.doorCount),
        windowCount: room.windowCount === '' ? 0 : Number(room.windowCount),
        exceptionText: room.exceptionText,
      }))
      await saveManualRooms(id, payload)
      navigate(`/plans/${id}/confirm`)
    } catch (requestError) {
      setError(requestError.message || 'Unable to save rooms.')
    } finally {
      setSubmitting(false)
    }
  }

  if (loading) {
    return <main className="page-shell"><p className="muted-copy">Loading plan...</p></main>
  }

  return (
    <main className="page-shell">
      <StepHeader activeStep="rooms" projectName={plan?.projectName} location={plan?.location} />

      <div className="mode-tabs">
        <button
          className={`tab-button ${mode === 'upload' ? 'is-active' : ''}`}
          type="button"
          onClick={() => {
            setMode('upload')
            setError('')
          }}
        >
          Upload floor plan
        </button>
        <button
          className={`tab-button ${mode === 'manual' ? 'is-active' : ''}`}
          type="button"
          onClick={() => {
            setMode('manual')
            setError('')
          }}
        >
          Manual room entry
        </button>
      </div>

      {error && <p className="error-banner" role="alert">{error}</p>}

      {mode === 'upload' ? (
        <form className="panel-card" onSubmit={handleUploadSubmit}>
          <h2>Upload floor plan image or PDF</h2>
          <p className="muted-copy">
            The file is held in memory only for room detection and immediately discarded. Maximum 5 MB (PNG, JPEG, WEBP, or PDF).
          </p>

          <label className="dropzone">
            <FileUp size={28} />
            <strong>{selectedFile ? selectedFile.name : 'Choose a floor plan file'}</strong>
            <span className="muted-copy">
              {selectedFile
                ? `${Math.max(1, Math.round(selectedFile.size / 1024))} KB selected`
                : 'Click to browse PNG, JPEG, WEBP, or PDF'}
            </span>
            <input
              type="file"
              accept="image/png,image/jpeg,image/webp,application/pdf"
              onChange={(event) => setSelectedFile(event.target.files?.[0] || null)}
            />
          </label>

          <div className="form-footer">
            <button className="primary-button" type="submit" disabled={submitting}>
              {submitting ? 'Detecting rooms...' : 'Detect rooms'}
            </button>
          </div>
        </form>
      ) : (
        <form className="stack-list" onSubmit={handleManualSubmit}>
          {rooms.map((room, index) => (
            <section key={room.localKey} className="room-card slide-in-card">
              <div className="room-card-head">
                <h3>Room {index + 1}</h3>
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
                    placeholder="e.g. Master Bedroom"
                    value={room.roomName}
                    onChange={(event) => updateRoom(index, 'roomName', event.target.value)}
                  />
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
                  <span>Ceiling height (ft)</span>
                  <input
                    type="number"
                    step="0.1"
                    min="1"
                    value={room.ceilingHeightFt}
                    onChange={(event) => updateRoom(index, 'ceilingHeightFt', event.target.value)}
                  />
                </label>
                <label className="field">
                  <span>Wall thickness (ft)</span>
                  <input
                    type="number"
                    step="0.05"
                    min="0.1"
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
                    value={room.windowCount}
                    onChange={(event) => updateRoom(index, 'windowCount', event.target.value)}
                  />
                </label>
              </div>

              <label className="field">
                <span>Optional exception note</span>
                <input
                  placeholder="e.g. no plaster here, or extra 15% tiles for cutting"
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
              {submitting ? 'Saving rooms...' : 'Continue to confirm'}
            </button>
          </div>
        </form>
      )}
    </main>
  )
}
