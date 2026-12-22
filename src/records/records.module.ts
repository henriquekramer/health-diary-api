import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { Glucose, GlucoseSchema, HealthRecord, HealthRecordSchema } from './record.schema.js';
import { RecordsController } from './records.controller.js';
import { RecordsService } from './records.service.js';

@Module({
  imports: [
    MongooseModule.forFeature([
      {
        name: HealthRecord.name,
        schema: HealthRecordSchema,
        // `value` é o que fica gravado em `type`; sem ele, seria o nome da classe.
        discriminators: [{ name: Glucose.name, schema: GlucoseSchema, value: 'glucose' }],
      },
    ]),
  ],
  controllers: [RecordsController],
  providers: [RecordsService],
})
export class RecordsModule {}
