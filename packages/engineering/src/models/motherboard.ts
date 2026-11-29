import { asm, part } from '../builders'
import type { ModelDef, Vec3 } from '../schema'

const UP: Vec3 = [0, 1, 0]

export const motherboard: ModelDef = {
  id: 'desktop-motherboard',
  name: 'Desktop motherboard',
  category: 'Electronics',
  description:
    'Simplified model of a desktop PC motherboard with a processor, cooler and memory. Illustrative layout, not a specific board.',
  source: 'procedural',
  dataQuality: 'sample',
  restY: 0.05,
  components: [
    asm('motherboard', 'Motherboard assembly', null, 'Connects the processor, memory, storage and expansion cards into one system.', 'Circuit board with the main subsystems mounted on it.'),
    asm('cpu_assembly', 'Processor assembly', 'motherboard', 'Runs programs and keeps itself cool.', 'Socket, processor, heatsink and fan.'),
    asm('memory', 'Memory subsystem', 'motherboard', 'Provides fast working memory for the processor.', 'Two memory slots, each holding a module.'),
    asm('expansion', 'Expansion and storage', 'motherboard', 'Adds graphics, storage and other capabilities.', 'Expansion slot and solid-state storage module.'),
    asm('support', 'Power and support', 'motherboard', 'Supplies power and manages data flow between components.', 'Power-stage heatsink, power connector, chipset heatsink and backup battery.'),

    part({
      id: 'board', name: 'Printed circuit board', parent: 'motherboard',
      shape: { type: 'box', size: [3.2, 0.06, 2.8] }, at: [0, 0, 0], color: '#14532d', push: [UP, 0],
      fn: 'Supports the components and routes signals and power between them through copper layers.',
      about: 'The base of the assembly. Individual traces and layers are not modelled.',
      material: 'Fibreglass-epoxy laminate with copper (typical)',
    }),

    part({
      id: 'cpu_socket', name: 'CPU socket', parent: 'cpu_assembly',
      shape: { type: 'box', size: [0.6, 0.08, 0.6] }, at: [-0.3, 0.07, -0.2], color: '#1e293b', push: [UP, 0.3],
      fn: 'Holds the processor and connects its contacts to the board.',
      about: 'Soldered to the board. A retention mechanism clamps the processor down.',
      material: 'Plastic housing with metal contacts (typical)',
    }),
    part({
      id: 'cpu', name: 'Processor (CPU)', parent: 'cpu_assembly',
      shape: { type: 'box', size: [0.45, 0.04, 0.45] }, at: [-0.3, 0.13, -0.2], color: '#94a3b8', push: [UP, 0.75],
      fn: 'Executes program instructions.',
      about: 'Seats in the socket. The silicon die is under a metal heat spreader.',
      material: 'Silicon die under a metal heat spreader (typical)',
    }),
    part({
      id: 'heatsink', name: 'CPU heatsink', parent: 'cpu_assembly',
      shape: { type: 'box', size: [0.7, 0.35, 0.7] }, at: [-0.3, 0.33, -0.2], color: '#64748b', push: [UP, 1.25],
      fn: 'Conducts heat away from the processor into fins that release it to the air.',
      about: 'Sits on the processor with thermal paste between them. Individual fins are not modelled.',
      material: 'Aluminium or copper (typical)',
    }),
    part({
      id: 'cpu_fan', name: 'CPU fan', parent: 'cpu_assembly',
      shape: { type: 'cylinder', radius: 0.28, height: 0.08 }, at: [-0.3, 0.56, -0.2], color: '#1e293b', push: [UP, 1.8],
      fn: 'Moves air through the heatsink fins to remove more heat.',
      about: 'Mounted on top of the heatsink. Blades are not modelled.',
      material: 'Plastic (typical)',
    }),

    part({
      id: 'ram_slot_1', name: 'Memory slot A', parent: 'memory',
      shape: { type: 'box', size: [0.1, 0.12, 1.3] }, at: [0.7, 0.09, -0.2], color: '#0f172a', push: [UP, 0.15],
      fn: 'Holds a memory module and connects it to the memory controller.',
      about: 'A long slot with retention clips at each end (clips not modelled).',
      material: 'Plastic housing with metal contacts (typical)',
    }),
    part({
      id: 'ram_slot_2', name: 'Memory slot B', parent: 'memory',
      shape: { type: 'box', size: [0.1, 0.12, 1.3] }, at: [0.9, 0.09, -0.2], color: '#0f172a', push: [UP, 0.15],
      fn: 'Holds a memory module and connects it to the memory controller.',
      about: 'A long slot with retention clips at each end (clips not modelled).',
      material: 'Plastic housing with metal contacts (typical)',
    }),
    part({
      id: 'ram_1', name: 'Memory module A', parent: 'memory',
      shape: { type: 'box', size: [0.04, 0.5, 1.2] }, at: [0.7, 0.36, -0.2], color: '#0e7490', push: [UP, 1.0],
      fn: 'Provides fast temporary working memory.',
      about: 'Pushes into the slot edge-first. Memory chips are not modelled.',
      material: 'Circuit board with memory chips (typical)',
    }),
    part({
      id: 'ram_2', name: 'Memory module B', parent: 'memory',
      shape: { type: 'box', size: [0.04, 0.5, 1.2] }, at: [0.9, 0.36, -0.2], color: '#0e7490', push: [UP, 1.0],
      fn: 'Provides fast temporary working memory.',
      about: 'Pushes into the slot edge-first. Memory chips are not modelled.',
      material: 'Circuit board with memory chips (typical)',
    }),

    part({
      id: 'pcie_slot', name: 'Expansion slot (PCIe)', parent: 'expansion',
      shape: { type: 'box', size: [1.6, 0.1, 0.14] }, at: [-0.3, 0.08, 0.7], color: '#111827', push: [UP, 0.15],
      fn: 'Connects expansion cards, such as a graphics card, to the system.',
      about: 'A long slot for cards. Retention latches are not modelled.',
      material: 'Plastic housing with metal contacts (typical)',
    }),
    part({
      id: 'm2_ssd', name: 'M.2 storage module', parent: 'expansion',
      shape: { type: 'box', size: [0.9, 0.03, 0.25] }, at: [-0.9, 0.1, 1.1], color: '#0e7490', push: [UP, 0.6],
      fn: 'Provides solid-state storage.',
      about: 'A small card that mounts flat to the board. Its connector and retaining screw are not modelled.',
      material: 'Circuit board with memory chips (typical)',
    }),

    part({
      id: 'vrm_heatsink', name: 'Power-stage heatsink', parent: 'support',
      shape: { type: 'box', size: [0.2, 0.2, 0.9] }, at: [-1.0, 0.13, -0.2], color: '#475569', push: [[-0.3, 1, 0], 0.6],
      fn: 'Cools the components that convert supply voltage into the voltage the processor uses.',
      about: 'A finned block beside the socket.',
      material: 'Aluminium (typical)',
    }),
    part({
      id: 'atx_power', name: '24-pin power connector', parent: 'support',
      shape: { type: 'box', size: [0.12, 0.25, 0.5] }, at: [1.4, 0.155, -0.2], color: '#e2e8f0', push: [[0.3, 1, 0], 0.5],
      fn: 'Receives power from the power supply.',
      about: 'A latched connector on the board edge.',
      material: 'Plastic housing with metal pins (typical)',
    }),
    part({
      id: 'chipset_heatsink', name: 'Chipset heatsink', parent: 'support',
      shape: { type: 'box', size: [0.4, 0.1, 0.4] }, at: [0.5, 0.08, 1.1], color: '#475569', push: [UP, 0.5],
      fn: 'Cools the chipset, which manages data flow between the processor and peripherals.',
      about: 'Covers the chipset package.',
      material: 'Aluminium (typical)',
    }),
    part({
      id: 'battery', name: 'CMOS battery', parent: 'support',
      shape: { type: 'cylinder', radius: 0.12, height: 0.05 }, at: [1.2, 0.06, 1.0], color: '#cbd5e1', push: [[0.3, 1, 0.2], 0.5],
      fn: 'Keeps the real-time clock and firmware settings powered when the system is off.',
      about: 'A coin cell held in a socket on the board.',
      material: 'Lithium coin cell (typical)',
    }),
  ],
  links: [
    { a: 'cpu_socket', b: 'board', kind: 'mounted', note: 'Soldered' },
    { a: 'cpu', b: 'cpu_socket', kind: 'seated' },
    { a: 'heatsink', b: 'cpu', kind: 'clamped', note: 'Thermal paste between them' },
    { a: 'cpu_fan', b: 'heatsink', kind: 'clamped' },
    { a: 'ram_slot_1', b: 'board', kind: 'mounted', note: 'Soldered' },
    { a: 'ram_slot_2', b: 'board', kind: 'mounted', note: 'Soldered' },
    { a: 'ram_1', b: 'ram_slot_1', kind: 'seated' },
    { a: 'ram_2', b: 'ram_slot_2', kind: 'seated' },
    { a: 'pcie_slot', b: 'board', kind: 'mounted', note: 'Soldered' },
    { a: 'm2_ssd', b: 'board', kind: 'mounted' },
    { a: 'vrm_heatsink', b: 'board', kind: 'mounted' },
    { a: 'atx_power', b: 'board', kind: 'mounted', note: 'Soldered' },
    { a: 'chipset_heatsink', b: 'board', kind: 'mounted' },
    { a: 'battery', b: 'board', kind: 'seated' },
  ],
}