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
import { AmbientScene, createAmbientScene } from '../core/motion/ambient-scene';

@Component({
  selector: 'hub-ambient-layer',
  template: '<div class="ambient" aria-hidden="true" #host></div>',
  styleUrl: './ambient-layer.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class HubAmbientLayer implements AfterViewInit, OnDestroy {
  readonly activity = input<number>(0);
  readonly dormant = input<boolean>(true);

  private readonly hostRef = viewChild.required<ElementRef<HTMLElement>>('host');
  private readonly scene = signal<AmbientScene | null>(null);

  constructor() {
    effect(() => {
      const scene = this.scene();
      if (scene === null) return;
      scene.setDormant(this.dormant());
      scene.setActivity(this.activity());
    });
  }

  ngAfterViewInit(): void {
    const created = createAmbientScene();
    if (created === null) return;
    created.mount(this.hostRef().nativeElement);
    this.scene.set(created);
  }

  ngOnDestroy(): void {
    this.scene()?.destroy();
    this.scene.set(null);
  }
}
