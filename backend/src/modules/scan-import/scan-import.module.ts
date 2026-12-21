import { Module } from '@nestjs/common';
import { ScanImportController } from './scan-import.controller';
import { ScanImportService } from './scan-import.service';

/** Burp / nuclei / nmap findings import into the draft round. */
@Module({ controllers: [ScanImportController], providers: [ScanImportService] })
export class ScanImportModule {}
