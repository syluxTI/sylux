import { ESCAPE } from '@angular/cdk/keycodes';
import {
  OverlayContainer,
  OverlayRef,
  createBlockScrollStrategy,
  createGlobalPositionStrategy,
  createOverlayRef,
} from '@angular/cdk/overlay';
import { ComponentPortal } from '@angular/cdk/portal';
import { Injectable, Injector, inject } from '@angular/core';
import { Observable, Subject } from 'rxjs';
import { take } from 'rxjs/operators';
import { CONFIRM_HANDLE, CONFIRM_REQUEST, ConfirmHandle, ConfirmRequest } from './confirm.model';
import { SecurityConfirm } from './security-confirm';

const OVERLAY_Z_INDEX = '1000';

function applyContainerStructure(container: HTMLElement): void {
  const style = container.style;
  style.position = 'fixed';
  style.top = '0';
  style.left = '0';
  style.width = '100%';
  style.height = '100%';
  style.zIndex = OVERLAY_Z_INDEX;
  style.pointerEvents = 'none';
}

function applyPaneStructure(ref: OverlayRef): void {
  const host = ref.hostElement.style;
  host.display = 'flex';
  host.position = 'absolute';
  host.top = '0';
  host.left = '0';
  host.width = '100%';
  host.height = '100%';
  host.zIndex = OVERLAY_Z_INDEX;
  host.pointerEvents = 'none';
  host.padding = '16px';
  host.boxSizing = 'border-box';

  const pane = ref.overlayElement.style;
  pane.pointerEvents = 'auto';
  pane.maxWidth = '100%';
  pane.maxHeight = '100%';

  const backdrop = ref.backdropElement;
  if (backdrop === null) return;
  const skin = backdrop.style;
  skin.position = 'absolute';
  skin.top = '0';
  skin.left = '0';
  skin.width = '100%';
  skin.height = '100%';
  skin.zIndex = OVERLAY_Z_INDEX;
  skin.pointerEvents = 'auto';
  skin.background = 'rgba(7, 7, 8, 0.74)';
  skin.backdropFilter = 'blur(6px)';
}

@Injectable({ providedIn: 'root' })
export class SecurityConfirmService {
  private readonly overlayContainer = inject(OverlayContainer);
  private readonly parentInjector = inject(Injector);

  ask(request: ConfirmRequest): Observable<boolean> {
    const answer = new Subject<boolean>();

    const ref = createOverlayRef(this.parentInjector, {
      positionStrategy: createGlobalPositionStrategy(this.parentInjector)
        .centerHorizontally()
        .centerVertically(),
      scrollStrategy: createBlockScrollStrategy(this.parentInjector),
      hasBackdrop: true,
      usePopover: false,
      disposeOnNavigation: true,
      panelClass: 'hub-confirm-pane',
      backdropClass: 'hub-confirm-backdrop',
    });

    let settled = false;
    const settle = (value: boolean): void => {
      if (settled) return;
      settled = true;
      answer.next(value);
      answer.complete();
      ref.dispose();
    };

    const handle: ConfirmHandle = {
      confirm: () => settle(true),
      cancel: () => settle(false),
    };

    const injector = Injector.create({
      parent: this.parentInjector,
      providers: [
        { provide: CONFIRM_REQUEST, useValue: request },
        { provide: CONFIRM_HANDLE, useValue: handle },
      ],
    });

    ref.attach(new ComponentPortal(SecurityConfirm, null, injector));

    applyContainerStructure(this.overlayContainer.getContainerElement());
    applyPaneStructure(ref);

    ref
      .backdropClick()
      .pipe(take(1))
      .subscribe(() => settle(false));

    ref.keydownEvents().subscribe((event) => {
      if (event.keyCode !== ESCAPE) return;
      event.preventDefault();
      settle(false);
    });

    ref.detachments().subscribe(() => settle(false));

    return answer.asObservable();
  }
}
