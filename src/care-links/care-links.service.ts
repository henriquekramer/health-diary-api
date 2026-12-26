import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { isValidObjectId, type Model } from 'mongoose';
import type { AuthUser } from '../auth/current-user.decorator.js';
import { isDuplicateKey } from '../errors/error-response.js';
import { UsersService } from '../users/users.service.js';
import { CareLink, type CareLinkDocument, type CareLinkStatus } from './care-link.schema.js';

/** O que se busca do paciente para mostrar ao cuidador. */
const PATIENT_FIELDS = 'name timezone targets';

/** Um vínculo e quem precisa ser dono dele. */
type OwnedLink = { _id: string } & ({ patientId: string } | { caregiverEmail: string });

@Injectable()
export class CareLinksService {
  constructor(
    @InjectModel(CareLink.name) private readonly careLinkModel: Model<CareLink>,
    private readonly users: UsersService,
  ) {}

  /** Não consulta se o e-mail tem conta, para a resposta não revelar isso. */
  async invite(patientId: string, email: string): Promise<CareLinkDocument> {
    try {
      return await this.careLinkModel.create({ patientId, caregiverEmail: email });
    } catch (error) {
      if (isDuplicateKey(error)) {
        throw new ConflictException('Já existe um convite ativo para este e-mail.');
      }
      throw error;
    }
  }

  /** O paciente vê os que enviou; o cuidador, os que recebeu, com os dados de cada paciente. */
  async listFor(user: AuthUser): Promise<CareLinkDocument[]> {
    if (user.role === 'patient') {
      return this.careLinkModel.find({ patientId: user.id }).sort({ _id: -1 });
    }

    const { email } = await this.users.getById(user.id);
    return this.careLinkModel
      .find({ caregiverEmail: email })
      .sort({ _id: -1 })
      .populate('patient', PATIENT_FIELDS);
  }

  /** O cuidador aceita ou recusa um convite que recebeu. */
  async answer(
    user: AuthUser,
    id: string,
    status: 'accepted' | 'declined',
  ): Promise<CareLinkDocument> {
    const { email } = await this.users.getById(user.id);
    const link = await this.changeStatus({ _id: id, caregiverEmail: email }, ['pending'], status);
    if (!link) throw new ConflictException('O convite não está mais pendente.');

    return link.populate('patient', PATIENT_FIELDS);
  }

  /** O paciente cancela um convite pendente ou encerra um vínculo aceito. */
  async revoke(patientId: string, id: string): Promise<CareLinkDocument> {
    const link = await this.changeStatus(
      { _id: id, patientId },
      ['pending', 'accepted'],
      'revoked',
    );
    if (!link) throw new ConflictException('O vínculo já foi encerrado.');

    return link;
  }

  /** Se o cuidador tem, agora, um vínculo aceito com o paciente. */
  async hasAccess(patientId: string, caregiverId: string): Promise<boolean> {
    // O id vem da rota, ainda sem validação: malformado, daria erro na consulta.
    if (!isValidObjectId(patientId)) return false;

    const { email } = await this.users.getById(caregiverId);
    const link = await this.careLinkModel.exists({
      patientId,
      caregiverEmail: email,
      status: 'accepted',
    });
    return link !== null;
  }

  /** Os cuidadores que têm, agora, um vínculo aceito com o paciente. */
  async caregiverIdsOf(patientId: string): Promise<string[]> {
    const links = await this.careLinkModel.find({ patientId, status: 'accepted' });
    return this.users.idsByEmails(links.map(({ caregiverEmail }) => caregiverEmail));
  }

  /** Os pacientes com quem o cuidador tem, agora, um vínculo aceito. */
  async patientIdsOf(caregiverId: string): Promise<string[]> {
    const { email } = await this.users.getById(caregiverId);
    const links = await this.careLinkModel.find({ caregiverEmail: email, status: 'accepted' });
    return links.map(({ patientId }) => patientId.toString());
  }

  /**
   * Confere o estado e grava numa operação só. Ler antes e gravar depois deixaria um aceite desfazer
   * uma revogação feita no intervalo. Devolve `null` se o vínculo não está em nenhum estado de `from`.
   */
  private async changeStatus(
    ownedLink: OwnedLink,
    from: CareLinkStatus[],
    to: CareLinkStatus,
  ): Promise<CareLinkDocument | null> {
    const link = await this.careLinkModel.findOneAndUpdate(
      { ...ownedLink, status: { $in: from } },
      { $set: { status: to } },
      { returnDocument: 'after' },
    );

    // Não mudou nada: ou o vínculo não é de quem pediu, ou já está em outro estado.
    if (!link && !(await this.careLinkModel.exists(ownedLink))) {
      throw new NotFoundException('Convite não encontrado.');
    }
    return link;
  }
}
