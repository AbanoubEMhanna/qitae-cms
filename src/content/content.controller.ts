import {
  Controller,
  Get,
  Post,
  Patch,
  Delete,
  Body,
  Param,
  Query,
  UseGuards,
  ParseUUIDPipe,
  HttpCode,
  HttpStatus,
} from '@nestjs/common';
import {
  ApiTags,
  ApiOperation,
  ApiResponse,
  ApiSecurity,
  ApiParam,
  ApiBody,
} from '@nestjs/swagger';
import { ContentService } from './content.service';
import { CreateContentDto } from './dto/create-content.dto';
import { UpdateContentDto } from './dto/update-content.dto';
import { QueryContentDto } from './dto/query-content.dto';
import {
  ContentResponseDto,
  PaginatedContentResponseDto,
} from './dto/content-response.dto';
import { AuthGuard } from '../common/guards/auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { Roles } from '../common/decorators/roles.decorator';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { Role } from '../common/enums/role.enum';
import { User } from '../users/user.entity';

@ApiTags('Content')
@ApiSecurity('x-user-id')
@Controller('content')
@UseGuards(AuthGuard, RolesGuard)
export class ContentController {
  constructor(private readonly contentService: ContentService) {}

  // ── Create ────────────────────────────────────────────

  @Post()
  @Roles(Role.EDITOR, Role.ADMIN)
  @ApiOperation({
    summary: 'Create new content',
    description:
      'Creates a new content item in **Draft** status. ' +
      'Only **Editors** and **Admins** can create content.',
  })
  @ApiBody({ type: CreateContentDto })
  @ApiResponse({
    status: 201,
    description: 'Content created successfully',
    type: ContentResponseDto,
  })
  @ApiResponse({
    status: 400,
    description: 'Validation error — invalid or missing fields',
    schema: {
      example: {
        statusCode: 400,
        timestamp: '2026-02-09T10:30:00.000Z',
        path: '/content',
        message: [
          'title must be longer than or equal to 3 characters',
          'body should not be empty',
          'sector must be one of the following values: technology, finance, healthcare, education, energy, government, other',
        ],
        error: 'Bad Request',
      },
    },
  })
  @ApiResponse({
    status: 401,
    description: 'Missing or invalid x-user-id header',
    schema: {
      example: {
        statusCode: 401,
        timestamp: '2026-02-09T10:30:00.000Z',
        path: '/content',
        message: 'Missing x-user-id header',
        error: 'Unauthorized',
      },
    },
  })
  @ApiResponse({
    status: 403,
    description: 'Reviewer cannot create content',
    schema: {
      example: {
        statusCode: 403,
        timestamp: '2026-02-09T10:30:00.000Z',
        path: '/content',
        message: 'Forbidden resource',
        error: 'Forbidden',
      },
    },
  })
  create(@Body() dto: CreateContentDto, @CurrentUser() user: User) {
    return this.contentService.create(dto, user);
  }

  // ── Update ────────────────────────────────────────────

  @Patch(':id')
  @Roles(Role.EDITOR, Role.ADMIN)
  @ApiOperation({
    summary: 'Update draft content',
    description:
      'Updates a content item that is still in **Draft** status. ' +
      'Editors can only update their own drafts. Admins can update any draft.',
  })
  @ApiParam({
    name: 'id',
    description: 'Content UUID',
    example: 'f47ac10b-58cc-4372-a567-0e02b2c3d479',
  })
  @ApiBody({ type: UpdateContentDto })
  @ApiResponse({
    status: 200,
    description: 'Content updated successfully',
    type: ContentResponseDto,
  })
  @ApiResponse({
    status: 400,
    description: 'Content is not in Draft status — cannot edit after submission',
    schema: {
      example: {
        statusCode: 400,
        timestamp: '2026-02-09T10:30:00.000Z',
        path: '/content/f47ac10b-58cc-4372-a567-0e02b2c3d479',
        message: 'Content can only be edited in draft status',
        error: 'Bad Request',
      },
    },
  })
  @ApiResponse({
    status: 401,
    description: 'Missing or invalid x-user-id header',
    schema: {
      example: {
        statusCode: 401,
        timestamp: '2026-02-09T10:30:00.000Z',
        path: '/content/f47ac10b-58cc-4372-a567-0e02b2c3d479',
        message: 'Missing x-user-id header',
        error: 'Unauthorized',
      },
    },
  })
  @ApiResponse({
    status: 403,
    description: 'Editor trying to update another editor\'s draft',
    schema: {
      example: {
        statusCode: 403,
        timestamp: '2026-02-09T10:30:00.000Z',
        path: '/content/f47ac10b-58cc-4372-a567-0e02b2c3d479',
        message: 'You can only edit your own content',
        error: 'Forbidden',
      },
    },
  })
  @ApiResponse({
    status: 404,
    description: 'Content not found',
    schema: {
      example: {
        statusCode: 404,
        timestamp: '2026-02-09T10:30:00.000Z',
        path: '/content/f47ac10b-58cc-4372-a567-0e02b2c3d479',
        message: 'Content not found',
        error: 'Not Found',
      },
    },
  })
  update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateContentDto,
    @CurrentUser() user: User,
  ) {
    return this.contentService.update(id, dto, user);
  }

  // ── Submit for Review ─────────────────────────────────

  @Patch(':id/submit')
  @Roles(Role.EDITOR, Role.ADMIN)
  @ApiOperation({
    summary: 'Submit content for review',
    description:
      'Transitions content from **Draft → In Review**. ' +
      'Only the content author (Editor) or an Admin can submit.',
  })
  @ApiParam({
    name: 'id',
    description: 'Content UUID',
    example: 'f47ac10b-58cc-4372-a567-0e02b2c3d479',
  })
  @ApiResponse({
    status: 200,
    description: 'Content submitted for review (status changes to in_review)',
    type: ContentResponseDto,
  })
  @ApiResponse({
    status: 400,
    description: 'Invalid state transition — content is not in Draft status',
    schema: {
      example: {
        statusCode: 400,
        timestamp: '2026-02-09T10:30:00.000Z',
        path: '/content/f47ac10b-58cc-4372-a567-0e02b2c3d479/submit',
        message: 'Cannot transition from in_review to in_review',
        error: 'Bad Request',
      },
    },
  })
  @ApiResponse({
    status: 401,
    description: 'Missing or invalid x-user-id header',
    schema: {
      example: {
        statusCode: 401,
        timestamp: '2026-02-09T10:30:00.000Z',
        path: '/content/f47ac10b-58cc-4372-a567-0e02b2c3d479/submit',
        message: 'Missing x-user-id header',
        error: 'Unauthorized',
      },
    },
  })
  @ApiResponse({
    status: 403,
    description: 'Reviewer cannot submit content',
    schema: {
      example: {
        statusCode: 403,
        timestamp: '2026-02-09T10:30:00.000Z',
        path: '/content/f47ac10b-58cc-4372-a567-0e02b2c3d479/submit',
        message: 'Forbidden resource',
        error: 'Forbidden',
      },
    },
  })
  @ApiResponse({
    status: 404,
    description: 'Content not found',
    schema: {
      example: {
        statusCode: 404,
        timestamp: '2026-02-09T10:30:00.000Z',
        path: '/content/f47ac10b-58cc-4372-a567-0e02b2c3d479/submit',
        message: 'Content not found',
        error: 'Not Found',
      },
    },
  })
  submitForReview(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: User,
  ) {
    return this.contentService.submitForReview(id, user);
  }

  // ── Approve ───────────────────────────────────────────

  @Patch(':id/approve')
  @Roles(Role.REVIEWER, Role.ADMIN)
  @ApiOperation({
    summary: 'Approve content (publish)',
    description:
      'Transitions content from **In Review → Published**. ' +
      'Only **Reviewers** and **Admins** can approve. ' +
      'This operation is **idempotent** — approving already-published content returns it as-is.',
  })
  @ApiParam({
    name: 'id',
    description: 'Content UUID',
    example: 'f47ac10b-58cc-4372-a567-0e02b2c3d479',
  })
  @ApiResponse({
    status: 200,
    description: 'Content approved and published',
    type: ContentResponseDto,
  })
  @ApiResponse({
    status: 400,
    description: 'Invalid state transition — content must be In Review first',
    schema: {
      example: {
        statusCode: 400,
        timestamp: '2026-02-09T10:30:00.000Z',
        path: '/content/f47ac10b-58cc-4372-a567-0e02b2c3d479/approve',
        message: 'Cannot transition from draft to published',
        error: 'Bad Request',
      },
    },
  })
  @ApiResponse({
    status: 401,
    description: 'Missing or invalid x-user-id header',
    schema: {
      example: {
        statusCode: 401,
        timestamp: '2026-02-09T10:30:00.000Z',
        path: '/content/f47ac10b-58cc-4372-a567-0e02b2c3d479/approve',
        message: 'Missing x-user-id header',
        error: 'Unauthorized',
      },
    },
  })
  @ApiResponse({
    status: 403,
    description: 'Editor cannot approve content',
    schema: {
      example: {
        statusCode: 403,
        timestamp: '2026-02-09T10:30:00.000Z',
        path: '/content/f47ac10b-58cc-4372-a567-0e02b2c3d479/approve',
        message: 'Forbidden resource',
        error: 'Forbidden',
      },
    },
  })
  @ApiResponse({
    status: 404,
    description: 'Content not found',
    schema: {
      example: {
        statusCode: 404,
        timestamp: '2026-02-09T10:30:00.000Z',
        path: '/content/f47ac10b-58cc-4372-a567-0e02b2c3d479/approve',
        message: 'Content not found',
        error: 'Not Found',
      },
    },
  })
  approve(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: User,
  ) {
    return this.contentService.approve(id, user);
  }

  // ── List ──────────────────────────────────────────────

  @Get()
  @ApiOperation({
    summary: 'List content with pagination and filters',
    description:
      'Returns paginated content filtered by role-based visibility:\n' +
      '- **Admin**: sees all content\n' +
      '- **Editor**: sees own content (any status) + all published\n' +
      '- **Reviewer**: sees in_review and published content only',
  })
  @ApiResponse({
    status: 200,
    description: 'Paginated list of content items',
    type: PaginatedContentResponseDto,
  })
  @ApiResponse({
    status: 401,
    description: 'Missing or invalid x-user-id header',
    schema: {
      example: {
        statusCode: 401,
        timestamp: '2026-02-09T10:30:00.000Z',
        path: '/content',
        message: 'Missing x-user-id header',
        error: 'Unauthorized',
      },
    },
  })
  findAll(@Query() query: QueryContentDto, @CurrentUser() user: User) {
    return this.contentService.findAll(query, user);
  }

  // ── Get One ───────────────────────────────────────────

  @Get(':id')
  @ApiOperation({
    summary: 'Get a single content item',
    description:
      'Retrieves a content item by ID. Visibility rules apply:\n' +
      '- **Admin**: can view any content\n' +
      '- **Editor**: can view own content or published\n' +
      '- **Reviewer**: can view in_review or published only\n\n' +
      'Published content is cached in Redis for faster reads.',
  })
  @ApiParam({
    name: 'id',
    description: 'Content UUID',
    example: 'f47ac10b-58cc-4372-a567-0e02b2c3d479',
  })
  @ApiResponse({
    status: 200,
    description: 'Content item found',
    type: ContentResponseDto,
  })
  @ApiResponse({
    status: 401,
    description: 'Missing or invalid x-user-id header',
    schema: {
      example: {
        statusCode: 401,
        timestamp: '2026-02-09T10:30:00.000Z',
        path: '/content/f47ac10b-58cc-4372-a567-0e02b2c3d479',
        message: 'Missing x-user-id header',
        error: 'Unauthorized',
      },
    },
  })
  @ApiResponse({
    status: 403,
    description: 'User does not have permission to view this content',
    schema: {
      example: {
        statusCode: 403,
        timestamp: '2026-02-09T10:30:00.000Z',
        path: '/content/f47ac10b-58cc-4372-a567-0e02b2c3d479',
        message: 'You do not have permission to view this content',
        error: 'Forbidden',
      },
    },
  })
  @ApiResponse({
    status: 404,
    description: 'Content not found',
    schema: {
      example: {
        statusCode: 404,
        timestamp: '2026-02-09T10:30:00.000Z',
        path: '/content/f47ac10b-58cc-4372-a567-0e02b2c3d479',
        message: 'Content not found',
        error: 'Not Found',
      },
    },
  })
  findOne(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: User,
  ) {
    return this.contentService.findOne(id, user);
  }

  // ── Soft Delete ───────────────────────────────────────

  @Delete(':id')
  @Roles(Role.ADMIN)
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({
    summary: 'Soft-delete content',
    description:
      'Soft-deletes a content item (sets deletedAt timestamp). ' +
      'Only **Admins** can delete content. The item is excluded from future queries but remains in the database.',
  })
  @ApiParam({
    name: 'id',
    description: 'Content UUID',
    example: 'f47ac10b-58cc-4372-a567-0e02b2c3d479',
  })
  @ApiResponse({
    status: 204,
    description: 'Content soft-deleted successfully (no response body)',
  })
  @ApiResponse({
    status: 401,
    description: 'Missing or invalid x-user-id header',
    schema: {
      example: {
        statusCode: 401,
        timestamp: '2026-02-09T10:30:00.000Z',
        path: '/content/f47ac10b-58cc-4372-a567-0e02b2c3d479',
        message: 'Missing x-user-id header',
        error: 'Unauthorized',
      },
    },
  })
  @ApiResponse({
    status: 403,
    description: 'Only Admins can delete content',
    schema: {
      example: {
        statusCode: 403,
        timestamp: '2026-02-09T10:30:00.000Z',
        path: '/content/f47ac10b-58cc-4372-a567-0e02b2c3d479',
        message: 'Forbidden resource',
        error: 'Forbidden',
      },
    },
  })
  @ApiResponse({
    status: 404,
    description: 'Content not found',
    schema: {
      example: {
        statusCode: 404,
        timestamp: '2026-02-09T10:30:00.000Z',
        path: '/content/f47ac10b-58cc-4372-a567-0e02b2c3d479',
        message: 'Content not found',
        error: 'Not Found',
      },
    },
  })
  remove(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: User,
  ) {
    return this.contentService.softDelete(id, user);
  }
}
