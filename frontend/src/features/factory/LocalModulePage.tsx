import { useMemo, useState, type FormEvent, type CSSProperties } from 'react'
import { FACTORY_MACHINES, FACTORY_ROOMS, type MachineStatus } from './factoryData'
import {
  activeIncidents,
  injectFault,
  machineStatus,
  setSimulationRunning,
  techniciansFor,
  transitionIncident,
  type FactoryIncident,
  type FactoryState,
  type IncidentStatus,
} from './factoryState'

const STATUS_COLORS: Record<MachineStatus, string> = {
  Operational: '#a4b8b8',
  Warning: '#b7a487',
  Critical: '#b7868a',
  Offline: '#75838a',
  Paused: '#8fa2b2',
}

const MODULES: Record<string, { title: string; description: string; code: string }> = {
  '/app/machines': {
    title: 'Machines',
    description: 'Browse and inspect the simulated stations across all four production rooms.',
    code: 'FLEET / 12 STATIONS',
  },
  '/app/incidents': {
    title: 'Incidents',
    description: 'Review simulated machine conditions and their affected production areas.',
    code: 'LIVE / SIMULATED',
  },
  '/app/control-room': {
    title: 'Factory Control Room',
    description: 'Central operations, live machine analytics, alerts, and technician coordination.',
    code: 'CENTRAL OPERATIONS',
  },
  '/app/review': {
    title: 'Review queue',
    description: 'Human review for low-confidence recommendations before action is recorded.',
    code: 'HUMAN OVERSIGHT',
  },
  '/app/assistant': {
    title: 'AI Assistant',
    description: 'Ask about machine state and production rooms in this local factory simulation.',
    code: 'LOCAL DEMONSTRATION',
  },
  '/app/analytics': {
    title: 'Analytics',
    description: 'Compare simulated production output and machine health by production line.',
    code: 'SHIFT SUMMARY',
  },
  '/app/results': {
    title: 'Results',
    description: 'Computer-vision inspection outcomes recorded for this factory session.',
    code: 'INSPECTION RECORDS',
  },
}

function PageHeader({ path }: { path: string }) {
  const module = MODULES[path]
  return (
    <div className="module-heading">
      <div>
        <div className="eyebrow">GENTWIN VISION / {module.code}</div>
        <h1>{module.title}</h1>
        <p>{module.description}</p>
      </div>
      <a className="back-to-floor" href="/app/overview">Return to factory floor</a>
    </div>
  )
}

function MachineTable({ search, tick, factoryState }: { search: string; tick: number; factoryState: FactoryState }) {
  const [statusFilter, setStatusFilter] = useState('All statuses')
  const machines = useMemo(() => {
    const query = search.trim().toLowerCase()
    return FACTORY_MACHINES.filter((machine) => {
      const room = FACTORY_ROOMS.find((item) => item.id === machine.roomId)
      const matchesQuery = !query || `${machine.id} ${machine.name} ${machine.line} ${room?.name ?? ''}`.toLowerCase().includes(query)
      const matchesStatus = statusFilter === 'All statuses' || machineStatus(machine, factoryState) === statusFilter
      return matchesQuery && matchesStatus
    })
  }, [search, statusFilter, factoryState])

  return (
    <>
      <div className="module-toolbar">
        <span>{machines.length} of {FACTORY_MACHINES.length} stations</span>
        <select value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)} aria-label="Filter machines by status">
          {['All statuses', 'Operational', 'Warning', 'Critical', 'Offline', 'Paused'].map((status) => <option key={status}>{status}</option>)}
        </select>
      </div>
      <div className="module-table-wrap">
        <table className="module-table">
          <thead><tr><th>Machine</th><th>Room</th><th>Line</th><th>Status</th><th>Latency</th><th>Health</th><th>Production</th><th /></tr></thead>
          <tbody>
            {machines.map((machine) => {
              const room = FACTORY_ROOMS.find((item) => item.id === machine.roomId)
              const status = machineStatus(machine, factoryState)
              const incident = factoryState.incidents.find((item) => item.machineId === machine.id)
              const telemetry = factoryState.telemetry[machine.id]
              return (
                <tr key={machine.id}>
                  <td><b>{machine.name}</b><small>{machine.id}</small></td>
                  <td>{room?.number} / {room?.name}</td>
                  <td className="mono">{machine.line}</td>
                  <td><StatusPill status={status} /></td>
                  <td className="mono">{(incident && incident.status !== 'Recovered' && incident.status !== 'Closed' ? incident.latency : telemetry.latency).toFixed(2)} / {telemetry.threshold.toFixed(2)} ms</td>
                  <td>{machine.health}%</td>
                  <td>{(machine.output + (['Operational', 'Warning'].includes(status) ? tick * 2 : 0)).toLocaleString()}</td>
                  <td><a className="table-action" href={`/app/overview?machine=${encodeURIComponent(machine.id)}`}>View</a></td>
                </tr>
              )
            })}
          </tbody>
        </table>
        {machines.length === 0 && <div className="module-empty">No machines match this search and status filter.</div>}
      </div>
    </>
  )
}

function IncidentList({
  factoryState,
  onOpenAssignment,
}: {
  factoryState: FactoryState
  onOpenAssignment: (incidentId: string) => void
}) {
  const incidents = factoryState.incidents
  const active = activeIncidents(factoryState)
  return (
    <>
      <div className="module-stats">
        <ModuleStat label="OPEN INCIDENTS" value={active.length} detail="Current simulated alerts and tasks" />
        <ModuleStat label="CRITICAL" value={active.filter((incident) => incident.severity === 'Critical').length} detail="Human verification required" />
        <ModuleStat label="INCIDENT HISTORY" value={incidents.length} detail="Includes recovered and closed events" />
      </div>
      <div className="incident-list">
        {incidents.map((incident) => {
          const machine = FACTORY_MACHINES.find((item) => item.id === incident.machineId)
          const room = FACTORY_ROOMS.find((item) => item.id === machine?.roomId)
          if (!machine) return null
          return (
            <IncidentCard
              key={incident.id}
              incident={incident}
              machine={machine}
              roomName={room?.name ?? ''}
              roomNumber={room?.number ?? '--'}
              onOpenAssignment={onOpenAssignment}
            />
          )
        })}
        {!incidents.length && <div className="module-empty">No incidents have been generated. Use the Control Room to generate a simulated latency event.</div>}
      </div>
      <p className="module-disclaimer">Incidents are created from simulated latency events and remain in this history after recovery. No physical machine or production line is connected.</p>
    </>
  )
}

function IncidentCard({
  incident,
  machine,
  roomName,
  roomNumber,
  onOpenAssignment,
}: {
  incident: FactoryIncident
  machine: typeof FACTORY_MACHINES[number]
  roomName: string
  roomNumber: string
  onOpenAssignment: (incidentId: string) => void
}) {
  const [repairNotes, setRepairNotes] = useState(incident.repairNotes)
  const [error, setError] = useState('')
  const technician = techniciansFor().find((item) => item.id === incident.technicianId)
  const active = incident.status !== 'Recovered' && incident.status !== 'Closed'

  const moveTo = (status: IncidentStatus, notes?: string) => {
    try {
      transitionIncident(incident.id, status, notes)
      setError('')
    } catch (transitionError) {
      setError(transitionError instanceof Error ? transitionError.message : 'Incident update failed.')
    }
  }

  const action = incident.status === 'Technician Assigned'
    ? { label: 'Technician arrived · start inspection', status: 'Under Inspection' as const }
    : incident.status === 'Under Inspection'
      ? { label: 'Begin simulated repair', status: 'Repair in Progress' as const }
      : incident.status === 'Repair in Progress'
        ? { label: 'Mark fixed · request verification', status: 'Awaiting Recovery Verification' as const }
        : incident.status === 'Awaiting Recovery Verification'
          ? { label: 'Verify recovery', status: 'Recovered' as const }
          : incident.severity === 'Warning' && incident.status === 'Detected'
            ? { label: 'Close warning', status: 'Closed' as const }
            : incident.status === 'Recovered'
              ? { label: 'Close incident', status: 'Closed' as const }
              : null

  return (
    <article className={`incident-card incident-card-${incident.severity.toLowerCase()}`} key={incident.id}>
      <div className="incident-severity"><StatusPill status={incident.severity === 'Critical' ? 'Critical' : 'Warning'} /><small>{incident.id}</small></div>
      <div className="incident-description">
        <h2>{incident.severity} · {machine.name} <span>{incident.status}</span></h2>
        <p>{machine.id} / {machine.line} / Room {roomNumber}: {roomName} · {incident.component}</p>
        <p>{incident.description} Latency {incident.latency.toFixed(2)} ms, threshold {incident.threshold.toFixed(2)} ms.</p>
        <small className="incident-source">{incident.probableCause}</small>
        {technician && <small className="incident-source">ASSIGNED TO {technician.name} · {technician.specialty}</small>}
        {incident.repairNotes && <small className="incident-source">REPAIR NOTES: {incident.repairNotes}</small>}
        {incident.status === 'Automatic Recovery in Progress' && (
          <div className="recovery-progress"><i style={{ width: `${incident.recoveryProgress}%` }} /></div>
        )}
        <details className="incident-timeline">
          <summary>Event history · {incident.history.length}</summary>
          {incident.history.map((entry, index) => (
            <div className="incident-timeline-entry" key={`${entry.at}-${index}`}>
              <span>{new Date(entry.at).toLocaleTimeString()} · {entry.actor}</span>
              <b>{entry.status}</b>
              <small>{entry.details}</small>
            </div>
          ))}
        </details>
        {incident.severity === 'Critical' && incident.status === 'Repair in Progress' && (
          <label className="repair-notes-field">
            Technician repair notes
            <textarea value={repairNotes} onChange={(event) => setRepairNotes(event.target.value)} placeholder="Record the simulated inspection and repair performed" />
          </label>
        )}
        {error && <small className="form-error" role="alert">{error}</small>}
      </div>
      <span className="incident-health">{new Date(incident.createdAt).toLocaleTimeString()}</span>
      <div className="incident-actions">
        <a className="table-action" href={`/app/overview?machine=${encodeURIComponent(machine.id)}`}>Inspect</a>
        {incident.status === 'Awaiting Human Verification' && (
          <button className="incident-action" type="button" onClick={() => onOpenAssignment(incident.id)}>
            Assign technician
          </button>
        )}
        {action && (
          <button
            className="incident-action"
            type="button"
            disabled={incident.status === 'Repair in Progress' && !repairNotes.trim()}
            onClick={() => {
              moveTo(action.status, action.status === 'Awaiting Recovery Verification' ? repairNotes : undefined)
            }}
          >
            {action.label}
          </button>
        )}
        {incident.status === 'Automatic Recovery in Progress' && <small>{incident.recoveryProgress}% simulated recovery</small>}
        {!active && <small>{incident.status}</small>}
      </div>
    </article>
  )
}

function ControlRoom({ factoryState }: { factoryState: FactoryState }) {
  const active = activeIncidents(factoryState)
  const critical = active.filter((incident) => incident.severity === 'Critical')
  const warnings = active.filter((incident) => incident.severity !== 'Critical')
  const running = FACTORY_MACHINES.filter((machine) =>
    ['Operational', 'Warning'].includes(machineStatus(machine, factoryState))).length
  const health = Math.round(FACTORY_MACHINES.reduce((sum, machine) => {
    const status = machineStatus(machine, factoryState)
    return sum + (status === 'Critical' ? Math.min(machine.health, 58) : status === 'Warning' ? Math.min(machine.health, 82) : machine.health)
  }, 0) / FACTORY_MACHINES.length)
  const technicians = techniciansFor(factoryState)
  const [latency, setLatency] = useState('0.75')
  const [machineId, setMachineId] = useState(FACTORY_MACHINES[0].id)
  const [simulationError, setSimulationError] = useState('')
  const availableMachines = FACTORY_MACHINES.filter((machine) =>
    !active.some((incident) => incident.machineId === machine.id))

  const submitFault = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    try {
      injectFault(machineId, Number(latency))
      setSimulationError('')
    } catch (faultError) {
      setSimulationError(faultError instanceof Error ? faultError.message : 'Unable to generate simulated fault.')
    }
  }

  return (
    <div className="control-room-page">
      <div className="control-room-heading">
        <div><span className="live-dot" /> LIVE CONTROL ROOM · SIMULATION TICK {String(factoryState.tick).padStart(4, '0')}</div>
        <button className="control-button" type="button" onClick={() => setSimulationRunning(!factoryState.running)}>
          {factoryState.running ? 'Pause simulation' : 'Resume simulation'}
        </button>
      </div>
      <section className="control-room-set" aria-label="Industrial factory control room">
        <div className="control-room-wall">
          <div className="control-room-lightbar"><i /><i /><i /><span>OPERATIONS · BAY 01</span><i /><i /><i /></div>
          <section className="wall-screen overview-screen" aria-label="Factory overview monitoring screen">
            <header><span>GEN TWIN VISION / FACTORY OVERVIEW</span><b><i /> LIVE</b></header>
            <div className="screen-metrics">
              <ScreenMetric label="MACHINES" value={FACTORY_MACHINES.length} />
              <ScreenMetric label="RUNNING" value={running} tone="green" />
              <ScreenMetric label="WARNING" value={warnings.length} tone="yellow" />
              <ScreenMetric label="CRITICAL" value={critical.length} tone="red" />
              <ScreenMetric label="OPEN INCIDENTS" value={active.length} />
              <ScreenMetric label="FACTORY HEALTH" value={`${health}%`} />
            </div>
            <div className="overview-screen-grid">
              <div className="screen-lines">
                <h3>PRODUCTION LINE STATUS</h3>
                {FACTORY_ROOMS.map((room) => {
                  const machines = FACTORY_MACHINES.filter((machine) => machine.roomId === room.id)
                  const roomIncidents = active.filter((incident) => machines.some((machine) => machine.id === incident.machineId))
                  const status = roomIncidents.some((incident) => incident.severity === 'Critical')
                    ? 'CRITICAL'
                    : roomIncidents.length ? 'WARNING' : 'NOMINAL'
                  return (
                    <div className="screen-line-row" key={room.id}>
                      <i style={{ backgroundColor: room.accent }} />
                      <span>{room.number} / {room.name}<small>{machines[0].line} · {machines.length} machines</small></span>
                      <b className={`screen-state screen-state-${status.toLowerCase()}`}>{status}</b>
                    </div>
                  )
                })}
              </div>
              <div className="screen-alerts">
                <h3>FACTORY-WIDE ALERTS</h3>
                {active.length ? active.slice(0, 4).map((incident) => {
                  const machine = FACTORY_MACHINES.find((item) => item.id === incident.machineId)
                  return (
                    <a className={`screen-alert screen-alert-${incident.severity.toLowerCase()}`} key={incident.id} href="/app/incidents">
                      <i /><span><b>{machine?.id} · {incident.severity}</b><small>{incident.component} / {incident.latency.toFixed(2)} ms / {incident.status}</small></span>
                    </a>
                  )
                }) : <p className="screen-clear-state">All production lines nominal</p>}
              </div>
            </div>
            <footer><span>HEALTH TREND <b>{health}%</b></span><span>SIMULATED SIGNALS ONLY</span></footer>
          </section>

          <section className="wall-screen machine-screen" aria-label="Individual machine analytics monitoring screen">
            <header><span>MACHINE PERFORMANCE / SENSOR TELEMETRY</span><b><i /> {FACTORY_MACHINES.length} STATIONS</b></header>
            <div className="machine-screen-grid">
              {FACTORY_MACHINES.map((machine) => {
                const telemetry = factoryState.telemetry[machine.id]
                const status = machineStatus(machine, factoryState)
                const incident = active.find((item) => item.machineId === machine.id)
                return (
                  <article className={`machine-screen-card machine-screen-${status.toLowerCase()}`} key={machine.id}>
                    <div className="machine-screen-card-heading">
                      <b>{machine.id}</b><span>{status}</span>
                    </div>
                    <strong className="machine-screen-name">{machine.name}</strong>
                    <div className="machine-screen-latency">
                      {(incident?.latency ?? telemetry.latency).toFixed(2)} <small>ms</small>
                      <span>LIMIT {telemetry.threshold.toFixed(2)} ms</span>
                    </div>
                    <SensorHistory telemetry={telemetry} />
                    <div className="machine-screen-sensors">
                      <span>TEMP <b>{telemetry.temperature.toFixed(1)}°</b></span>
                      <span>VIB <b>{telemetry.vibration.toFixed(2)}</b></span>
                      <span>PRESS <b>{telemetry.pressure.toFixed(1)}</b></span>
                    </div>
                    <div className="machine-screen-foot">{incident ? `${incident.component} · ${incident.status}` : `${machine.line} · HEALTH ${machine.health}%`}</div>
                  </article>
                )
              })}
            </div>
            <footer><span>LATENCY / TEMP / VIBRATION / PRESSURE · 24 SAMPLE HISTORY</span><span>THRESHOLDS: 0.50 / 1.00 ms</span></footer>
          </section>
          <div className="control-room-wall-note">AUTOMATED FACTORY MONITORING · NO PHYSICAL MACHINE CONTROL</div>
        </div>

        <div className="control-room-desk">
          <div className="desk-lamp"><i /><span /></div>
          <div className="desk-console"><i /><i /><i /><span>OPS CONSOLE</span><b>● ● ●</b></div>
          <div className="desk-keyboard" />
          <div className="operator-chair"><i /><span /></div>
          <div className="operator-figure" aria-label="Operator monitoring the factory screens">
            <i className="operator-head" /><i className="operator-body" /><i className="operator-arm" />
          </div>
          <div className="control-room-desk-front" />
        </div>
        <p className="control-room-disclaimer">All readings, technician actions, and machine recovery are simulated in this digital twin.</p>
      </section>

      <section className="control-room-ops-grid">
        <article className="ops-card">
          <div className="panel-kicker">INCIDENT RESPONSE</div>
          <h2>Technician availability & active repairs</h2>
          <div className="technician-roster">
            {technicians.map((technician) => (
              <div className="technician-row" key={technician.id}>
                <span className="technician-avatar">{technician.name.split(' ').map((part) => part[0]).join('')}</span>
                <span><b>{technician.name}</b><small>{technician.specialty}</small></span>
                <em className={technician.available ? 'technician-available' : 'technician-assigned'}>
                  {technician.available ? 'AVAILABLE' : 'ASSIGNED'}
                </em>
              </div>
            ))}
          </div>
          <h3 className="ops-subheading">ACTIVE REPAIR TASKS</h3>
          <div className="active-task-list">
            {active.filter((incident) => incident.severity === 'Critical').map((incident) => {
              const machine = FACTORY_MACHINES.find((item) => item.id === incident.machineId)
              const technician = technicians.find((item) => item.id === incident.technicianId)
              return (
                <a className="active-task" key={incident.id} href="/app/incidents">
                  <span><b>{machine?.id} · {incident.id}</b><small>{technician?.name ?? 'Awaiting technician'} · {incident.component}</small></span>
                  <em>{incident.status}</em>
                </a>
              )
            })}
            {!critical.length && <p className="screen-clear-state">No critical repair tasks</p>}
          </div>
          <h3 className="ops-subheading">RECENTLY RECOVERED</h3>
          {factoryState.incidents.filter((incident) => incident.status === 'Recovered').slice(0, 3).map((incident) => {
            const machine = FACTORY_MACHINES.find((item) => item.id === incident.machineId)
            return <div className="recovered-row" key={incident.id}><i />{machine?.id} · {incident.severity} · {incident.id}<small>Recovered</small></div>
          })}
        </article>
        <article className="ops-card fault-simulator">
          <div className="panel-kicker">SIMULATION EVENT GENERATOR</div>
          <h2>Test a latency-based fault</h2>
          <p>Generate a machine event at the entered latency to exercise the real incident and technician workflow.</p>
          <form onSubmit={submitFault}>
            <label>Available machine
              <select value={machineId} onChange={(event) => setMachineId(event.target.value)} disabled={!availableMachines.length}>
                {availableMachines.map((machine) => <option key={machine.id} value={machine.id}>{machine.id} · {machine.name}</option>)}
                {!availableMachines.length && <option value="">All machines have active incidents</option>}
              </select>
            </label>
            <label>Latency (ms)
              <input min="0" step="0.01" type="number" value={latency} onChange={(event) => setLatency(event.target.value)} required />
            </label>
            <div className="fault-test-presets">
              {[['0.25', 'LOW / AUTO RECOVERY'], ['0.75', 'WARNING'], ['1.20', 'CRITICAL']].map(([value, label]) => (
                <button key={value} type="button" onClick={() => setLatency(value)}>{value} · {label}</button>
              ))}
            </div>
            {simulationError && <p className="form-error" role="alert">{simulationError}</p>}
            <button className="assignment-submit" type="submit" disabled={!availableMachines.length}>Generate simulated latency event</button>
          </form>
          <div className="fault-threshold-note"><b>Severity bands</b><span>Critical &gt; 1.00 ms</span><span>Warning 0.50–0.99 ms</span><span>Low severity &lt; 0.50 ms</span></div>
        </article>
      </section>
    </div>
  )
}

function ScreenMetric({ label, value, tone = '' }: { label: string; value: string | number; tone?: string }) {
  return <div className={`screen-metric ${tone ? `screen-metric-${tone}` : ''}`}><span>{label}</span><b>{value}</b></div>
}

function SensorHistory({ telemetry }: { telemetry: FactoryState['telemetry'][string] }) {
  const streams = [
    { key: 'latency' as const, label: 'LAT', color: '#53d9e3', scale: 1.3 },
    { key: 'temperature' as const, label: 'TMP', color: '#f0a36f', scale: 100 },
    { key: 'vibration' as const, label: 'VIB', color: '#c19cff', scale: 10 },
    { key: 'pressure' as const, label: 'PRS', color: '#85d6a5', scale: 10 },
  ]
  return (
    <div className="sensor-history" aria-label="Historical latency, temperature, vibration, and pressure">
      {streams.map((stream) => {
        const samples = telemetry.history[stream.key]
        const points = samples.map((value, index) =>
          `${4 + (index / Math.max(1, samples.length - 1)) * 112},${17 - (value / stream.scale) * 13}`).join(' ')
        return (
          <div className="sensor-history-row" key={stream.key}>
            <small>{stream.label}</small>
            <svg viewBox="0 0 120 20" role="img" aria-label={`${stream.label} sensor history`}>
              <line x1="0" y1="17" x2="120" y2="17" />
              {samples.length > 1 && <polyline points={points} style={{ stroke: stream.color }} />}
            </svg>
          </div>
        )
      })}
    </div>
  )
}

function ReviewQueue() {
  return (
    <div className="module-empty-card">
      <span className="empty-check">OK</span>
      <h2>No recommendations awaiting review</h2>
      <p>Low-confidence decisions will appear here with their machine, explanation, confidence, and proposed action. No automated action is pending in this local simulation.</p>
    </div>
  )
}

function Assistant({ tick, factoryState }: { tick: number; factoryState: FactoryState }) {
  const [question, setQuestion] = useState('')
  const [submitted, setSubmitted] = useState('')
  const machine = FACTORY_MACHINES.find((item) => submitted.toLowerCase().includes(item.id.toLowerCase()))
  const room = FACTORY_ROOMS.find((item) => submitted.toLowerCase().includes(item.name.toLowerCase()))
  const answer = machine
    ? `${machine.id} (${machine.name}) is ${machineStatus(machine, factoryState).toLowerCase()} in ${FACTORY_ROOMS.find((item) => item.id === machine.roomId)?.name}. Its simulated health is ${machine.health}%, temperature is ${factoryState.telemetry[machine.id].temperature.toFixed(1)} C, and it belongs to line ${machine.line}.`
    : room
      ? `${room.name} contains ${FACTORY_MACHINES.filter((item) => item.roomId === room.id).map((item) => item.name).join(', ')}. This room runs as its own simulated production line.`
      : `The factory simulation contains ${FACTORY_MACHINES.length} machines across ${FACTORY_ROOMS.length} separate rooms. Try asking about a machine ID such as M-302 or a room name such as Quality Inspection.`

  const submitQuestion = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (question.trim()) setSubmitted(question.trim())
  }

  return (
    <div className="assistant-layout">
      <section className="assistant-card">
        <div className="panel-kicker">FACTORY CONTEXT</div>
        <h2>Ask about this simulated factory</h2>
        <p>Use a machine ID or room name to look up its current demo status. This local helper is rule-based; no generative AI service is configured here.</p>
        <form className="assistant-form" onSubmit={submitQuestion}>
          <input value={question} onChange={(event) => setQuestion(event.target.value)} placeholder="e.g. What is the status of M-302?" aria-label="Ask about a machine or room" />
          <button type="submit" disabled={!question.trim()}>Ask</button>
        </form>
        {submitted && <div className="assistant-answer"><span>LOCAL FACTORY INSIGHT</span><p>{answer}</p></div>}
      </section>
      <section className="assistant-context">
        <div className="panel-kicker">AVAILABLE CONTEXT</div>
        {FACTORY_ROOMS.map((item) => (
          <div className="context-row" key={item.id}><i style={{ backgroundColor: item.accent }} /><span>{item.name}</span><small>{FACTORY_MACHINES.filter((machine) => machine.roomId === item.id).length} stations</small></div>
        ))}
      </section>
    </div>
  )
}

function Analytics({ tick, factoryState }: { tick: number; factoryState: FactoryState }) {
  const lineRows = FACTORY_ROOMS.map((room) => {
    const machines = FACTORY_MACHINES.filter((machine) => machine.roomId === room.id)
    return {
      room,
      line: machines[0].line,
      output: machines.reduce((total, machine) => total + machine.output + (['Operational', 'Warning'].includes(machineStatus(machine, factoryState)) ? tick * 2 : 0), 0),
      health: Math.round(machines.reduce((total, machine) => total + machine.health, 0) / machines.length),
      alerts: machines.filter((machine) => ['Warning', 'Critical'].includes(machineStatus(machine, factoryState))).length,
    }
  })
  const maxOutput = Math.max(...lineRows.map((row) => row.output))
  const averageHealth = Math.round(lineRows.reduce((total, row) => total + row.health, 0) / lineRows.length)

  return (
    <>
      <div className="module-stats">
        <ModuleStat label="TOTAL OUTPUT" value={lineRows.reduce((total, row) => total + row.output, 0).toLocaleString()} detail="Simulated units" />
        <ModuleStat label="AVERAGE HEALTH" value={`${averageHealth}%`} detail="Across 12 stations" />
        <ModuleStat label="ACTIVE LINES" value="4" detail="One per production room" />
      </div>
      <section className="analytics-card">
        <div className="panel-heading"><div><div className="panel-kicker">PRODUCTION PERFORMANCE</div><h2>Output by production line</h2></div><span className="simulated-tag">SIMULATED</span></div>
        <div className="line-chart">
          {lineRows.map((row) => (
            <div className="line-chart-row" key={row.line}>
              <span>{row.room.name}<small>{row.line}</small></span>
              <div className="bar-track"><i style={{ width: `${(row.output / maxOutput) * 100}%`, backgroundColor: row.room.accent }} /></div>
              <b>{row.output.toLocaleString()}</b>
              <small>{row.health}% health</small>
            </div>
          ))}
        </div>
      </section>
    </>
  )
}

function Results() {
  return (
    <div className="module-empty-card">
      <span className="empty-check">CV</span>
      <h2>No visual inspection results yet</h2>
      <p>This local factory session has no images processed by a computer-vision model. Detection results and confidence scores are not fabricated.</p>
      <a className="back-to-floor" href="/app/overview">Return to the factory overview</a>
    </div>
  )
}

function ModuleStat({ label, value, detail }: { label: string; value: string | number; detail: string }) {
  return <div className="module-stat"><span>{label}</span><strong>{value}</strong><small>{detail}</small></div>
}

function StatusPill({ status }: { status: MachineStatus }) {
  return <span className="status-pill" style={{ '--status-color': STATUS_COLORS[status] } as CSSProperties}><i />{status}</span>
}

export function LocalModulePage({
  path,
  search,
  tick,
  factoryState,
  onOpenAssignment,
}: {
  path: string
  search: string
  tick: number
  factoryState: FactoryState
  onOpenAssignment: (incidentId: string) => void
}) {
  const module = MODULES[path]
  if (!module) return <div className="module-empty-card"><h2>Page not found</h2><p>This local route is not available.</p><a className="back-to-floor" href="/app/overview">Return to factory floor</a></div>

  return (
    <div className="module-page">
      <PageHeader path={path} />
      {path === '/app/machines' && <MachineTable search={search} tick={tick} factoryState={factoryState} />}
      {path === '/app/incidents' && <IncidentList factoryState={factoryState} onOpenAssignment={onOpenAssignment} />}
      {path === '/app/control-room' && <ControlRoom factoryState={factoryState} />}
      {path === '/app/review' && <ReviewQueue />}
      {path === '/app/assistant' && <Assistant tick={tick} factoryState={factoryState} />}
      {path === '/app/analytics' && <Analytics tick={tick} factoryState={factoryState} />}
      {path === '/app/results' && <Results />}
    </div>
  )
}
