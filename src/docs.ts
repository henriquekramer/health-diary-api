import type { INestApplication } from '@nestjs/common';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';

/** Publica a documentação interativa em `/docs` e o documento OpenAPI em `/docs-json`. Chamar antes de a app subir. */
export function setupDocs(app: INestApplication): void {
  const config = new DocumentBuilder()
    .setTitle('Health Diary API')
    .setDescription('Diário de saúde compartilhado entre pacientes e cuidadores.')
    .setVersion('1.0')
    .addBearerAuth()
    .addSecurityRequirements('bearer')
    .build();

  SwaggerModule.setup('docs', app, () => SwaggerModule.createDocument(app, config));
}
