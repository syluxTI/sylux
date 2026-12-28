export const notFound = {
  'notFound.loader.resolving': 'Resolvendo rota',
  'notFound.cursor.hub': 'Hub',
  'notFound.cursor.signal': 'Sinal',
  'notFound.cursor.rescan': 'Rescan',
  'notFound.nav.signal': 'Sinal',

  'notFound.eyebrow.code': 'Erro 404',
  'notFound.eyebrow.text': 'Rota fora da malha',
  'notFound.title.line1': 'Nenhum nó responde',
  'notFound.title.line2': '<b>por este endereço.</b>',
  'notFound.lead':
    'O roteador semântico varreu as <u>{nodes} rotas</u> publicadas, consultou as {regions} regiões da malha e não encontrou destino para a sua requisição. O orquestrador manteve a sessão viva — escolha abaixo uma das cinco direções, ou volte ao hub.',

  'notFound.request.title': 'requisição interceptada',
  'notFound.request.status': 'status',
  'notFound.request.edge': 'edge',
  'notFound.request.trace': 'trace',
  'notFound.request.target': 'destino',
  'notFound.request.state.scanning': 'varrendo…',
  'notFound.request.state.noRoute': 'sem rota',
  'notFound.request.state.noNode': 'sem nó',
  'notFound.request.state.missing': 'inexistente',

  'notFound.cta.hub': 'Voltar ao hub',
  'notFound.cta.rescan': 'Reescanear malha',
  'notFound.hint': 'Role para o diagnóstico',

  'notFound.diag.title': 'Diagnóstico <b>em tempo real</b>',
  'notFound.diag.lead':
    'O que a malha viu quando sua requisição chegou — traçado, varredura de nós e telemetria do edge.',
  'notFound.diag.section': '02 · Telemetria',
  'notFound.diag.terminal': 'sylux · trace',
  'notFound.diag.session': 'sessão ativa',
  'notFound.diag.scan': 'varredura de nós',
  'notFound.diag.radarTag': 'nenhum nó reivindica esta rota',
  'notFound.diag.latency': 'latência do edge',
  'notFound.diag.nodes': 'nós consultados',
  'notFound.diag.regions': 'regiões varridas',
  'notFound.diag.integrity': 'integridade da rota',
  'notFound.diag.signal': 'sinal de retorno',

  'notFound.routes.title': 'Rotas <b>que existem</b>',
  'notFound.routes.lead':
    'Cinco direções visuais para a mesma marca. Use ↑ ↓ e ⏎ para navegar pelo teclado.',
  'notFound.routes.section': '03 · Destinos',

  'notFound.route.hub.description':
    'O índice das cinco direções, com rede de partículas reativa, preview flutuante e navegação por teclado.',
  'notFound.route.hub.tags': 'Canvas 2D|Preview|Teclado',
  'notFound.route.orbit.description':
    'Escuridão absoluta e um orbe de 17 mil partículas que colapsa em galáxia conforme você desce.',
  'notFound.route.orbit.tags': 'WebGL|Partículas|Scroll horizontal',
  'notFound.route.paper.description':
    'Luz, papel e um objeto de metal girando sob controle do scroll — e do seu arrasto.',
  'notFound.route.paper.tags': '3D arrastável|Editorial|Parallax',
  'notFound.route.flux.description':
    'Um shader de ruído deformado ocupa a tela inteira e reage ao mouse, com seis cenas na horizontal.',
  'notFound.route.flux.tags': 'Shader GLSL|Menu radial|Snap',
  'notFound.route.grid.description':
    'O console de operação: terminal que digita sozinho, topologia 3D girável e command palette em ⌘K.',
  'notFound.route.grid.tags': 'Topologia 3D|Terminal|⌘K',
  'notFound.route.echo.description':
    'Cinema: um sólido de vidro refrativo flutua enquanto os slides passam com snap vertical.',
  'notFound.route.echo.tags': 'Refração|Slides|Web Audio',

  'notFound.foot.note': '© {year} SYLUX Technologies · erro 404 renderizado em WebGL',
  'notFound.keys.navigate': '↑ ↓ navegar',
  'notFound.keys.enter': 'enter ir',
  'notFound.keys.rescan': 'R reescanear',
  'notFound.keys.signal': 'S sinal',
  'notFound.keys.escape': 'esc hub',

  'notFound.term.unknownPath': 'rota-desconhecida',
  'notFound.term.l01': '$ sylux trace --path "{path}"',
  'notFound.term.l02': '  resolvendo via edge-sao1 · anycast',
  'notFound.term.l03': '  ✓ handshake tls1.3 · 18ms',
  'notFound.term.l04': '  ✓ {nodes} nós consultados · {regions} regiões',
  'notFound.term.l05': '  ✕ nenhum nó declara o prefixo "/{segment}"',
  'notFound.term.l06': '  ✕ HTTP 404 · ROUTE_NOT_IN_MESH',
  'notFound.term.l07': '  sessão preservada · orquestrador estável',
  'notFound.term.l08': '$ sylux route --suggest',
  'notFound.term.l09': '  → /        hub · cinco direções',
  'notFound.term.l10': '  → /orbit   webgl · 17k partículas',
  'notFound.term.l11': '  → /paper   editorial · objeto 3D',
  'notFound.term.l12': '  → /flux    shader · malha líquida',
  'notFound.term.l13': '  → /grid    console · topologia',
  'notFound.term.l14': '  → /echo    cinema · refração',
  'notFound.term.l15': '$ sylux route --fallback hub',
  'notFound.term.l16': '  aguardando ⏎ para reconectar',
} as const;
