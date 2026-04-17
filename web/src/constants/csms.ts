/**
 * Single source of truth for CSM names used across the demo app.
 *
 * The production app has a larger CSM roster loaded from HubSpot. For the demo
 * we use three fictional agents so the dashboard filters and CSMView have
 * something to show. The first entry matches the `MockAuthProvider` user, so
 * the "My Clients" filter works out of the box.
 */

export const CSM_ROSTER = [
  'Roy Daniel',        // demo user — owns 4 companies
  'Ellen Ripley',     // breach-prone book of business — owns 3
  'Don Draper',     // renewal-risk / churn-recovery portfolio — owns 3
] as const;

export type CSMName = typeof CSM_ROSTER[number];

export const DEMO_USER_CSM: CSMName = 'Roy Daniel';
