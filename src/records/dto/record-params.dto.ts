import { IsMongoId } from 'class-validator';

/** Os ids da rota de um registro. */
export class RecordParamsDto {
  @IsMongoId()
  patientId: string;

  @IsMongoId()
  id: string;
}
