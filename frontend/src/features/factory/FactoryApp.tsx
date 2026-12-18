import { useEffect, useMemo, useRef, useState } from 'react'
import type { ComponentRef, CSSProperties } from 'react'
import { Canvas, useFrame, useThree, type ThreeEvent } from '@react-three/fiber'
import { Html, OrbitControls } from '@react-three/drei'
import * as THREE from 'three'
import {
  FACTORY_MACHINES,
  FACTORY_ROOMS,
  ROOM_DEPTH,
  ROOM_WIDTH,
  type FactoryMachine,
  type FactoryRoom,
  type MachineKind,
  type MachineStatus,
} from './factoryData'
import { LocalModulePage } from './LocalModulePage'
import { ThemeToggle, useTheme } from '../theme/Theme'
import {
  activeIncidents,
  advanceSimulation,
  assignTechnician,
  machineStatus,
  resetSimulationClock,
  roomFor,
  setSimulationRunning,
  techniciansFor,
  toggleMachinePause,
  useFactoryState,
  type FactoryIncident,
  type FactoryState,
} from './factoryState'

const STATUS_COLORS: Record<MachineStatus, string> = {
  Operational: '#24865b',
  Warning: '#c27a12',
  Critical: '#c43d43',
  Offline: '#64748b',
  Paused: '#5275a5',
}

const NAV_SECTIONS = [
  {
    title: 'Monitor',
    links: [
      { label: 'Overview', icon: 'OV', href: '/app/overview' },
      { label: 'Machines', icon: 'MC', href: '/app/machines' },
      { label: 'Incidents', icon: 'IN', href: '/app/incidents' },
      { label: 'Control Room', icon: 'CR', href: '/app/control-room' },
      { label: 'Review queue', icon: 'RQ', href: '/app/review' },
    ],
  },
  {
    title: 'Intelligence',
    links: [
      { label: 'AI Assistant', icon: 'AI', href: '/app/assistant' },
      { label: 'Analytics', icon: 'AN', href: '/app/analytics' },
      { label: 'Results', icon: 'RS', href: '/app/results' },
    ],
  },
]

function Solid({
  size,
  position,
  color,
  opacity = 1,
  metalness = 0.4,
  roughness = 0.55,
  emissive = '#000000',
  emissiveIntensity = 0,
  rotation,
}: {
  size: [number, number, number]
  position: [number, number, number]
  color: string
  opacity?: number
  metalness?: number
  roughness?: number
  emissive?: string
  emissiveIntensity?: number
  rotation?: [number, number, number]
}) {
  return (
    <mesh position={position} rotation={rotation} castShadow receiveShadow>
      <boxGeometry args={size} />
      <meshStandardMaterial
        color={color}
        metalness={metalness}
        roughness={roughness}
        emissive={emissive}
        emissiveIntensity={emissiveIntensity}
        transparent={opacity < 1}
        opacity={opacity}
        depthWrite={opacity === 1}
      />
    </mesh>
  )
}

function Cylinder({
  position,
  radius,
  length,
  color,
  emissive = '#000000',
  emissiveIntensity = 0,
  rotation = [0, 0, Math.PI / 2],
}: {
  position: [number, number, number]
  radius: number
  length: number
  color: string
  emissive?: string
  emissiveIntensity?: number
  rotation?: [number, number, number]
}) {
  return (
    <mesh position={position} rotation={rotation} castShadow>
      <cylinderGeometry args={[radius, radius, length, 18]} />
      <meshStandardMaterial color={color} emissive={emissive} emissiveIntensity={emissiveIntensity} metalness={0.72} roughness={0.34} />
    </mesh>
  )
}

function RobotArm({ accent, running, failed = false, faultColor = '#ef3434' }: { accent: string; running: boolean; failed?: boolean; faultColor?: string }) {
  const shoulder = useMemo(() => new THREE.Group(), [])
  const elbow = useMemo(() => new THREE.Group(), [])
  useFrame(({ clock }) => {
    if (!running) return
    shoulder.rotation.y = Math.sin(clock.elapsedTime * 0.72) * 0.7
    elbow.rotation.z = -0.66 + Math.sin(clock.elapsedTime * 0.92 + 0.6) * 0.24
  })
  return (
    <group>
      <mesh position={[0, 0.43, 0]} castShadow>
        <cylinderGeometry args={[0.7, 0.82, 0.36, 24]} />
        <meshStandardMaterial color="#313c40" metalness={0.7} roughness={0.4} />
      </mesh>
      <primitive object={shoulder} position={[0, 0.64, 0]}>
        <mesh position={[0, 0.72, 0]} castShadow>
          <boxGeometry args={[0.62, 1.45, 0.62]} />
          <meshStandardMaterial color={accent} metalness={0.55} roughness={0.42} />
        </mesh>
        <primitive object={elbow} position={[0.48, 1.48, 0]}>
          <mesh position={[0, 0.58, 0]} rotation-z={-0.66} castShadow>
            <boxGeometry args={[0.54, 1.25, 0.52]} />
            <meshStandardMaterial color="#59676a" metalness={0.72} roughness={0.34} />
          </mesh>
          <mesh position={[0.45, 0.5, 0]} castShadow>
            <sphereGeometry args={[0.31, 16, 12]} />
            <meshStandardMaterial color={accent} metalness={0.6} roughness={0.38} />
          </mesh>
          <mesh position={[0.67, 0.78, 0]} rotation-z={0.45} castShadow>
            <boxGeometry args={[0.18, 0.62, 0.18]} />
            <meshStandardMaterial
              color={failed ? faultColor : '#bac6c2'}
              emissive={failed ? faultColor : '#000000'}
              emissiveIntensity={failed ? 1.15 : 0}
              metalness={0.76}
              roughness={0.3}
            />
          </mesh>
        </primitive>
      </primitive>
    </group>
  )
}

function FactoryWorker({
  accent,
  active,
  phaseOffset,
}: {
  accent: string
  active: boolean
  phaseOffset: number
}) {
  const root = useRef<THREE.Group>(null)
  const torso = useRef<THREE.Group>(null)
  const leftArm = useRef<THREE.Group>(null)
  const rightArm = useRef<THREE.Group>(null)
  const leftLeg = useRef<THREE.Group>(null)
  const rightLeg = useRef<THREE.Group>(null)
  const leftKnee = useRef<THREE.Group>(null)
  const rightKnee = useRef<THREE.Group>(null)

  useFrame(({ clock }) => {
    if (!root.current) return
    const time = clock.elapsedTime + phaseOffset
    const cycle = time % 14
    const working = active && cycle >= 5.6 && cycle < 9.3
    const walking = active && !working
    const angle = cycle < 5.6
      ? -Math.PI / 2 + (Math.PI * cycle) / 5.6
      : cycle < 9.3
        ? Math.PI / 2
        : Math.PI / 2 + (Math.PI * (cycle - 9.3)) / 4.7

    root.current.position.x = active ? Math.cos(angle) * 2.65 : 0
    root.current.position.z = active ? Math.sin(angle) * 2.35 : 2.35
    root.current.position.y = walking ? Math.abs(Math.sin(time * 7.2)) * 0.045 : 0

    if (walking) {
      root.current.rotation.y = Math.atan2(-Math.sin(angle) * 2.12, Math.cos(angle) * 1.86)
    } else {
      root.current.rotation.y = Math.PI
    }

    const stride = walking ? Math.sin(time * 7.2) : 0
    if (torso.current) torso.current.rotation.x = working ? 0.1 + Math.sin(time * 3.8) * 0.025 : 0
    if (leftLeg.current) leftLeg.current.rotation.x = stride * 0.48
    if (rightLeg.current) rightLeg.current.rotation.x = -stride * 0.48
    if (leftKnee.current) leftKnee.current.rotation.x = Math.max(0, -stride) * 0.48
    if (rightKnee.current) rightKnee.current.rotation.x = Math.max(0, stride) * 0.48
    if (leftArm.current) leftArm.current.rotation.x = working ? 0.08 : stride * 0.3
    if (rightArm.current) rightArm.current.rotation.x = working
      ? -0.88 - Math.sin(time * 5) * 0.12
      : -stride * 0.3
  })

  return (
    <group ref={root}>
      <group ref={torso} position={[0, 1.08, 0]}>
        <mesh position={[0, 0, 0]} castShadow>
          <boxGeometry args={[0.46, 0.62, 0.3]} />
          <meshStandardMaterial color="#9c8060" roughness={0.78} />
        </mesh>
        <mesh position={[0, 0.02, 0.156]}>
          <boxGeometry args={[0.39, 0.075, 0.018]} />
          <meshStandardMaterial color="#c1bba4" emissive="#968b69" emissiveIntensity={0.12} />
        </mesh>
        <mesh position={[0, -0.17, 0.156]}>
          <boxGeometry args={[0.39, 0.075, 0.018]} />
          <meshStandardMaterial color="#c1bba4" emissive="#968b69" emissiveIntensity={0.12} />
        </mesh>
        <mesh position={[0, 0.44, 0]} castShadow>
          <sphereGeometry args={[0.19, 16, 12]} />
          <meshStandardMaterial color="#9e8170" roughness={0.9} />
        </mesh>
        <mesh position={[0, 0.59, 0]} castShadow>
          <cylinderGeometry args={[0.22, 0.2, 0.12, 16]} />
          <meshStandardMaterial color={accent} roughness={0.58} />
        </mesh>
        <mesh position={[0, 0.65, 0]} castShadow>
          <cylinderGeometry args={[0.15, 0.19, 0.08, 16]} />
          <meshStandardMaterial color={accent} roughness={0.58} />
        </mesh>
        {([-1, 1] as const).map((side) => (
          <group key={side} ref={side < 0 ? leftArm : rightArm} position={[side * 0.29, 0.22, 0]}>
            <mesh position={[0, -0.17, 0]} castShadow>
              <boxGeometry args={[0.14, 0.38, 0.16]} />
              <meshStandardMaterial color="#9c8060" roughness={0.78} />
            </mesh>
            <mesh position={[0, -0.39, 0.015]} castShadow>
              <boxGeometry args={[0.12, 0.26, 0.13]} />
              <meshStandardMaterial color="#aebbb8" roughness={0.8} />
            </mesh>
            <mesh position={[0, -0.54, 0.035]} castShadow>
              <sphereGeometry args={[0.075, 10, 8]} />
              <meshStandardMaterial color="#343e40" roughness={0.9} />
            </mesh>
          </group>
        ))}
        {([-1, 1] as const).map((side) => (
          <group key={side} ref={side < 0 ? leftLeg : rightLeg} position={[side * 0.13, -0.36, 0]}>
            <mesh position={[0, -0.2, 0]} castShadow>
              <boxGeometry args={[0.18, 0.43, 0.2]} />
              <meshStandardMaterial color="#34414a" roughness={0.88} />
            </mesh>
            <group ref={side < 0 ? leftKnee : rightKnee} position={[0, -0.42, 0]}>
              <mesh position={[0, -0.18, 0]} castShadow>
                <boxGeometry args={[0.15, 0.37, 0.16]} />
                <meshStandardMaterial color="#46545a" roughness={0.88} />
              </mesh>
              <mesh position={[0, -0.25, 0.075]} castShadow>
                <boxGeometry args={[0.2, 0.12, 0.32]} />
                <meshStandardMaterial color="#202729" roughness={0.92} />
              </mesh>
            </group>
          </group>
        ))}
      </group>
    </group>
  )
}

function ConveyorRoller({ position, running }: { position: [number, number, number]; running: boolean }) {
  const roller = useRef<THREE.Mesh>(null)
  useFrame((_, delta) => {
    if (running && roller.current) roller.current.rotation.y += delta * 0.8
  })
  return (
    <mesh ref={roller} position={position} rotation-x={Math.PI / 2} castShadow>
      <cylinderGeometry args={[0.1, 0.1, 1.18, 12]} />
      <meshStandardMaterial color="#a9b5b2" metalness={0.72} roughness={0.34} />
    </mesh>
  )
}

function ConveyorPackage({ running, offset = 0 }: { running: boolean; offset?: number }) {
  const packageRef = useRef<THREE.Group>(null)
  useFrame(({ clock }) => {
    if (!running || !packageRef.current) return
    packageRef.current.position.x = -1.32 + ((clock.elapsedTime * 0.42 + offset) % 2.64)
  })

  return (
    <group ref={packageRef} position={[-1.32 + offset, 1.12, 0]}>
      <mesh castShadow>
        <boxGeometry args={[0.38, 0.32, 0.38]} />
        <meshStandardMaterial color="#b58a57" roughness={0.9} />
      </mesh>
      <mesh position={[0, 0.164, 0]}>
        <boxGeometry args={[0.07, 0.012, 0.39]} />
        <meshStandardMaterial color="#d5bd85" roughness={0.85} />
      </mesh>
    </group>
  )
}

function TransferPackage({ running, offset = 0 }: { running: boolean; offset?: number }) {
  const packageRef = useRef<THREE.Group>(null)
  useFrame(({ clock }) => {
    if (!running || !packageRef.current) return
    packageRef.current.position.x = -0.78 + ((clock.elapsedTime * 0.3 + offset) % 1.56)
  })

  return (
    <group ref={packageRef} position={[-0.78 + offset, 0.99, 0]}>
      <mesh castShadow>
        <boxGeometry args={[0.26, 0.2, 0.28]} />
        <meshStandardMaterial color="#b58a57" roughness={0.9} />
      </mesh>
      <mesh position={[0, 0.104, 0]}>
        <boxGeometry args={[0.05, 0.01, 0.29]} />
        <meshStandardMaterial color="#d5bd85" roughness={0.85} />
      </mesh>
    </group>
  )
}

function LineTransfer({ running, accent }: { running: boolean; accent: string }) {
  return (
    <group>
      <Solid size={[2.25, 0.18, 0.9]} position={[0, 0.69, 0]} color="#20292c" metalness={0.2} />
      {[-0.46, 0.46].map((z) => <Solid key={z} size={[2.28, 0.2, 0.1]} position={[0, 0.83, z]} color="#98a5a2" />)}
      <Solid size={[2.22, 0.1, 0.09]} position={[0, 0.96, 0.31]} color={accent} />
      <TransferPackage running={running} />
      <TransferPackage running={running} offset={0.78} />
    </group>
  )
}

function RollerConveyor({ running, failed = false, faultColor = '#ef3434' }: { running: boolean; failed?: boolean; faultColor?: string }) {
  return (
    <group>
      <Solid size={[3.25, 0.18, 1.2]} position={[0, 0.68, 0]} color="#252e31" metalness={0.2} />
      {Array.from({ length: 7 }, (_, index) => (
        <ConveyorRoller
          key={index}
          position={[-1.42 + index * 0.47, 0.82, 0]}
          running={running}
        />
      ))}
      {[-0.67, 0.67].map((z) => (
        <Solid key={z} size={[3.4, 0.24, 0.12]} position={[0, 0.94, z]} color="#a08a69" />
      ))}
      <Solid
        size={[0.52, 0.42, 0.5]}
        position={[1.62, 0.55, -0.46]}
        color={failed ? faultColor : '#59696f'}
        emissive={failed ? faultColor : undefined}
        emissiveIntensity={failed ? 1.15 : 0}
        metalness={0.62}
        roughness={0.35}
      />
      <ConveyorPackage running={running} />
      <ConveyorPackage running={running} offset={1.32} />
    </group>
  )
}

function MachineMechanism({
  kind,
  accent,
  running,
  failed = false,
  faultColor = '#ef3434',
}: {
  kind: MachineKind
  accent: string
  running: boolean
  failed?: boolean
  faultColor?: string
}) {
  const movingPart = useRef<THREE.Group>(null)
  const weldLight = useRef<THREE.PointLight>(null)

  useFrame(({ clock }, delta) => {
    if (!running) {
      if (weldLight.current) weldLight.current.intensity = 0
      return
    }
    const time = clock.elapsedTime
    if (movingPart.current) {
      if (kind === 'press') {
        movingPart.current.position.y = 2.12 - Math.max(0, Math.sin(time * 1.65)) * 0.76
      } else if (kind === 'cutter') {
        movingPart.current.position.x = Math.sin(time * 0.78) * 0.84
      } else if (kind === 'drill') {
        movingPart.current.position.y = 1.65 - Math.max(0, Math.sin(time * 1.45)) * 0.28
        movingPart.current.rotation.y += delta * 13
      } else if (kind === 'assembly') {
        movingPart.current.rotation.y += delta * 0.55
      } else if (kind === 'finisher') {
        movingPart.current.rotation.z += delta * 3.2
      } else if (kind === 'metrology') {
        movingPart.current.position.x = Math.sin(time * 0.64) * 0.82
      } else if (kind === 'packer') {
        movingPart.current.position.y = 2.15 - Math.max(0, Math.sin(time * 2.1)) * 0.4
      }
    }
    if (weldLight.current && kind === 'welder') {
      const activeArc = Math.sin(time * 11) > 0.76
      weldLight.current.intensity = activeArc ? 18 + Math.sin(time * 47) * 5 : 0
    }
  })

  if (kind === 'press') {
    return (
      <group ref={movingPart} position={[0, 2.12, 0.05]}>
        <Solid size={[0.72, 0.88, 0.72]} position={[0, 0, 0]} color="#aeb9b6" />
        <Solid size={[1.12, 0.12, 0.92]} position={[0, -0.48, 0.08]} color={accent} />
      </group>
    )
  }
  if (kind === 'cutter') {
    return (
      <group ref={movingPart} position={[0, 2.52, -0.08]}>
        <Solid size={[0.48, 0.24, 0.64]} position={[0, 0, 0]} color="#9aa7a4" />
        <Solid size={[0.16, 0.62, 0.16]} position={[0, -0.39, 0.18]} color={accent} />
        <mesh position={[0, -0.72, 0.18]}>
          <cylinderGeometry args={[0.025, 0.025, 0.34, 8]} />
          <meshBasicMaterial color="#91aeb2" />
        </mesh>
      </group>
    )
  }
  if (kind === 'drill') {
    return (
      <group ref={movingPart} position={[0, 1.65, 0.38]}>
        <Cylinder position={[0, 0, 0]} radius={0.18} length={0.95} color="#c6ceca" rotation={[0, 0, 0]} />
        <Solid size={[0.045, 0.65, 0.045]} position={[0.12, 0, 0]} color="#546165" />
      </group>
    )
  }
  if (kind === 'welder') {
    return <pointLight ref={weldLight} position={[0.68, 1.6, 0.88]} color="#91aeb2" intensity={0} distance={3} />
  }
  if (kind === 'assembly') {
    return (
      <group ref={movingPart} position={[0.34, 1.25, 0.05]}>
        <mesh castShadow>
          <cylinderGeometry args={[0.38, 0.42, 0.12, 20]} />
          <meshStandardMaterial
            color={failed ? faultColor : '#91a09c'}
            emissive={failed ? faultColor : '#000000'}
            emissiveIntensity={failed ? 1.1 : 0}
            metalness={0.72}
            roughness={0.38}
          />
        </mesh>
        <Solid
          size={[0.44, 0.12, 0.34]}
          position={[0, 0.12, 0]}
          color={failed ? faultColor : accent}
          emissive={failed ? faultColor : undefined}
          emissiveIntensity={failed ? 1.1 : 0}
        />
      </group>
    )
  }
  if (kind === 'finisher') {
    return (
      <group ref={movingPart} position={[-0.82, 1.38, 1.31]}>
        <Cylinder
          position={[0, 0, 0]}
          radius={0.55}
          length={0.22}
          color={failed ? faultColor : accent}
          emissive={failed ? faultColor : undefined}
          emissiveIntensity={failed ? 1.1 : 0}
          rotation={[Math.PI / 2, 0, 0]}
        />
        <Cylinder position={[0, 0, 0.16]} radius={0.19} length={0.22} color="#d1d8d1" rotation={[Math.PI / 2, 0, 0]} />
      </group>
    )
  }
  if (kind === 'metrology') {
    return (
      <group ref={movingPart} position={[0, 2.22, -0.3]}>
        <Solid size={[0.5, 0.3, 0.44]} position={[0, 0, 0]} color={accent} />
        <Cylinder position={[0, -0.62, 0.44]} radius={0.07} length={0.62} color="#e1e9e4" rotation={[0, 0, 0]} />
        <mesh position={[0, -0.96, 0.44]}>
          <sphereGeometry args={[0.1, 12, 10]} />
          <meshStandardMaterial color="#91aeb2" emissive="#91aeb2" emissiveIntensity={0.8} />
        </mesh>
      </group>
    )
  }
  if (kind === 'packer') {
    return (
      <group ref={movingPart} position={[0.16, 2.15, -0.4]}>
        <Solid size={[0.18, 1.2, 0.22]} position={[0, 0, 0]} color={accent} />
      </group>
    )
  }
  return null
}

function MachineModel({ kind, accent, running, failed, faultColor }: { kind: MachineKind; accent: string; running: boolean; failed: boolean; faultColor: string }) {
  const dark = '#344044'
  const steel = '#8b9899'
  switch (kind) {
    case 'press':
      return (
        <group>
          <Solid size={[2.8, 0.35, 2.1]} position={[0, 0.35, 0]} color={dark} />
          {[-1.05, 1.05].map((x) => <Solid key={x} size={[0.24, 2.35, 0.24]} position={[x, 1.55, -0.2]} color={steel} />)}
          <Solid size={[2.55, 0.38, 1.8]} position={[0, 2.72, -0.2]} color={accent} />
          <Solid size={[1.8, 0.22, 0.8]} position={[0, 0.75, 0.32]} color="#a08a69" />
          <Solid size={[0.12, 1.55, 0.12]} position={[-1.42, 0.95, 0.68]} color={accent} />
          <Solid size={[0.12, 1.55, 0.12]} position={[1.42, 0.95, 0.68]} color={accent} />
          <MachineMechanism kind={kind} accent={accent} running={running} />
        </group>
      )
    case 'cutter':
      return (
        <group>
          <Solid size={[3.15, 2.2, 2.45]} position={[0, 1.35, 0]} color={dark} />
          <Solid size={[1.55, 1.15, 0.11]} position={[-0.15, 1.42, 1.26]} color="#426168" opacity={0.8} metalness={0.2} />
          <Solid size={[0.24, 1.3, 0.15]} position={[0.98, 1.4, 1.3]} color={steel} />
          <Solid size={[0.3, 0.72, 0.15]} position={[-1.34, 1.07, 1.3]} color={accent} />
          <Cylinder position={[0.55, 2.64, -0.35]} radius={0.15} length={0.72} color={steel} rotation={[0, 0, 0]} />
          <Solid size={[2.7, 0.15, 0.18]} position={[0, 2.52, -0.1]} color={accent} />
          <MachineMechanism kind={kind} accent={accent} running={running} />
        </group>
      )
    case 'drill':
      return (
        <group>
          <Solid size={[2.55, 0.35, 1.9]} position={[0, 0.35, 0]} color={dark} />
          <Solid size={[0.62, 2.1, 0.62]} position={[0, 1.48, -0.35]} color={steel} />
          <Solid size={[1.55, 0.5, 1.1]} position={[0, 2.43, -0.2]} color={accent} />
          <Solid size={[1.55, 0.18, 1.15]} position={[0, 0.95, 0.28]} color={steel} />
          <Solid size={[0.72, 0.26, 0.72]} position={[0, 0.57, 0.28]} color="#9e8965" />
          <MachineMechanism kind={kind} accent={accent} running={running} />
        </group>
      )
    case 'welder':
      return (
        <group>
          <Solid size={[3.05, 2.45, 2.55]} position={[0, 1.5, 0]} color="#293338" />
          <Solid size={[2.35, 1.62, 0.08]} position={[0, 1.48, 1.32]} color="#263b40" opacity={0.56} />
          <Solid size={[0.16, 2.25, 0.16]} position={[-1.3, 1.45, 0.92]} color={accent} />
          <Solid size={[0.16, 2.25, 0.16]} position={[1.3, 1.45, 0.92]} color={accent} />
          <group position={[0, 0.08, -0.15]} scale={0.64}>
            <RobotArm accent={accent} running={running} faultColor={faultColor} />
          </group>
          <Solid size={[0.78, 0.52, 0.64]} position={[1.55, 0.72, 0.92]} color={steel} />
          <MachineMechanism kind={kind} accent={accent} running={running} failed={failed} faultColor={faultColor} />
        </group>
      )
    case 'assembly':
      return (
        <group>
          <Solid size={[3.15, 0.22, 1.85]} position={[0, 1.1, 0]} color="#9b8054" />
          {[-1.25, 1.25].map((x) => <Solid key={x} size={[0.16, 1.0, 0.16]} position={[x, 0.56, -0.62]} color={dark} />)}
          {[-1.25, 1.25].map((x) => <Solid key={x} size={[0.16, 1.0, 0.16]} position={[x, 0.56, 0.62]} color={dark} />)}
          <Solid size={[0.82, 0.68, 0.32]} position={[0.9, 1.53, -0.68]} color={accent} />
          <Solid size={[1.45, 1.8, 0.2]} position={[-0.92, 1.62, -0.95]} color={dark} />
          {[-1.55, -1.05, -0.55, -0.05, 0.45].map((x) => <Cylinder key={x} position={[x, 2.62, -0.9]} radius={0.06} length={0.9} color={steel} rotation={[0, 0, 0]} />)}
          <Solid size={[0.46, 0.64, 0.4]} position={[-1.35, 0.42, 0.92]} color={accent} />
          <MachineMechanism kind={kind} accent={accent} running={running} failed={failed} faultColor={faultColor} />
        </group>
      )
    case 'robot':
    case 'palletizer':
      return (
        <group>
          <Solid size={[2.35, 0.26, 1.9]} position={[0, 0.28, 0]} color={dark} />
          <group position={[0, 0.04, -0.1]} scale={kind === 'palletizer' ? 1.15 : 0.9}>
            <RobotArm accent={accent} running={running} failed={failed && kind === 'palletizer'} faultColor={faultColor} />
          </group>
          <Solid size={[1.5, 0.52, 1.1]} position={[1.58, 0.42, 0.4]} color="#b78a56" />
        </group>
      )
    case 'vision':
      return (
        <group>
          <RollerConveyor running={running} />
          <Solid size={[0.18, 2.2, 0.18]} position={[-1.55, 1.9, 0]} color={steel} />
          <Solid size={[0.18, 2.2, 0.18]} position={[1.55, 1.9, 0]} color={steel} />
          <Solid size={[3.25, 0.22, 0.22]} position={[0, 3.0, 0]} color={accent} />
          <Solid size={[0.58, 0.48, 0.54]} position={[0, 2.56, 0.34]} color="#243b40" />
          <Cylinder position={[0, 2.3, 0.44]} radius={0.2} length={0.16} color="#91aeb2" rotation={[Math.PI / 2, 0, 0]} />
        </group>
      )
    case 'finisher':
      return (
        <group>
          <Solid size={[3.05, 2.35, 2.35]} position={[0, 1.45, 0]} color={dark} />
          <Solid size={[1.8, 0.92, 0.1]} position={[0.12, 1.52, 1.22]} color="#183c42" opacity={0.82} />
          <Solid size={[0.68, 0.34, 0.13]} position={[1.06, 1.35, 1.3]} color={steel} />
          <Solid size={[0.14, 0.72, 0.14]} position={[1.05, 2.58, -0.75]} color={accent} />
          <MachineMechanism kind={kind} accent={accent} running={running} failed={failed} faultColor={faultColor} />
        </group>
      )
    case 'metrology':
      return (
        <group>
          <Solid size={[3.0, 0.28, 2.0]} position={[0, 0.4, 0]} color="#354347" />
          <Solid size={[2.5, 0.18, 1.6]} position={[0, 0.67, 0]} color="#8c9a98" />
          {[-1.12, 1.12].map((x) => <Solid key={x} size={[0.16, 2.25, 0.16]} position={[x, 1.82, -0.35]} color={steel} />)}
          <Solid size={[2.52, 0.15, 0.16]} position={[0, 2.85, -0.35]} color={accent} />
          <MachineMechanism kind={kind} accent={accent} running={running} />
        </group>
      )
    case 'packer':
      return (
        <group>
          <RollerConveyor running={running} />
          <Solid size={[1.1, 1.95, 1.25]} position={[-0.7, 1.75, -0.4]} color={dark} />
          <Solid size={[0.62, 0.72, 0.62]} position={[0.85, 1.18, 0.45]} color="#b78a56" />
          <Solid size={[0.12, 1.2, 0.12]} position={[1.5, 1.28, 0.5]} color={steel} />
          <MachineMechanism kind={kind} accent={accent} running={running} />
        </group>
      )
    case 'conveyor':
      return (
        <group>
          <RollerConveyor running={running} failed={failed} faultColor={faultColor} />
          <Solid size={[0.55, 0.68, 0.55]} position={[-0.85, 1.3, 0]} color="#b88a55" />
          <Solid size={[0.55, 0.68, 0.55]} position={[0.78, 1.3, 0]} color="#b88a55" />
          <Solid size={[0.16, 0.9, 0.16]} position={[1.55, 1.24, -0.66]} color={accent} />
        </group>
      )
  }
}

function MachineStation({
  machine,
  room,
  selected,
  showLabel,
  running,
  factoryState,
  onSelect,
}: {
  machine: FactoryMachine
  room: FactoryRoom
  selected: boolean
  showLabel: boolean
  running: boolean
  factoryState: FactoryState
  onSelect: () => void
}) {
  const status = machineStatus(machine, factoryState)
  const incident = activeIncidents(factoryState).find((item) => item.machineId === machine.id)
  const faultColor = incident?.severity === 'Critical' ? '#ef3434' : '#f0bf45'
  const stationRunning = running && status !== 'Offline' && status !== 'Critical' && status !== 'Paused'
  const failed = Boolean(incident)
  const failurePosition: [number, number, number] = machine.kind === 'conveyor'
    ? [1.62, 0.55, -0.46]
    : machine.kind === 'assembly'
      ? [0.34, 1.25, 0.05]
      : machine.kind === 'palletizer'
        ? [1.15, 3.0, 0]
        : [-0.82, 1.38, 1.31]
  const failureLabelPosition: [number, number, number] = machine.kind === 'conveyor'
    ? [1.55, 1.65, -0.5]
    : machine.kind === 'assembly'
      ? [0.34, 2.2, 0.4]
      : machine.kind === 'palletizer'
        ? [1.2, 4.0, 0]
        : [-0.82, 2.45, 1.7]
  return (
    <group
      position={[machine.x, 0, machine.z]}
      scale={selected ? 1.32 : 1.18}
      onClick={(event: ThreeEvent<MouseEvent>) => { event.stopPropagation(); onSelect() }}
      onPointerOver={() => { document.body.style.cursor = 'pointer' }}
      onPointerOut={() => { document.body.style.cursor = '' }}
    >
      <mesh position={[0, 1.45, 0]}>
        <boxGeometry args={[4.2, 3.5, 3.25]} />
        <meshBasicMaterial transparent opacity={0} depthWrite={false} />
      </mesh>
      <mesh rotation-x={-Math.PI / 2} position-y={0.025}>
        <ringGeometry args={[selected ? 2.3 : 1.98, selected ? 2.52 : 2.12, 48]} />
        <meshBasicMaterial color={incident ? STATUS_COLORS[status] : selected ? '#c0cbcc' : room.accent} transparent opacity={selected || incident ? 0.95 : 0.72} side={THREE.DoubleSide} />
      </mesh>
      <mesh rotation-x={-Math.PI / 2} position-y={0.018}>
        <circleGeometry args={[1.94, 40]} />
        <meshBasicMaterial color={STATUS_COLORS[status]} transparent opacity={incident ? 0.22 : 0.09} depthWrite={false} />
      </mesh>
      <Solid size={[3.8, 0.22, 2.9]} position={[0, 0.18, 0]} color="#20292d" />
      <MachineModel kind={machine.kind} accent={room.accent} running={stationRunning} failed={failed} faultColor={faultColor} />
      {failed && <pointLight position={failurePosition} color={faultColor} intensity={3.5} distance={3} decay={2} />}
      <mesh position={[1.72, 3.05, 0.82]}>
        <sphereGeometry args={[0.13, 14, 10]} />
        <meshStandardMaterial color={STATUS_COLORS[status]} emissive={STATUS_COLORS[status]} emissiveIntensity={0.9} />
      </mesh>
      {showLabel && !selected && (
        <Html position={[0, 3.72, 0]} center distanceFactor={22} zIndexRange={[12, 0]}>
          <div className={`station-tag ${selected ? 'station-tag-selected' : ''}`}>
            <b>{machine.id}</b>
            <span>{machine.name}</span>
            <i style={{ backgroundColor: STATUS_COLORS[status] }} />
          </div>
        </Html>
      )}
      {showLabel && failed && (
        <Html position={failureLabelPosition} center distanceFactor={selected ? 8 : 22} zIndexRange={[14, 0]}>
          <div className="failure-callout" style={{ '--fault-color': faultColor } as CSSProperties}>
            <span>{incident?.severity.toUpperCase()} · {machine.id} · ROOM {room.number}</span>
            <strong>{incident?.component}</strong>
          </div>
        </Html>
      )}
      {showLabel && incident?.technicianId && (
        <Html position={[0, 4.25, 0]} center distanceFactor={selected ? 8 : 22} zIndexRange={[15, 0]}>
          <div className="technician-marker">TECHNICIAN EN ROUTE</div>
        </Html>
      )}
    </group>
  )
}

function RoomWalls({ room, darkTheme, opacity = 1 }: { room: FactoryRoom; darkTheme: boolean; opacity?: number }) {
  const halfW = ROOM_WIDTH / 2
  const halfD = ROOM_DEPTH / 2
  const height = 3.15
  const wallColor = darkTheme ? '#79a1a5' : '#d6e0e5'
  const innerX = room.centerX < 0 ? room.centerX + halfW : room.centerX - halfW
  const gap = 3.5
  const segmentLength = (ROOM_DEPTH - gap) / 2
  return (
    <group>
      <Solid size={[ROOM_WIDTH, height, 0.14]} position={[room.centerX, height / 2, room.centerZ - halfD]} color={wallColor} opacity={0.2 * opacity} metalness={0.25} />
      <Solid size={[ROOM_WIDTH, height, 0.14]} position={[room.centerX, height / 2, room.centerZ + halfD]} color={wallColor} opacity={0.2 * opacity} metalness={0.25} />
      <Solid size={[0.14, height, ROOM_DEPTH]} position={[room.centerX + (room.centerX < 0 ? -halfW : halfW), height / 2, room.centerZ]} color={wallColor} opacity={0.2 * opacity} metalness={0.25} />
      {[-1, 1].map((side) => (
        <Solid
          key={side}
          size={[0.14, height, segmentLength]}
          position={[innerX, height / 2, room.centerZ + side * (gap / 2 + segmentLength / 2)]}
          color={wallColor}
          opacity={0.2 * opacity}
          metalness={0.25}
        />
      ))}
      {[-1, 1].map((side) => (
        <Solid
          key={`door-${side}`}
          size={[0.26, height, 0.16]}
          position={[innerX, height / 2, room.centerZ + side * gap / 2]}
          color={room.accent}
          opacity={opacity}
          metalness={0.56}
        />
      ))}
      <Solid size={[0.24, 0.2, gap]} position={[innerX, height - 0.12, room.centerZ]} color={room.accent} opacity={opacity} />
      <Solid size={[ROOM_WIDTH, 0.16, 0.18]} position={[room.centerX, height + 0.04, room.centerZ - halfD]} color="#849395" opacity={opacity} />
      <Solid size={[ROOM_WIDTH, 0.16, 0.18]} position={[room.centerX, height + 0.04, room.centerZ + halfD]} color="#849395" opacity={opacity} />
      <Solid size={[0.18, 0.16, ROOM_DEPTH]} position={[innerX, height + 0.04, room.centerZ]} color={room.accent} opacity={opacity} />
    </group>
  )
}

function StorageRack({ position, accent, opacity = 1 }: { position: [number, number, number]; accent: string; opacity?: number }) {
  return (
    <group position={position}>
      {[-0.68, 0.68].map((x) => (
        <Solid key={x} size={[0.12, 1.7, 0.12]} position={[x, 0.85, 0]} color={accent} opacity={opacity} />
      ))}
      {[0.25, 0.82, 1.39].map((y) => (
        <Solid key={y} size={[1.55, 0.1, 0.75]} position={[0, y, 0]} color="#667477" opacity={opacity} />
      ))}
      {[0.52, 1.09].map((y, index) => (
        <Solid key={y} size={[0.76, 0.42, 0.62]} position={[index ? 0.35 : -0.35, y, 0]} color={index ? '#8c7354' : '#697c7a'} opacity={opacity} />
      ))}
    </group>
  )
}

function RoomCell({
  room,
  machines,
  selectedId,
  factoryState,
  simulationRunning,
  darkTheme,
  onSelect,
}: {
  room: FactoryRoom
  machines: FactoryMachine[]
  selectedId: string
  factoryState: FactoryState
  simulationRunning: boolean
  darkTheme: boolean
  onSelect: (id: string) => void
}) {
  const stationZ = room.centerZ + 0.7
  const sorted = machines.slice().sort((a, b) => a.x - b.x)
  const showRoomSign = !selectedId
  const focusMode = Boolean(selectedId)
  const selectedRoom = Boolean(selectedId && machines.some((machine) => machine.id === selectedId))
  const roomFade = focusMode ? selectedRoom ? 0.48 : 0.22 : 1
  const floorOpacity = focusMode ? selectedRoom ? 0.36 : 0.08 : 1
  const boundaryOpacity = focusMode ? selectedRoom ? 0.25 : 0.05 : 1
  return (
    <group>
      <Solid size={[ROOM_WIDTH, 0.18, ROOM_DEPTH]} position={[room.centerX, -0.13, room.centerZ]} color={darkTheme ? '#303938' : room.floor} opacity={floorOpacity} metalness={0.08} roughness={0.94} />
      <Solid size={[ROOM_WIDTH, 0.045, 0.12]} position={[room.centerX, -0.018, room.centerZ - ROOM_DEPTH / 2 + 0.42]} color={room.accent} opacity={boundaryOpacity} metalness={0.12} />
      <Solid size={[ROOM_WIDTH, 0.045, 0.12]} position={[room.centerX, -0.018, room.centerZ + ROOM_DEPTH / 2 - 0.42]} color={room.accent} opacity={boundaryOpacity} metalness={0.12} />
      <Solid size={[0.12, 0.045, ROOM_DEPTH - 0.84]} position={[room.centerX - ROOM_WIDTH / 2 + 0.42, -0.018, room.centerZ]} color={room.accent} opacity={boundaryOpacity} metalness={0.12} />
      <Solid size={[0.12, 0.045, ROOM_DEPTH - 0.84]} position={[room.centerX + ROOM_WIDTH / 2 - 0.42, -0.018, room.centerZ]} color={room.accent} opacity={boundaryOpacity} metalness={0.12} />
      <RoomWalls room={room} darkTheme={darkTheme} opacity={roomFade} />
      <mesh position={[room.centerX, 7.5, room.centerZ - 1]}>
        <boxGeometry args={[5.2, 0.14, 0.7]} />
        <meshStandardMaterial
          color="#e8ece5"
          emissive="#d4e5d8"
          emissiveIntensity={focusMode ? selectedRoom ? 0.25 : 0.08 : 0.8}
          transparent={focusMode}
          opacity={roomFade}
        />
      </mesh>
      <pointLight
        position={[room.centerX, 6.7, room.centerZ]}
        color={room.accent}
        intensity={focusMode ? selectedRoom ? 11 : 3 : 34}
        distance={focusMode ? 12 : 20}
        decay={2}
      />
      {showRoomSign && (
        <Html position={[room.centerX, 4.3, room.centerZ - 5.55]} center distanceFactor={27} zIndexRange={[8, 0]}>
          <div className="room-sign" style={{ '--room-accent': room.accent } as CSSProperties}>
            <span>ROOM {room.number}</span>
            <strong>{room.name}</strong>
            <small>{room.process} / {room.id === 'fabrication' ? 'FAB-01' : room.id === 'assembly' ? 'ASM-02' : room.id === 'inspection' ? 'QLT-03' : 'PKG-04'}</small>
          </div>
        </Html>
      )}
      <StorageRack position={[room.centerX - 7.9, 0.02, room.centerZ - 5.05]} accent={room.accent} opacity={roomFade} />
      <StorageRack position={[room.centerX + 7.9, 0.02, room.centerZ - 5.05]} accent={room.accent} opacity={roomFade} />
      {sorted.slice(0, -1).map((machine, index) => (
        <group key={`link-${machine.id}`} position={[(machine.x + sorted[index + 1].x) / 2, 0, stationZ]}>
          <LineTransfer running={simulationRunning} accent={room.accent} />
        </group>
      ))}
      {machines.map((machine) => (
        <group key={machine.id}>
          <Solid size={[4.8, 0.025, 4.35]} position={[machine.x, -0.015, stationZ]} color="#d3a548" opacity={0.14 * (focusMode ? selectedRoom ? 0.4 : 0.15 : 1)} metalness={0.05} />
          <MachineStation
            machine={machine}
            room={room}
            selected={selectedId === machine.id}
            showLabel={!selectedId || selectedId === machine.id}
            running={simulationRunning}
            factoryState={factoryState}
            onSelect={() => onSelect(machine.id)}
          />
          <group position={[machine.x, 0, machine.z]}>
            <FactoryWorker
              accent={room.accent}
              active={simulationRunning && ['Operational', 'Warning'].includes(machineStatus(machine, factoryState))}
              phaseOffset={FACTORY_MACHINES.indexOf(machine) * 1.13}
            />
          </group>
        </group>
      ))}
    </group>
  )
}

function CurvedFactoryBanner() {
  const camera = useThree((state) => state.camera)
  const [visible, setVisible] = useState(true)
  const origin = useMemo(() => new THREE.Vector3(), [])
  const segmentCount = 9
  const halfWidth = 8
  const segmentWidth = (halfWidth * 2) / segmentCount + 0.08

  useFrame(() => {
    const distance = camera.position.distanceTo(origin)
    const showBanner = visible ? distance > 36 : distance >= 42
    setVisible((current) => current === showBanner ? current : showBanner)
  })

  if (!visible) return null

  return (
    <group>
      {Array.from({ length: segmentCount }, (_, index) => {
        const x = -halfWidth + (index / (segmentCount - 1)) * halfWidth * 2
        const z = 25.2 + 0.75 * (1 - (x / halfWidth) ** 2)
        const slope = (-1.5 * x) / (halfWidth * halfWidth)

        return (
          <group key={index} position={[x, 4.35, z]} rotation-y={-Math.atan(slope)}>
            <Solid size={[segmentWidth, 1.72, 0.28]} position={[0, 0, 0]} color="#1b252c" metalness={0.62} roughness={0.3} />
            <Solid size={[segmentWidth, 0.055, 0.32]} position={[0, 0.82, 0]} color="#87999e" metalness={0.72} roughness={0.28} />
            <Solid size={[segmentWidth, 0.055, 0.32]} position={[0, -0.82, 0]} color="#59696f" metalness={0.72} roughness={0.3} />
          </group>
        )
      })}
      <Solid size={[0.24, 3.35, 0.3]} position={[-8.35, 2.68, 25.2]} color="#526167" metalness={0.72} roughness={0.34} />
      <Solid size={[0.24, 3.35, 0.3]} position={[8.35, 2.68, 25.2]} color="#526167" metalness={0.72} roughness={0.34} />
      <Html position={[0, 4.35, 26.12]} center distanceFactor={20} zIndexRange={[20, 0]}>
        <div className="factory-banner">
          <span>GEN TWIN VISION</span>
          <strong>SMART FACTORY</strong>
          <small>FOUR PRODUCTION ROOMS / 12 MACHINES</small>
        </div>
      </Html>
    </group>
  )
}

function FactoryStructure({ darkTheme, focusMode }: { darkTheme: boolean; focusMode: boolean }) {
  const floorColor = darkTheme ? '#272f31' : '#e3e9eb'
  const wallColor = darkTheme ? '#222b2e' : '#dce4e7'
  const frontWallColor = darkTheme ? '#30393a' : '#cbd6da'
  const supportColor = darkTheme ? '#566467' : '#9aa9ad'
  const beamColor = darkTheme ? '#3a4548' : '#aebbc0'
  const floorOpacity = focusMode ? 0.22 : 1
  const wallOpacity = focusMode ? 0.1 : 1
  const structureOpacity = focusMode ? 0.18 : 1
  return (
    <group>
      <CurvedFactoryBanner />
      <Solid size={[66, 0.42, 54]} position={[0, -0.43, 0]} color={floorColor} opacity={floorOpacity} metalness={0.08} roughness={0.94} />
      <Solid size={[66, 5.7, 0.3]} position={[0, 2.6, -27]} color={wallColor} opacity={wallOpacity} />
      <Solid size={[0.3, 5.7, 54]} position={[-33, 2.6, 0]} color={wallColor} opacity={wallOpacity} />
      <Solid size={[0.3, 5.7, 54]} position={[33, 2.6, 0]} color={wallColor} opacity={wallOpacity} />
      <Solid size={[66, 1.5, 0.3]} position={[0, 0.32, 27]} color={frontWallColor} opacity={wallOpacity} />
      {[-30, 30].map((x) => (
        <group key={x}>
          {[-22, 0, 22].map((z) => <Solid key={z} size={[0.42, 7.2, 0.42]} position={[x, 3.55, z]} color={supportColor} opacity={structureOpacity} />)}
          <Solid size={[0.55, 0.3, 50]} position={[x, 7.18, 0]} color={beamColor} opacity={structureOpacity} />
        </group>
      ))}
      {[-24, -12, 0, 12, 24].map((z) => (
        <group key={z}>
          <Solid size={[62, 0.22, 0.22]} position={[0, 7.8, z]} color={beamColor} opacity={structureOpacity} />
          <Solid size={[1.2, 0.08, 0.42]} position={[-17, 7.55, z]} color="#e4ecdf" opacity={structureOpacity} />
          <Solid size={[1.2, 0.08, 0.42]} position={[17, 7.55, z]} color="#e4ecdf" opacity={structureOpacity} />
        </group>
      ))}
      <Solid size={[6, 0.035, 0.16]} position={[0, 0.01, 0]} color="#8a9997" opacity={structureOpacity} />
      <Solid size={[0.16, 0.035, 4.2]} position={[0, 0.01, 0]} color="#8a9997" opacity={structureOpacity} />
      <Solid size={[0.14, 0.04, 48]} position={[-30.8, 0.015, 0]} color="#a08a69" opacity={structureOpacity} />
      <Solid size={[0.14, 0.04, 48]} position={[30.8, 0.015, 0]} color="#a08a69" opacity={structureOpacity} />
      <Solid size={[60, 0.04, 0.14]} position={[0, 0.015, -24.8]} color="#a08a69" opacity={structureOpacity} />
      <Solid size={[60, 0.04, 0.14]} position={[0, 0.015, 24.8]} color="#a08a69" opacity={structureOpacity} />
    </group>
  )
}

function CameraFocus({
  selectedId,
  controls,
}: {
  selectedId: string
  controls: { current: ComponentRef<typeof OrbitControls> | null }
}) {
  const camera = useThree((state) => state.camera)
  const goal = useRef<{ position: THREE.Vector3; target: THREE.Vector3 } | null>(null)

  useEffect(() => {
    const machine = FACTORY_MACHINES.find((item) => item.id === selectedId)
    if (!machine) {
      goal.current = {
        position: new THREE.Vector3(0, 49, 55),
        target: new THREE.Vector3(0, 0.8, 0),
      }
      return
    }

    const target = new THREE.Vector3(machine.x, 1.45, machine.z)
    const room = FACTORY_ROOMS.find((item) => item.id === machine.roomId)
    const defaultOffset = new THREE.Vector3(
      room && room.centerX < 0 ? 3.6 : -3.6,
      6.2,
      room && room.centerZ < 0 ? 4.2 : -4.2,
    )
    const faultOffset = machine.kind === 'finisher'
      ? new THREE.Vector3(-3.6, 5.1, 6.2)
      : machine.kind === 'conveyor'
        ? new THREE.Vector3(5.2, 4.8, -6)
        : machine.kind === 'assembly'
          ? new THREE.Vector3(3.4, 5.3, 5.8)
          : machine.kind === 'palletizer'
            ? new THREE.Vector3(6, 5.3, 2.9)
            : defaultOffset
    goal.current = {
      position: target.clone().add(machine.failurePart ? faultOffset : defaultOffset),
      target,
    }
  }, [selectedId])

  useFrame((_, delta) => {
    const currentGoal = goal.current
    const orbit = controls.current
    if (!currentGoal || !orbit) return

    const blend = 1 - Math.exp(-5 * delta)
    camera.position.lerp(currentGoal.position, blend)
    orbit.target.lerp(currentGoal.target, blend)
    orbit.update()

    if (
      camera.position.distanceTo(currentGoal.position) < 0.05 &&
      orbit.target.distanceTo(currentGoal.target) < 0.05
    ) {
      goal.current = null
    }
  })

  return null
}

function FactoryScene({
  selectedId,
  factoryState,
  simulationRunning,
  darkTheme,
  onSelect,
}: {
  selectedId: string
  factoryState: FactoryState
  simulationRunning: boolean
  darkTheme: boolean
  onSelect: (id: string) => void
}) {
  const controls = useRef<ComponentRef<typeof OrbitControls> | null>(null)
  const initialTarget = useMemo(() => new THREE.Vector3(0, 0.8, 0), [])

  useEffect(() => {
    if (!controls.current) return
    controls.current.enablePan = false
    controls.current.minDistance = 8
    controls.current.maxDistance = 105
    controls.current.minPolarAngle = 0.25
    controls.current.maxPolarAngle = Math.PI / 2.05
  }, [])

  return (
    <Canvas
      shadows
      dpr={[1, 1.5]}
      camera={{ position: [0, 49, 55], fov: 43, near: 0.1, far: 170 }}
      gl={{ antialias: true, powerPreference: 'high-performance' }}
      onPointerMissed={() => onSelect('')}
      aria-label="Interactive factory floor with four separated production rooms"
    >
      <color attach="background" args={[darkTheme ? '#11181a' : '#edf2f4']} />
      <fog attach="fog" args={[darkTheme ? '#11181a' : '#edf2f4', 78, 130]} />
      <hemisphereLight args={darkTheme ? ['#bde6e7', '#222b2d', 1.25] : ['#ffffff', '#b8c5c8', 1.55]} />
      <directionalLight position={[2, 22, 13]} intensity={2.4} castShadow shadow-mapSize-width={2048} shadow-mapSize-height={2048} />
      <pointLight position={[0, 7, 0]} color={darkTheme ? '#76979d' : '#b4dce0'} intensity={selectedId ? 5 : darkTheme ? 18 : 14} distance={selectedId ? 20 : 34} decay={2} />
      <FactoryStructure darkTheme={darkTheme} focusMode={Boolean(selectedId)} />
      {FACTORY_ROOMS.map((room) => (
        <RoomCell
          key={room.id}
          room={room}
          machines={FACTORY_MACHINES.filter((machine) => machine.roomId === room.id)}
          selectedId={selectedId}
          factoryState={factoryState}
          simulationRunning={simulationRunning}
          darkTheme={darkTheme}
          onSelect={onSelect}
        />
      ))}
      <OrbitControls
        ref={controls}
        makeDefault
        target={initialTarget}
        enableDamping
      />
      <CameraFocus selectedId={selectedId} controls={controls} />
    </Canvas>
  )
}

export function FactoryApp({ onLogout }: { onLogout?: () => void } = {}) {
  const { theme } = useTheme()
  const factoryState = useFactoryState()
  const [selectedId, setSelectedId] = useState(() => {
    const machineId = new URLSearchParams(window.location.search).get('machine')
    return machineId && FACTORY_MACHINES.some((machine) => machine.id === machineId) ? machineId : ''
  })
  const { running, tick } = factoryState
  const pausedIds = new Set(factoryState.pausedMachineIds)
  const [search, setSearch] = useState('')
  const [alertsOpen, setAlertsOpen] = useState(false)
  const [dismissedAssignments, setDismissedAssignments] = useState<string[]>(() => {
    const stored = window.sessionStorage.getItem('gentwin.dismissed-assignments')
    return stored ? JSON.parse(stored) as string[] : []
  })
  const [forcedAssignmentId, setForcedAssignmentId] = useState<string | null>(null)
  const activePath = window.location.pathname === '/' ? '/app/overview' : window.location.pathname

  useEffect(() => {
    if (!running) return
    const timer = window.setInterval(advanceSimulation, 1200)
    return () => window.clearInterval(timer)
  }, [running])

  const selectedMachine = FACTORY_MACHINES.find((machine) => machine.id === selectedId)
  const selectedRoom = FACTORY_ROOMS.find((room) => room.id === selectedMachine?.roomId)
  const selectedMachineHealth = selectedMachine ? selectedMachine.health : 0
  const selectedMachineOutput = selectedMachine
    ? selectedMachine.output + (running && ['Operational', 'Warning'].includes(machineStatus(selectedMachine, factoryState)) ? tick * 2 : 0)
    : 0
  const selectedMachineStatus = selectedMachine ? machineStatus(selectedMachine, factoryState) : null
  const selectedTelemetry = selectedMachine ? factoryState.telemetry[selectedMachine.id] : undefined
  const selectedIncident = selectedMachine
    ? activeIncidents(factoryState).find((incident) => incident.machineId === selectedMachine.id)
    : undefined
  const selectedMachineProducing = selectedMachine
    ? ['Operational', 'Warning'].includes(selectedMachineStatus ?? '') && !pausedIds.has(selectedMachine.id)
    : false
  const selectedMachineUtilization = running && selectedMachineProducing ? 82 + (tick % 7) : 0
  const performancePoints = selectedMachine
    ? Array.from({ length: 12 }, (_, index) => {
      const sampleTick = Math.max(0, tick - (11 - index))
      const utilization = selectedMachineProducing ? 82 + (sampleTick % 7) : 0
      return `${18 + index * 22},${64 - utilization * 0.48}`
    }).join(' ')
    : ''
  const activeAlerts = activeIncidents(factoryState)
  const runningCount = FACTORY_MACHINES.filter((machine) => ['Operational', 'Warning'].includes(machineStatus(machine, factoryState))).length
  const warningCount = activeAlerts.filter((incident) => incident.severity !== 'Critical').length
  const criticalCount = activeAlerts.filter((incident) => incident.severity === 'Critical').length
  const openCount = activeAlerts.length
  const incidentAwaitingAssignment = activeAlerts.find((incident) =>
    incident.severity === 'Critical' &&
    incident.status === 'Awaiting Human Verification' &&
    !dismissedAssignments.includes(incident.id))
  const assignmentIncident = forcedAssignmentId
    ? factoryState.incidents.find((incident) =>
        incident.id === forcedAssignmentId && incident.status === 'Awaiting Human Verification')
    : incidentAwaitingAssignment
  const matchingMachines = useMemo(() => {
    const query = search.trim().toLowerCase()
    if (!query) return []
    return FACTORY_MACHINES.filter((machine) => `${machine.id} ${machine.name} ${machine.line}`.toLowerCase().includes(query)).slice(0, 5)
  }, [search])

  const openMachine = (machineId: string) => {
    setSearch('')
    if (activePath === '/app/overview') {
      setSelectedId(machineId)
      return
    }
    window.location.assign(`/app/overview?machine=${encodeURIComponent(machineId)}`)
  }

  const toggleMachine = (machine: FactoryMachine) => {
    if (machineStatus(machine, factoryState) !== 'Operational' && !pausedIds.has(machine.id)) return
    toggleMachinePause(machine.id)
  }

  const resetFactory = resetSimulationClock
  const dismissAssignment = (incidentId: string) => {
    const next = [...new Set([...dismissedAssignments, incidentId])]
    window.sessionStorage.setItem('gentwin.dismissed-assignments', JSON.stringify(next))
    setDismissedAssignments(next)
    setForcedAssignmentId(null)
  }
  const assignAndClose = (incidentId: string, technicianId: string) => {
    assignTechnician(incidentId, technicianId)
    setDismissedAssignments((current) => {
      const next = current.filter((id) => id !== incidentId)
      window.sessionStorage.setItem('gentwin.dismissed-assignments', JSON.stringify(next))
      return next
    })
    setForcedAssignmentId(null)
  }

  return (
    <div className="factory-app">
      <header className="topbar">
        <div className="topbar-status"><i /> SIMULATION ONLINE <span>NO HARDWARE CONNECTED</span></div>
        <ThemeToggle className="console-theme-toggle" />
        <div className="alert-menu">
          <button
            aria-expanded={alertsOpen}
            aria-label={`View ${openCount} active machine alerts`}
            className={`alert-trigger ${openCount ? 'alert-trigger-active' : ''}`}
            onClick={() => setAlertsOpen((value) => !value)}
            type="button"
          >
            <span className="alert-bell" aria-hidden="true">!</span>
            <span>ALERTS</span>
            <b>{openCount}</b>
          </button>
          {alertsOpen && (
            <div className="alert-popover" role="dialog" aria-label="Active machine alerts">
              <div className="alert-popover-heading">
                <span>ACTIVE MACHINE ALERTS</span>
                <a href="/app/incidents">View all</a>
              </div>
              {activeAlerts.length ? activeAlerts.map((incident) => {
                const machine = FACTORY_MACHINES.find((item) => item.id === incident.machineId)
                if (!machine) return null
                const status = incident.severity
                const room = FACTORY_ROOMS.find((item) => item.id === machine.roomId)
                return (
                  <button
                    className="alert-popover-item"
                    key={incident.id}
                    onClick={() => { setAlertsOpen(false); openMachine(machine.id) }}
                    type="button"
                  >
                    <i className={`alert-status alert-status-${status.toLowerCase()}`} />
                    <span><b>{machine.id} / {machine.name}</b><small>{room?.name} · {incident.component} · {incident.latency.toFixed(2)} ms</small></span>
                    <em>{incident.severity}</em>
                  </button>
                )
              }) : <p className="alert-popover-empty">No active machine conditions.</p>}
              <div className="alert-popover-note">SIMULATED CONDITIONS · NO HARDWARE CONNECTED</div>
            </div>
          )}
        </div>
        <label className="machine-search">
          <span aria-hidden="true">⌕</span>
          <input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search machines or lines" />
          <kbd>CTRL K</kbd>
          {matchingMachines.length > 0 && (
            <div className="search-results">
              {matchingMachines.map((machine) => (
                <button key={machine.id} onClick={() => openMachine(machine.id)}>
                  <b>{machine.id}</b><span>{machine.name}</span>
                </button>
              ))}
            </div>
          )}
        </label>
        <div className="user-badge">
          <span>VT</span> V. TAYLOR
          {onLogout && <button className="logout-button" onClick={onLogout} type="button">Log out</button>}
        </div>
      </header>

      <div className="app-workspace">
        <aside className="sidebar" aria-label="GenTwin Vision navigation">
          <a className="sidebar-brand" href="/app/overview">
            <div className="brand-mark"><span /><span /><span /></div>
            <span><strong>GenTwin Vision</strong><small>MONITOR</small></span>
          </a>
          <nav className="sidebar-sections">
            {NAV_SECTIONS.map((section) => (
              <section className="sidebar-section" key={section.title}>
                <h2 className="sidebar-section-title">{section.title}</h2>
                <div className="sidebar-links">
                  {section.links.map((link) => {
                    const current = activePath === link.href
                    return (
                    <a
                      key={link.label}
                      className={`sidebar-link ${current ? 'sidebar-link-current' : ''}`}
                      href={link.href}
                      aria-current={current ? 'page' : undefined}
                    >
                      <span className="nav-icon">{link.icon}</span>
                      <span>{link.label}</span>
                      {link.href === '/app/incidents' && openCount > 0 && <span className="nav-alert-count">{openCount}</span>}
                      {current && <small>CURRENT PAGE</small>}
                    </a>
                    )
                  })}
                </div>
              </section>
            ))}
          </nav>
          <div className="sidebar-footer">
            <span><i /> FACTORY SIMULATION</span>
            <b>4 ROOMS <em>/</em> 12 STATIONS</b>
          </div>
        </aside>

        <main className="factory-main">
        {activePath === '/app/overview' ? (
          <>
        <div className="page-heading">
          <div>
            <div className="eyebrow">DIGITAL TWIN / FACTORY FLOOR</div>
            <h1>Smart Factory Overview</h1>
            <p>Four independent production rooms, each with dedicated stations and clear safety spacing.</p>
          </div>
          <div className="simulation-controls">
            <button className={`control-button ${running ? 'control-active' : ''}`} onClick={() => setSimulationRunning(!running)}>
              <span className="control-icon">{running ? 'II' : '>'}</span>{running ? 'Pause simulation' : 'Resume simulation'}
            </button>
            <button className="icon-button" onClick={resetFactory} aria-label="Reset factory simulation">RESET</button>
          </div>
        </div>

        <section className="metrics" aria-label="Factory summary">
          <div className="metric-card"><span>TOTAL MACHINES</span><strong>12</strong><small>Across 4 production lines</small></div>
          <div className="metric-card"><span>RUNNING</span><strong className="green-text">{runningCount}<i> / 12</i></strong><small>Active or operating with warning</small></div>
          <div className="metric-card"><span>WARNINGS</span><strong className={warningCount ? 'amber-text' : ''}>{warningCount}</strong><small>Latency ≥ 0.50 ms</small></div>
          <div className="metric-card"><span>CRITICAL</span><strong className={criticalCount ? 'critical-text' : ''}>{criticalCount}</strong><small>Latency &gt; 1.00 ms</small></div>
          <div className="metric-card"><span>OPEN INCIDENTS</span><strong>{openCount}</strong><small>Including auto recovery tasks</small></div>
          <div className="metric-card"><span>FACTORY HEALTH</span><strong>{Math.round(FACTORY_MACHINES.reduce((sum, machine) => sum + machine.health, 0) / FACTORY_MACHINES.length)}<i>%</i></strong><small>{running ? 'Live simulation' : 'Simulation paused'}</small></div>
        </section>

        <section className={`alert-strip ${openCount ? 'alert-strip-open' : 'alert-strip-clear'}`} aria-label="Current machine alerts">
          <div className="alert-strip-heading">
            <span className="alert-strip-indicator" />
            <strong>{openCount ? `${openCount} active machine alerts` : 'No active machine alerts'}</strong>
            <span>{openCount ? 'Review affected stations' : 'All simulated stations are clear'}</span>
            <a href="/app/incidents">Incidents <span aria-hidden="true">→</span></a>
          </div>
          {openCount > 0 && (
            <div className="alert-strip-items">
              {activeAlerts.map((incident) => {
                const machine = FACTORY_MACHINES.find((item) => item.id === incident.machineId)
                if (!machine) return null
                return (
                  <button
                    className={`alert-strip-item alert-strip-${incident.severity.toLowerCase()}`}
                    key={incident.id}
                    onClick={() => openMachine(machine.id)}
                    type="button"
                  >
                    <i /> <b>{machine.id}</b> {machine.name} · {incident.component} <span>{incident.severity} {incident.latency.toFixed(2)} ms</span>
                  </button>
                )
              })}
            </div>
          )}
        </section>

        <section className="floor-workspace">
          <div className="scene-panel">
            <div className="scene-heading">
              <div><span className="live-dot" /> LIVE DIGITAL TWIN <span className="scene-divider">/</span> TOP-DOWN FLOOR VIEW</div>
              <div className="scene-tools"><span>ORBIT: DRAG</span><span>ZOOM: SCROLL</span><span>SELECT: CLICK</span></div>
            </div>
            {selectedMachine && selectedRoom && (
              <div className="scene-context-bar" aria-live="polite">
                <span>ROOM {selectedRoom.number}</span>
                <b aria-hidden="true">→</b>
                <strong>MACHINE {selectedMachine.id}</strong>
                <button onClick={() => setSelectedId('')} type="button">Reset view</button>
              </div>
            )}
            <div className="canvas-wrap">
              <FactoryScene selectedId={selectedId} factoryState={factoryState} simulationRunning={running} darkTheme={theme === 'dark'} onSelect={setSelectedId} />
              <div className="scene-note"><span className="door-marker" /> CLEAR CENTRAL AISLE <span>·</span> OPERATORS + BELT FLOW SIMULATED</div>
            </div>
            <div className="room-legend">
              {FACTORY_ROOMS.map((room) => (
                <div key={room.id}><i style={{ backgroundColor: room.accent }} /><b>ROOM {room.number}</b><span>{room.name}</span><small>3 stations</small></div>
              ))}
            </div>
          </div>

          <aside className="inspector">
            {selectedMachine && selectedRoom ? (
              <section className="machine-inspector">
                <div className="panel-kicker">SELECTED STATION</div>
                <div className="machine-title">
                  <div className="machine-avatar" style={{ '--room-accent': selectedRoom.accent } as CSSProperties}>
                    {selectedRoom.number}
                  </div>
                  <div><h2>{selectedMachine.name}</h2><p>{selectedMachine.id} <span>·</span> {selectedMachine.line}</p></div>
                </div>
                <div className="machine-status">
                  <i style={{ backgroundColor: STATUS_COLORS[selectedMachineStatus ?? selectedMachine.status] }} />
                  {selectedMachineStatus}
                  <span>{selectedMachineHealth}% health</span>
                </div>
                <div className="room-chip" style={{ '--room-accent': selectedRoom.accent } as CSSProperties}>
                  ROOM {selectedRoom.number} <span>{selectedRoom.name}</span>
                </div>
                <div className="sensor-grid">
                  <Sensor name="Latency" value={(selectedIncident?.latency ?? selectedTelemetry?.latency ?? 0).toFixed(2)} unit={`ms / ${selectedTelemetry?.threshold.toFixed(2) ?? '1.00'} limit`} />
                  <Sensor name="Temperature" value={(selectedTelemetry?.temperature ?? 0).toFixed(1)} unit="°C" />
                  <Sensor name="Vibration" value={(selectedTelemetry?.vibration ?? 0).toFixed(2)} unit="mm/s" />
                  <Sensor name="Pressure" value={(selectedTelemetry?.pressure ?? 0).toFixed(1)} unit="bar" />
                  <Sensor name="Operating speed" value={selectedMachine.speed.toLocaleString()} unit="RPM" />
                  <Sensor name="Production count" value={selectedMachineOutput.toLocaleString()} unit="units" />
                  <Sensor name="Utilization" value={String(selectedMachineUtilization)} unit="%" />
                </div>
                <section className="station-performance" aria-label="Selected station performance">
                  <div className="performance-heading">
                    <h3>Selected Station Performance</h3>
                    <span>SIMULATED</span>
                  </div>
                  <p>Production utilization · recent simulation ticks</p>
                  <svg className="performance-chart" viewBox="0 0 280 82" role="img" aria-label="Simulated machine utilization over the last 12 ticks">
                    <line className="performance-gridline" x1="18" y1="16" x2="260" y2="16" />
                    <line className="performance-gridline" x1="18" y1="40" x2="260" y2="40" />
                    <line className="performance-gridline" x1="18" y1="64" x2="260" y2="64" />
                    <text className="performance-range" x="0" y="19">100%</text>
                    <text className="performance-range" x="7" y="67">0%</text>
                    <polyline className="performance-line" points={performancePoints} />
                  </svg>
                  <div className="performance-axis"><span>12 ticks ago</span><span>Now</span></div>
                </section>
                {selectedIncident ? (
                  <div className={`machine-incident-summary incident-${selectedIncident.severity.toLowerCase()}`}>
                    <b>{selectedIncident.severity} · {selectedIncident.status}</b>
                    <span>{selectedIncident.component} · {selectedIncident.latency.toFixed(2)} ms / {selectedIncident.threshold.toFixed(2)} ms threshold</span>
                    {selectedIncident.status === 'Automatic Recovery in Progress' && (
                      <span className="recovery-progress"><i style={{ width: `${selectedIncident.recoveryProgress}%` }} /></span>
                    )}
                    <a href="/app/incidents">Open incident workflow →</a>
                  </div>
                ) : (
                  <>
                    <button
                      className="station-control"
                      disabled={selectedMachineStatus !== 'Operational' && !pausedIds.has(selectedMachine.id)}
                      onClick={() => toggleMachine(selectedMachine)}
                    >
                      {pausedIds.has(selectedMachine.id) ? 'Resume this station' : 'Pause this station'}
                    </button>
                    {selectedMachineStatus !== 'Operational' && <p className="control-help">Individual controls are disabled for non-operational stations.</p>}
                  </>
                )}
                <p className="simulation-disclaimer">Simulated sensor data only. Controls affect this digital twin, not physical equipment.</p>
              </section>
            ) : (
              <div className="empty-inspector">Select a station in the 3D factory to inspect it.</div>
            )}

            <section className="room-list">
              <div className="panel-heading"><div><span className="panel-kicker">PRODUCTION AREAS</span><h3>Room directory</h3></div><b>04</b></div>
              {FACTORY_ROOMS.map((room) => {
                const roomMachines = FACTORY_MACHINES.filter((machine) => machine.roomId === room.id)
                const roomAlerts = roomMachines.filter((machine) => ['Warning', 'Critical'].includes(machineStatus(machine, factoryState))).length
                return (
                  <button className={`room-row ${selectedRoom?.id === room.id ? 'room-row-active' : ''}`} key={room.id} onClick={() => setSelectedId(roomMachines[0].id)}>
                    <i style={{ backgroundColor: room.accent }} />
                    <span><b>{room.number} / {room.name}</b><small>{room.process}</small></span>
                    <em>{roomAlerts ? `${roomAlerts} alert${roomAlerts > 1 ? 's' : ''}` : '3 ready'}</em>
                  </button>
                )
              })}
            </section>
          </aside>
        </section>
        <footer className="status-footer">
          <span><i /> Digital twin active</span>
          <span>12 MACHINE MODELS</span>
          <span>4 ISOLATED PRODUCTION ROOMS</span>
          <span>DATA MODE: SIMULATED</span>
        </footer>
          </>
        ) : (
          <LocalModulePage
            path={activePath}
            search={search}
            tick={tick}
            factoryState={factoryState}
            onOpenAssignment={setForcedAssignmentId}
          />
        )}
        </main>
      </div>
      {assignmentIncident && (
        <AssignTechnicianModal
          key={assignmentIncident.id}
          incident={assignmentIncident}
          onAssign={assignAndClose}
          onClose={() => dismissAssignment(assignmentIncident.id)}
        />
      )}
    </div>
  )
}

function Sensor({ name, value, unit }: { name: string; value: string; unit: string }) {
  return (
    <div className="sensor-card">
      <span>{name}</span>
      <strong>{value}<small> {unit}</small></strong>
    </div>
  )
}

function AssignTechnicianModal({
  incident,
  onAssign,
  onClose,
}: {
  incident: FactoryIncident
  onAssign: (incidentId: string, technicianId: string) => void
  onClose: () => void
}) {
  const machine = FACTORY_MACHINES.find((item) => item.id === incident.machineId)
  const room = roomFor(incident.machineId)
  const technicians = techniciansFor()
  const availableTechnicians = technicians.filter((technician) => technician.available)
  const [technicianId, setTechnicianId] = useState(availableTechnicians[0]?.id ?? '')
  const [error, setError] = useState('')

  useEffect(() => {
    if (technicianId && availableTechnicians.some((technician) => technician.id === technicianId)) return
    setTechnicianId(availableTechnicians[0]?.id ?? '')
  }, [incident.id, technicianId, availableTechnicians.map((technician) => technician.id).join(',')])

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [incident.id, onClose])

  if (!machine || !room) return null

  const submitAssignment = () => {
    const currentTechnician = techniciansFor().find((technician) => technician.id === technicianId)
    if (!currentTechnician?.available) {
      const nextAvailable = techniciansFor().find((technician) => technician.available)
      setTechnicianId(nextAvailable?.id ?? '')
      setError(nextAvailable
        ? 'That technician was just assigned elsewhere. A currently available technician has been selected.'
        : 'No technicians are currently available.')
      return
    }
    try {
      onAssign(incident.id, technicianId)
      setError('')
    } catch (assignmentError) {
      setError(assignmentError instanceof Error ? assignmentError.message : 'Technician assignment failed.')
    }
  }

  return (
    <div className="modal-backdrop" role="presentation" onClick={(event) => {
      if (event.target === event.currentTarget) onClose()
    }}>
      <section className="assignment-modal" role="dialog" aria-modal="true" aria-labelledby="assignment-title" onClick={(event) => event.stopPropagation()}>
        <button className="assignment-close" type="button" onClick={onClose} aria-label="Close technician assignment">×</button>
        <div className="modal-critical-mark">!</div>
        <div className="panel-kicker">CRITICAL LATENCY FAULT · {incident.id}</div>
        <h2 id="assignment-title">Assign a technician</h2>
        <p className="assignment-intro">Human verification is required. This simulated machine will remain in a critical state until the technician completes the repair and an operator verifies recovery.</p>
        <div className="assignment-details">
          <div><span>MACHINE</span><strong>{machine.id} · {machine.name}</strong></div>
          <div><span>ROOM / LINE</span><strong>{room.number} · {room.name} / {machine.line}</strong></div>
          <div><span>DETECTED LATENCY / LIMIT</span><strong>{incident.latency.toFixed(2)} ms / {incident.threshold.toFixed(2)} ms</strong></div>
          <div><span>AFFECTED COMPONENT</span><strong>{incident.component}</strong></div>
          <div><span>ERROR DESCRIPTION</span><strong>{incident.description}</strong></div>
          <div><span>PROBABLE CAUSE</span><strong>{incident.probableCause}</strong></div>
          <div><span>SUGGESTED CORRECTIVE ACTION</span><strong>{incident.correctiveAction}</strong></div>
        </div>
        <label className="assignment-select-label" htmlFor="technician-select">Available technician</label>
        <select
          id="technician-select"
          value={technicianId}
          onChange={(event) => setTechnicianId(event.target.value)}
          disabled={!availableTechnicians.length}
        >
          {availableTechnicians.map((technician) => (
            <option key={technician.id} value={technician.id}>
              {technician.name} · {technician.specialty}
            </option>
          ))}
          {!availableTechnicians.length && <option value="">No technicians are currently available</option>}
        </select>
        {error && <p className="form-error" role="alert">{error}</p>}
        <button className="assignment-submit" type="button" disabled={!technicianId || !availableTechnicians.length} onClick={submitAssignment}>
          Assign technician and create task
        </button>
        <small className="assignment-simulation-note">SIMULATED WORKFLOW ONLY · NO PHYSICAL EQUIPMENT IS CONNECTED</small>
      </section>
    </div>
  )
}
