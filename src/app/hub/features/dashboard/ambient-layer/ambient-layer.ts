import {
  AfterViewInit,
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  OnDestroy,
  effect,
  input,
  signal,
  viewChild,
} from '@angular/core';
import { Teardown } from '../../../../core/teardown';
import { AmbientScene, createAmbientScene, prefersReducedMotion } from '../../../core';
import { clamp01 } from '../dashboard.model';

@Component({
  selector: 'hub-ambient-layer',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './ambient-layer.html',
  styleUrl: './ambient-layer.scss',
  host: {
    'aria-hidden': 'true',
    '[attr.data-dormant]': 'dormant() ? "" : null',
  },
})
export class AmbientLayer implements AfterViewInit, OnDestroy {
  readonly activity = input<number | null>(null);
  readonly dormant = input(true);

  private readonly host = viewChild.required<ElementRef<HTMLElement>>('host');
  private readonly scene = signal<AmbientScene | null>(null);
  private readonly teardown = new Teardown();

  constructor() {
    effect(() => {
      const scene = this.scene();
      if (scene === null) return;
      const dormant = this.dormant();
      const level = this.activity();
      if (dormant || level === null) {
        scene.setDormant(true);
        return;
      }
      scene.setDormant(false);
      scene.setActivity(clamp01(level));
    });
  }

  ngAfterViewInit(): void {
    if (prefersReducedMotion()) return;
    const created = createAmbientScene();
    if (created === null) return;
    created.mount(this.host().nativeElement);
    created.setDormant(true);
    this.teardown.onDispose(() => created.destroy());
    this.scene.set(created);
  }

  ngOnDestroy(): void {
    this.scene.set(null);
    this.teardown.dispose();
  }
}
