import { LRUCache } from 'lru-cache';
import type { NextRequest } from 'next/server';

type RateLimitOptions = {
  uniqueTokenPerInterval?: number; // Макс. количество уникальных IP в памяти
  interval?: number; // Временное окно в миллисекундах (например, 60 000 мс = 1 мин)
};

export function rateLimit(options?: RateLimitOptions) {
  const tokenCache = new LRUCache<string, number[]>({
    max: options?.uniqueTokenPerInterval || 500,
    ttl: options?.interval || 60000, // 1 минута
  });

  return {
    check: (limit: number, token: string) =>
      new Promise<void>((resolve, reject) => {
        const tokenCount = tokenCache.get(token) || [0];
        tokenCount[0] += 1;
        tokenCache.set(token, tokenCount);

        const currentUsage = tokenCount[0];
        const isRateLimited = currentUsage > limit;

        if (isRateLimited) {
          reject(new Error('Rate limit exceeded'));
        } else {
          resolve();
        }
      }),
  };
}

export function getClientIp(req: NextRequest) {
  const forwarded = req.headers.get('x-forwarded-for');
  if (forwarded) {
    const ip = forwarded.split(',')[0]?.trim();
    if (ip) return ip;
  }

  return req.headers.get('x-real-ip')?.trim() || 'anonymous';
}

// Ограничение: максимум 10 запросов в минуту на один IP для чата
export const ChatRateLimiter = rateLimit({
  interval: 60 * 1000, // 1 минута
  uniqueTokenPerInterval: 500,
});

// Ограничение: максимум 5 загрузок в минуту на один IP
export const UploadRateLimiter = rateLimit({
  interval: 60 * 1000, // 1 минута
  uniqueTokenPerInterval: 500,
});