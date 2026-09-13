import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  verify: vi.fn(), cookies: vi.fn(), revalidate: vi.fn(),
  list: vi.fn(), summary: vi.fn(), save: vi.fn(), remove: vi.fn(),
}));
vi.mock('next/headers', () => ({ cookies: mocks.cookies }));
vi.mock('next/cache', () => ({ revalidatePath: mocks.revalidate }));
vi.mock('@/lib/auth', () => ({ SESSION_COOKIE: 'fd_session', verifySessionToken: mocks.verify }));
vi.mock('@/lib/server/assets', () => ({ listAssets: mocks.list, getAssetsSummary: mocks.summary, upsertAsset: mocks.save, deleteAsset: mocks.remove }));
import { listAssets, getAssetsSummary, upsertAsset, deleteAsset } from '@/app/actions/assets';

const input = { name: 'Car', valueMinor: 10000, currency: 'EUR', annualChangePct: -10, valuationDate: '2026-01-01' };
beforeEach(() => {
  vi.resetAllMocks();
  mocks.cookies.mockResolvedValue({ get: () => ({ value: 'signed-token' }) });
  mocks.verify.mockResolvedValue(true);
  mocks.save.mockResolvedValue({ id: 'asset-id' });
});

describe('Assets server action access and invalidation', () => {
  it('rejects unauthenticated reads and mutations before accessing the database', async () => {
    mocks.verify.mockResolvedValue(false);
    for (const action of [() => listAssets(), () => getAssetsSummary(), () => upsertAsset(input), () => deleteAsset('asset-id')]) {
      await expect(action()).rejects.toThrow('Please sign in');
    }
    for (const operation of [mocks.list, mocks.summary, mocks.save, mocks.remove, mocks.revalidate]) {
      expect(operation).not.toHaveBeenCalled();
    }
  });
  it('refreshes Assets and Overview after a successful save or delete', async () => {
    expect(await upsertAsset(input)).toEqual({ id: 'asset-id' });
    expect(mocks.verify).toHaveBeenCalledWith('signed-token');
    expect(mocks.revalidate.mock.calls).toEqual([['/assets'], ['/']]);
    mocks.revalidate.mockClear();
    await deleteAsset('asset-id');
    expect(mocks.remove).toHaveBeenCalledWith('asset-id');
    expect(mocks.revalidate.mock.calls).toEqual([['/assets'], ['/']]);
  });
  it('does not invalidate pages after a failed save', async () => {
    mocks.save.mockRejectedValue(new Error('Invalid asset'));
    await expect(upsertAsset(input)).rejects.toThrow('Invalid asset');
    expect(mocks.revalidate).not.toHaveBeenCalled();
  });
});
