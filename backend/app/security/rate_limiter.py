import time
import uuid
from collections import defaultdict, deque
from dataclasses import dataclass
from threading import Lock
from typing import Any, Deque, Dict, Optional

from app.core.logging import logger


@dataclass
class RateLimitResult:
    allowed: bool
    remaining: int
    retry_after_seconds: int


class SlidingWindowRateLimiter:
    """In-memory per-process sliding-window rate limiter with bounded bucket pruning."""

    def __init__(self, max_keys: int = 10000) -> None:
        self._buckets: Dict[str, Deque[float]] = defaultdict(deque)
        self._lock = Lock()
        self._max_keys = max_keys
        self._check_counter = 0

    def _prune_expired_locked(self, cutoff: float) -> None:
        stale_keys = []
        for k, bucket in self._buckets.items():
            while bucket and bucket[0] <= cutoff:
                bucket.popleft()
            if not bucket:
                stale_keys.append(k)
        for k in stale_keys:
            del self._buckets[k]
        # If still over capacity, evict oldest buckets by earliest timestamp
        if len(self._buckets) > self._max_keys:
            overflow = len(self._buckets) - self._max_keys
            oldest_keys = sorted(
                self._buckets.keys(),
                key=lambda k: self._buckets[k][0] if self._buckets[k] else 0.0,
            )[:overflow]
            for k in oldest_keys:
                del self._buckets[k]

    def check(self, key: str, limit: int, window_seconds: int) -> RateLimitResult:
        now = time.monotonic()
        cutoff = now - window_seconds
        with self._lock:
            self._check_counter += 1
            if self._check_counter % 250 == 0 or len(self._buckets) > self._max_keys:
                self._prune_expired_locked(cutoff)

            bucket = self._buckets[key]
            while bucket and bucket[0] <= cutoff:
                bucket.popleft()
            if len(bucket) >= limit:
                retry_after = max(1, int(bucket[0] + window_seconds - now) + 1)
                return RateLimitResult(allowed=False, remaining=0, retry_after_seconds=retry_after)
            bucket.append(now)
            return RateLimitResult(
                allowed=True,
                remaining=max(0, limit - len(bucket)),
                retry_after_seconds=0,
            )

    def peek(self, key: str, limit: int, window_seconds: int) -> RateLimitResult:
        """Inspect a bucket without recording a new hit (used for lockout checks)."""
        now = time.monotonic()
        cutoff = now - window_seconds
        with self._lock:
            bucket = self._buckets.get(key)
            if not bucket:
                return RateLimitResult(allowed=True, remaining=limit, retry_after_seconds=0)
            while bucket and bucket[0] <= cutoff:
                bucket.popleft()
            if not bucket:
                self._buckets.pop(key, None)
                return RateLimitResult(allowed=True, remaining=limit, retry_after_seconds=0)
            if len(bucket) >= limit:
                retry_after = max(1, int(bucket[0] + window_seconds - now) + 1)
                return RateLimitResult(allowed=False, remaining=0, retry_after_seconds=retry_after)
            return RateLimitResult(
                allowed=True,
                remaining=max(0, limit - len(bucket)),
                retry_after_seconds=0,
            )

    def reset_key(self, key: str) -> None:
        with self._lock:
            self._buckets.pop(key, None)

    def reset(self) -> None:
        with self._lock:
            self._buckets.clear()
            self._check_counter = 0


_LUA_CHECK = """
local key = KEYS[1]
local now = tonumber(ARGV[1])
local window = tonumber(ARGV[2])
local limit = tonumber(ARGV[3])
local member = ARGV[4]
redis.call('ZREMRANGEBYSCORE', key, 0, now - window)
local count = redis.call('ZCARD', key)
if count >= limit then
  local oldest = redis.call('ZRANGE', key, 0, 0, 'WITHSCORES')
  local retry = 1
  if oldest[2] ~= nil then
    retry = math.ceil(tonumber(oldest[2]) + window - now)
    if retry < 1 then retry = 1 end
  end
  return {0, 0, retry}
end
redis.call('ZADD', key, now, member)
redis.call('EXPIRE', key, window)
return {1, limit - count - 1, 0}
"""

_LUA_PEEK = """
local key = KEYS[1]
local now = tonumber(ARGV[1])
local window = tonumber(ARGV[2])
local limit = tonumber(ARGV[3])
redis.call('ZREMRANGEBYSCORE', key, 0, now - window)
local count = redis.call('ZCARD', key)
if count >= limit then
  local oldest = redis.call('ZRANGE', key, 0, 0, 'WITHSCORES')
  local retry = 1
  if oldest[2] ~= nil then
    retry = math.ceil(tonumber(oldest[2]) + window - now)
    if retry < 1 then retry = 1 end
  end
  return {0, 0, retry}
end
return {1, limit - count, 0}
"""


class RedisSlidingWindowRateLimiter:
    """Redis sorted-set sliding window shared across workers and instances."""

    KEY_PREFIX = "callshield:ratelimit:"

    def __init__(self, client: Any) -> None:
        self._client = client
        self._check_script = client.register_script(_LUA_CHECK)
        self._peek_script = client.register_script(_LUA_PEEK)

    def _key(self, key: str) -> str:
        return f"{self.KEY_PREFIX}{key}"

    def check(self, key: str, limit: int, window_seconds: int) -> RateLimitResult:
        now = time.time()
        member = f"{now}:{uuid.uuid4().hex}"
        raw = self._check_script(
            keys=[self._key(key)],
            args=[now, int(window_seconds), int(limit), member],
        )
        return RateLimitResult(
            allowed=bool(int(raw[0])),
            remaining=max(0, int(raw[1])),
            retry_after_seconds=max(0, int(raw[2])),
        )

    def peek(self, key: str, limit: int, window_seconds: int) -> RateLimitResult:
        now = time.time()
        raw = self._peek_script(
            keys=[self._key(key)],
            args=[now, int(window_seconds), int(limit)],
        )
        return RateLimitResult(
            allowed=bool(int(raw[0])),
            remaining=max(0, int(raw[1])),
            retry_after_seconds=max(0, int(raw[2])),
        )

    def reset_key(self, key: str) -> None:
        self._client.delete(self._key(key))

    def reset(self) -> None:
        keys = list(self._client.scan_iter(match=f"{self.KEY_PREFIX}*"))
        if keys:
            self._client.delete(*keys)


class HybridRateLimiter:
    """
    Uses Redis when ``REDIS_URL`` is configured and reachable, otherwise falls
    back to the in-memory limiter. A Redis outage temporarily disables Redis for
    30 seconds so request latency stays bounded.
    """

    _REDIS_BACKOFF_SECONDS = 30.0

    def __init__(self, memory: Optional[SlidingWindowRateLimiter] = None) -> None:
        self._memory = memory or SlidingWindowRateLimiter()
        self._redis: Optional[RedisSlidingWindowRateLimiter] = None
        self._redis_checked = False
        self._redis_disabled_until = 0.0

    def _get_redis(self) -> Optional[RedisSlidingWindowRateLimiter]:
        from app.core.config import get_settings

        settings = get_settings()
        if not settings.redis_url:
            return None
        if self._redis_disabled_until > time.monotonic():
            return None
        if not self._redis_checked:
            self._redis_checked = True
            try:
                import redis

                client = redis.Redis.from_url(
                    settings.redis_url,
                    socket_connect_timeout=0.5,
                    socket_timeout=0.5,
                    decode_responses=True,
                )
                client.ping()
                self._redis = RedisSlidingWindowRateLimiter(client)
                logger.info("Redis-backed rate limiter enabled")
            except Exception as exc:  # pragma: no cover - depends on runtime infrastructure
                logger.warning(
                    "Redis rate limiter unavailable; using in-memory fallback",
                    extra={"extra_data": {"error_type": type(exc).__name__}},
                )
                self._redis = None
                self._redis_disabled_until = time.monotonic() + self._REDIS_BACKOFF_SECONDS
        return self._redis

    def _run(self, operation: str, key: str, limit: int, window_seconds: int) -> RateLimitResult:
        redis_limiter = self._get_redis()
        if redis_limiter is not None:
            try:
                if operation == "check":
                    return redis_limiter.check(key, limit, window_seconds)
                return redis_limiter.peek(key, limit, window_seconds)
            except Exception as exc:  # pragma: no cover - depends on runtime infrastructure
                logger.warning(
                    "Redis rate limiter operation failed; using in-memory fallback",
                    extra={"extra_data": {"error_type": type(exc).__name__}},
                )
                self._redis_disabled_until = time.monotonic() + self._REDIS_BACKOFF_SECONDS
        if operation == "check":
            return self._memory.check(key, limit, window_seconds)
        return self._memory.peek(key, limit, window_seconds)

    def check(self, key: str, limit: int, window_seconds: int) -> RateLimitResult:
        return self._run("check", key, limit, window_seconds)

    def peek(self, key: str, limit: int, window_seconds: int) -> RateLimitResult:
        return self._run("peek", key, limit, window_seconds)

    def reset_key(self, key: str) -> None:
        self._memory.reset_key(key)
        redis_limiter = self._get_redis()
        if redis_limiter is not None:
            try:
                redis_limiter.reset_key(key)
            except Exception:  # pragma: no cover - depends on runtime infrastructure
                pass

    def reset(self) -> None:
        self._memory.reset()
        redis_limiter = self._get_redis()
        if redis_limiter is not None:
            try:
                redis_limiter.reset()
            except Exception:  # pragma: no cover - depends on runtime infrastructure
                pass


rate_limiter = HybridRateLimiter()


def enforce_rate_limit(
    key: str,
    *,
    limit: int,
    window_seconds: int,
    detail: str,
) -> None:
    """Check a sliding-window limit and raise HTTP 429 with ``Retry-After`` on overflow."""
    from fastapi import HTTPException, status

    result = rate_limiter.check(key, limit=limit, window_seconds=window_seconds)
    if not result.allowed:
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail=detail,
            headers={"Retry-After": str(result.retry_after_seconds)},
        )
