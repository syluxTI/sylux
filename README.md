# SYLUX

Cinco direções visuais para a mesma marca, agora dentro de um workspace **Angular + TypeScript**.

Nada do comportamento original foi alterado: todas as animações (GSAP, ScrollTrigger, anime.js),
todos os shaders, cenas Three.js, cursores customizados, transições de página, modais, terminal,
command palette, áudio gerado em tempo real e física de scroll continuam idênticos.

## Rodar

```bash
npm install
npm start          # http://localhost:4200
npm run build      # dist/sylux
```

## Deploy

O site roda no Railway, no projeto `sylux`, serviço `web`, ao lado da API. O `Dockerfile` faz o build de
produção do Angular e serve `dist/sylux/browser` com nginx (`deploy/nginx.conf.template`), que devolve o
`index.html` para qualquer rota do SPA e escuta na porta que o Railway informa em `PORT`.

## Rotas

| Rota         | Página              | Arquivo original   |
| ------------ | ------------------- | ------------------ |
| `/`          | Hub                 | `index.html`       |
| `/orbit`     | Orbit Edition       | `lp-01-orbit.html` |
| `/paper`     | Paper Edition       | `lp-02-paper.html` |
| `/flux`      | Flux Edition        | `lp-03-flux.html`  |
| `/grid`      | Grid Edition        | `lp-04-grid.html`  |
| `/echo`      | Echo Edition        | `lp-05-echo.html`  |
| `/horsepass` | HorsePass           | —                  |
| `/aquiles`   | Aquiles             | —                  |
| `**`         | 404 — Fora da malha | —                  |

Os HTMLs originais continuam em `old/`, intactos, como referência.

## 404

Qualquer rota não existente cai em `src/app/pages/not-found/`, uma página com motor próprio — não é um
redirect para o hub. Ela mostra o caminho que o usuário tentou (`location.pathname + search + hash`),
decodificado e embaralhado caractere a caractere, e roda:

- **Three.js** — dois passes no mesmo renderer: um plano full-screen com shader de fbm/contornos e bandas
  de glitch, e 15 mil partículas que saem do caos e se formam no `404` amostrado de um glifo em canvas.
- **GSAP + ScrollTrigger** — loader, timeline de entrada, trilha de progresso, parallax do `404`, revelação
  das seções, contadores e o scrub que dissolve as partículas conforme a página desce.
- **anime.js** — scramble do marcador no loader, glitch RGB do `404` e stagger das tags.
- **Canvas 2D** — radar de varredura dos 38 nós (sweep cônico, blips e alvo que nunca resolve) e o
  sparkline do sinal de retorno.
- **Web Audio** — drone de sinal perdido gerado em tempo real, com ruído, quedas periódicas, ping a cada
  nó varrido e estática nos glitches. Desligado por padrão, no botão `Sinal` ou na tecla `S`.
- **Teclado** — `↑ ↓` seleciona rota, `⏎` navega, `R` reescaneia a malha, `S` liga o som, `Esc` volta ao hub.

## Estrutura

```
public/
  assets/img/                 logos, imagens e favicons servidos em /assets/img/
src/
  index.html                  shell único (base href, fontes de todas as páginas)
  styles.css                  apenas app-root { display: contents }
  app/
    app.ts                    <router-outlet />
    app.routes.ts             rotas com lazy loading e chave de SEO por página
    i18n/
      locale.model.ts           locales suportados, direção, moeda, carga lazy do catálogo
      country-locale.ts         país/subdivisão → idiomas, moeda, sistema de medidas
      locale-negotiation.ts     negociação BCP-47 entre navegador e geolocalização
      geo.service.ts            geolocalização por IP com cadeia de provedores e cache
      i18n.service.ts           locale ativo, tradução, plural, interpolação e formatação
      locale-format.ts          Intl memoizado (data, hora, número, moeda, unidade, lista)
      seo.service.ts            title, metas, canonical e hreflang por rota e idioma
      relocalize.ts             gancho para redesenhar blocos imperativos na troca de idioma
      translate.pipe.ts         pipes t, localeDate, localeCurrency, localeNumber…
      ui/language-switcher      seletor de idioma (RTL-ready)
      translations/<locale>/    catálogos por página, carregados sob demanda
    core/
      dom.ts                  $, $$, lerp, clamp, rnd, rndi
      teardown.ts             registro de listeners, rAF, timers e jobs
      page-runtime.ts         ciclo de vida da página (load, navegação, limpeza)
      page-links.ts           mapa de rotas usado pelos switchers
    pages/<page>/
      <page>.ts               motor da página (TypeScript)
      <page>.html             template
      <page>.css             CSS da página, idêntico ao original
```

## Decisões de implementação

**CSS sem encapsulamento.** Cada página usa `ViewEncapsulation.None` e carrega seu CSS original sem
uma única alteração — inclusive `:root`, `body`, `*` e `@keyframes`. Como a navegação entre páginas é
um carregamento completo (igual ao original), nunca existem dois conjuntos de CSS no mesmo documento.

**`app-root { display: contents }`.** Faz o host do Angular desaparecer da árvore de layout, para que
`body`, `position: fixed`, `scroll-snap` e `height: 100%` se comportem exatamente como nos arquivos
originais.

**`preserveWhitespaces: true`.** Evita que o compilador remova espaços entre elementos inline e mude
o espaçamento do texto.

**Navegação.** Os links entre páginas disparam a mesma timeline de transição e então fazem
`location.href = '/rota'`. Cada página recebe um documento limpo, com o loader rodando desde o início,
como antes.

**Listas estáticas no template.** Switchers, trilha de cenas, dots e specs viraram `@for`. O conteúdo
gerado em runtime (terminal, logs, sparklines, barras, modais, chips da topologia) continua imperativo,
como no original.

**Limpeza.** Cada página cancela `requestAnimationFrame`, timers, listeners, ScrollTriggers, tweens,
osciladores de áudio e o contexto WebGL em `ngOnDestroy`.

## Internacionalização

O site detecta o idioma do visitante e traduz toda a interface sem recarregar a página.

**Como o idioma é escolhido.** A decisão segue uma ordem explícita, implementada em
`src/app/i18n/locale-negotiation.ts`:

1. `?lang=` na URL (também aceita `hl` e `locale`);
2. escolha anterior salva em `localStorage`;
3. **país do IP** — define o idioma;
4. navegador, quando o país não tem nenhum idioma atendido;
5. `pt-BR` como padrão.

O país manda: navegador em português com IP no Japão abre em japonês; navegador em inglês com IP no
Brasil abre em português. O navegador entra como desempate **dentro** dos idiomas daquele país — na
Suíça, um navegador em francês leva a `fr-FR`; no Reino Unido, um navegador em inglês genérico leva a
`en-GB` e não a `en-US`. Quando o país não tem idioma atendido (Rússia, Polônia), o navegador decide.

**Geolocalização.** `GeoService` consulta, em cadeia, `ipwho.is`, `ipapi.co` e `api.country.is`, com
timeout de 2,5 s por provedor, cache de 12 h em `localStorage` e falha silenciosa. A consulta roda
**antes da primeira pintura**, com prazo de 1,2 s (`provideI18n({ waitForGeoMs })`): dentro do prazo,
a página já abre no idioma do país, sem piscar; se estourar, abre no idioma do navegador e troca
sozinha assim que a resposta chega — sem reload. Em visitas seguintes o cache responde na hora.
Medido aqui: 230 ms para a resposta do `ipwho.is` numa visita nova.

`respectDoNotTrack` vem **desligado** para que a detecção funcione também em navegadores com _Do Not
Track_ ativo — a consulta devolve só país e região, sem cookie e sem identificador. Para voltar a
respeitar o sinal, `provideI18n({ geo: { respectDoNotTrack: true } })`; nesses navegadores o idioma
passa a vir do navegador.

**Idiomas.** `pt-BR`, `en-US`, `en-GB`, `es-ES`, `fr-FR`, `de-DE`, `ja-JP` e `zh-CN`. Cada catálogo é
um chunk lazy em `src/app/i18n/translations/<locale>/`, dividido por página. `en-GB` herda `en-US` e
sobrescreve só o que muda.

**Adaptação regional.** `Intl` cuida de data, hora (12h ou 24h conforme o país detectado), separador
decimal e de milhar, percentual, lista, tempo relativo, unidades (métrico, imperial ou híbrido do
Reino Unido) e moeda. Preços seguem a regra comercial: o valor e a moeda da transação continuam em
BRL, só a apresentação é localizada.

**RTL.** `html[dir]`, `html.lang` e `data-locale` são aplicados a cada troca; a UI de idioma e os
estilos globais usam propriedades lógicas (`inset-inline`, `padding-block`, `text-align: start`), e
`RTL_LANGUAGES` já cobre árabe, hebraico, persa e urdu para quando esses catálogos existirem.

**SEO.** `SeoService` reescreve `title`, `description`, `keywords`, Open Graph, Twitter Card,
`canonical` e os `link[hreflang]` dos oito idiomas mais `x-default` a cada rota e a cada troca de
idioma.

**No código.** Em templates, `{{ t('chave') }}`, `[innerHTML]="t('chave')"` para trechos com marcação
e `list('chave')` para listas separadas por `|`; nos componentes, `computed()` lendo `t()`. Para blocos
que o JavaScript redesenha (títulos divididos em caracteres, terminais, painéis), `onLocaleChange()`
refaz o desenho quando o idioma muda. Pipes (`| t`, `| localeDate`, `| localeCurrency`…) existem para
quem preferir.

**Testes.** `src/app/i18n/*.spec.ts` verifica paridade de chaves entre os oito catálogos (respeitando
as categorias plurais de cada idioma), marcadores de interpolação iguais, ausência de valores vazios,
os cenários de negociação, a formatação regional e — lendo os próprios arquivos do projeto — que toda
chave usada em template ou componente existe no catálogo e que nenhum texto em português ficou solto
nos templates.

## Publicação

É um SPA com rotas em path. O servidor precisa devolver `index.html` para rotas desconhecidas
(fallback de SPA), senão `/orbit` e companhia retornam 404 em acesso direto.

## Bibliotecas

`gsap 3.12.5` (+ ScrollTrigger) · `animejs 3.2.1` · `three 0.128.0` — as mesmas versões dos CDNs
usados nos arquivos originais, agora instaladas via npm.
