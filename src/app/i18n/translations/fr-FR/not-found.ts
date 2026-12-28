export const notFound = {
  'notFound.loader.resolving': 'Résolution de la route',
  'notFound.cursor.hub': 'Hub',
  'notFound.cursor.signal': 'Signal',
  'notFound.cursor.rescan': 'Rescan',
  'notFound.nav.signal': 'Signal',

  'notFound.eyebrow.code': 'Erreur 404',
  'notFound.eyebrow.text': 'Route hors du maillage',
  'notFound.title.line1': 'Aucun nœud ne répond',
  'notFound.title.line2': '<b>à cette adresse.</b>',
  'notFound.lead':
    "Le routeur sémantique a balayé les <u>{nodes} routes</u> publiées, interrogé les {regions} régions du maillage et n'a trouvé aucune destination pour votre requête. L'orchestrateur a gardé la session vivante — choisissez ci-dessous l'une des cinq directions, ou revenez au hub.",

  'notFound.request.title': 'requête interceptée',
  'notFound.request.status': 'statut',
  'notFound.request.edge': 'edge',
  'notFound.request.trace': 'trace',
  'notFound.request.target': 'destination',
  'notFound.request.state.scanning': 'balayage…',
  'notFound.request.state.noRoute': 'aucune route',
  'notFound.request.state.noNode': 'aucun nœud',
  'notFound.request.state.missing': 'inexistante',

  'notFound.cta.hub': 'Revenir au hub',
  'notFound.cta.rescan': 'Rebalayer le maillage',
  'notFound.hint': 'Faites défiler pour le diagnostic',

  'notFound.diag.title': 'Diagnostic <b>en temps réel</b>',
  'notFound.diag.lead':
    "Ce que le maillage a vu à l'arrivée de votre requête : le tracé, le balayage des nœuds et la télémétrie de l'edge.",
  'notFound.diag.section': '02 · Télémétrie',
  'notFound.diag.terminal': 'sylux · trace',
  'notFound.diag.session': 'session active',
  'notFound.diag.scan': 'balayage des nœuds',
  'notFound.diag.radarTag': 'aucun nœud ne revendique cette route',
  'notFound.diag.latency': "latence de l'edge",
  'notFound.diag.nodes': 'nœuds interrogés',
  'notFound.diag.regions': 'régions balayées',
  'notFound.diag.integrity': 'intégrité de la route',
  'notFound.diag.signal': 'signal de retour',

  'notFound.routes.title': 'Les routes <b>qui existent</b>',
  'notFound.routes.lead':
    'Cinq directions visuelles pour une même marque. Utilisez ↑ ↓ et ⏎ pour naviguer au clavier.',
  'notFound.routes.section': '03 · Destinations',

  'notFound.route.hub.description':
    "L'index des cinq directions, avec un réseau de particules réactif, un aperçu flottant et la navigation au clavier.",
  'notFound.route.hub.tags': 'Canvas 2D|Aperçu|Clavier',
  'notFound.route.orbit.description':
    'Une obscurité absolue et un orbe de 17 mille particules qui se replie en galaxie à mesure que vous descendez.',
  'notFound.route.orbit.tags': 'WebGL|Particules|Défilement horizontal',
  'notFound.route.paper.description':
    'Lumière, papier et un objet de métal qui tourne sous le contrôle du défilement — et de votre glissement.',
  'notFound.route.paper.tags': '3D déplaçable|Éditorial|Parallaxe',
  'notFound.route.flux.description':
    "Un shader de bruit déformé occupe tout l'écran et réagit à la souris, avec six scènes à l'horizontale.",
  'notFound.route.flux.tags': 'Shader GLSL|Menu radial|Snap',
  'notFound.route.grid.description':
    "La console d'exploitation : un terminal qui tape tout seul, une topologie 3D orientable et une palette de commandes en ⌘K.",
  'notFound.route.grid.tags': 'Topologie 3D|Terminal|⌘K',
  'notFound.route.echo.description':
    'Du cinéma : un solide de verre réfractif flotte pendant que les slides défilent avec un snap vertical.',
  'notFound.route.echo.tags': 'Réfraction|Slides|Web Audio',

  'notFound.foot.note': '© {year} SYLUX Technologies · erreur 404 rendue en WebGL',
  'notFound.keys.navigate': '↑ ↓ naviguer',
  'notFound.keys.enter': 'entrée aller',
  'notFound.keys.rescan': 'R rebalayer',
  'notFound.keys.signal': 'S signal',
  'notFound.keys.escape': 'échap hub',

  'notFound.term.unknownPath': 'route-inconnue',
  'notFound.term.l01': '$ sylux trace --path "{path}"',
  'notFound.term.l02': '  résolution via edge-sao1 · anycast',
  'notFound.term.l03': '  ✓ handshake tls1.3 · 18ms',
  'notFound.term.l04': '  ✓ {nodes} nœuds interrogés · {regions} régions',
  'notFound.term.l05': '  ✕ aucun nœud ne déclare le préfixe "/{segment}"',
  'notFound.term.l06': '  ✕ HTTP 404 · ROUTE_NOT_IN_MESH',
  'notFound.term.l07': '  session préservée · orchestrateur stable',
  'notFound.term.l08': '$ sylux route --suggest',
  'notFound.term.l09': '  → /        hub · cinq directions',
  'notFound.term.l10': '  → /orbit   webgl · 17k particules',
  'notFound.term.l11': '  → /paper   éditorial · objet 3D',
  'notFound.term.l12': '  → /flux    shader · maillage liquide',
  'notFound.term.l13': '  → /grid    console · topologie',
  'notFound.term.l14': '  → /echo    cinéma · réfraction',
  'notFound.term.l15': '$ sylux route --fallback hub',
  'notFound.term.l16': '  en attente de ⏎ pour reconnecter',
} as const;
