import { Module } from '@nestjs/common';
import { CacheModule } from '@nestjs/cache-manager';
import { redisStore } from 'cache-manager-redis-yet';

@Module({
  imports: [
    CacheModule.registerAsync({
      isGlobal: true,
      useFactory: async () => {
        const redisHost = process.env.REDIS_HOST || 'localhost';
        const redisPort = parseInt(process.env.REDIS_PORT || '6379', 10);

        try {
          const store = await redisStore({
            socket: {
              host: redisHost,
              port: redisPort,
              connectTimeout: 3000,
              reconnectStrategy: (retries: number) => {
                if (retries > 3) {
                  console.warn('[Redis] Max reconnect attempts reached. Using in-memory cache.');
                  return false;
                }
                return Math.min(retries * 200, 1000);
              },
            },
            ttl: 60 * 1000,
          });

          // Test the connection
          const client = (store as any).client;
          if (client && typeof client.ping === 'function') {
            await client.ping();
          }

          console.log(`[Redis] Connected to ${redisHost}:${redisPort}`);
          return { store };
        } catch (error) {
          console.warn(
            `[Redis] Could not connect to ${redisHost}:${redisPort}. Falling back to in-memory cache.`,
          );
          if (error instanceof Error) {
            console.warn(`[Redis] Error: ${error.message}`);
          }
          return { ttl: 60 * 1000 };
        }
      },
    }),
  ],
  exports: [CacheModule],
})
export class RedisCacheModule {}
