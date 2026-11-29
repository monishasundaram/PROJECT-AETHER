import type { LinkKind } from '../schema'
import type { AssemblySpec, MateDef, PortType } from './spec'

type Side = readonly [part: string, port: PortType]

/** mate(id, base side, installed side, kind). The mating point is the installed part's seat. */
const mate = (id: string, base: Side, fit: Side, kind: LinkKind, note?: string): MateDef => ({
  id,
  base: { part: base[0], port: base[1] },
  fit: { part: fit[0], port: fit[1] },
  kind,
  note,
})

export const motorAssembly: AssemblySpec = {
  modelId: 'induction-motor',
  anchor: 'housing',
  mates: [
    mate('feet', ['housing', 'flat'], ['feet', 'flat'], 'bolted'),
    mate('terminal', ['housing', 'flat'], ['terminal_box', 'flat'], 'bolted'),
    mate('stator', ['housing', 'bore'], ['stator_core', 'spigot'], 'press-fit'),
    mate('cap_f', ['housing', 'flat'], ['cap_front', 'flat'], 'bolted'),
    mate('cap_r', ['housing', 'flat'], ['cap_rear', 'flat'], 'bolted'),
    mate('wind_f', ['stator_core', 'flat'], ['winding_front', 'flat'], 'seated', 'Wound through the core slots'),
    mate('wind_r', ['stator_core', 'flat'], ['winding_rear', 'flat'], 'seated', 'Wound through the core slots'),
    mate('rotor', ['shaft', 'spigot'], ['rotor_core', 'bore'], 'press-fit'),
    mate('key', ['shaft', 'keyway'], ['key', 'key'], 'keyed'),
    mate('brg_f_shaft', ['shaft', 'spigot'], ['bearing_front', 'bore'], 'press-fit'),
    mate('brg_r_shaft', ['shaft', 'spigot'], ['bearing_rear', 'bore'], 'press-fit'),
    mate('brg_f_seat', ['cap_front', 'bore'], ['bearing_front', 'spigot'], 'seated'),
    mate('brg_r_seat', ['cap_rear', 'bore'], ['bearing_rear', 'spigot'], 'seated'),
    mate('fan', ['shaft', 'spigot'], ['fan', 'bore'], 'clamped'),
    mate('cover', ['cap_rear', 'flat'], ['fan_cover', 'flat'], 'bolted'),
  ],
  after: {
    shaft: ['stator_core'], // slides through the finished stator
    cap_front: ['shaft'], // end shields close over the shaft
    cap_rear: ['shaft'],
    fan: ['bearing_rear'],
    fan_cover: ['fan'], // the cover goes on last
  },
}

export const engineAssembly: AssemblySpec = {
  modelId: 'single-cylinder-engine',
  anchor: 'crankcase',
  mates: [
    mate('sump', ['crankcase', 'flat'], ['sump', 'flat'], 'bolted'),
    mate('crank', ['crankcase', 'bore'], ['crankshaft', 'spigot'], 'seated', 'Runs in main bearings'),
    mate('flywheel', ['crankshaft', 'spigot'], ['flywheel', 'bore'], 'keyed'),
    mate('conrod', ['crankshaft', 'spigot'], ['conrod', 'bore'], 'seated', 'Crank pin journal'),
    mate('barrel', ['crankcase', 'flat'], ['barrel', 'flat'], 'bolted'),
    mate('piston_pin', ['conrod', 'bore'], ['piston', 'spigot'], 'pinned', 'Piston pin'),
    mate('piston_bore', ['barrel', 'bore'], ['piston', 'spigot'], 'sliding'),
    mate('head', ['barrel', 'flat'], ['head', 'flat'], 'bolted'),
    mate('cover', ['head', 'flat'], ['valve_cover', 'flat'], 'bolted'),
    mate('intake', ['head', 'bore'], ['intake_valve', 'spigot'], 'sliding', 'Moves in a valve guide'),
    mate('exhaust', ['head', 'bore'], ['exhaust_valve', 'spigot'], 'sliding', 'Moves in a valve guide'),
    mate('plug', ['head', 'thread_int'], ['spark_plug', 'thread_ext'], 'threaded'),
  ],
}

export const motherboardAssembly: AssemblySpec = {
  modelId: 'desktop-motherboard',
  anchor: 'board',
  mates: [
    mate('socket', ['board', 'flat'], ['cpu_socket', 'flat'], 'mounted', 'Soldered'),
    mate('cpu', ['cpu_socket', 'flat'], ['cpu', 'flat'], 'seated'),
    mate('heatsink', ['cpu', 'flat'], ['heatsink', 'flat'], 'clamped', 'Thermal paste between them'),
    mate('cpu_fan', ['heatsink', 'flat'], ['cpu_fan', 'flat'], 'clamped'),
    mate('slot1', ['board', 'flat'], ['ram_slot_1', 'flat'], 'mounted', 'Soldered'),
    mate('slot2', ['board', 'flat'], ['ram_slot_2', 'flat'], 'mounted', 'Soldered'),
    mate('ram1', ['ram_slot_1', 'slot'], ['ram_1', 'blade'], 'seated'),
    mate('ram2', ['ram_slot_2', 'slot'], ['ram_2', 'blade'], 'seated'),
    mate('pcie', ['board', 'flat'], ['pcie_slot', 'flat'], 'mounted', 'Soldered'),
    mate('m2', ['board', 'flat'], ['m2_ssd', 'flat'], 'mounted'),
    mate('vrm', ['board', 'flat'], ['vrm_heatsink', 'flat'], 'mounted'),
    mate('atx', ['board', 'flat'], ['atx_power', 'flat'], 'mounted', 'Soldered'),
    mate('chipset', ['board', 'flat'], ['chipset_heatsink', 'flat'], 'mounted'),
    mate('battery', ['board', 'flat'], ['battery', 'flat'], 'seated'),
  ],
}

export const ASSEMBLY_SPECS: readonly AssemblySpec[] = [engineAssembly, motherboardAssembly, motorAssembly]

export const getAssemblySpec = (modelId: string): AssemblySpec | undefined =>
  ASSEMBLY_SPECS.find((s) => s.modelId === modelId)