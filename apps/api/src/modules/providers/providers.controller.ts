import {
  Controller,
  Post,
  Get,
  Patch,
  Query,
  Body,
  Param,
  ParseUUIDPipe,
  Req,
  Delete,
  UploadedFiles,
  BadRequestException,
  UseInterceptors,
  StreamableFile,
  Header,
  HttpCode,
} from '@nestjs/common';
import { FileFieldsInterceptor } from '@nestjs/platform-express';
import { Roles, type AuthRequest } from '../auth/auth.guard.js';
import { Role } from '../auth/entities/user.entity.js';
import { ProvidersService } from './providers.service.js';
import { ReviewService } from './review.service.js';
import {
  ProviderAccountDto,
  ProviderQuery,
  CreateProviderDto,
  SpecialtyDto,
  DecisionDto,
  VersionDto,
  CursorDto,
  ApprovalDto,
  UpdateRequestDto,
  UploadDto,
  type EvidenceFile,
} from './dto/provider.dto.js';
@Roles(Role.Admin)
@Controller('admin')
export class ProvidersController {
  constructor(
    private providers: ProvidersService,
    private review: ReviewService,
  ) {}
  @Post('provider-accounts') account(
    @Req() req: AuthRequest,
    @Body() data: ProviderAccountDto,
  ) {
    return this.providers.account(req.principal.id, data);
  }
  @Post('provider-applications/:id/reopen')
  @HttpCode(200)
  reopen(
    @Req() req: AuthRequest,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() data: DecisionDto,
  ) {
    return this.review.run(req.principal.id, id, { action: 'REOPEN', data });
  }
  @Get('specialties') specialties() {
    return this.providers.specialties();
  }
  @Post('specialties') addSpecialty(
    @Req() r: AuthRequest,
    @Body() d: SpecialtyDto,
  ) {
    return this.providers.addSpecialty(r.principal.id, d);
  }
  @Patch('specialties/:id') updateSpecialty(
    @Req() r: AuthRequest,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() d: SpecialtyDto,
  ) {
    return this.providers.updateSpecialty(r.principal.id, id, d);
  }
  @Delete('specialties/:id') deleteSpecialty(
    @Req() r: AuthRequest,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.providers.deleteSpecialty(r.principal.id, id);
  }
  @Get('providers') providersList(@Query() q: ProviderQuery) {
    return this.providers.list(q);
  }
  @Post('providers') create(
    @Req() r: AuthRequest,
    @Body() d: CreateProviderDto,
  ) {
    return this.providers.create(r.principal.id, d);
  }
  @Get('providers/:id') detail(@Param('id', ParseUUIDPipe) id: string) {
    return this.providers.detail(id);
  }
  @Get('providers/:id/documents') async docs(
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return (await this.providers.detail(id)).documents;
  }
  @Get('providers/:id/notifications') notices(
    @Param('id', ParseUUIDPipe) id: string,
    @Query() q: CursorDto,
  ) {
    return this.providers.notices(id, q);
  }
  @Get('provider-applications') applications(@Query() q: ProviderQuery) {
    return this.providers.list(q, true);
  }
  @Get('provider-applications/:id') application(
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.providers.detail(id, true);
  }
  @Get('provider-applications/:id/history') history(
    @Param('id', ParseUUIDPipe) id: string,
    @Query() q: CursorDto,
  ) {
    return this.providers.history(id, q);
  }
  @Delete('provider-documents/:id')
  removeDocument(
    @Req() r: AuthRequest,
    @Param('id', ParseUUIDPipe) id: string,
    @Query() data: VersionDto,
  ) {
    return this.review.document(r.principal.id, id, {
      action: 'DOCUMENT_DELETED',
      documentId: id,
      data,
    });
  }
  @Post('provider-documents/:id/access')
  @HttpCode(200)
  @Header('Cache-Control', 'private, no-store')
  async access(@Req() r: AuthRequest, @Param('id', ParseUUIDPipe) id: string) {
    const doc = await this.review.access(r.principal.id, id);
    return new StreamableFile(doc.content, {
      type: doc.mime,
      disposition:
        'attachment; filename="' + doc.id + '.' + doc.mime.split('/')[1] + '"',
    });
  }
  @Post('provider-applications/:id/documents')
  @UseInterceptors(
    FileFieldsInterceptor(
      [
        { name: 'file', maxCount: 1 },
        { name: 'files', maxCount: 5 },
      ],
      {
        limits: { fileSize: 5242880, files: 5, fields: 5, fieldSize: 256 },
      },
    ),
  )
  upload(
    @Req() r: AuthRequest,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() data: UploadDto,
    @UploadedFiles() input: { file?: EvidenceFile[]; files?: EvidenceFile[] },
  ) {
    if (input?.file && input.files)
      throw new BadRequestException('USE_ONE_FILE_FIELD');
    return this.review.run(r.principal.id, id, {
      action: 'UPLOAD',
      data,
      files: input?.files ?? input?.file ?? [],
      append: !!input?.files,
    });
  }
  @Post('provider-applications/:id/submit')
  @HttpCode(200)
  submit(
    @Req() r: AuthRequest,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() data: VersionDto,
  ) {
    return this.review.run(r.principal.id, id, { action: 'SUBMIT', data });
  }

  @Post('provider-applications/:id/start-review')
  @HttpCode(200)
  start(
    @Req() r: AuthRequest,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() data: VersionDto,
  ) {
    return this.review.run(r.principal.id, id, { action: 'START', data });
  }

  @Post('provider-applications/:id/approve')
  @HttpCode(200)
  approved(
    @Req() r: AuthRequest,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() data: ApprovalDto,
  ) {
    return this.review.run(r.principal.id, id, { action: 'APPROVED', data });
  }

  @Post('provider-applications/:id/reject')
  @HttpCode(200)
  rejected(
    @Req() r: AuthRequest,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() data: DecisionDto,
  ) {
    return this.review.run(r.principal.id, id, { action: 'REJECTED', data });
  }

  @Post('provider-applications/:id/request-update')
  @HttpCode(200)
  needs_update(
    @Req() r: AuthRequest,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() data: UpdateRequestDto,
  ) {
    return this.review.run(r.principal.id, id, {
      action: 'NEEDS_UPDATE',
      data,
    });
  }

  @Post('provider-documents/:id/approve')
  @HttpCode(200)
  document_approved(
    @Req() r: AuthRequest,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() data: VersionDto,
  ) {
    return this.review.document(r.principal.id, id, {
      action: 'DOCUMENT_APPROVED',
      data,
      documentId: id,
    });
  }

  @Post('provider-documents/:id/reject')
  @HttpCode(200)
  document_rejected(
    @Req() r: AuthRequest,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() data: DecisionDto,
  ) {
    return this.review.document(r.principal.id, id, {
      action: 'DOCUMENT_REJECTED',
      data,
      documentId: id,
    });
  }

  @Post('providers/:id/suspend')
  @HttpCode(200)
  suspend(
    @Req() r: AuthRequest,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() data: DecisionDto,
  ) {
    return this.providers.operation(r.principal.id, id, data, true);
  }

  @Post('providers/:id/reactivate')
  @HttpCode(200)
  reactivate(
    @Req() r: AuthRequest,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() data: DecisionDto,
  ) {
    return this.providers.operation(r.principal.id, id, data, false);
  }
}
