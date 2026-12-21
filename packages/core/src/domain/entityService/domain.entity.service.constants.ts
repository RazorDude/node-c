import { DomainMethod } from './domain.entity.service.definitions.js';

export const DOMAIN_ENTITY_SERVICE_DEFAULT_METHODS: DomainMethod[] = [
  DomainMethod.BulkCreate,
  DomainMethod.Create,
  DomainMethod.Delete,
  DomainMethod.Find,
  DomainMethod.FindOne,
  DomainMethod.Update
];
