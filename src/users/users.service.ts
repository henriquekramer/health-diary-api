import { Injectable, UnauthorizedException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import type { Model } from 'mongoose';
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

  /** Única consulta que traz o hash da senha. */
  findByEmailWithPassword(email: string): Promise<UserDocument | null> {
    return this.userModel.findOne({ email }).select('+passwordHash').exec();
  }
}
