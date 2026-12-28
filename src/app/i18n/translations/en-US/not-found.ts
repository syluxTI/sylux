export const notFound = {
  'notFound.loader.resolving': 'Resolving route',
  'notFound.cursor.hub': 'Hub',
  'notFound.cursor.signal': 'Signal',
  'notFound.cursor.rescan': 'Rescan',
  'notFound.nav.signal': 'Signal',

  'notFound.eyebrow.code': 'Error 404',
  'notFound.eyebrow.text': 'Route outside the mesh',
  'notFound.title.line1': 'No node answers',
  'notFound.title.line2': '<b>at this address.</b>',
  'notFound.lead':
    'The semantic router swept the <u>{nodes} published routes</u>, queried the {regions} regions of the mesh and found no destination for your request. The orchestrator kept the session alive — pick one of the five directions below, or head back to the hub.',

  'notFound.request.title': 'intercepted request',
  'notFound.request.status': 'status',
  'notFound.request.edge': 'edge',
  'notFound.request.trace': 'trace',
  'notFound.request.target': 'target',
  'notFound.request.state.scanning': 'scanning…',
  'notFound.request.state.noRoute': 'no route',
  'notFound.request.state.noNode': 'no node',
  'notFound.request.state.missing': 'missing',

  'notFound.cta.hub': 'Back to the hub',
  'notFound.cta.rescan': 'Rescan the mesh',
  'notFound.hint': 'Scroll for the diagnosis',

  'notFound.diag.title': 'Diagnosis <b>in real time</b>',
  'notFound.diag.lead':
    'What the mesh saw when your request arrived — the trace, the node sweep and edge telemetry.',
  'notFound.diag.section': '02 · Telemetry',
  'notFound.diag.terminal': 'sylux · trace',
  'notFound.diag.session': 'session active',
  'notFound.diag.scan': 'node sweep',
  'notFound.diag.radarTag': 'no node claims this route',
  'notFound.diag.latency': 'edge latency',
  'notFound.diag.nodes': 'nodes queried',
  'notFound.diag.regions': 'regions swept',
  'notFound.diag.integrity': 'route integrity',
  'notFound.diag.signal': 'return signal',

  'notFound.routes.title': 'Routes <b>that do exist</b>',
  'notFound.routes.lead':
    'Five visual directions for the same brand. Use ↑ ↓ and ⏎ to move with the keyboard.',
  'notFound.routes.section': '03 · Destinations',

  'notFound.route.hub.description':
    'The index of the five directions, with a reactive particle network, floating preview and keyboard navigation.',
  'notFound.route.hub.tags': 'Canvas 2D|Preview|Keyboard',
  'notFound.route.orbit.description':
    'Absolute darkness and an orb of 17 thousand particles that collapses into a galaxy as you scroll.',
  'notFound.route.orbit.tags': 'WebGL|Particles|Horizontal scroll',
  'notFound.route.paper.description':
    'Light, paper and a metal object spinning under the control of the scroll — and of your drag.',
  'notFound.route.paper.tags': 'Draggable 3D|Editorial|Parallax',
  'notFound.route.flux.description':
    'A warped noise shader fills the whole screen and reacts to the mouse, with six scenes laid out horizontally.',
  'notFound.route.flux.tags': 'GLSL shader|Radial menu|Snap',
  'notFound.route.grid.description':
    'The operations console: a terminal that types by itself, a rotatable 3D topology and a ⌘K command palette.',
  'notFound.route.grid.tags': '3D topology|Terminal|⌘K',
  'notFound.route.echo.description':
    'Cinema: a refractive glass solid floats while the slides pass with vertical snap.',
  'notFound.route.echo.tags': 'Refraction|Slides|Web Audio',

  'notFound.foot.note': '© {year} SYLUX Technologies · 404 error rendered in WebGL',
  'notFound.keys.navigate': '↑ ↓ navigate',
  'notFound.keys.enter': 'enter go',
  'notFound.keys.rescan': 'R rescan',
  'notFound.keys.signal': 'S signal',
  'notFound.keys.escape': 'esc hub',

  'notFound.term.unknownPath': 'unknown-route',
  'notFound.term.l01': '$ sylux trace --path "{path}"',
  'notFound.term.l02': '  resolving via edge-sao1 · anycast',
  'notFound.term.l03': '  ✓ handshake tls1.3 · 18ms',
  'notFound.term.l04': '  ✓ {nodes} nodes queried · {regions} regions',
  'notFound.term.l05': '  ✕ no node declares the prefix "/{segment}"',
  'notFound.term.l06': '  ✕ HTTP 404 · ROUTE_NOT_IN_MESH',
  'notFound.term.l07': '  session preserved · orchestrator stable',
  'notFound.term.l08': '$ sylux route --suggest',
  'notFound.term.l09': '  → /        hub · five directions',
  'notFound.term.l10': '  → /orbit   webgl · 17k particles',
  'notFound.term.l11': '  → /paper   editorial · 3D object',
  'notFound.term.l12': '  → /flux    shader · liquid mesh',
  'notFound.term.l13': '  → /grid    console · topology',
  'notFound.term.l14': '  → /echo    cinema · refraction',
  'notFound.term.l15': '$ sylux route --fallback hub',
  'notFound.term.l16': '  waiting for ⏎ to reconnect',
} as const;
