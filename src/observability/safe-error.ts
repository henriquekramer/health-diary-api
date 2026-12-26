import { mongo, Error as MongooseError } from 'mongoose';

/** Erros do Mongoose cuja mensagem fala só da conexão, sem dados. */
const CONNECTION_ERRORS = ['MongooseError', 'MongooseServerSelectionError'];

/**
 * Uma cópia do erro que pode sair da API. A mensagem de um erro de banco traz o valor recusado, que pode
 * ser uma medição ou um e-mail. Nesses, ficam só o tipo, o campo ou código e a pilha de chamadas.
 */
export function toSafeError(error: unknown): Error {
  if (!(error instanceof Error)) return new Error('Foi lançado algo que não é um Error.');

  const safe = new Error(safeMessage(error));
  safe.name = error.name;
  safe.stack = [`${safe.name}: ${safe.message}`, ...stackFrames(error)].join('\n');
  return safe;
}

function safeMessage(error: Error): string {
  if (error instanceof MongooseError.ValidationError) {
    return `Campos inválidos: ${Object.keys(error.errors).join(', ')}.`;
  }
  if (error instanceof MongooseError.CastError) return `Campo inválido: ${error.path}.`;
  if (error instanceof mongo.MongoServerError) return `Erro ${error.code} do MongoDB.`;
  if (error instanceof MongooseError && !CONNECTION_ERRORS.includes(error.name)) {
    return 'Detalhes omitidos.';
  }
  return error.message;
}

/**
 * Só as chamadas, sem o começo da pilha, que repete a mensagem original. Ela sai inteira de uma vez: linha
 * a linha, um valor com quebra de linha poderia se passar por uma chamada.
 */
function stackFrames({ message, stack = '' }: Error): string[] {
  const start = stack.indexOf(message);
  // A mensagem foi trocada depois, e a pilha ainda repete a antiga: melhor perder a pilha.
  if (start === -1) return [];

  const afterMessage = stack.slice(start + message.length);
  return afterMessage.split('\n').filter((line) => /^\s+at /.test(line));
}
