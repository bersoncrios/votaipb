import { Injectable, Renderer2, RendererFactory2, inject } from '@angular/core';
import { BehaviorSubject } from 'rxjs';

export type ThemePreference = 'light' | 'dark' | 'system';

@Injectable({
    providedIn: 'root'
})
export class ThemeService {
    private renderer: Renderer2;
    private rendererFactory = inject(RendererFactory2);
    private _isDarkTheme = new BehaviorSubject<boolean>(false);
    private _preference = new BehaviorSubject<ThemePreference>('system');
    public isDarkTheme$ = this._isDarkTheme.asObservable();
    public preference$ = this._preference.asObservable();
    private systemPreference?: MediaQueryList;

    constructor() {
        this.renderer = this.rendererFactory.createRenderer(null, null);
        this.initTheme();
    }

    private initTheme() {
        const savedTheme = localStorage.getItem('theme') as ThemePreference | null;
        const preference: ThemePreference = savedTheme === 'dark' || savedTheme === 'light' || savedTheme === 'system'
            ? savedTheme
            : 'system';

        this.systemPreference = window.matchMedia('(prefers-color-scheme: dark)');
        this.systemPreference.addEventListener('change', () => {
            if (this._preference.value === 'system') this.applyPreference('system');
        });
        this.setThemePreference(preference);
    }

    private applyPreference(preference: ThemePreference) {
        const useDark = preference === 'dark' || (preference === 'system' && !!this.systemPreference?.matches);
        if (useDark) {
            this.renderer.addClass(document.body, 'dark-theme');
        } else {
            this.renderer.removeClass(document.body, 'dark-theme');
        }
        this._isDarkTheme.next(useDark);
    }

    setThemePreference(preference: ThemePreference) {
        this._preference.next(preference);
        this.applyPreference(preference);
        localStorage.setItem('theme', preference);
    }

    enableDarkMode() {
        this.setThemePreference('dark');
    }

    enableLightMode() {
        this.setThemePreference('light');
    }

    useSystemTheme() {
        this.setThemePreference('system');
    }

    toggleTheme() {
        this.setThemePreference(this._isDarkTheme.value ? 'light' : 'dark');
    }
}
