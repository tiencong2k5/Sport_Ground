import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { FieldsModule } from '../fields/fields.module';
import { OwnerModule } from '../owner/owner.module';
import { OwnerIntegrationController } from '../owner/standalone/owner-standalone.controller';
import { ServiceTokenGuard, WebIntegrationController, WebOpenApiController } from './web-integration.controller';

@Module({
  imports: [AuthModule, FieldsModule, OwnerModule],
  controllers: [WebIntegrationController, WebOpenApiController, OwnerIntegrationController],
  providers: [ServiceTokenGuard],
})
export class WebIntegrationModule {}
