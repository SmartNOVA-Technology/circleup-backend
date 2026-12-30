import {
  Body,
  Controller,
  Get,
  Post,
  Param,
  ParseUUIDPipe,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiResponse, ApiTags } from '@nestjs/swagger';
import {
  ManagementGuard,
  ManagementPermissionGuard,
  ManagementPermissions,
  type ManagementRequest,
} from '../management-auth/guards.js';
import {
  CustomerGuard,
  type CustomerRequest,
} from '../customer-auth/customer.guard.js';
import { ApiErrorResponse } from '../customer-auth/dto.js';
import { ModerationService } from './moderation.service.js';
import {
  MetadataQuery,
  MetadataPurposeInput,
  MetricsPurposeInput,
  EvidenceInput,
  AppealEvidenceInput,
  CaseIntakeInput,
  EscalateInput,
  DecisionInput,
  AppealCreateInput,
  AppealAssignmentInput,
  AppealDecisionInput,
  OwnCasePageInput,
  CaseMetadataResponse,
  CasePageResponse,
  CaseMetricsResponse,
  EvidenceResponse,
  DecisionResponse,
  AppealResponse,
  OwnCaseResponse,
  OwnCasePageResponse,
  AppealAssignmentResponse,
  AppealResolutionResponse,
} from './dto.js';
@ApiTags('Management moderation')
@ApiBearerAuth('staffBearer')
@UseGuards(ManagementGuard, ManagementPermissionGuard)
@ApiResponse({ status: 400, type: ApiErrorResponse })
@ApiResponse({ status: 401, type: ApiErrorResponse })
@ApiResponse({ status: 403, type: ApiErrorResponse })
@ApiResponse({ status: 404, type: ApiErrorResponse })
@ApiResponse({ status: 409, type: ApiErrorResponse })
@ApiResponse({ status: 503, type: ApiErrorResponse })
@Controller('management/moderation')
export class ManagementModerationController {
  constructor(private readonly service: ModerationService) {}
  @Get('cases')
  @ManagementPermissions('moderation:metadata')
  @ApiResponse({ status: 200, type: CasePageResponse })
  queue(@Req() r: ManagementRequest, @Query() q: MetadataQuery) {
    return this.service.queue(r.management, q);
  }
  @Get('metrics')
  @ManagementPermissions('moderation:metadata')
  @ApiResponse({ status: 200, type: CaseMetricsResponse })
  metrics(@Req() r: ManagementRequest, @Query() q: MetricsPurposeInput) {
    return this.service.metrics(r.management, q.purposeCode);
  }
  @Get('cases/:caseId')
  @ManagementPermissions('moderation:metadata')
  @ApiResponse({ status: 200, type: CaseMetadataResponse })
  metadata(
    @Req() r: ManagementRequest,
    @Param('caseId', ParseUUIDPipe) i: string,
    @Query() q: MetadataPurposeInput,
  ) {
    return this.service.metadata(r.management, i, q.purposeCode);
  }
  @Post('cases/intake')
  @ManagementPermissions('moderation:intake')
  @ApiResponse({ status: 201, type: CaseMetadataResponse })
  intake(@Req() r: ManagementRequest, @Body() b: CaseIntakeInput) {
    return this.service.intake(r.management, b);
  }
  @Post('cases/:caseId/evidence')
  @ManagementPermissions('moderation:evidence')
  @ApiResponse({ status: 201, type: EvidenceResponse })
  evidence(
    @Req() r: ManagementRequest,
    @Param('caseId', ParseUUIDPipe) i: string,
    @Body() b: EvidenceInput,
  ) {
    return this.service.evidence(r.management, i, b.purposeCode);
  }
  @Post('cases/:caseId/escalations')
  @ManagementPermissions('moderation:escalate')
  @ApiResponse({ status: 201, type: DecisionResponse })
  escalate(
    @Req() r: ManagementRequest,
    @Param('caseId', ParseUUIDPipe) i: string,
    @Body() b: EscalateInput,
  ) {
    return this.service.escalate(r.management, i, b);
  }
  @Post('cases/:caseId/decisions')
  @ManagementPermissions('moderation:decide')
  @ApiResponse({ status: 201, type: DecisionResponse })
  decide(
    @Req() r: ManagementRequest,
    @Param('caseId', ParseUUIDPipe) i: string,
    @Body() b: DecisionInput,
  ) {
    return this.service.decide(r.management, i, b);
  }
  @Post('cases/:caseId/appeals/:appealId/assignment')
  @ManagementPermissions('moderation:appeals')
  @ApiResponse({ status: 201, type: AppealAssignmentResponse })
  assign(
    @Req() r: ManagementRequest,
    @Param('caseId', ParseUUIDPipe) i: string,
    @Param('appealId', ParseUUIDPipe) a: string,
    @Body() b: AppealAssignmentInput,
  ) {
    return this.service.assign(r.management, i, a, b);
  }
  @Post('cases/:caseId/appeals/:appealId/evidence')
  @ManagementPermissions('moderation:appeals')
  @ApiResponse({ status: 201, type: EvidenceResponse })
  appealEvidence(
    @Req() r: ManagementRequest,
    @Param('caseId', ParseUUIDPipe) i: string,
    @Param('appealId', ParseUUIDPipe) a: string,
    @Body() b: AppealEvidenceInput,
  ) {
    return this.service.appealEvidence(r.management, i, a, b.purposeCode);
  }
  @Post('cases/:caseId/appeals/:appealId/decisions')
  @ManagementPermissions('moderation:appeals')
  @ApiResponse({ status: 201, type: AppealResolutionResponse })
  resolve(
    @Req() r: ManagementRequest,
    @Param('caseId', ParseUUIDPipe) i: string,
    @Param('appealId', ParseUUIDPipe) a: string,
    @Body() b: AppealDecisionInput,
  ) {
    return this.service.resolveAppeal(r.management, i, a, b);
  }
}
@ApiTags('Moderation appeals')
@ApiBearerAuth('customerBearer')
@UseGuards(CustomerGuard)
@ApiResponse({ status: 400, type: ApiErrorResponse })
@ApiResponse({ status: 401, type: ApiErrorResponse })
@ApiResponse({ status: 403, type: ApiErrorResponse })
@ApiResponse({ status: 404, type: ApiErrorResponse })
@ApiResponse({ status: 409, type: ApiErrorResponse })
@Controller('moderation/cases')
export class CustomerModerationController {
  constructor(private readonly service: ModerationService) {}
  @Get() @ApiResponse({ status: 200, type: OwnCasePageResponse }) list(
    @Req() r: CustomerRequest,
    @Query() q: OwnCasePageInput,
  ) {
    return this.service.ownCases(r.customer!, q);
  }
  @Get(':caseId') @ApiResponse({ status: 200, type: OwnCaseResponse }) get(
    @Req() r: CustomerRequest,
    @Param('caseId', ParseUUIDPipe) i: string,
  ) {
    return this.service.ownCase(r.customer!, i);
  }
  @Post(':caseId/appeals')
  @ApiResponse({ status: 201, type: AppealResponse })
  appeal(
    @Req() r: CustomerRequest,
    @Param('caseId', ParseUUIDPipe) i: string,
    @Body() b: AppealCreateInput,
  ) {
    return this.service.appeal(r.customer!, i, b);
  }
}
