import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthService, CurrentUser } from '../../core/services/auth.service';
import { ThemeService } from '../../core/services/theme.service';
import { Header } from './header';

describe('Header', () => {
  let darkModeSignal = signal(false);
  let currentUserSignal = signal<CurrentUser | null>(null);
  let isLoggedInSignal = signal(false);

  let themeToggleMock: ReturnType<typeof vi.fn>;
  let authLogoutMock: ReturnType<typeof vi.fn>;

  beforeEach(async () => {
    darkModeSignal = signal(false);
    currentUserSignal = signal<CurrentUser | null>(null);
    isLoggedInSignal = signal(false);

    themeToggleMock = vi.fn(() => {
      darkModeSignal.update((v) => !v);
    });
    authLogoutMock = vi.fn();

    await TestBed.configureTestingModule({
      imports: [Header],
      providers: [
        provideRouter([]),
        {
          provide: ThemeService,
          useValue: {
            darkMode: darkModeSignal.asReadonly(),
            toggle: themeToggleMock,
          },
        },
        {
          provide: AuthService,
          useValue: {
            currentUser: currentUserSignal.asReadonly(),
            isLoggedIn: isLoggedInSignal.asReadonly(),
            logout: authLogoutMock,
          },
        },
      ],
    }).compileComponents();
  });

  function getEl<T extends Element = HTMLElement>(
    fixture: ReturnType<typeof TestBed.createComponent<Header>>,
    selector: string,
  ): T | null {
    return (fixture.nativeElement as HTMLElement).querySelector(selector) as T | null;
  }

  it('creates the header component and renders guest navigation when logged out', () => {
    const fixture = TestBed.createComponent(Header);
    fixture.detectChanges();

    expect(fixture.componentInstance).toBeTruthy();
    expect(getEl(fixture, '[data-testid="nav-home"]')).not.toBeNull();
    expect(getEl(fixture, '[data-testid="nav-projects"]')).not.toBeNull();
    expect(getEl(fixture, '[data-testid="nav-users"]')).not.toBeNull();
    expect(getEl(fixture, '[data-testid="nav-agent"]')).not.toBeNull();

    expect(getEl(fixture, '[data-testid="nav-login"]')).not.toBeNull();
    expect(getEl(fixture, '[data-testid="nav-signup"]')).not.toBeNull();
    expect(getEl(fixture, '[data-testid="nav-chats"]')).toBeNull();
    expect(getEl(fixture, '[data-testid="nav-profile"]')).toBeNull();
    expect(getEl(fixture, '[data-testid="logout-button"]')).toBeNull();
  });

  it('renders authenticated navigation and username when logged in, and calls logout on click', () => {
    currentUserSignal.set({ userId: 7, username: 'danii' });
    isLoggedInSignal.set(true);

    const fixture = TestBed.createComponent(Header);
    fixture.detectChanges();

    expect(getEl(fixture, '[data-testid="nav-chats"]')).not.toBeNull();

    const profileLink = getEl(fixture, '[data-testid="nav-profile"]');
    expect(profileLink?.textContent?.trim()).toBe('danii');

    expect(getEl(fixture, '[data-testid="nav-login"]')).toBeNull();
    expect(getEl(fixture, '[data-testid="nav-signup"]')).toBeNull();

    const logoutBtn = getEl<HTMLButtonElement>(fixture, '[data-testid="logout-button"]');
    logoutBtn?.click();
    fixture.detectChanges();

    expect(authLogoutMock).toHaveBeenCalledTimes(1);
  });

  it('calls theme.toggle() when the theme toggle button is clicked', () => {
    const fixture = TestBed.createComponent(Header);
    fixture.detectChanges();

    const themeBtn = getEl<HTMLButtonElement>(fixture, '[data-testid="theme-toggle"]');
    themeBtn?.click();
    fixture.detectChanges();

    expect(themeToggleMock).toHaveBeenCalledTimes(1);
    expect(darkModeSignal()).toBe(true);
  });

  it('toggles mobile menu open and closes it when a mobile item or logout is clicked', () => {
    currentUserSignal.set({ userId: 7, username: 'danii' });
    isLoggedInSignal.set(true);

    const fixture = TestBed.createComponent(Header);
    fixture.detectChanges();

    expect(getEl(fixture, '[data-testid="mobile-nav"]')).toBeNull();

    const toggleBtn = getEl<HTMLButtonElement>(fixture, '[data-testid="mobile-menu-toggle"]');
    toggleBtn?.click();
    fixture.detectChanges();

    expect(getEl(fixture, '[data-testid="mobile-nav"]')).not.toBeNull();

    const mobileProjectsLink = getEl<HTMLAnchorElement>(
      fixture,
      '[data-testid="mobile-nav-projects"]',
    );
    mobileProjectsLink?.click();
    fixture.detectChanges();

    expect(getEl(fixture, '[data-testid="mobile-nav"]')).toBeNull();

    toggleBtn?.click();
    fixture.detectChanges();
    const mobileLogoutBtn = getEl<HTMLButtonElement>(
      fixture,
      '[data-testid="mobile-logout-button"]',
    );
    mobileLogoutBtn?.click();
    fixture.detectChanges();

    expect(getEl(fixture, '[data-testid="mobile-nav"]')).toBeNull();
    expect(authLogoutMock).toHaveBeenCalledTimes(1);
  });
});
