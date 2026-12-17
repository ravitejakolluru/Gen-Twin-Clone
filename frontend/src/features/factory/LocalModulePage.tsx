import { useMemo, useState, type FormEvent, type CSSProperties } from 'react'
import { FACTORY_MACHINES, FACTORY_ROOMS, type MachineStatus } from './factoryData'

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

function MachineTable({ search, tick }: { search: string; tick: number }) {
  const [statusFilter, setStatusFilter] = useState('All statuses')
  const machines = useMemo(() => {
    const query = search.trim().toLowerCase()
    return FACTORY_MACHINES.filter((machine) => {
      const room = FACTORY_ROOMS.find((item) => item.id === machine.roomId)
      const matchesQuery = !query || `${machine.id} ${machine.name} ${machine.line} ${room?.name ?? ''}`.toLowerCase().includes(query)
      const matchesStatus = statusFilter === 'All statuses' || machine.status === statusFilter
      return matchesQuery && matchesStatus
    })
  }, [search, statusFilter])

  return (
    <>
      <div className="module-toolbar">
        <span>{machines.length} of {FACTORY_MACHINES.length} stations</span>
        <select value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)} aria-label="Filter machines by status">
          {['All statuses', 'Operational', 'Warning', 'Critical', 'Offline'].map((status) => <option key={status}>{status}</option>)}
        </select>
      </div>
      <div className="module-table-wrap">
        <table className="module-table">
          <thead><tr><th>Machine</th><th>Room</th><th>Line</th><th>Status</th><th>Health</th><th>Production</th><th /></tr></thead>
          <tbody>
            {machines.map((machine) => {
              const room = FACTORY_ROOMS.find((item) => item.id === machine.roomId)
              return (
                <tr key={machine.id}>
                  <td><b>{machine.name}</b><small>{machine.id}</small></td>
                  <td>{room?.number} / {room?.name}</td>
                  <td className="mono">{machine.line}</td>
                  <td><StatusPill status={machine.status} /></td>
                  <td>{machine.health}%</td>
                  <td>{(machine.output + (['Operational', 'Warning'].includes(machine.status) ? tick * 2 : 0)).toLocaleString()}</td>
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

function IncidentList() {
  const incidents = FACTORY_MACHINES.filter((machine) => ['Warning', 'Critical', 'Offline'].includes(machine.status))
  return (
    <>
      <div className="module-stats">
        <ModuleStat label="OPEN CONDITIONS" value={incidents.length} detail="Simulated alerts" />
        <ModuleStat label="CRITICAL" value={incidents.filter((machine) => machine.status === 'Critical').length} detail="Needs operator attention" />
        <ModuleStat label="AFFECTED LINES" value={new Set(incidents.map((machine) => machine.line)).size} detail="Independent production lines" />
      </div>
      <div className="incident-list">
        {incidents.map((machine) => {
          const room = FACTORY_ROOMS.find((item) => item.id === machine.roomId)
          return (
            <article className="incident-card" key={machine.id}>
              <StatusPill status={machine.status} />
              <div className="incident-description">
                <h2>{machine.name}</h2>
                <p>{machine.id} / {machine.line} / Room {room?.number}: {room?.name}</p>
                <small className="incident-source">SIMULATED ALERT · {machine.status.toUpperCase()} STATUS</small>
              </div>
              <span className="incident-health">{machine.health}% health</span>
              <a className="table-action" href={`/app/overview?machine=${encodeURIComponent(machine.id)}`}>Inspect</a>
            </article>
          )
        })}
      </div>
      <p className="module-disclaimer">Alerts are raised for Warning, Critical and Offline machine states in the simulation. These are simulated conditions; no physical machine or production line is connected.</p>
    </>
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

function Assistant({ tick }: { tick: number }) {
  const [question, setQuestion] = useState('')
  const [submitted, setSubmitted] = useState('')
  const machine = FACTORY_MACHINES.find((item) => submitted.toLowerCase().includes(item.id.toLowerCase()))
  const room = FACTORY_ROOMS.find((item) => submitted.toLowerCase().includes(item.name.toLowerCase()))
  const answer = machine
    ? `${machine.id} (${machine.name}) is ${machine.status.toLowerCase()} in ${FACTORY_ROOMS.find((item) => item.id === machine.roomId)?.name}. Its simulated health is ${machine.health}%, temperature is ${(machine.temperature + Math.sin(tick / 4) * 1.8).toFixed(1)} C, and it belongs to line ${machine.line}.`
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

function Analytics({ tick }: { tick: number }) {
  const lineRows = FACTORY_ROOMS.map((room) => {
    const machines = FACTORY_MACHINES.filter((machine) => machine.roomId === room.id)
    return {
      room,
      line: machines[0].line,
      output: machines.reduce((total, machine) => total + machine.output + (['Operational', 'Warning'].includes(machine.status) ? tick * 2 : 0), 0),
      health: Math.round(machines.reduce((total, machine) => total + machine.health, 0) / machines.length),
      alerts: machines.filter((machine) => machine.status !== 'Operational').length,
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

export function LocalModulePage({ path, search, tick }: { path: string; search: string; tick: number }) {
  const module = MODULES[path]
  if (!module) return <div className="module-empty-card"><h2>Page not found</h2><p>This local route is not available.</p><a className="back-to-floor" href="/app/overview">Return to factory floor</a></div>

  return (
    <div className="module-page">
      <PageHeader path={path} />
      {path === '/app/machines' && <MachineTable search={search} tick={tick} />}
      {path === '/app/incidents' && <IncidentList />}
      {path === '/app/review' && <ReviewQueue />}
      {path === '/app/assistant' && <Assistant tick={tick} />}
      {path === '/app/analytics' && <Analytics tick={tick} />}
      {path === '/app/results' && <Results />}
    </div>
  )
}
