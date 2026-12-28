import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { HubDateTimePipe, HubRelativePipe, HubTable } from '../../../shared';
import { placeLabel } from '../loopgate.format';
import { LoopgateActivityEvent } from '../loopgate.model';

@Component({
  selector: 'lg-activity-table',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, HubTable, HubDateTimePipe, HubRelativePipe],
  styleUrl: './activity-table.scss',
  template: `
    <hub-table [dense]="true" [sticky]="sticky()">
      <table>
        <caption class="sr">Registro de atividade.</caption>
        <thead>
          <tr>
            <th scope="col">Quando</th>
            @if (showUser()) {
              <th scope="col">Usuário</th>
            }
            <th scope="col">Ação</th>
            <th scope="col">Requisição</th>
            <th scope="col" class="num">Status</th>
            <th scope="col">IP</th>
            <th scope="col">Local</th>
          </tr>
        </thead>
        <tbody>
          @for (event of events(); track event.id) {
            <tr data-row>
              <td class="at__when">
                <span class="mono">{{ event.createdAt | hubDateTime: true }}</span>
                <span class="at__ago">{{ event.createdAt | hubRelative }}</span>
              </td>
              @if (showUser()) {
                <td>
                  <a class="at__user" [routerLink]="[userBase(), event.userId]">
                    {{ event.userName ?? event.userEmail ?? event.userId }}
                  </a>
                  @if (event.userName && event.userEmail) {
                    <span class="at__ago">{{ event.userEmail }}</span>
                  }
                </td>
              }
              <th scope="row">
                <span class="at__label">{{ event.label }}</span>
                <span class="at__type">{{ event.type }}</span>
              </th>
              <td class="at__req">
                @if (event.method) {
                  <span class="at__method" [attr.data-method]="event.method">{{ event.method }}</span>
                }
                <span class="mono">{{ event.path ?? '—' }}</span>
              </td>
              <td class="num" [attr.data-bad]="isBad(event.status) ? '' : null">
                {{ event.status ?? '—' }}
              </td>
              <td class="mono" [attr.title]="event.userAgent">{{ event.ip ?? '—' }}</td>
              <td>{{ place(event) }}</td>
            </tr>
          }
        </tbody>
      </table>
    </hub-table>
  `,
})
export class LoopgateActivityTable {
  readonly events = input.required<readonly LoopgateActivityEvent[]>();
  readonly showUser = input(false);
  readonly sticky = input(false);
  readonly userBase = input('../usuarios');

  protected place(event: LoopgateActivityEvent): string {
    return placeLabel(event);
  }

  protected isBad(status: number | null): boolean {
    return status !== null && status >= 400;
  }
}
