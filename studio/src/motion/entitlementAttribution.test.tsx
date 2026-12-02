// @vitest-environment happy-dom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

vi.mock('./gatewayClient', () => ({ gatewayRequest: vi.fn() }));
vi.mock('./useProviderDirectory', () => ({ notifyProvidersChanged: vi.fn() }));
vi.mock('./pageTracking', () => ({ newTrackingId: () => 'id', reportEntitlementRefresh: vi.fn(), settingsEntryFrom: () => undefined }));
const { gatewayRequest } = await import('./gatewayClient');
const { reportEntitlementRefresh } = await import('./pageTracking');
const { useCheckoutReturnRefresh } = await import('./entitlementAttribution');
const { UPGRADE_PLANS_OPENED_EVENT } = await import('./trackingContext');

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
const entryId = '00000000-0000-4000-8000-000000000001';
const reported = vi.mocked(reportEntitlementRefresh);
let container: HTMLDivElement, root: Root;

/** An entry with no studio of its own (the header banner) mounted before one in the game studio, sharing a hook. */
function Entries({ scoped }: { scoped: boolean }) {
  useCheckoutReturnRefresh('explore', 'bf_banner');
  useCheckoutReturnRefresh('creative_studio', 'bf_banner', scoped ? { studioId: 'game', modality: 'all' } : undefined);
  return null;
}
async function plansOpenedThenReturn(detail: Record<string, unknown>) {
  await act(async () => { window.dispatchEvent(new CustomEvent(UPGRADE_PLANS_OPENED_EVENT, { detail })); });
  await act(async () => { window.dispatchEvent(new Event('focus')); });
  await act(async () => { window.dispatchEvent(new Event('focus')); });
}

beforeEach(() => {
  vi.mocked(gatewayRequest).mockResolvedValue({ state: 'signed-in', plan: 'free' } as never);
  reported.mockClear();
  container = document.createElement('div'); document.body.append(container); root = createRoot(container);
});
afterEach(() => { act(() => root.unmount()); container.remove(); });

it('arms only the entry of the clicked studio when entries share a hook', async () => {
  await act(async () => { root.render(<Entries scoped />); });
  await plansOpenedThenReturn({ hookId: 'bf_banner', entryId, studioId: 'game' });
  expect(reported).toHaveBeenCalledOnce();
  expect(reported.mock.calls[0]!.slice(0, 3)).toEqual(['creative_studio', 'bf_banner', entryId]);
  expect(reported.mock.calls[0]![5]).toEqual({ studio_id: 'game', modality: 'all' });
});

it('leaves the event to the entry with no studio of its own when no entry is in the clicked studio', async () => {
  await act(async () => { root.render(<Entries scoped />); });
  await plansOpenedThenReturn({ hookId: 'bf_banner', entryId, studioId: 'header' });
  expect(reported).toHaveBeenCalledOnce();
  expect(reported.mock.calls[0]!.slice(0, 3)).toEqual(['explore', 'bf_banner', entryId]);
});

it('arms one entry only when several without a studio share a hook, and ignores other hooks', async () => {
  await act(async () => { root.render(<Entries scoped={false} />); });
  await plansOpenedThenReturn({ hookId: 'header_pricing', entryId, studioId: 'header' });
  expect(reported).not.toHaveBeenCalled();
  await plansOpenedThenReturn({ hookId: 'bf_banner', entryId, studioId: 'header' });
  expect(reported).toHaveBeenCalledOnce();
});
