import { TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it } from 'vitest';
import { Footer } from './footer';

describe('Footer', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [Footer],
    }).compileComponents();
  });

  it('creates the footer component', () => {
    const fixture = TestBed.createComponent(Footer);
    fixture.detectChanges();

    expect(fixture.componentInstance).toBeTruthy();
  });

  it('renders copyright text and the GitHub project link', () => {
    const fixture = TestBed.createComponent(Footer);
    fixture.detectChanges();

    const hostElement: HTMLElement = fixture.nativeElement;
    expect(hostElement.textContent).toContain('© EnthCollab 2026-2027');

    const link = hostElement.querySelector('a');
    expect(link).not.toBeNull();
    expect(link?.textContent?.trim()).toBe('GitHub project link');
    expect(link?.getAttribute('href')).toBe('https://github.com/danikprib/EnthCollab_demo');
  });
});
