import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { environment } from '@env/environment';
import { Observable } from 'rxjs';
import { Menu, MenuRestaurant } from '../models/order';

@Injectable({ providedIn: 'root' })
export class MenuApi {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = `${environment.apiUrl}/v1/restaurants`;

  restaurant(id: number): Observable<MenuRestaurant> {
    return this.http.get<MenuRestaurant>(`${this.baseUrl}/${id}`);
  }

  menu(id: number): Observable<Menu> {
    return this.http.get<Menu>(`${this.baseUrl}/${id}/catalog`);
  }
}
