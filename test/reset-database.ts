import type { INestApplication } from '@nestjs/common';
import { getConnectionToken } from '@nestjs/mongoose';
import type { Connection } from 'mongoose';

/** Esvazia as coleções, depois de garantir que os índices dos schemas já existem. */
export async function resetDatabase(app: INestApplication): Promise<void> {
  const connection = app.get<Connection>(getConnectionToken());

  await Promise.all(
    Object.values(connection.models).map(async (model) => {
      await model.init();
      await model.deleteMany({});
    }),
  );
}
