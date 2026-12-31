/**
 * Test entry points (`?e2e`, `window.__ppe`, `/visual-test`) exist only in the dev server and in builds made
 * with `VITE_E2E=1` (`bun run build:e2e`). The release build (`bun run build`) compiles them out, so a player
 * can never open the store or unlock levels from the address bar.
 */
export const TEST_BUILD: boolean = import.meta.env.DEV || import.meta.env.VITE_E2E === '1';

/** The page was opened with `?e2e` in a build that has the test hooks. */
export const testFlag = (): boolean => TEST_BUILD && new URLSearchParams(location.search).has('e2e');
