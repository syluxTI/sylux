import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { App } from './app';
import { routes } from './app.routes';

describe('App', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [App],
      providers: [provideRouter([])],
    }).compileComponents();
  });

  it('cria o shell com router-outlet', () => {
    const fixture = TestBed.createComponent(App);
    fixture.detectChanges();
    expect(fixture.componentInstance).toBeTruthy();
    expect((fixture.nativeElement as HTMLElement).querySelector('router-outlet')).toBeTruthy();
  });

  it('registra as oito páginas, a plataforma e o fallback', () => {
    expect(routes.map((r) => r.path)).toEqual([
      '',
      'orbit',
      'paper',
      'flux',
      'grid',
      'echo',
      'horsepass',
      'aquiles',
      'hub',
      '**',
    ]);
    expect(routes.filter((r) => r.loadComponent).length).toBe(9);
  });

  it('carrega a plataforma em /hub por lazy loading', () => {
    const hub = routes.find((r) => r.path === 'hub');
    expect(hub).toBeTruthy();
    expect(typeof hub?.loadChildren).toBe('function');
    expect(hub?.loadComponent).toBeUndefined();
  });

  it('declara a chave de SEO de cada página da vitrine', () => {
    for (const route of routes) {
      if (!route.loadComponent) continue;
      expect(typeof route.data?.['seoKey']).toBe('string');
    }
  });
});
