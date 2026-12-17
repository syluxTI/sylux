import {
  AfterViewInit,
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  OnDestroy,
  inject,
} from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { gsap } from 'gsap';
import { Teardown } from '../../../core/teardown';
import { prefersReducedMotion } from '../../core';
import { HubSubnav } from '../../shared';

@Component({
  selector: 'hub-audit',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterOutlet, HubSubnav],
  styleUrl: './audit.scss',
  host: { class: 'hub-audit' },
  template: `
    <hub-subnav [links]="links" />
    <div class="hub-audit__outlet">
      <router-outlet />
    </div>
  `,
})
export class Audit implements AfterViewInit, OnDestroy {
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly td = new Teardown();

  protected readonly links: readonly { path: string; label: string }[] = [
    { path: 'eventos', label: 'Eventos' },
    { path: 'outbox', label: 'Outbox' },
  ];

  ngAfterViewInit(): void {
    if (prefersReducedMotion()) return;
    const root = this.host.nativeElement;
    const ctx = gsap.context(() => {
      gsap.from('hub-subnav', {
        opacity: 0,
        y: -8,
        duration: 0.45,
        ease: 'power3.out',
      });
    }, root);
    this.td.onDispose(() => ctx.revert());
  }

  ngOnDestroy(): void {
    this.td.dispose();
  }
}
