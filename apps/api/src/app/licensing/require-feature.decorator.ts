import { SetMetadata } from '@nestjs/common';

export const REQUIRED_FEATURE_KEY = 'requiredFeature';

export function RequiresFeature(
  featureKey: string,
): MethodDecorator & ClassDecorator {
  return SetMetadata(REQUIRED_FEATURE_KEY, featureKey);
}
