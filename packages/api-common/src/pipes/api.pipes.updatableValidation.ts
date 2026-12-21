import {
  Injectable,
  Optional,
  ValidationPipe,
  type ValidationPipeOptions
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';

import { ValidationError, ValidatorOptions } from 'class-validator';

import { REWRITE_VALIDATION_OPTIONS } from './api.pipes.decorators.js';

@Injectable()
export class UpdatableValidationPipe extends ValidationPipe {
  constructor(
    protected readonly reflector: Reflector,
    // the DI has no value for the options, so the pipes that @UsePipes creates get this default
    @Optional() globalOptions: ValidationPipeOptions = { whitelist: true }
  ) {
    super(globalOptions);
  }

  // the options are merged for each call, because one pipe instance validates concurrent requests
  protected validate(
    object: object,
    validatorOptions?: ValidatorOptions
  ): Promise<ValidationError[]> | ValidationError[] {
    const overrideOptions = this.reflector.get<ValidatorOptions | undefined>(
      REWRITE_VALIDATION_OPTIONS,
      object.constructor
    );
    return super.validate(
      object,
      overrideOptions
        ? { ...validatorOptions, ...overrideOptions }
        : validatorOptions
    );
  }
}
