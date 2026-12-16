export const notFound = {
  'notFound.loader.resolving': 'Route wird aufgelöst',
  'notFound.cursor.hub': 'Hub',
  'notFound.cursor.signal': 'Signal',
  'notFound.cursor.rescan': 'Rescan',
  'notFound.nav.signal': 'Signal',

  'notFound.eyebrow.code': 'Fehler 404',
  'notFound.eyebrow.text': 'Route außerhalb des Netzes',
  'notFound.title.line1': 'Kein Knoten antwortet',
  'notFound.title.line2': '<b>unter dieser Adresse.</b>',
  'notFound.lead':
    'Der semantische Router hat die <u>{nodes} veröffentlichten Routen</u> durchsucht, die {regions} Regionen des Netzes abgefragt und kein Ziel für Ihre Anfrage gefunden. Der Orchestrator hat die Sitzung am Leben gehalten – wählen Sie unten eine der fünf Richtungen oder kehren Sie zum Hub zurück.',

  'notFound.request.title': 'abgefangene Anfrage',
  'notFound.request.status': 'Status',
  'notFound.request.edge': 'Edge',
  'notFound.request.trace': 'Trace',
  'notFound.request.target': 'Ziel',
  'notFound.request.state.scanning': 'wird durchsucht…',
  'notFound.request.state.noRoute': 'keine Route',
  'notFound.request.state.noNode': 'kein Knoten',
  'notFound.request.state.missing': 'nicht vorhanden',

  'notFound.cta.hub': 'Zurück zum Hub',
  'notFound.cta.rescan': 'Netz erneut scannen',
  'notFound.hint': 'Für die Diagnose scrollen',

  'notFound.diag.title': 'Diagnose <b>in Echtzeit</b>',
  'notFound.diag.lead':
    'Was das Netz gesehen hat, als Ihre Anfrage ankam – Trace, Knotendurchlauf und Edge-Telemetrie.',
  'notFound.diag.section': '02 · Telemetrie',
  'notFound.diag.terminal': 'sylux · trace',
  'notFound.diag.session': 'Sitzung aktiv',
  'notFound.diag.scan': 'Knotendurchlauf',
  'notFound.diag.radarTag': 'kein Knoten beansprucht diese Route',
  'notFound.diag.latency': 'Edge-Latenz',
  'notFound.diag.nodes': 'abgefragte Knoten',
  'notFound.diag.regions': 'durchsuchte Regionen',
  'notFound.diag.integrity': 'Integrität der Route',
  'notFound.diag.signal': 'Rücksignal',

  'notFound.routes.title': 'Routen, <b>die es gibt</b>',
  'notFound.routes.lead':
    'Fünf visuelle Richtungen für dieselbe Marke. Mit ↑ ↓ und ⏎ per Tastatur navigieren.',
  'notFound.routes.section': '03 · Ziele',

  'notFound.route.hub.description':
    'Das Verzeichnis der fünf Richtungen, mit reaktivem Partikelnetz, schwebender Vorschau und Tastaturnavigation.',
  'notFound.route.hub.tags': 'Canvas 2D|Vorschau|Tastatur',
  'notFound.route.orbit.description':
    'Absolute Dunkelheit und eine Kugel aus 17 Tausend Partikeln, die beim Scrollen zur Galaxie zusammenfällt.',
  'notFound.route.orbit.tags': 'WebGL|Partikel|Horizontales Scrollen',
  'notFound.route.paper.description':
    'Licht, Papier und ein Metallobjekt, das sich mit dem Scrollen dreht – und mit Ihrem Ziehen.',
  'notFound.route.paper.tags': 'Ziehbares 3D|Editorial|Parallaxe',
  'notFound.route.flux.description':
    'Ein verzerrter Rausch-Shader füllt den ganzen Bildschirm und reagiert auf die Maus, mit sechs Szenen in der Horizontalen.',
  'notFound.route.flux.tags': 'GLSL-Shader|Radialmenü|Snap',
  'notFound.route.grid.description':
    'Die Betriebskonsole: ein Terminal, das von selbst tippt, eine drehbare 3D-Topologie und eine Befehlspalette per ⌘K.',
  'notFound.route.grid.tags': '3D-Topologie|Terminal|⌘K',
  'notFound.route.echo.description':
    'Kino: ein lichtbrechender Glaskörper schwebt, während die Slides mit vertikalem Snap durchlaufen.',
  'notFound.route.echo.tags': 'Brechung|Slides|Web Audio',

  'notFound.foot.note': '© {year} SYLUX Technologies · 404-Fehler in WebGL gerendert',
  'notFound.keys.navigate': '↑ ↓ navigieren',
  'notFound.keys.enter': 'enter öffnen',
  'notFound.keys.rescan': 'R neu scannen',
  'notFound.keys.signal': 'S Signal',
  'notFound.keys.escape': 'esc Hub',

  'notFound.term.unknownPath': 'unbekannte-route',
  'notFound.term.l01': '$ sylux trace --path "{path}"',
  'notFound.term.l02': '  Auflösung über edge-sao1 · anycast',
  'notFound.term.l03': '  ✓ Handshake tls1.3 · 18ms',
  'notFound.term.l04': '  ✓ {nodes} Knoten abgefragt · {regions} Regionen',
  'notFound.term.l05': '  ✕ kein Knoten deklariert das Präfix "/{segment}"',
  'notFound.term.l06': '  ✕ HTTP 404 · ROUTE_NOT_IN_MESH',
  'notFound.term.l07': '  Sitzung erhalten · Orchestrator stabil',
  'notFound.term.l08': '$ sylux route --suggest',
  'notFound.term.l09': '  → /        hub · fünf Richtungen',
  'notFound.term.l10': '  → /orbit   webgl · 17k Partikel',
  'notFound.term.l11': '  → /paper   Editorial · 3D-Objekt',
  'notFound.term.l12': '  → /flux    Shader · flüssiges Netz',
  'notFound.term.l13': '  → /grid    Konsole · Topologie',
  'notFound.term.l14': '  → /echo    Kino · Brechung',
  'notFound.term.l15': '$ sylux route --fallback hub',
  'notFound.term.l16': '  wartet auf ⏎ zum Neuverbinden',
} as const;
