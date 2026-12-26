import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import type { Model } from 'mongoose';
import type { AuthUser } from '../auth/current-user.decorator.js';
import type { UpdateUserDto } from './dto/update-user.dto.js';
import { User, type UserDocument } from './user.schema.js';

export type NewUser = Pick<User, 'name' | 'email' | 'passwordHash' | 'role' | 'timezone'>;

@Injectable()
export class UsersService {
  constructor(@InjectModel(User.name) private readonly userModel: Model<User>) {}

  create(data: NewUser): Promise<UserDocument> {
    // O objeto vazio faz o Mongoose preencher cada meta com o valor padrão.
    const targets = data.role === 'patient' ? {} : undefined;

    return this.userModel.create({ ...data, targets });
  }

  /** O usuário do token. Se a conta não existe mais, o token não vale nada. */
  async getById(id: string): Promise<UserDocument> {
    const user = await this.userModel.findById(id);
    if (!user) throw new UnauthorizedException();
    return user;
  }

  /** Muda só os campos enviados, inclusive dentro das metas. */
  async updateProfile({ id, role }: AuthUser, dto: UpdateUserDto): Promise<UserDocument> {
    const { targets, ...fields } = dto;
    if (targets && role !== 'patient') throw new ForbiddenException('Só pacientes têm metas.');

    // `targets.lowGlucose` muda uma meta; gravar o objeto `targets` apagaria as demais.
    const changes: Record<string, unknown> = { ...fields };
    for (const [name, value] of Object.entries(targets ?? {})) changes[`targets.${name}`] = value;

    if (Object.keys(changes).length === 0) {
      throw new BadRequestException('Informe ao menos um campo para atualizar.');
    }

    const user = await this.userModel.findByIdAndUpdate(
      id,
      { $set: changes },
      { returnDocument: 'after' },
    );
    if (!user) throw new UnauthorizedException();
    return user;
  }

  /** Os ids das contas com esses e-mails. E-mail sem conta fica de fora. */
  async idsByEmails(emails: string[]): Promise<string[]> {
    const users = await this.userModel.find({ email: { $in: emails } }).select('_id');
    return users.map(({ id }) => id);
  }

  /** Única consulta que traz o hash da senha. */
  findByEmailWithPassword(email: string): Promise<UserDocument | null> {
    return this.userModel.findOne({ email }).select('+passwordHash').exec();
  }
}
