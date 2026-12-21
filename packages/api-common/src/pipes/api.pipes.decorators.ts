import { CustomDecorator, SetMetadata } from '@nestjs/common';

import { ValidatorOptions } from 'class-validator';

export const REWRITE_VALIDATION_OPTIONS = 'rewrite_validation_options';

export function RewriteValidationOptions(
  options: ValidatorOptions
): CustomDecorator<string> {
  return SetMetadata(REWRITE_VALIDATION_OPTIONS, options);
}
