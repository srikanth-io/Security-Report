import { Global, Module } from '@nestjs/common';
import { MailService } from './mail.service';

/**
 * Global so any module can inject MailService without importing MailModule,
 * matching PrismaModule and FileBlobModule. Mail is optional and side-channel:
 * see MailService for the disabled-when-unconfigured behaviour.
 */
@Global()
@Module({
  providers: [MailService],
  exports: [MailService],
})
export class MailModule {}
