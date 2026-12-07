import asyncio
import json

from app.core.cache import FareCache


def test_memory_cache_roundtrip_and_expiry():
    async def run():
        c = FareCache(ttl=1800, redis_url=None, supabase=None)
        assert await c.get("k") is None
        await c.set("k", [1, 2])
        assert await c.get("k") == [1, 2]
        c._mem["k"] = (0.0, [1, 2])  # force expiry
        assert await c.get("k") is None

    asyncio.run(run())


def test_optional_redis_cache_roundtrip():
    class FakeRedis:
        def __init__(self):
            self.store = {}
            self.last_ex = None

        async def get(self, key):
            return self.store.get(key)

        async def set(self, key, value, ex=None):
            self.store[key] = value
            self.last_ex = ex

    async def run():
        c = FareCache(ttl=2700, redis_url=None, supabase=None)
        fake_redis = FakeRedis()
        c._redis = fake_redis

        await c.set("fares:in:DEL-BOM", {"price": 4500})
        assert fake_redis.last_ex == 2700
        assert json.loads(fake_redis.store["napier:fares:in:DEL-BOM"]) == {"price": 4500}

        # Clear L1 memory to verify L2 Redis hit repopulates L1
        c._mem.clear()
        val = await c.get("fares:in:DEL-BOM")
        assert val == {"price": 4500}

    asyncio.run(run())
