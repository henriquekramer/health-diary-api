import * as Sentry from '@sentry/node';
import { handleCrash } from './crash.js';
import type { ErrorReporter } from './error-reporter.js';

vi.mock('@sentry/node', () => ({ close: vi.fn() }));

describe('handleCrash', () => {
  it('relata o erro, espera o envio e só então encerra', async () => {
    const steps: string[] = [];
    const error = new Error('falha');
    const report = vi.fn(() => void steps.push('relatou'));
    vi.mocked(Sentry.close).mockImplementation(async () => {
      await Promise.resolve();
      steps.push('enviou');
      return true;
    });
    const exit = vi.spyOn(process, 'exit').mockImplementation((() => {
      steps.push('encerrou');
    }) as () => never);

    await handleCrash(error, { report } as unknown as ErrorReporter);

    expect(steps).toEqual(['relatou', 'enviou', 'encerrou']);
    expect(report).toHaveBeenCalledExactlyOnceWith(error);
    expect(exit).toHaveBeenCalledExactlyOnceWith(1);
  });
});
