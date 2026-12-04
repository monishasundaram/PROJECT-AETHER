import { originOf } from './security'

export interface SmokeCheck {
  name: string
  ok: boolean
  /** "hard" checks decide pass/fail; "info" lines are context only. */
  severity: 'hard' | 'info'
  detail?: string
}

export interface SmokeReport {
  ok: boolean
  checks: SmokeCheck[]
  meta: Record<string, string | number | boolean | null>
}

export interface SmokeInput {
  raw: Record<string, unknown>
  prefs: Record<string, unknown>
  navigation: { before: string; after: string }
  meta?: SmokeReport['meta']
}

/** Exactly what the page may see of the desktop shell. Anything extra or missing is a failure. */
export const EXPECTED_BRIDGE_KEYS = [
  'apiUrl',
  'appVersion',
  'getCameraAccess',
  'isDesktop',
  'openCameraSettings',
  'platform',
  'versions',
] as const

export const MOUNTED_SCRIPT = "!!document.querySelector('.intro-brand, header .brand')"

/** Runs inside the page (main world), the way an attacker's script would. Returns plain data. */
export const RENDERER_SCRIPT = `(async () => {
  const out = {};
  out.noNode = typeof require === 'undefined' && typeof process === 'undefined' && typeof module === 'undefined';
  const bridge = window.aetherDesktop;
  out.bridgeKeys = bridge ? Object.keys(bridge).sort() : null;
  out.hasIpcRenderer = 'ipcRenderer' in window || (bridge ? 'ipcRenderer' in bridge : false);
  out.secureContext = window.isSecureContext;
  out.protocol = location.protocol;
  out.webgl2 = !!document.createElement('canvas').getContext('webgl2');
  try { eval('1'); out.evalBlocked = false; } catch (e) { out.evalBlocked = true; }
  window.__aetherInlineProbe = false;
  const probe = document.createElement('script');
  probe.textContent = 'window.__aetherInlineProbe = true';
  document.head.appendChild(probe);
  probe.remove();
  out.inlineBlocked = window.__aetherInlineProbe === false;
  try { out.csp = (await fetch(location.href)).headers.get('content-security-policy'); } catch (e) { out.csp = null; }
  const probeUrl = async (path) => {
    try {
      const r = await fetch(path);
      const buf = await r.arrayBuffer();
      return { status: r.status, type: r.headers.get('content-type'), bytes: buf.byteLength };
    } catch (e) { return { error: String(e) }; }
  };
  out.model = await probeUrl('/mediapipe/hand_landmarker.task');
  out.wasm = await probeUrl('/mediapipe/wasm/vision_wasm_internal.wasm');
  try { await WebAssembly.compileStreaming(fetch('/mediapipe/wasm/vision_wasm_internal.wasm')); out.wasmCompile = 'ok'; } catch (e) { out.wasmCompile = String(e); }
  out.traversal = await probeUrl('/..%2f..%2fpackage.json');
  try {
    const s = await navigator.mediaDevices.getUserMedia({ audio: true });
    s.getTracks().forEach((t) => t.stop());
    out.audio = 'granted';
  } catch (e) { out.audio = e && e.name ? e.name : 'error'; }
  out.geo = await new Promise((resolve) => {
    const t = setTimeout(() => resolve('timeout'), 4000);
    navigator.geolocation.getCurrentPosition(
      () => { clearTimeout(t); resolve('granted'); },
      (err) => { clearTimeout(t); resolve(err.code); },
      { timeout: 3000 }
    );
  });
  const w = window.open('https://example.com/');
  out.windowOpenBlocked = w === null;
  if (w) w.close();
  try { out.cameraAccess = bridge ? await bridge.getCameraAccess() : null; } catch (e) { out.cameraAccess = 'error'; }
  return out;
})()`

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v)
const asRecord = (v: unknown): Record<string, unknown> => (isRecord(v) ? v : {})
const CAMERA_ACCESS = ['granted', 'denied', 'not-determined', 'restricted', 'unknown']

/** Turns what the page and the main process observed into pass/fail checks. Never throws. */
export function evaluateSmoke(input: SmokeInput): SmokeReport {
  const { raw, prefs, navigation } = input
  const checks: SmokeCheck[] = []
  const hard = (name: string, ok: boolean, detail?: string) => void checks.push({ name, ok, severity: 'hard', detail })
  const info = (name: string, detail: string) => void checks.push({ name, ok: true, severity: 'info', detail })

  const viaAppProtocol = raw.protocol === 'app:'
  const bridgeKeys = Array.isArray(raw.bridgeKeys) ? raw.bridgeKeys.map(String).sort() : null
  const expectedKeys = [...EXPECTED_BRIDGE_KEYS].sort()

  hard(
    'Window is locked down (context isolation, sandbox, no Node, no webviews)',
    prefs.contextIsolation === true &&
      prefs.nodeIntegration !== true &&
      prefs.sandbox === true &&
      prefs.webviewTag !== true &&
      prefs.webSecurity !== false &&
      prefs.allowRunningInsecureContent !== true,
    `contextIsolation=${String(prefs.contextIsolation)} nodeIntegration=${String(prefs.nodeIntegration)} sandbox=${String(prefs.sandbox)} webviewTag=${String(prefs.webviewTag)}`,
  )
  hard('The app finished loading', raw.mounted === true)
  hard('No Node.js in the page', raw.noNode === true)
  hard(
    'The bridge exposes only the expected API',
    bridgeKeys !== null && JSON.stringify(bridgeKeys) === JSON.stringify(expectedKeys) && raw.hasIpcRenderer === false,
    bridgeKeys ? bridgeKeys.join(', ') : 'window.aetherDesktop is missing',
  )
  hard('The page is a secure context', raw.secureContext === true)
  hard(
    'Navigating away is blocked',
    originOf(navigation.before) !== null && originOf(navigation.after) === originOf(navigation.before),
    `${navigation.before} → ${navigation.after}`,
  )
  hard('Opening new windows is blocked', raw.windowOpenBlocked === true)
  hard('Geolocation is denied', raw.geo === 1, `result: ${String(raw.geo)}`)
  // With no microphone attached the browser may answer NotFoundError before asking permission. Either way it never opens.
  hard('The microphone cannot be opened', raw.audio !== 'granted', `result: ${String(raw.audio)}`)
  hard('The camera-access query works', CAMERA_ACCESS.includes(String(raw.cameraAccess)), String(raw.cameraAccess))

  if (viaAppProtocol) {
    const csp = typeof raw.csp === 'string' ? raw.csp : ''
    hard(
      "Content-Security-Policy restricts scripts to 'self'",
      csp.includes("script-src 'self'") && !csp.includes("'unsafe-eval'") && !/script-src[^;]*'unsafe-inline'/.test(csp),
      csp || 'no header',
    )
    hard('Inline scripts are blocked', raw.inlineBlocked === true)
    const traversal = asRecord(raw.traversal)
    hard('Path traversal is refused', traversal.status === 404, `status ${String(traversal.status)}`)
    const model = asRecord(raw.model)
    hard(
      'The MediaPipe model is served',
      model.status === 200 && Number(model.bytes) > 1_000_000,
      `status ${String(model.status)}, ${String(model.bytes)} bytes`,
    )
    const wasm = asRecord(raw.wasm)
    hard(
      'WebAssembly is served with the correct type',
      wasm.status === 200 && wasm.type === 'application/wasm',
      `status ${String(wasm.status)}, ${String(wasm.type)}`,
    )
    hard('WebAssembly can be compiled under the policy', raw.wasmCompile === 'ok', String(raw.wasmCompile))
  } else {
    info('Packaged-protocol checks skipped', `running from ${String(raw.protocol)}`)
  }

  info('eval() blocked by the policy', String(raw.evalBlocked))
  info('WebGL 2 available', String(raw.webgl2))
  info('Operating-system camera access', String(raw.cameraAccess))

  return { ok: checks.every((c) => c.severity === 'info' || c.ok), checks, meta: input.meta ?? {} }
}