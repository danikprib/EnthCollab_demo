import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { ThemeService } from './theme.service';

describe('ThemeService', () => {
  let service: ThemeService;

  beforeEach(() => {
    document.documentElement.classList.remove('dark');

    TestBed.configureTestingModule({
      providers: [ThemeService],
    });

    service = TestBed.inject(ThemeService);
    TestBed.tick();
  });

  afterEach(() => {
    document.documentElement.classList.remove('dark');
  });

  it('starts with darkMode set to false and does not add the dark class', () => {
    expect(service.darkMode()).toBe(false);
    expect(document.documentElement.classList.contains('dark')).toBe(false);
  });

  it('toggles darkMode to true and adds the dark class to document.documentElement', () => {
    service.toggle();
    TestBed.tick();

    expect(service.darkMode()).toBe(true);
    expect(document.documentElement.classList.contains('dark')).toBe(true);
  });

  it('toggles darkMode back to false and removes the dark class from document.documentElement', () => {
    service.toggle();
    TestBed.tick();
    expect(service.darkMode()).toBe(true);
    expect(document.documentElement.classList.contains('dark')).toBe(true);

    service.toggle();
    TestBed.tick();
    expect(service.darkMode()).toBe(false);
    expect(document.documentElement.classList.contains('dark')).toBe(false);
  });
});
