import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { ContentStatus } from '../../common/enums/content-status.enum';
import { Sector } from '../../common/enums/sector.enum';

// ── Nested DTOs ────────────────────────────────────────

class UserResponseDto {
  @ApiProperty({ example: 'a1b2c3d4-e5f6-7890-abcd-ef1234567890' })
  id: string;

  @ApiProperty({ example: 'Editor One' })
  name: string;

  @ApiProperty({ example: 'editor1@qitae.com' })
  email: string;

  @ApiProperty({ example: 'editor' })
  role: string;
}

class PaginationMetaDto {
  @ApiProperty({ example: 1 })
  page: number;

  @ApiProperty({ example: 10 })
  limit: number;

  @ApiProperty({ example: 25 })
  total: number;

  @ApiProperty({ example: 3 })
  totalPages: number;
}

// ── Main Response DTOs ─────────────────────────────────

export class ContentResponseDto {
  @ApiProperty({
    description: 'Content UUID',
    example: 'f47ac10b-58cc-4372-a567-0e02b2c3d479',
  })
  id: string;

  @ApiProperty({
    description: 'Content title',
    example: 'Introduction to Renewable Energy',
  })
  title: string;

  @ApiProperty({
    description: 'Content body',
    example: 'Renewable energy is energy collected from renewable resources...',
  })
  body: string;

  @ApiProperty({
    description: 'Business sector',
    enum: Sector,
    example: Sector.ENERGY,
  })
  sector: Sector;

  @ApiProperty({
    description: 'Current workflow status',
    enum: ContentStatus,
    example: ContentStatus.DRAFT,
  })
  status: ContentStatus;

  @ApiProperty({
    description: 'Author information',
    type: UserResponseDto,
  })
  createdBy: UserResponseDto;

  @ApiProperty({
    description: 'Creation timestamp',
    example: '2026-02-09T10:30:00.000Z',
  })
  createdAt: Date;

  @ApiProperty({
    description: 'Last update timestamp',
    example: '2026-02-09T11:00:00.000Z',
  })
  updatedAt: Date;

  @ApiPropertyOptional({
    description: 'Soft-delete timestamp (null if not deleted)',
    example: null,
    nullable: true,
  })
  deletedAt: Date | null;
}

export class PaginatedContentResponseDto {
  @ApiProperty({
    description: 'Array of content items',
    type: [ContentResponseDto],
  })
  data: ContentResponseDto[];

  @ApiProperty({
    description: 'Pagination metadata',
    type: PaginationMetaDto,
  })
  meta: PaginationMetaDto;
}
