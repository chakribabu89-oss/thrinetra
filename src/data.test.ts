import { describe, expect, it } from 'vitest';
import { defaultSettings, initialContacts, initialReports, metroLines, nearbyMembers, officers } from './data';

describe('THRINETRA demo data', () => {
  it('includes every requested Delhi Metro line', () => {
    expect(metroLines).toHaveLength(11);
    expect(metroLines).toContain('Airport Express / Orange Line');
    expect(metroLines).toContain('Rapid Metro');
  });

  it('keeps reports within the escalation model', () => {
    expect(initialReports.every((report) => report.escalated === (report.votes >= 6))).toBe(true);
    expect(new Set(initialReports.map((report) => report.id)).size).toBe(initialReports.length);
  });

  it('keeps trusted contacts and nearby results within product limits', () => {
    expect(initialContacts.length).toBeLessThanOrEqual(4);
    expect(nearbyMembers.every((member) => parseFloat(member.distance) <= 1000)).toBe(true);
  });

  it('uses consent-first defaults and verified officer contacts', () => {
    expect(defaultSettings.locationSharing).toBe(true);
    expect(defaultSettings.backgroundLocation).toBe(false);
    expect(defaultSettings.lockScreenDetails).toBe(false);
    expect(officers.every((officer) => officer.verified.includes('Verified'))).toBe(true);
  });
});
