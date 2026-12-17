import {
  AfterViewInit,
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  OnDestroy,
  inject,
  viewChild,
} from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { HubSubnav, HubSubnavLink } from '../../shared';
import { killMotion } from '../../core';
import { Teardown } from '../../../core/teardown';
import { enterNav } from './motion/horsepass-motion';

@Component({
  selector: 'hub-horsepass',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterOutlet, HubSubnav],
  styleUrl: './horsepass.scss',
  host: { class: 'hp-shell' },
  template: `
    <div class="hp-nav" #navBand>
      <hub-subnav [links]="links" />
    </div>
    <router-outlet />
  `,
})
export class Horsepass implements AfterViewInit, OnDestroy {
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly teardown = new Teardown();

  private readonly navBand = viewChild<ElementRef<HTMLElement>>('navBand');

  readonly links: readonly HubSubnavLink[] = [
    { path: 'visao-geral', label: 'Visão geral' },
    { path: 'eventos', label: 'Eventos' },
    { path: 'credenciamento', label: 'Credenciamento' },
    { path: 'financeiro', label: 'Financeiro' },
  ];

  ngAfterViewInit(): void {
    const band = this.navBand()?.nativeElement;
    if (band !== undefined) enterNav(band, this.teardown);
  }

  ngOnDestroy(): void {
    killMotion(this.host.nativeElement);
    this.teardown.dispose();
  }
}
