export const notFound = {
  'notFound.loader.resolving': 'ルートを解決中',
  'notFound.cursor.hub': 'ハブ',
  'notFound.cursor.signal': 'シグナル',
  'notFound.cursor.rescan': '再スキャン',
  'notFound.nav.signal': 'シグナル',

  'notFound.eyebrow.code': 'エラー 404',
  'notFound.eyebrow.text': 'メッシュ外のルート',
  'notFound.title.line1': 'このアドレスに',
  'notFound.title.line2': '<b>応答するノードはありません。</b>',
  'notFound.lead':
    'セマンティックルーターは公開中の<u>{nodes} 本のルート</u>を走査し、メッシュの {regions} リージョンに問い合わせましたが、リクエストの宛先は見つかりませんでした。オーケストレーターはセッションを保っています。下の5つの方向から選ぶか、ハブに戻ってください。',

  'notFound.request.title': '捕捉したリクエスト',
  'notFound.request.status': 'ステータス',
  'notFound.request.edge': 'エッジ',
  'notFound.request.trace': 'トレース',
  'notFound.request.target': '宛先',
  'notFound.request.state.scanning': '走査中…',
  'notFound.request.state.noRoute': 'ルートなし',
  'notFound.request.state.noNode': 'ノードなし',
  'notFound.request.state.missing': '存在しません',

  'notFound.cta.hub': 'ハブに戻る',
  'notFound.cta.rescan': 'メッシュを再スキャン',
  'notFound.hint': 'スクロールして診断を見る',

  'notFound.diag.title': '<b>リアルタイム</b>診断',
  'notFound.diag.lead':
    'リクエストが届いたときにメッシュが見たもの。トレース、ノードの走査、エッジのテレメトリー。',
  'notFound.diag.section': '02 · テレメトリー',
  'notFound.diag.terminal': 'sylux · trace',
  'notFound.diag.session': 'セッション有効',
  'notFound.diag.scan': 'ノードの走査',
  'notFound.diag.radarTag': 'このルートを担うノードはありません',
  'notFound.diag.latency': 'エッジのレイテンシ',
  'notFound.diag.nodes': '問い合わせたノード数',
  'notFound.diag.regions': '走査したリージョン数',
  'notFound.diag.integrity': 'ルートの健全性',
  'notFound.diag.signal': '戻り信号',

  'notFound.routes.title': '<b>存在する</b>ルート',
  'notFound.routes.lead':
    '同じブランドに対する5つのビジュアル表現。↑ ↓ と ⏎ でキーボード操作できます。',
  'notFound.routes.section': '03 · 行き先',

  'notFound.route.hub.description':
    '5つの方向の索引。反応するパーティクルネットワーク、浮かぶプレビュー、キーボード操作つき。',
  'notFound.route.hub.tags': 'Canvas 2D|プレビュー|キーボード',
  'notFound.route.orbit.description':
    '完全な暗闇と、1万7千個のパーティクルでできた球体。スクロールするほど銀河へと崩れていきます。',
  'notFound.route.orbit.tags': 'WebGL|パーティクル|横スクロール',
  'notFound.route.paper.description':
    '光と紙、そしてスクロールとドラッグで回る金属のオブジェクト。',
  'notFound.route.paper.tags': 'ドラッグできる3D|エディトリアル|パララックス',
  'notFound.route.flux.description':
    '歪んだノイズシェーダーが画面全体を覆い、マウスに反応します。シーンは横に6つ。',
  'notFound.route.flux.tags': 'GLSL シェーダー|ラジアルメニュー|スナップ',
  'notFound.route.grid.description':
    '運用コンソール。ひとりでに文字を打つターミナル、回せる3Dトポロジー、⌘K のコマンドパレット。',
  'notFound.route.grid.tags': '3Dトポロジー|ターミナル|⌘K',
  'notFound.route.echo.description':
    '映画のように。屈折するガラスの立体が浮かび、スライドは縦方向にスナップしていきます。',
  'notFound.route.echo.tags': '屈折|スライド|Web Audio',

  'notFound.foot.note': '© {year} SYLUX Technologies · WebGL で描いた 404',
  'notFound.keys.navigate': '↑ ↓ 移動',
  'notFound.keys.enter': 'enter 決定',
  'notFound.keys.rescan': 'R 再スキャン',
  'notFound.keys.signal': 'S シグナル',
  'notFound.keys.escape': 'esc ハブ',

  'notFound.term.unknownPath': '不明なルート',
  'notFound.term.l01': '$ sylux trace --path "{path}"',
  'notFound.term.l02': '  edge-sao1 経由で解決中 · anycast',
  'notFound.term.l03': '  ✓ handshake tls1.3 · 18ms',
  'notFound.term.l04': '  ✓ {nodes} ノードに問い合わせ · {regions} リージョン',
  'notFound.term.l05': '  ✕ プレフィックス "/{segment}" を宣言するノードなし',
  'notFound.term.l06': '  ✕ HTTP 404 · ROUTE_NOT_IN_MESH',
  'notFound.term.l07': '  セッション維持 · オーケストレーター安定',
  'notFound.term.l08': '$ sylux route --suggest',
  'notFound.term.l09': '  → /        hub · 5つの方向',
  'notFound.term.l10': '  → /orbit   webgl · 1.7万パーティクル',
  'notFound.term.l11': '  → /paper   エディトリアル · 3Dオブジェクト',
  'notFound.term.l12': '  → /flux    シェーダー · 流動メッシュ',
  'notFound.term.l13': '  → /grid    コンソール · トポロジー',
  'notFound.term.l14': '  → /echo    シネマ · 屈折',
  'notFound.term.l15': '$ sylux route --fallback hub',
  'notFound.term.l16': '  ⏎ の入力を待機中',
} as const;
