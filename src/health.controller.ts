import { Controller, Get } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiProperty } from '@nestjs/swagger';

class HealthResponseDto {
  @ApiProperty({ example: 'ok', description: 'Application status' })
  status: string;

  @ApiProperty({
    example: '2026-02-09T10:30:00.000Z',
    description: 'Current server time',
  })
  timestamp: string;

  @ApiProperty({
    example: 123.456,
    description: 'Server uptime in seconds',
  })
  uptime: number;
}

@ApiTags('Health')
@Controller('health')
export class HealthController {
  @Get()
  @ApiOperation({
    summary: 'Health check',
    description:
      'Returns application health status, current timestamp, and uptime in seconds. ' +
      'No authentication required.',
  })
  @ApiResponse({
    status: 200,
    description: 'Application is healthy',
    type: HealthResponseDto,
  })
  check() {
    return {
      status: 'ok',
      timestamp: new Date().toISOString(),
      uptime: process.uptime(),
    };
  }
}
