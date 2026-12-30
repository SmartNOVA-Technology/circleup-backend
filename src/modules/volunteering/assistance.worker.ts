import { Injectable } from '@nestjs/common';
import { AssistanceService } from './assistance.service.js';
@Injectable()
export class AssistanceWorker {
  private cursor: string | undefined;
  constructor(private readonly assistance: AssistanceService) {}
  async runBatch() {
    const rows = await this.assistance.batch(this.cursor);
    let failed = 0;
    for (const r of rows) {
      try {
        await this.assistance.process(r.id, r.workspaceId, r.taskId);
      } catch {
        failed++;
      }
    }
    this.cursor = rows.length === 100 ? rows.at(-1)!.id : undefined;
    return { scanned: rows.length, failed };
  }
}
