import { useSceneStore } from '@aether/three-engine'
import { useSettings } from '../lib/stores'

const HINTS = {
  workspace: {
    hand: 'Open palm to point · pinch to select · hold to grab · both hands pinched to scale · double pinch to inspect',
    plain: 'Drag to move · wheel to zoom · Tab selects next · I inspects · A assembles',
  },
  inspect: {
    hand: 'Inspection · pinch a component to select it · open both palms and spread to explode, bring together to reassemble',
    plain: 'Inspection · click a component · X explodes · Esc goes back',
  },
  assembly: {
    hand: 'Assembly · pinch and hold a part to carry it · release on its outline to install · roll your wrist to rotate',
    plain: 'Assembly · drag a part to its outline · wheel changes depth · Q/E rotate · Enter installs',
  },
} as const

export function HelpOverlay() {
  const show = useSettings((s) => s.settings.ui.showHelp)
  const hand = useSettings((s) => s.settings.input.hand)
  const mode = useSceneStore((s) => (s.assemblingId ? 'assembly' : s.inspectingId ? 'inspect' : 'workspace'))
  if (!show) return null
  return <div className="hint">{HINTS[mode][hand ? 'hand' : 'plain']}</div>
}