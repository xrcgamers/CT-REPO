import { Injectable, CanActivate, ExecutionContext, HttpException, HttpStatus } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Redis } from 'ioredis';

@Injectable()
export class RateLimitGuard implements CanActivate {
  private redis: Redis;
  private readonly ttl: number;
  private readonly limit: number;

  constructor(private configService: ConfigService) {
    this.ttl = configService.get('THROTTLE_TTL', 60);
    this.limit = configService.get('THROTTLE_LIMIT', 100);

    const redisHost = configService.get('REDIS_HOST');
    if (redisHost) {
      this.redis = new Redis({
        host: redisHost,
        port: configService.get('REDIS_PORT', 6379),
        password: configService.get('REDIS_PASSWORD'),
      });
    }
  }

  async canActivate(context: ExecutionContext): Promise<boolean> {
    if (!this.redis) {
      return true; // Skip rate limiting if Redis is not configured
    }

    const request = context.switchToHttp().getRequest();
    const key = this.getKey(request);

    try {
      const current = await this.redis.incr(key);
      if (current === 1) {
        await this.redis.expire(key, this.ttl);
      }

      if (current > this.limit) {
        throw new HttpException(
          'Too many requests. Please try again later.',
          HttpStatus.TOO_MANY_REQUESTS
        );
      }

      return true;
    } catch (error) {
      if (error instanceof HttpException) {
        throw error;
      }
      return true; // Allow request if Redis fails
    }
  }

  private getKey(request: any): string {
    const ip = request.ip || request.connection.remoteAddress;
    const path = request.path;
    return `rate_limit:${ip}:${path}`;
  }
}