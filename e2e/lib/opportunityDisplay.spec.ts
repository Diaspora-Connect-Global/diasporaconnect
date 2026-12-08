/** Display rules for an opportunity (pure, no browser). */
import { test, expect } from '@playwright/test';
import { aboutText, daysUntil, externalHost, isOpenListing, opportunityPhase, readableOwnerName, safeEmail, safeExternalUrl } from '../../src/lib/opportunityDisplay';

const NOW = new Date('2026-11-03T10:00:00.000Z');
const DAY = 86_400_000;
const at = (ms: number) => new Date(NOW.getTime() + ms).toISOString();

test('a poster name is shown only when it is a name, never an id', () => {
    expect(readableOwnerName('  Ama Mensah ')).toBe('Ama Mensah');
    expect(readableOwnerName('00000000-0000-4000-8000-00000000f1aa')).toBeNull();
    expect(readableOwnerName('65a1f0c2b9e4d7a1c3f5e8b2')).toBeNull();
    expect(readableOwnerName('')).toBeNull();
    expect(readableOwnerName(null)).toBeNull();
});

test('links to IP addresses, single-label and local-only hosts, or with credentials, are refused', () => {
    for (const bad of [
        'https://localhost/index', 'http://LOCALHOST:3000', 'https://localhost./x', 'https://app.localhost/', 'https://printer.local/', 'https://intranet/apply', 'https://devbox',
        'http://127.0.0.1/', 'http://127.1.2.3', 'http://0.0.0.0', 'http://10.1.2.3/a', 'http://192.168.1.10', 'http://172.16.0.1', 'http://172.31.255.1', 'http://169.254.169.254/latest',
        'http://[::1]/', 'http://[fe80::1]/', 'http://[::ffff:127.0.0.1]/', 'http://2130706433/', 'http://0x7f.1/',
        'http://8.8.8.8/apply', 'http://172.15.0.1/', 'https://hr.internal/apply', 'https://acme.com@evil.example.org/apply', 'https://user:pass@acme.com/apply',
    ]) {
        expect(safeExternalUrl(bad), bad).toBeNull();
    }
    for (const ok of ['https://example.com/apply', 'https://jobs.example.co.uk/a?b=1']) {
        expect(safeExternalUrl(ok), ok).not.toBeNull();
    }
});

test('only http(s) application links are links', () => {
    expect(safeExternalUrl(' https://example.com/apply ')).toBe('https://example.com/apply');
    expect(safeExternalUrl('http://example.com')).toBe('http://example.com/');
    for (const bad of ['javascript:alert(1)', 'JAVASCRIPT:alert(1)', 'data:text/html,<b>x</b>', 'vbscript:x', 'example.com', '//example.com', '', null]) {
        expect(safeExternalUrl(bad)).toBeNull();
    }
    expect(externalHost('https://www.example.com/a?b=1')).toBe('example.com');
});

test('only a plain address becomes a mailto: link', () => {
    expect(safeEmail(' jobs@example.com ')).toBe('jobs@example.com');
    expect(safeEmail('first.last+tag@sub.example.org')).toBe('first.last+tag@sub.example.org');
    for (const bad of ['a@b.com?bcc=x@y.com', 'a@b.com&cc=x@y.com', 'a@b.com,x@y.com', 'a b@c.com', 'a@b', 'not-an-email', 'a@b.com%0Abcc:x@y.com', '', null]) {
        expect(safeEmail(bad)).toBeNull();
    }
});

test('open, closing soon (last 7 days), closed and archived', () => {
    expect(opportunityPhase({ status: 'PUBLISHED', deadline: null }, NOW)).toBe('open');
    expect(opportunityPhase({ status: 'PUBLISHED', deadline: at(30 * DAY) }, NOW)).toBe('open');
    expect(opportunityPhase({ status: 'PUBLISHED', deadline: at(7 * DAY) }, NOW)).toBe('closingSoon');
    expect(opportunityPhase({ status: 'PUBLISHED', deadline: at(60_000) }, NOW)).toBe('closingSoon');
    // A passed deadline reads as archived, as the backend does, even before its job archives the row.
    expect(opportunityPhase({ status: 'PUBLISHED', deadline: at(-60_000) }, NOW)).toBe('archived');
    expect(opportunityPhase({ status: 'PUBLISHED', deadline: at(0) }, NOW)).toBe('archived');
    expect(opportunityPhase({ status: 'CLOSED', deadline: at(-DAY) }, NOW)).toBe('archived');
    expect(opportunityPhase({ status: 'DRAFT', deadline: at(-DAY) }, NOW)).toBe('closed');
    expect(opportunityPhase({ status: 'CLOSED', deadline: at(30 * DAY) }, NOW)).toBe('closed');
    expect(opportunityPhase({ status: 'ARCHIVED' }, NOW)).toBe('archived');
    expect(opportunityPhase({ status: 'ARCHIVED', deadline: at(30 * DAY) }, NOW)).toBe('archived');
    expect(opportunityPhase({ status: 'PUBLISHED', closedAt: at(-DAY) }, NOW)).toBe('closed');
    expect(opportunityPhase({ status: 'PUBLISHED', deadline: 'not a date' }, NOW)).toBe('open');
});

test('days left counts whole days; a passed deadline is negative', () => {
    expect(daysUntil(new Date(at(3 * DAY + 3_600_000)), NOW)).toBe(3);
    expect(daysUntil(new Date(at(3_600_000)), NOW)).toBe(0);
    expect(daysUntil(new Date(at(-1)), NOW)).toBe(-1);
});

test('"About" is left out only when it repeats a short title', () => {
    expect(aboutText('Volunteer drivers', ' volunteer   drivers ')).toBeNull();
    const long = 'x '.repeat(80).trim();
    expect(aboutText(long, long)).toBe(long);
    expect(aboutText('Finance officer', 'Keep the books.')).toBe('Keep the books.');
    expect(aboutText('Finance officer', '  ')).toBeNull();
});

test.describe('isOpenListing (the "latest" rails keep only open listings)', () => {
  const now = new Date('2026-12-08T12:00:00Z');
  test('keeps an open listing and one with no deadline', () => {
    expect(isOpenListing({ status: 'PUBLISHED', deadline: '2026-12-30T00:00:00Z' }, now)).toBe(true);
    expect(isOpenListing({ status: 'PUBLISHED', deadline: null }, now)).toBe(true);
  });
  test('drops a past-deadline listing even when its status still reads published', () => {
    expect(isOpenListing({ status: 'PUBLISHED', deadline: '2026-11-27T00:00:00Z' }, now)).toBe(false);
    expect(isOpenListing({ deadline: '2026-11-27T00:00:00Z' }, now)).toBe(false);
  });
  test('drops archived and closed listings', () => {
    expect(isOpenListing({ status: 'ARCHIVED' }, now)).toBe(false);
    expect(isOpenListing({ status: 'CLOSED', deadline: '2026-12-30T00:00:00Z' }, now)).toBe(false);
  });
});
