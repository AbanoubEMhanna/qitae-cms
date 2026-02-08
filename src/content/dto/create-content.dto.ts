import { IsEnum, IsNotEmpty, IsString, MinLength } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';
import { Sector } from '../../common/enums/sector.enum';

export class CreateContentDto {
  @ApiProperty({
    description: 'Content title',
    example: 'Introduction to Renewable Energy',
    minLength: 3,
  })
  @IsString()
  @IsNotEmpty()
  @MinLength(3)
  title: string;

  @ApiProperty({
    description: 'Content body text',
    example:
      'Renewable energy is energy collected from renewable resources that are naturally replenished...',
  })
  @IsString()
  @IsNotEmpty()
  body: string;

  @ApiProperty({
    description: 'Business sector this content belongs to',
    enum: Sector,
    example: Sector.ENERGY,
  })
  @IsEnum(Sector)
  sector: Sector;
}
