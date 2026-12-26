import type { RecordType } from './record.schema.js';

export const RECORD_CREATED = 'record.created';

/** Um registro acabou de ser gravado. Só ids e tipo: quem escuta busca o que mais precisar. */
export type RecordCreatedEvent = { recordId: string; patientId: string; type: RecordType };

export const RECORD_REMOVED = 'record.removed';

/** Um registro acabou de ser apagado. */
export type RecordRemovedEvent = { recordId: string };
