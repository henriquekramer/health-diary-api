import { ConflictException, Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import type { Model } from 'mongoose';
import type { AuthUser } from '../auth/current-user.decorator.js';
import { isDuplicateKey } from '../errors/error-response.js';
import { UsersService } from '../users/users.service.js';
import { CareLink, type CareLinkDocument } from './care-link.schema.js';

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
      .populate('patient', 'name');
  }
}
