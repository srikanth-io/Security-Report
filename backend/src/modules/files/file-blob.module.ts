import { Global, Module } from '@nestjs/common';
import { FileBlobService } from './file-blob.service';

@Global()
@Module({
  providers: [FileBlobService],
  exports: [FileBlobService],
})
export class FileBlobModule {}
