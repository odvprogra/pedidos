import { ChangeDetectionStrategy, Component } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { Header } from '@layout/header/header';
import { TabBar } from '@layout/tab-bar/tab-bar';
import { LiveRegion } from '@shared/ui/live-region/live-region';

@Component({
  selector: 'app-root',
  imports: [RouterOutlet, Header, LiveRegion, TabBar],
  templateUrl: './app.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class App {}
