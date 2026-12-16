import { DEFAULT_LOCALE, LOCALES } from './locale.model';

const fontes = import.meta.glob('/src/app/**/*.{html,ts}', {
  query: '?raw',
  import: 'default',
  eager: true,
}) as Record<string, string>;

const IGNORAR = /\.spec\.ts$|\/i18n\/translations\//;

function chavesUsadas(): Map<string, Set<string>> {
  const achadas = new Map<string, Set<string>>();
  const padrao = /\b(?:t|list)\(\s*'([a-z][\w.]*\.[\w.]+)'/gi;
  for (const [arquivo, conteudo] of Object.entries(fontes)) {
    if (IGNORAR.test(arquivo)) continue;
    for (const match of conteudo.matchAll(padrao)) {
      const chave = match[1];
      if (!achadas.has(chave)) achadas.set(chave, new Set());
      achadas.get(chave)!.add(arquivo.replace('/src/app/', ''));
    }
  }
  return achadas;
}

describe('chaves usadas na aplicação', () => {
  it('encontra chaves de tradução nos templates e componentes', () => {
    expect(chavesUsadas().size).toBeGreaterThan(200);
  });

  it('declara no catálogo de referência toda chave usada no código', async () => {
    const catalogo = await LOCALES[DEFAULT_LOCALE].load();
    const ausentes: Array<{ chave: string; arquivos: string[] }> = [];
    for (const [chave, arquivos] of chavesUsadas()) {
      if (!(chave in catalogo)) ausentes.push({ chave, arquivos: [...arquivos] });
    }
    expect(ausentes).toEqual([]);
  });

  it('não deixa texto em português solto nos templates das páginas', () => {
    const permitidos = [
      'Echo Edition',
      'Paper Edition',
      'Orbit Edition',
      'Grid Edition',
      'HorsePass',
      'Aquiles',
      'SYLUX',
      'VIP',
      'ESC',
      'GET',
      'sao1',
      'KÓS',
    ];
    const suspeitos: Array<{ arquivo: string; texto: string }> = [];
    for (const [arquivo, conteudo] of Object.entries(fontes)) {
      if (!arquivo.includes('/pages/') || !arquivo.endsWith('.html')) continue;
      for (const match of conteudo.matchAll(/>([^<>{}]*[À-ÿ][^<>{}]*)</g)) {
        const texto = match[1].replace(/\s+/g, ' ').trim();
        if (!texto || permitidos.some((p) => texto.includes(p))) continue;
        suspeitos.push({ arquivo: arquivo.replace('/src/app/pages/', ''), texto });
      }
    }
    expect(suspeitos).toEqual([]);
  });
});
