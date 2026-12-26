import type { INestApplicationContext } from '@nestjs/common';
import { getModelToken } from '@nestjs/mongoose';
import type { Model } from 'mongoose';
import { AuthService } from '../auth/auth.service.js';
import { CareLink } from '../care-links/care-link.schema.js';
import { CareLinksService } from '../care-links/care-links.service.js';
import { today } from '../lib/days.js';
import { Notification } from '../notifications/notification.schema.js';
import { type AnyRecord, HealthRecord } from '../records/record.schema.js';
import { RecordsService } from '../records/records.service.js';
import { User } from '../users/user.schema.js';
import { demoRecords } from './demo-records.js';

const timezone = 'America/Sao_Paulo';

/** Contas fictícias, só do banco local. O `.demo` evita coincidir com contas criadas à mão. */
export const DEMO_PASSWORD = 'senha-demo-123';
export const DEMO_ACCOUNTS = {
  ana: { name: 'Ana Souza', email: 'ana.demo@example.com', role: 'patient', timezone },
  bruno: { name: 'Bruno Lima', email: 'bruno.demo@example.com', role: 'patient', timezone },
  carla: { name: 'Carla Souza', email: 'carla.demo@example.com', role: 'caregiver', timezone },
} as const;

/** Recria as contas de demonstração e os dados delas. Não toca nas demais contas. */
export async function seed(app: INestApplicationContext): Promise<void> {
  await removeDemoData(app);

  const auth = app.get(AuthService);
  const [ana, bruno, carla] = await Promise.all(
    [DEMO_ACCOUNTS.ana, DEMO_ACCOUNTS.bruno, DEMO_ACCOUNTS.carla].map((account) =>
      auth.register({ ...account, password: DEMO_PASSWORD }),
    ),
  );

  const careLinks = app.get(CareLinksService);
  const invite = await careLinks.invite(ana.id, carla.email);
  await careLinks.answer(carla, invite.id, 'accepted');
  await careLinks.invite(bruno.id, carla.email);

  const records = app.get(RecordsService);
  await Promise.all(demoRecords(today(timezone)).map((record) => records.create(ana.id, record)));
}

/** Os services não apagam contas; por isso, direto nos models. */
async function removeDemoData(app: INestApplicationContext): Promise<void> {
  const users = app.get<Model<User>>(getModelToken(User.name));
  const records = app.get<Model<AnyRecord>>(getModelToken(HealthRecord.name));
  const careLinks = app.get<Model<CareLink>>(getModelToken(CareLink.name));
  const notifications = app.get<Model<Notification>>(getModelToken(Notification.name));

  const emails = Object.values(DEMO_ACCOUNTS).map(({ email }) => email);
  const accounts = await users.find({ email: { $in: emails } });
  const patientId = { $in: accounts.map(({ _id }) => _id) };

  // As contas por último: se algo falhar antes, rodar de novo ainda encontra o que apagar.
  await Promise.all([
    records.deleteMany({ patientId }),
    careLinks.deleteMany({ patientId }),
    notifications.deleteMany({ patientId }),
  ]);
  await users.deleteMany({ email: { $in: emails } });
}
