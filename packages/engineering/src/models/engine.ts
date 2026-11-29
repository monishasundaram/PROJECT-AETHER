import { asm, part } from '../builders'
import type { ModelDef, Vec3 } from '../schema'

const AXIS_X: Vec3 = [0, 0, Math.PI / 2]
const AXIS_Z: Vec3 = [Math.PI / 2, 0, 0]

export const engine: ModelDef = {
  id: 'single-cylinder-engine',
  name: 'Single-cylinder engine',
  category: 'Mechanical',
  description:
    'Simplified model of a single-cylinder four-stroke reciprocating engine. Illustrative geometry, not a specific engine.',
  source: 'procedural',
  dataQuality: 'sample',
  restY: 0.8,
  components: [
    asm('engine', 'Engine assembly', null, 'Converts the chemical energy of fuel into rotary mechanical power.', 'Bottom end and top end of a simplified four-stroke engine.'),
    asm('bottom_end', 'Bottom end', 'engine', 'Converts the piston\'s up-and-down motion into rotation and holds the engine oil.', 'Crankcase, crankshaft, connecting rod, flywheel and oil sump.'),
    asm('top_end', 'Top end', 'engine', 'Forms the combustion chamber and controls the flow of gases in and out.', 'Cylinder barrel, piston, cylinder head, valves, valve cover and spark plug.'),

    part({
      id: 'sump', name: 'Oil sump', parent: 'bottom_end',
      shape: { type: 'box', size: [1.0, 0.25, 0.8] }, at: [0, -0.65, 0], color: '#64748b', push: [[0, -1, 0], 1.1],
      fn: 'Collects and stores engine oil at the bottom of the crankcase.',
      about: 'Shallow pan fixed under the crankcase. In a wet-sump engine the oil pump draws lubricant from here.',
      material: 'Pressed steel or cast aluminium (typical)',
    }),
    part({
      id: 'crankcase', name: 'Crankcase', parent: 'bottom_end',
      shape: { type: 'box', size: [1.1, 0.7, 0.9] }, at: [0, -0.2, 0], color: '#94a3b8', opacity: 0.45, push: [[0, -1, 0], 0.5],
      fn: 'Houses the crankshaft and supports the cylinder.',
      about: 'The main body of the bottom end. Shown semi-transparent so the crankshaft and connecting rod are visible inside.',
      material: 'Cast aluminium alloy (typical)',
    }),
    part({
      id: 'crankshaft', name: 'Crankshaft', parent: 'bottom_end',
      shape: { type: 'cylinder', radius: 0.09, height: 1.5 }, rot: AXIS_X, at: [0, -0.2, 0], color: '#e2e8f0', push: [[-1, 0, 0], 1.0],
      fn: 'Converts the connecting rod\'s reciprocating motion into rotary motion.',
      about: 'Turns in main bearings in the crankcase. This model shows it as a plain shaft without crank throws.',
      material: 'Forged steel (typical)',
    }),
    part({
      id: 'flywheel', name: 'Flywheel', parent: 'bottom_end',
      shape: { type: 'cylinder', radius: 0.42, height: 0.12 }, rot: AXIS_X, at: [0.65, -0.2, 0], color: '#475569', push: [[1, 0, 0], 1.0],
      fn: 'Stores rotational energy to smooth out the power pulses of a single-cylinder engine.',
      about: 'A heavy disc fixed to the end of the crankshaft.',
      material: 'Cast iron or steel (typical)',
    }),
    part({
      id: 'conrod', name: 'Connecting rod', parent: 'bottom_end',
      shape: { type: 'box', size: [0.08, 0.7, 0.06] }, at: [0, 0.15, 0], color: '#cbd5e1', push: [[0, 0.15, -1], 1.1],
      fn: 'Links the piston to the crankshaft and transmits force between them.',
      about: 'Its lower end rides on the crank pin and its upper end holds the piston pin.',
      material: 'Forged steel (typical)',
    }),

    part({
      id: 'barrel', name: 'Cylinder barrel', parent: 'top_end',
      shape: { type: 'tube', outerRadius: 0.34, innerRadius: 0.29, height: 0.8 }, at: [0, 0.55, 0], color: '#94a3b8', opacity: 0.5, push: [[0, 1, 0], 0.35],
      fn: 'Guides the piston and contains the combustion pressure.',
      about: 'A hollow cylinder the piston slides inside. Shown semi-transparent.',
      material: 'Cast iron, or aluminium with a liner (typical)',
    }),
    part({
      id: 'piston', name: 'Piston', parent: 'top_end',
      shape: { type: 'cylinder', radius: 0.28, height: 0.3 }, at: [0, 0.5, 0], color: '#38bdf8', push: [[0, 1, 0], 1.0],
      fn: 'Receives the combustion pressure and pushes the connecting rod.',
      about: 'Slides up and down in the barrel. Piston rings, which seal the gap, are not modelled.',
      material: 'Aluminium alloy (typical)',
    }),
    part({
      id: 'head', name: 'Cylinder head', parent: 'top_end',
      shape: { type: 'box', size: [0.8, 0.3, 0.7] }, at: [0, 1.1, 0], color: '#64748b', opacity: 0.6, push: [[0, 1, 0], 1.3],
      fn: 'Seals the top of the cylinder and holds the valves and spark plug.',
      about: 'Contains the combustion chamber roof and the intake and exhaust passages. Shown semi-transparent.',
      material: 'Cast aluminium alloy (typical)',
    }),
    part({
      id: 'valve_cover', name: 'Valve cover', parent: 'top_end',
      shape: { type: 'box', size: [0.7, 0.15, 0.6] }, at: [0, 1.325, 0], color: '#334155', push: [[0, 1, 0], 1.8],
      fn: 'Encloses the valve mechanism and keeps the oil in.',
      about: 'A lid bolted to the top of the cylinder head.',
      material: 'Stamped steel or cast aluminium (typical)',
    }),
    part({
      id: 'intake_valve', name: 'Intake valve', parent: 'top_end',
      shape: { type: 'cylinder', radius: 0.035, height: 0.4 }, at: [-0.15, 1.05, 0], color: '#d4d4d8', push: [[-0.3, 1, 0], 0.95],
      fn: 'Opens to let the air–fuel mixture into the cylinder.',
      about: 'A simplified valve stem. The valve head, spring and camshaft are not modelled.',
      material: 'Steel alloy (typical)',
    }),
    part({
      id: 'exhaust_valve', name: 'Exhaust valve', parent: 'top_end',
      shape: { type: 'cylinder', radius: 0.035, height: 0.4 }, at: [0.15, 1.05, 0], color: '#d4d4d8', push: [[0.3, 1, 0], 0.95],
      fn: 'Opens to let burnt gases leave the cylinder.',
      about: 'A simplified valve stem. The valve head, spring and camshaft are not modelled.',
      material: 'Heat-resistant steel alloy (typical)',
    }),
    part({
      id: 'spark_plug', name: 'Spark plug', parent: 'top_end',
      shape: { type: 'cylinder', radius: 0.05, height: 0.3 }, rot: AXIS_Z, at: [0, 1.1, 0.5], color: '#f1f5f9', push: [[0, 1.3, 0.8], 1.53],
      fn: 'Ignites the compressed air–fuel mixture with an electric spark.',
      about: 'Screws into the cylinder head with its tip in the combustion chamber.',
      material: 'Steel shell with ceramic insulator (typical)',
    }),
  ],
  links: [
    { a: 'sump', b: 'crankcase', kind: 'bolted' },
    { a: 'crankcase', b: 'crankshaft', kind: 'seated', note: 'Runs in main bearings' },
    { a: 'crankshaft', b: 'flywheel', kind: 'keyed' },
    { a: 'crankshaft', b: 'conrod', kind: 'seated', note: 'Crank pin journal' },
    { a: 'conrod', b: 'piston', kind: 'pinned', note: 'Piston pin' },
    { a: 'piston', b: 'barrel', kind: 'sliding' },
    { a: 'barrel', b: 'crankcase', kind: 'bolted' },
    { a: 'head', b: 'barrel', kind: 'bolted' },
    { a: 'valve_cover', b: 'head', kind: 'bolted' },
    { a: 'intake_valve', b: 'head', kind: 'sliding', note: 'Moves in a valve guide' },
    { a: 'exhaust_valve', b: 'head', kind: 'sliding', note: 'Moves in a valve guide' },
    { a: 'spark_plug', b: 'head', kind: 'threaded' },
  ],
}