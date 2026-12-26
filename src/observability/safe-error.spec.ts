import { Error as MongooseError, mongo, model, Schema } from 'mongoose';
import { toSafeError } from './safe-error.js';

const Pressure = model('SafeErrorProbe', new Schema({ systolic: Number, note: String }));

/** Um valor que imita uma linha da pilha, para tentar passar pela limpeza. */
const SECRET = 'segredo-151\n    at segredo-151 (arquivo.ts:1:1)';

const validationError = await new Pressure({ systolic: SECRET })
  .validate()
  .then(() => new Error('deveria ter falhado'))
  .catch((error: Error) => error);

describe('toSafeError', () => {
  it.each<[string, Error, string]>([
    ['validação do Mongoose', validationError, 'Campos inválidos: systolic.'],
    [
      'conversão do Mongoose',
      new MongooseError.CastError('Number', SECRET, 'systolic'),
      'Campo inválido: systolic.',
    ],
    [
      'outros erros do Mongoose',
      new MongooseError.DocumentNotFoundError(SECRET),
      'Detalhes omitidos.',
    ],
    [
      'erro do MongoDB',
      new mongo.MongoServerError({ message: `dup key: { email: "${SECRET}" }`, code: 11000 }),
      'Erro 11000 do MongoDB.',
    ],
  ])('tira o valor de %s e mantém tipo e pilha', (_name, error, message) => {
    // Garante que o teste prova algo: sem a limpeza, o valor sairia.
    expect(`${error.message}${error.stack}`).toContain('segredo-151');

    const safe = toSafeError(error);

    expect(safe.name).toBe(error.name);
    expect(safe.message).toBe(message);
    expect(safe.stack).toContain(`${error.name}: ${message}\n    at `);
    expect(JSON.stringify([safe, safe.message, safe.stack])).not.toContain('segredo-151');
  });

  it('mantém a mensagem e a pilha dos outros erros', () => {
    const error = new TypeError('Cannot read properties of undefined');

    const safe = toSafeError(error);

    expect(safe).toMatchObject({ name: 'TypeError', message: error.message, stack: error.stack });
  });

  it('descarta a pilha quando não dá para separá-la da mensagem', () => {
    const error = new Error('mensagem nova');
    error.stack = `Error: mensagem antiga com ${SECRET}\n    at real (arquivo.ts:1:1)`;

    expect(toSafeError(error).stack).toBe('Error: mensagem nova');
  });

  it('mantém a mensagem de falha de conexão, que não traz dados', () => {
    const error = new MongooseError.MongooseServerSelectionError('connect ECONNREFUSED');

    expect(toSafeError(error).message).toBe('connect ECONNREFUSED');
  });

  it.each([['texto-secreto'], [{ senha: 'texto-secreto' }], [undefined]])(
    'não mostra o que foi lançado sem ser um Error: %j',
    (thrown) => {
      const safe = toSafeError(thrown);

      expect(safe.message).toBe('Foi lançado algo que não é um Error.');
      expect(safe.stack).not.toContain('texto-secreto');
    },
  );
});
