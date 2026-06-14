import { Controller, Get, Post, Param, Body, Req, UseGuards } from '@nestjs/common';
import { AuditService } from './audit.service';
import { AuthGuard } from '../auth/auth.guard';

@Controller('audit')
@UseGuards(AuthGuard)
export class AuditController {
  constructor(private readonly auditService: AuditService) {}

  @Get(':declarationId')
  getAuditRecords(@Param('declarationId') declarationId: string) {
    return this.auditService.getAuditRecords(declarationId);
  }

  @Post(':declarationId/notes')
  addNote(
    @Param('declarationId') declarationId: string,
    @Body() body: { content: string },
    @Req() req: any
  ) {
    return this.auditService.addNote(declarationId, body.content, req.user.id);
  }
}
