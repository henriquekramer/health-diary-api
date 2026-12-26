import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { CareLinksModule } from '../care-links/care-links.module.js';
import {
  BloodPressure,
  BloodPressureSchema,
  Dose,
  DoseSchema,
  Glucose,
  GlucoseSchema,
  HealthRecord,
  HealthRecordSchema,
  Symptom,
  SymptomSchema,
  Weight,
  WeightSchema,
} from './record.schema.js';
import { UsersModule } from '../users/users.module.js';
import { RecordsController } from './records.controller.js';
import { RecordsService } from './records.service.js';

@Module({
  imports: [
    UsersModule,
    // O `PatientAccessGuard` usa o `CareLinksService`.
    CareLinksModule,
    MongooseModule.forFeature([
      {
        name: HealthRecord.name,
        schema: HealthRecordSchema,
        // `value` é o que fica gravado em `type`; sem ele, seria o nome da classe.
        discriminators: [
          { name: BloodPressure.name, schema: BloodPressureSchema, value: 'blood-pressure' },
          { name: Glucose.name, schema: GlucoseSchema, value: 'glucose' },
          { name: Weight.name, schema: WeightSchema, value: 'weight' },
          { name: Symptom.name, schema: SymptomSchema, value: 'symptom' },
          { name: Dose.name, schema: DoseSchema, value: 'dose' },
        ],
      },
    ]),
  ],
  controllers: [RecordsController],
  providers: [RecordsService],
  // Libera o model de registros, usado nos relatórios.
  exports: [MongooseModule],
})
export class RecordsModule {}
