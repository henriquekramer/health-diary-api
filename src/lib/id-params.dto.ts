import { IsMongoId } from 'class-validator';

/** Para rotas com `:id`. Um id malformado para aqui, com 400, em vez de dar erro no banco. */
export class IdParamsDto {
  @IsMongoId()
  id: string;
}
