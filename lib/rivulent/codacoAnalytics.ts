/**
 * RIVULENT-FORK: this fork must never send analytics or error reports to
 * Codaco, the upstream Network Canvas maintainers. See RIVULENT_FORK.md.
 *
 * Upstream Fresco reports to Codaco's PostHog project through their relay,
 * and both the relay host and the project key are hard-coded in
 * `@codaco/shared-consts`. Rather than trusting `DISABLE_ANALYTICS` or the
 * Settings → Privacy switch, the fork judges the destination itself: a
 * PostHog client pointed at Codaco is never built, and every analytics
 * decision reads "disabled" while Codaco is the destination, which in this
 * fork it always is.
 */
import {
  POSTHOG_API_KEY as CODACO_POSTHOG_API_KEY,
  POSTHOG_HOST as CODACO_POSTHOG_HOST,
} from '@codaco/shared-consts';

const CODACO_DOMAIN = 'networkcanvas.com';

function hostnameOf(url: string): string | null {
  try {
    return new URL(url).hostname.toLowerCase();
  } catch {
    return null;
  }
}

/**
 * Whether analytics sent with this project key to this host would reach
 * Codaco. A host that cannot be parsed counts as Codaco, so the guard fails
 * closed.
 */
export function isCodacoAnalyticsDestination(
  apiKey: string,
  host: string,
): boolean {
  if (apiKey === CODACO_POSTHOG_API_KEY) {
    return true;
  }

  const hostname = hostnameOf(host);
  if (hostname === null) {
    return true;
  }

  return (
    hostname === hostnameOf(CODACO_POSTHOG_HOST) ||
    hostname === CODACO_DOMAIN ||
    hostname.endsWith(`.${CODACO_DOMAIN}`)
  );
}

/** Throws rather than let a PostHog client be built for Codaco. */
export function assertNotCodacoAnalyticsDestination(
  apiKey: string,
  host: string,
): void {
  if (isCodacoAnalyticsDestination(apiKey, host)) {
    throw new Error(
      'Refusing to start analytics: the destination is Codaco, and this fork never sends data to Codaco.',
    );
  }
}
