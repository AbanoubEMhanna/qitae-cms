import { IsEnum, IsOptional, IsString, MinLength } from 'class-validator';
import { ApiPropertyOptional } from '@nestjs/swagger';
import { Sector } from '../../common/enums/sector.enum';

export class UpdateContentDto {
  @ApiPropertyOptional({
    description: 'Updated content title',
    example: 'Updated: Introduction to Renewable Energy',
    minLength: 3,
  })
  @IsOptional()
  @IsString()
  @MinLength(3)
  title?: string;

  @ApiPropertyOptional({
    description: 'Updated content body text',
    example: 'Updated body text with new information about solar panels...',
  })
  @IsOptional()
  @IsString()
  body?: string;

  @ApiPropertyOptional({
    description: 'Updated business sector',
    enum: Sector,
    example: Sector.TECHNOLOGY,
  })
  @IsOptional()
  @IsEnum(Sector)
  sector?: Sector;
}
