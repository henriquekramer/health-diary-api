import { Global, Module } from '@nestjs/common';
import { ErrorReporter } from './error-reporter.js';

/** Global, porque qualquer módulo pode precisar relatar um erro. */
@Global()
@Module({ providers: [ErrorReporter], exports: [ErrorReporter] })
export class ObservabilityModule {}
