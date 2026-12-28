export const notFound = {
  'notFound.loader.resolving': 'Resolviendo ruta',
  'notFound.cursor.hub': 'Hub',
  'notFound.cursor.signal': 'Señal',
  'notFound.cursor.rescan': 'Reescanear',
  'notFound.nav.signal': 'Señal',

  'notFound.eyebrow.code': 'Error 404',
  'notFound.eyebrow.text': 'Ruta fuera de la malla',
  'notFound.title.line1': 'Ningún nodo responde',
  'notFound.title.line2': '<b>en esta dirección.</b>',
  'notFound.lead':
    'El enrutador semántico barrió las <u>{nodes} rutas</u> publicadas, consultó las {regions} regiones de la malla y no encontró destino para tu petición. El orquestador mantuvo la sesión viva: elige abajo una de las cinco direcciones o vuelve al hub.',

  'notFound.request.title': 'petición interceptada',
  'notFound.request.status': 'estado',
  'notFound.request.edge': 'edge',
  'notFound.request.trace': 'traza',
  'notFound.request.target': 'destino',
  'notFound.request.state.scanning': 'barriendo…',
  'notFound.request.state.noRoute': 'sin ruta',
  'notFound.request.state.noNode': 'sin nodo',
  'notFound.request.state.missing': 'inexistente',

  'notFound.cta.hub': 'Volver al hub',
  'notFound.cta.rescan': 'Reescanear la malla',
  'notFound.hint': 'Desplázate para el diagnóstico',

  'notFound.diag.title': 'Diagnóstico <b>en tiempo real</b>',
  'notFound.diag.lead':
    'Lo que vio la malla cuando llegó tu petición: el trazado, el barrido de nodos y la telemetría del edge.',
  'notFound.diag.section': '02 · Telemetría',
  'notFound.diag.terminal': 'sylux · trace',
  'notFound.diag.session': 'sesión activa',
  'notFound.diag.scan': 'barrido de nodos',
  'notFound.diag.radarTag': 'ningún nodo reclama esta ruta',
  'notFound.diag.latency': 'latencia del edge',
  'notFound.diag.nodes': 'nodos consultados',
  'notFound.diag.regions': 'regiones barridas',
  'notFound.diag.integrity': 'integridad de la ruta',
  'notFound.diag.signal': 'señal de retorno',

  'notFound.routes.title': 'Rutas <b>que sí existen</b>',
  'notFound.routes.lead':
    'Cinco direcciones visuales para la misma marca. Usa ↑ ↓ y ⏎ para navegar con el teclado.',
  'notFound.routes.section': '03 · Destinos',

  'notFound.route.hub.description':
    'El índice de las cinco direcciones, con red de partículas reactiva, vista previa flotante y navegación por teclado.',
  'notFound.route.hub.tags': 'Canvas 2D|Vista previa|Teclado',
  'notFound.route.orbit.description':
    'Oscuridad absoluta y un orbe de 17 mil partículas que colapsa en galaxia a medida que bajas.',
  'notFound.route.orbit.tags': 'WebGL|Partículas|Scroll horizontal',
  'notFound.route.paper.description':
    'Luz, papel y un objeto de metal girando bajo el control del scroll y de tu arrastre.',
  'notFound.route.paper.tags': '3D arrastrable|Editorial|Parallax',
  'notFound.route.flux.description':
    'Un shader de ruido deformado ocupa toda la pantalla y reacciona al ratón, con seis escenas en horizontal.',
  'notFound.route.flux.tags': 'Shader GLSL|Menú radial|Snap',
  'notFound.route.grid.description':
    'La consola de operación: terminal que escribe sola, topología 3D girable y command palette en ⌘K.',
  'notFound.route.grid.tags': 'Topología 3D|Terminal|⌘K',
  'notFound.route.echo.description':
    'Cine: un sólido de vidrio refractivo flota mientras los slides pasan con snap vertical.',
  'notFound.route.echo.tags': 'Refracción|Slides|Web Audio',

  'notFound.foot.note': '© {year} SYLUX Technologies · error 404 renderizado en WebGL',
  'notFound.keys.navigate': '↑ ↓ navegar',
  'notFound.keys.enter': 'enter ir',
  'notFound.keys.rescan': 'R reescanear',
  'notFound.keys.signal': 'S señal',
  'notFound.keys.escape': 'esc hub',

  'notFound.term.unknownPath': 'ruta-desconocida',
  'notFound.term.l01': '$ sylux trace --path "{path}"',
  'notFound.term.l02': '  resolviendo vía edge-sao1 · anycast',
  'notFound.term.l03': '  ✓ handshake tls1.3 · 18ms',
  'notFound.term.l04': '  ✓ {nodes} nodos consultados · {regions} regiones',
  'notFound.term.l05': '  ✕ ningún nodo declara el prefijo "/{segment}"',
  'notFound.term.l06': '  ✕ HTTP 404 · ROUTE_NOT_IN_MESH',
  'notFound.term.l07': '  sesión preservada · orquestador estable',
  'notFound.term.l08': '$ sylux route --suggest',
  'notFound.term.l09': '  → /        hub · cinco direcciones',
  'notFound.term.l10': '  → /orbit   webgl · 17k partículas',
  'notFound.term.l11': '  → /paper   editorial · objeto 3D',
  'notFound.term.l12': '  → /flux    shader · malla líquida',
  'notFound.term.l13': '  → /grid    consola · topología',
  'notFound.term.l14': '  → /echo    cine · refracción',
  'notFound.term.l15': '$ sylux route --fallback hub',
  'notFound.term.l16': '  esperando ⏎ para reconectar',
} as const;
