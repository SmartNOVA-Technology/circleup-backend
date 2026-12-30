import { Module } from '@nestjs/common';
import { ChatModule } from '../chat/chat.module.js';
import { PlansModule } from '../plans/plans.module.js';
import { WorkspacesModule } from '../workspaces/workspaces.module.js';
import { CustomerAuthModule } from '../customer-auth/customer-auth.module.js';
import {
  PrivateObjectStore,
  S3PrivateObjectStore,
  MalwareScanner,
  TlsClamScanner,
} from './adapters.js';
import { FilesService } from './files.service.js';
import { FilesController, TaskFilesController } from './files.controller.js';
import { FileScanWorker } from './scan.worker.js';
@Module({
  imports: [ChatModule, PlansModule, WorkspacesModule, CustomerAuthModule],
  controllers: [FilesController, TaskFilesController],
  providers: [
    FilesService,
    FileScanWorker,
    { provide: PrivateObjectStore, useClass: S3PrivateObjectStore },
    { provide: MalwareScanner, useClass: TlsClamScanner },
  ],
})
export class AttachmentsModule {}
